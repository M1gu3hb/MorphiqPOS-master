import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { archivarPlatillo, guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from '../recetas/costo.ts';
import { cobrar } from '../venta/cobrar.ts';
import { descontar } from '../venta/descuento.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { enviarACocina } from './enviar.ts';
import { guardarRenglones } from './guardar.ts';

/** Lo pedido vale lo que diga la carta hasta que se manda a cocina o se cobra algo. */

const SOPA = 9_633;
const TACOS = 17_201;

let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
});
afterAll(cerrarDb);

const cuesta = async (nombre: string, precioCentavos: number) => {
  const gerente = s.como('Gerente');
  const { version } = await gerente.hace(verFichaDePlatillo, { id: s.platillo(nombre) });
  await gerente.hace(guardarPlatillo, { id: s.platillo(nombre), version, cambio: { precioCentavos } });
};
const pedir = async (nombre: string, extra: object = {}, cual = cuentaId) => {
  const agregar = [{ productoId: s.platillo(nombre), cantidad: 1, ...extra }];
  return (await s.como('Mesera').hace(guardarRenglones, { cuentaId: cual, agregar })).cuenta;
};
const enviar = async (cual = cuentaId) => (await s.como('Mesera').hace(enviarACocina, { cuentaId: cual })).cuenta;
const precios = ({ renglones }: { readonly renglones: readonly { readonly precioCentavos: number }[] }) =>
  renglones.map(({ precioCentavos }) => precioCentavos);
const costos = async () =>
  (await obtenerDb().selectFrom('orden_lineas').select('costo_unitario_centavos as costo').where('orden_id', '=', cuentaId).execute()).map(
    ({ costo }) => costo,
  );

describe('mientras no se manda', () => {
  it('lo que dejó el motor viejo en medias piezas, o como premio, se queda como estaba', async () => {
    await pedir('Tacos');
    await pedir('Sopa');
    const pone = (nombre: string, valores: object) =>
      obtenerDb().updateTable('orden_lineas').set(valores).where('orden_id', '=', cuentaId).where('producto_id', '=', s.platillo(nombre)).execute();
    await pone('Tacos', { cantidad: '0.5', subtotal_centavos: 8_601n, total_centavos: 8_601n });
    await pone('Sopa', { tipo_linea: 'canje_lealtad', precio_unitario_centavos: 0n, subtotal_centavos: 0n, total_centavos: 0n });
    await cuesta('Tacos', 20_000);
    const cuenta = await pedir('Agua');
    expect(precios(cuenta).slice(0, 2)).toEqual([TACOS, 0]);
    expect(await enviar()).toMatchObject({ totalCentavos: cuenta.totalCentavos });
  });

  it('al tocar la cuenta, lo pedido vale lo de hoy; lo mandado ya no se mueve', async () => {
    await pedir('Sopa', { cantidad: 2 });
    await cuesta('Sopa', 10_000);
    const cuenta = await pedir('Tacos');
    expect(precios(cuenta)).toEqual([10_000, TACOS]);
    expect(cuenta.totalCentavos).toBe(20_000 + TACOS);
    await enviar();
    await cuesta('Sopa', 11_000);
    expect(precios(await pedir('Sopa'))).toEqual([10_000, TACOS, 11_000]);
  });

  it('al mandarse se queda el de ese momento, y la cuenta suma lo mismo', async () => {
    await pedir('Sopa');
    await cuesta('Sopa', 12_000);
    const cuenta = await enviar();
    expect(precios(cuenta)).toEqual([12_000]);
    expect(cuenta.totalCentavos).toBe(12_000);
    await cuesta('Sopa', 13_000);
    expect(await s.como('Mesera').hace(verCuenta, { cuentaId })).toMatchObject({ totalCentavos: 12_000 });
  });

  it('lo que va después sigue a la carta hasta que sale', async () => {
    await pedir('Tacos');
    await pedir('Sopa', { vaDespues: true, nota: 'sin sal' });
    await cuesta('Sopa', 10_000);
    const sopa = { nota: 'sin sal', precioCentavos: 10_000 };
    expect(await enviar()).toMatchObject({ renglones: [{ enviado: true }, { ...sopa, enviado: false, vaDespues: true }] });
    await cuesta('Sopa', 11_000);
    await cuesta('Tacos', 20_000);
    expect(await enviar()).toMatchObject({
      renglones: [{ precioCentavos: TACOS }, { ...sopa, precioCentavos: 11_000, enviado: true }],
      totalCentavos: TACOS + 11_000,
    });
  });

  it('un descuento de porcentaje se vuelve a sacar', async () => {
    await pedir('Sopa');
    await s.como('Gerente').hace(descontar, { cuentaId, descuento: { tipo: 'porcentaje', valor: 1_000, motivo: 'Vecino' } });
    await cuesta('Sopa', 10_000);
    expect(await enviar()).toMatchObject({ totalCentavos: 9_000 });
  });

  describe('un descuento en pesos, si la carta baja y ya no cabe en el tope de quien lo puso', () => {
    const PUESTO = 2_683;
    const manda = (cual = cuentaId) => s.como('Mesera').hace(enviarACocina, { cuentaId: cual });
    const toca = (cambios: object) => s.como('Mesera').hace(guardarRenglones, { cuentaId, ...cambios });
    const conDescuento = async () => {
      await pedir('Sopa');
      await enviar();
      const { renglones } = await pedir('Tacos');
      const descuento = { tipo: 'monto' as const, valor: PUESTO, motivo: 'Vecino' };
      expect(await s.como('Cajero').hace(descontar, { cuentaId, descuento })).toMatchObject({
        cuenta: { totalCentavos: SOPA + TACOS - PUESTO },
      });
      return renglones.map(({ id }) => id);
    };

    it('al mandar se topa, no se quita, y se dice', async () => {
      await conDescuento();
      await cuesta('Tacos', 16_201);
      expect(await manda()).toMatchObject({
        descuentoQuitado: null,
        descuentoTopadoCentavos: 2_583,
        cuenta: { totalCentavos: 23_251, descuento: { valor: PUESTO, montoCentavos: 2_583, topado: true } },
      });
      expect(await manda()).toMatchObject({ piezas: 0, descuentoQuitado: null, descuentoTopadoCentavos: null });
    });

    it('al tocar la cuenta, igual; se dice una vez, y si la cuenta crece vuelve a darse completo', async () => {
      const [, tacos] = await conDescuento();
      await cuesta('Tacos', 16_201);
      const nota = (texto: string) => toca({ cambiar: [{ lineaId: tacos, nota: texto }] });
      expect(await nota('Sin cebolla')).toMatchObject({ descuentoQuitado: null, descuentoTopadoCentavos: 2_583 });
      expect(await nota('Sin cilantro')).toMatchObject({
        descuentoQuitado: null, descuentoTopadoCentavos: null, cuenta: { totalCentavos: 23_251, descuento: { topado: true } },
      });
      expect(await toca({ agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }] })).toMatchObject({
        descuentoQuitado: null, cuenta: { descuento: { montoCentavos: PUESTO, topado: false } },
      });
    });

    it('si no cabe porque quitaron platillos, se quita como siempre, aunque la carta también haya bajado', async () => {
      const [, tacos] = await conDescuento();
      await cuesta('Tacos', 16_201);
      const otra = await pedir('Agua');
      expect(await toca({ quitar: [tacos] })).toMatchObject({
        descuentoQuitado: 'ya_no_cabe_en_el_tope', descuentoTopadoCentavos: null, cuenta: { descuento: null },
      });
      expect(otra.descuento).toMatchObject({ montoCentavos: PUESTO });
    });

    it('en el mismo viaje: baja la carta y quitan otro platillo', async () => {
      await pedir('Sopa');
      const { renglones } = await pedir('Tacos');
      await s.como('Cajero').hace(descontar, { cuentaId, descuento: { tipo: 'monto', valor: PUESTO, motivo: 'Vecino' } });
      await cuesta('Tacos', 16_201);
      expect(await toca({ quitar: [renglones[0]?.id] })).toMatchObject({ descuentoQuitado: 'ya_no_cabe_en_el_tope' });
    });

    it('nunca se lleva la venta entera', async () => {
      await pedir('Sopa');
      await s.como('Gerente').hace(descontar, { cuentaId, descuento: { tipo: 'monto', valor: 9_000, motivo: 'Vecino' } });
      await cuesta('Sopa', 8_000);
      expect(await manda()).toMatchObject({
        descuentoQuitado: 'lleva_la_venta_entera', descuentoTopadoCentavos: null, cuenta: { totalCentavos: 8_000, descuento: null },
      });
    });
  });

  it('lo que cuesta hacerlo también es el del momento en que se manda', async () => {
    const fideo = await insumo(s, 'Fideo', { hay: '1000', costoCentavos: 10_000 });
    await receta(s, 'Sopa', [[fideo, '100']]);
    await pedir('Sopa');
    expect(await costos()).toEqual([1_000n]);
    await s.como('Gerente').hace(ponerCosto, { insumoId: fideo, centavos: 2_000, por: '100' });
    await enviar();
    expect(await costos()).toEqual([2_000n]);
  });

  it('si después le ponen medidas, lo pedido se queda como se pidió, y lo nuevo ya lleva la suya', async () => {
    await pedir('Sopa');
    const gerente = s.como('Gerente');
    const { version } = await gerente.hace(verFichaDePlatillo, { id: s.platillo('Sopa') });
    const medidas = [
      { id: randomUUID(), nombre: 'Taza', precioCentavos: 6_000, recetaPb: 5_000 },
      { id: randomUUID(), nombre: 'Plato', precioCentavos: 11_000, recetaPb: 10_000 },
    ];
    await gerente.hace(guardarPlatillo, { id: s.platillo('Sopa'), version, cambio: { medidas } });
    expect(await pedir('Sopa')).toMatchObject({
      renglones: [
        { precioCentavos: SOPA, medida: null },
        { precioCentavos: 6_000, medida: { nombre: 'Taza' } },
      ],
    });
  });

  it('lo que ya se quitó de la carta vale lo que valía', async () => {
    await pedir('Sopa');
    await cuesta('Sopa', 10_000);
    await s.como('Gerente').hace(archivarPlatillo, { id: s.platillo('Sopa') });
    expect(precios(await pedir('Tacos'))).toEqual([SOPA, TACOS]);
  });
});

describe('cuando ya se cobró algo', () => {
  it('lo pedido se queda como estaba, aunque no se haya mandado', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id } = await cajero.hace(abrirParaLlevar, {});
    await pedir('Sopa', {}, id);
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 5_000 }];
    await cajero.hace(cobrar, { cuentaId: id, totalCentavos: SOPA, pagos, abono: true });
    await cuesta('Sopa', 20_000);
    expect(precios(await pedir('Tacos', {}, id))).toEqual([SOPA, TACOS]);
    expect(precios(await enviar(id))).toEqual([SOPA, TACOS]);
  });

  it('para llevar se cobra lo que decía la cuenta', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id } = await cajero.hace(abrirParaLlevar, {});
    await pedir('Sopa', {}, id);
    await cuesta('Sopa', 20_000);
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: SOPA }];
    expect(await cajero.intenta(cobrar, { cuentaId: id, totalCentavos: SOPA, pagos })).toMatchObject({ ok: true });
  });
});

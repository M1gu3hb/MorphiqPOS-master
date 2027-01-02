import type { PremioEnLaCuenta } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { ponerCliente } from '../clientes/en-la-cuenta.ts';
import { anadirCliente } from '../clientes/cambiar.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { verInventario } from '../inventario/ver.ts';
import { insumo, llamado, receta } from '../pruebas/almacen.ts';
import { atender } from '../pruebas/atender.ts';
import { encender, leer, loQueEnsena, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { canjear } from './canjear.ts';
import { ponerDelEquipo } from './de-quien-es.ts';
import { deshacerDeTarjeta } from './deshacer.ts';
import { usarPremioEnCuenta } from './premio-en-cuenta.ts';
import { sumarAMano } from './sumar.ts';
import { verRegistro, verTarjeta } from './ver.ts';

const [SOPA, AGUA] = [9_633, 5_899];
const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
  await encender(s);
  await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
});
afterAll(cerrarDb);

const suTarjeta = (tarjeta = ana.id) => s.como('Mesera').hace(verTarjeta, { tarjeta });
/** Un café ganado: cuatro visitas. */
async function conPremio(): Promise<string> {
  for (const cuanto of [3, 1]) await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto, motivo: 'De papel' });
  return (await suTarjeta()).avance.ganados[0]?.id ?? '';
}
const lee = async (lado = 0) =>
  (await s.como('Mesera').hace(leer, { texto: loQueEnsena(s, ana, new Date(), lado) })).lectura;
const usa = (cuentaId: string, lineaId: string, premio: string, mas: { lectura?: string; autoriza?: 'Gerente' } = {}) =>
  s.como('Mesera', mas.autoriza === undefined ? {} : { autoriza: mas.autoriza }).intenta(usarPremioEnCuenta, {
    cuentaId, lineaId, tarjeta: ana.id, premio, vio: { saldo: 0, en: 0 }, ...(mas.lectura !== undefined && { lectura: mas.lectura }),
  });
const datos = (hecho: Awaited<ReturnType<typeof usa>>): PremioEnLaCuenta => {
  if (!hecho.ok) throw new Error(JSON.stringify(hecho.error));
  return hecho.datos;
};
const pide = async (mesa: number, pedido: Parameters<typeof atender>[2]) => {
  const { id } = await atender(s, mesa, pedido);
  return { cuentaId: id, renglones: (await s.como('Mesera').hace(verCuenta, { cuentaId: id })).renglones };
};
const paga = (cuentaId: string, totalCentavos: number) =>
  s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
    cuentaId, totalCentavos, pagos: totalCentavos === 0 ? [] : [{ metodo: 'efectivo', montoCentavos: totalCentavos }],
  });

describe('usar un premio en la cuenta', () => {
  it('no se cobra una pieza, la demás sí; en la cuenta queda como cortesía y la tarjeta se queda sin él', async () => {
    const cafe = await conPremio();
    const { cuentaId, renglones } = await pide(1, [['Sopa', 1], ['Agua', 3]]);
    const agua = renglones.find(({ nombre }) => nombre === 'Agua');
    const hecho = datos(await usa(cuentaId, agua?.id ?? '', cafe, { lectura: await lee() }));
    expect(hecho).toMatchObject({ tarjeta: { cuanto: 0, saldo: 4 }, cuenta: { totalCentavos: SOPA + 2 * AGUA } });
    const suyos = hecho.cuenta.renglones.filter(({ nombre }) => nombre === 'Agua');
    expect(suyos.find(({ id }) => id === hecho.renglonId)).toMatchObject({
      cantidad: 1, valorCentavos: AGUA, importeCentavos: 0, cortesia: { motivo: 'Premio: Café de olla' },
    });
    expect(suyos.find(({ id }) => id !== hecho.renglonId)).toMatchObject({ cantidad: 2, importeCentavos: 2 * AGUA, cortesia: null });
    expect((await suTarjeta()).avance).toMatchObject({ saldo: 4, ganados: [] });
    // Una vez: ni en otra cuenta ni por fuera.
    expect(await usa(cuentaId, renglones[0]?.id ?? '', cafe, { lectura: await lee(1) })).toMatchObject(noPorque('ya-canjeado'));
    expect(await s.como('Gerente', { aparato: 'caja' }).intenta(canjear, { tarjeta: ana.id, premio: cafe, vio: { saldo: 0, en: 0 } }))
      .toMatchObject(noPorque('ya-canjeado'));
    expect((await paga(cuentaId, SOPA + 2 * AGUA)).terminada).toBe(true);
  });

  it('el permiso es el del premio: con el código del cliente lo hace el piso; sin él, gerencia', async () => {
    const cafe = await conPremio();
    const { cuentaId, renglones } = await pide(1, [['Agua', 1]]);
    const linea = renglones[0]?.id ?? '';
    expect(await usa(cuentaId, linea, cafe)).toMatchObject(PIN);
    expect((await s.como('Mesera').hace(verCuenta, { cuentaId })).totalCentavos).toBe(AGUA);
    expect(await usa(cuentaId, linea, cafe, { autoriza: 'Gerente' })).toMatchObject({ ok: true });
  });

  it('con la tarjeta de alguien del equipo nunca lo responde su dueño', async () => {
    const cafe = await conPremio();
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Mesera') });
    const { cuentaId, renglones } = await pide(1, [['Agua', 1]]);
    expect(await usa(cuentaId, renglones[0]?.id ?? '', cafe, { autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
  });

  it('ni a lo que ya es cortesía, ni a una cuenta que ya se cobró', async () => {
    const cafe = await conPremio();
    const { cuentaId, renglones } = await pide(1, [['Sopa', 1], ['Agua', 1]]);
    const [sopa = '', agua = ''] = renglones.map(({ id }) => id);
    await s.como('Gerente').hace(ponerCortesia, { cuentaId, lineaId: agua, cortesia: { motivo: 'Tardó mucho' } });
    expect(await usa(cuentaId, agua, cafe, { autoriza: 'Gerente' })).toMatchObject({ ok: false });
    await paga(cuentaId, SOPA);
    expect(await usa(cuentaId, sopa, cafe, { autoriza: 'Gerente' })).toMatchObject({ ok: false });
    expect((await suTarjeta()).avance.ganados).toHaveLength(1);
  });

  it('con puntos baja lo que cuesta, y si algo cambió se detiene', async () => {
    const premios = [{ id: 'agua', nombre: 'Agua', en: 60, costo: 0 }];
    await encender(s, { como: 'puntos', puntos: { porCada: 10_000, da: 10, premios } });
    await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 100, motivo: 'De papel' });
    const { cuentaId, renglones } = await pide(1, [['Agua', 1]]);
    const entrada = { cuentaId, lineaId: renglones[0]?.id ?? '', tarjeta: ana.id, premio: 'agua' };
    const gerente = s.como('Gerente');
    expect(await gerente.intenta(usarPremioEnCuenta, { ...entrada, vio: { saldo: 90, en: 60 } })).toMatchObject(noPorque('cambio', 100));
    expect(await gerente.hace(usarPremioEnCuenta, { ...entrada, vio: { saldo: 100, en: 60 } })).toMatchObject({
      tarjeta: { cuanto: -60, saldo: 40 }, cuenta: { totalCentavos: 0 },
    });
  });
});

describe('cuando el premio no se usa al final', () => {
  let cafe: string;
  let cuentaId: string;
  let hecho: PremioEnLaCuenta;
  beforeEach(async () => {
    cafe = await conPremio();
    const pedida = await pide(1, [['Sopa', 1], ['Agua', 1]]);
    cuentaId = pedida.cuentaId;
    hecho = datos(await usa(cuentaId, pedida.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '', cafe, { lectura: await lee() }));
  });
  const quitar = () => s.como('Mesera').hace(ponerCortesia, { cuentaId, lineaId: hecho.renglonId, cortesia: null });

  it('al quitarle la cortesía se cobra y el premio vuelve a la tarjeta; se puede usar otra vez', async () => {
    expect((await quitar()).cuenta.totalCentavos).toBe(SOPA + AGUA);
    expect((await suTarjeta()).avance.ganados).toMatchObject([{ id: cafe }]);
    expect(await usa(cuentaId, hecho.renglonId, cafe, { lectura: await lee(1) })).toMatchObject({ ok: true });
  });

  it('desde la tarjeta no se deshace: se quedaría gratis y con el premio', async () => {
    expect(await s.como('Gerente').intenta(deshacerDeTarjeta, { movimiento: hecho.tarjeta.movimiento }))
      .toMatchObject(noPorque('en-una-cuenta'));
    expect((await suTarjeta()).avance.ganados).toEqual([]);
  });

  it('al cancelar el cobro vuelven los dos: lo que sumó se quita y el premio regresa', async () => {
    const lola = (await s.como('Gerente').hace(anadirCliente, { nombre: 'Lola', telefono: '5527184411' })).cliente;
    await s.como('Cajero', { aparato: 'caja' }).hace(ponerCliente, { cuentaId, clienteId: lola });
    const { tarjeta } = await paga(cuentaId, SOPA);
    if (tarjeta === undefined || 'no' in tarjeta) throw new Error('no sumó');
    expect((await suTarjeta(tarjeta.tarjeta)).avance.saldo).toBe(1);
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect((await suTarjeta(tarjeta.tarjeta)).avance.saldo).toBe(0);
    expect((await suTarjeta()).avance).toMatchObject({ saldo: 4, ganados: [{ id: cafe }] });
    // El registro dice cuál volvió; al cliente, que no lo usó, no le sale nada de eso.
    const { renglones } = await s.como('Gerente').hace(verRegistro, { desde: null });
    expect(renglones.filter(({ que }) => que === 'regresa').map(({ premio, cuanto }) => [premio, cuanto])).toEqual(
      expect.arrayContaining([['Café de olla', 0], [null, -1]]),
    );
    expect((await suTarjeta()).historia.map(({ que }) => que)).not.toContain('canjeo');
    const quedan = await obtenerDb().selectFrom('fidelidad_usados').select('cosa_id')
      .where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(quedan).toEqual([]);
  });
});

describe('al devolver toda la venta desde Ventas', () => {
  const COMO = [['sin decirlo, como la app de antes', undefined, '23'], ['con «Sí»', true, '24'], ['con «No»', false, '23']] as const;
  it.each(COMO)('el platillo del premio va al almacén según se conteste, y con el premio y lo que sumó pasa lo mismo: %s', async (_, si, quedan) => {
    const botella = await insumo(s, 'Agua de medio litro', { unidad: 'pieza', hay: '24', costoCentavos: 12_000 });
    await receta(s, 'Agua', [[botella, '1']]);
    const aguas = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Agua de medio litro').existencia;
    const cafe = await conPremio();
    const { cuentaId, renglones } = await pide(1, [['Sopa', 1], ['Agua', 1]]);
    const { renglonId } = datos(await usa(cuentaId, renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '', cafe, { lectura: await lee() }));
    const lola = (await s.como('Gerente').hace(anadirCliente, { nombre: 'Lola', telefono: '5527184411' })).cliente;
    await s.como('Cajero', { aparato: 'caja' }).hace(ponerCliente, { cuentaId, clienteId: lola });
    const { tarjeta } = await paga(cuentaId, SOPA);
    if (tarjeta === undefined || 'no' in tarjeta) throw new Error('no sumó');
    const laDeLola = async () => (await suTarjeta(tarjeta.tarjeta)).avance.saldo;
    expect([await laDeLola(), await aguas()]).toEqual([1, '23']);

    const { version } = await s.como('Gerente').hace(verVenta, { cuentaId });
    const gerencia = s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' });
    const { operacionId, salio } = await gerencia.hace(devolverVenta, {
      cuentaId, version, todo: true, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
      ...(si !== undefined && { seVenden: [{ renglonId, si }] }),
    });
    expect(salio).toMatchObject([{ centavos: SOPA }]);
    expect([await laDeLola(), await aguas()]).toEqual([0, quedan]);
    // El premio ya se había usado: devolver el dinero de lo demás no lo regresa a su tarjeta.
    expect((await suTarjeta()).avance).toMatchObject({ saldo: 4, ganados: [] });

    await gerencia.hace(deshacerOperacion, { operacionId });
    expect([await laDeLola(), await aguas()]).toEqual([1, '23']);
    expect((await suTarjeta()).avance).toMatchObject({ saldo: 4, ganados: [] });
  });

  it('si después gerencia regresa el premio a su tarjeta, el almacén no se mueve otra vez; y ya no se deshace', async () => {
    const botella = await insumo(s, 'Agua de medio litro', { unidad: 'pieza', hay: '24', costoCentavos: 12_000 });
    await receta(s, 'Agua', [[botella, '1']]);
    const aguas = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Agua de medio litro').existencia;
    const cafe = await conPremio();
    const { cuentaId, renglones } = await pide(1, [['Sopa', 1], ['Agua', 1]]);
    const usado = datos(await usa(cuentaId, renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '', cafe, { lectura: await lee() }));
    await paga(cuentaId, SOPA);
    const { version } = await s.como('Gerente').hace(verVenta, { cuentaId });
    const gerencia = s.como('Gerente', { aparato: 'caja' });
    const { operacionId } = await gerencia.hace(devolverVenta, {
      cuentaId, version, todo: true, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
      seVenden: [{ renglonId: usado.renglonId, si: true }],
    });
    expect(await aguas()).toBe('24');

    await gerencia.hace(deshacerDeTarjeta, { movimiento: usado.tarjeta.movimiento });
    expect((await suTarjeta()).avance.ganados).toMatchObject([{ id: cafe }]);
    expect(await aguas()).toBe('24');
    expect(await gerencia.intenta(deshacerOperacion, { operacionId })).toMatchObject({
      ok: false, error: { mensaje: 'Su premio ya volvió a la tarjeta. Cóbrala otra vez.' },
    });
    expect([await aguas(), (await suTarjeta()).avance.ganados.length]).toEqual(['24', 1]);
  });
});

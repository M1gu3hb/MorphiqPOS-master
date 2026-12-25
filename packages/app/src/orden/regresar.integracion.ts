import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { atender, laCocina, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { pedirCuenta } from '../venta/pedir-cuenta.ts';
import { regresarDescuento } from '../venta/regresar-descuento.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cancelarRenglon } from './cancelar.ts';
import { guardarRenglones } from './guardar.ts';
import { regresarRenglon } from './regresar.ts';

/** «Deshacer»: lo que se acaba de cancelar regresa como estaba, con el descuento que se fue por su culpa. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const TACOS = 17_201;
const SOPA = 9_633;
const CINCUENTA = { tipo: 'monto' as const, valor: 5_000, motivo: 'Cliente frecuente' };

const mesera = (senas: OtrasSenas = {}) => s.como('Mesera', senas);
const cancelar = (cuentaId: string, lineaId: string, piezas?: number) =>
  mesera({ autoriza: 'Gerente' }).hace(cancelarRenglon, {
    cuentaId,
    lineaId,
    motivo: 'Me equivoqué',
    ...(piezas === undefined ? {} : { piezas }),
  });
const regresar = (cuentaId: string, lineaId: string, senas: OtrasSenas = {}) =>
  mesera(senas).intenta(regresarRenglon, { cuentaId, lineaId });
const ver = (cuentaId: string) => mesera().hace(verCuenta, { cuentaId });
const linea = (cuenta: { renglones: readonly { id: string; nombre: string }[] }, nombre: string) =>
  cuenta.renglones.find((uno) => uno.nombre === nombre)?.id ?? '';
const enMinutos = (minutos: number) => new Date(Date.now() + minutos * 60_000);
const enCocina = async () =>
  (await laCocina(s.como('Cocinero'))).comandas
    .flatMap((comanda) => comanda.platillos)
    .map((p) => [p.nombre, p.cantidad, p.estado])
    .sort();
const descuentoDe = (cuentaId: string) =>
  obtenerDb()
    .selectFrom('ordenes')
    .select([
      'descuento_tipo',
      'descuento_valor',
      'descuento_motivo',
      'descuento_pide_id',
      'descuento_autoriza_id',
      'descuento_tope_bp',
      'descuento_tope_centavos',
    ])
    .where('id', '=', cuentaId)
    .executeTakeFirstOrThrow();

describe('regresar un platillo cancelado', () => {
  it('vuelve a la cuenta y a la cocina, sin otro PIN', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    const [antes, cocina] = [await ver(cuenta.id), await enCocina()];
    const hecho = await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    expect(hecho).toMatchObject({ canceladoId: linea(cuenta, 'Tacos'), cuenta: { totalCentavos: SOPA } });

    const regreso = await regresar(cuenta.id, linea(cuenta, 'Tacos'));
    expect(regreso).toMatchObject({ ok: true, datos: { cuenta: { totalCentavos: TACOS + SOPA } } });
    const { renglones, totalCentavos } = await ver(cuenta.id);
    expect({ renglones, totalCentavos }).toEqual({
      renglones: antes.renglones,
      totalCentavos: antes.totalCentavos,
    });
    expect(await enCocina()).toEqual(cocina);
  });

  it('en el fuego sigue en el fuego, y lo listo sigue listo', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    const cocinero = s.como('Cocinero');
    const platillos = (await laCocina(cocinero)).comandas.flatMap((una) => una.platillos);
    const mover = (nombre: string, hacia: 'en_preparacion' | 'listo') =>
      cocinero.hace(moverPlatillos, {
        platillos: [
          { cuentaId: cuenta.id, ids: platillos.filter((p) => p.nombre === nombre).map((p) => p.id) },
        ],
        hacia,
      });
    await mover('Tacos', 'en_preparacion');
    await mover('Sopa', 'listo');
    const antes = (await ver(cuenta.id)).renglones.map((r) => r.estado);
    expect(antes).toEqual(['en_preparacion', 'listo']);
    for (const nombre of ['Tacos', 'Sopa']) await cancelar(cuenta.id, linea(cuenta, nombre));
    for (const nombre of ['Tacos', 'Sopa']) {
      expect(await regresar(cuenta.id, linea(cuenta, nombre))).toMatchObject({ ok: true });
    }
    expect((await ver(cuenta.id)).renglones.map((r) => r.estado)).toEqual(antes);
  });

  it('unas piezas de varias: regresan ésas, y lo demás no se movió', async () => {
    const cuenta = await atender(s, 1, [['Tacos', 3]]);
    const { canceladoId } = await cancelar(cuenta.id, linea(cuenta, 'Tacos'), 1);
    expect(canceladoId).not.toBe(linea(cuenta, 'Tacos'));
    await regresar(cuenta.id, canceladoId ?? '');
    const { renglones, totalCentavos } = await ver(cuenta.id);
    expect(renglones.map((r) => [r.cantidad, r.importeCentavos, r.cancelado]).sort()).toEqual([
      [1, TACOS, null],
      [2, 2 * TACOS, null],
    ]);
    expect(totalCentavos).toBe(3 * TACOS);
    expect(await enCocina()).toEqual([
      ['Tacos', 1, 'pendiente'],
      ['Tacos', 2, 'pendiente'],
    ]);
  });

  it('dos toques, o dos aparatos a la vez, lo regresan una vez', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    const lineaId = linea(cuenta, 'Tacos');
    await cancelar(cuenta.id, lineaId);
    const intentos = await Promise.all([regresar(cuenta.id, lineaId), regresar(cuenta.id, lineaId)]);
    for (const uno of intentos) {
      expect(uno).toMatchObject({ ok: true, datos: { cuenta: { totalCentavos: TACOS + SOPA } } });
    }
    const rastros = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('entidad_id', '=', cuenta.id)
      .where('accion', '=', 'orden.regresar')
      .execute();
    expect(rastros.map(({ payload }) => (payload as { regresado?: unknown }).regresado)).toEqual(
      expect.arrayContaining([null, expect.objectContaining({ renglon_id: lineaId, producto: 'Tacos' })]),
    );
  });

  it('pasados diez minutos ya no: la cocina ya siguió', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    const lineaId = linea(cuenta, 'Tacos');
    await cancelar(cuenta.id, lineaId);
    expect(await regresar(cuenta.id, lineaId, { ahora: enMinutos(11) })).toMatchObject(
      regla('ORDEN_NO_EDITABLE'),
    );
    expect(await regresar(cuenta.id, lineaId, { ahora: enMinutos(9) })).toMatchObject({ ok: true });
  });

  it('con la cuenta pedida sí; ya cobrada, no', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    await mesera().hace(pedirCuenta, { cuentaId: cuenta.id });
    await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    expect(await regresar(cuenta.id, linea(cuenta, 'Tacos'))).toMatchObject({
      ok: true,
      datos: { cuenta: { totalCentavos: TACOS + SOPA } },
    });
    await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    await cajero.hace(cobrar, {
      cuentaId: cuenta.id,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: SOPA, propinaCentavos: 0 }],
    });
    expect(await regresar(cuenta.id, linea(cuenta, 'Tacos'))).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    expect((await ver(cuenta.id)).totalCentavos).toBe(SOPA);
  });

  it('el de otra cuenta no, y la cocina no lo hace', async () => {
    const [una, otra] = [await atender(s, 1, [['Tacos'], ['Sopa']]), await atender(s, 2, [['Sopa']])];
    const lineaId = linea(una, 'Tacos');
    await cancelar(una.id, lineaId);
    expect(await regresar(otra.id, lineaId)).toMatchObject(regla('LINEA_NO_ENCONTRADA'));
    expect(
      await s.como('Cocinero').intenta(regresarRenglon, { cuentaId: una.id, lineaId }),
    ).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
  });
});

describe('el descuento que se fue con él', () => {
  /** $50 de dos platillos, que autorizó gerencia: con uno solo ya no caben. */
  const conDescuento = async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Sopa']]);
    await mesera().hace(guardarRenglones, {
      cuentaId: cuenta.id,
      agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
    });
    await alGerenteLeDejan(2_000);
    await mesera({ autoriza: 'Gerente' }).hace(descontar, { cuentaId: cuenta.id, descuento: CINCUENTA });
    return ver(cuenta.id);
  };
  const alGerenteLeDejan = async (tope_bp: number) => {
    await obtenerDb()
      .insertInto('topes_descuento')
      .values({ organizacion_id: s.negocio.organizacionId, rol: 'gerente', tope_bp, tope_centavos: 100_000_000n })
      .onConflict((ya) => ya.columns(['organizacion_id', 'rol']).doUpdateSet({ tope_bp }))
      .execute();
  };

  it('regresa igual: cuánto, por qué, quién lo pidió, quién lo autorizó y con qué tope', async () => {
    const cuenta = await conDescuento();
    const antes = await descuentoDe(cuenta.id);
    const sin = await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    expect(sin).toMatchObject({ descuentoQuitado: 'ya_no_cabe_en_el_tope', cuenta: { descuento: null } });
    // Lo que el negocio cambie entre tanto no cuenta: ya estaba autorizado.
    await alGerenteLeDejan(100);
    expect(await regresar(cuenta.id, linea(cuenta, 'Tacos'))).toMatchObject({
      ok: true,
      datos: { descuentoQuitado: null, cuenta: { totalCentavos: cuenta.totalCentavos } },
    });
    expect(await descuentoDe(cuenta.id)).toEqual(antes);
  });

  it('si ya le pusieron otro, o se quitó por otra cosa, sólo vuelve el platillo', async () => {
    const cuenta = await conDescuento();
    await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    const otro = { tipo: 'monto' as const, valor: 100, motivo: 'Tardó' };
    await s.como('Dueña').hace(descontar, { cuentaId: cuenta.id, descuento: otro });
    await regresar(cuenta.id, linea(cuenta, 'Tacos'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBe(100n);
    await s.como('Dueña').hace(descontar, { cuentaId: cuenta.id, descuento: null });
    await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    await regresar(cuenta.id, linea(cuenta, 'Tacos'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBeNull();
  });

  it('primero se canceló otra cosa: regresa con el platillo que se lo llevó, no con aquél', async () => {
    const cuenta = await conDescuento();
    await cancelar(cuenta.id, linea(cuenta, 'Agua'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBe(5_000n);
    await cancelar(cuenta.id, linea(cuenta, 'Tacos'));
    await regresar(cuenta.id, linea(cuenta, 'Agua'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBeNull();
    await regresar(cuenta.id, linea(cuenta, 'Tacos'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBe(5_000n);
  });

  it('lo que se quitó sin mandar, o la cortesía, se deshacen aparte; el descuento vuelve si cabe', async () => {
    const cuenta = await conDescuento();
    await mesera().hace(guardarRenglones, { cuentaId: cuenta.id, quitar: [linea(cuenta, 'Agua')] });
    const tacos = linea(cuenta, 'Tacos');
    const regalar = (cortesia: { motivo: string } | null) =>
      mesera({ autoriza: 'Gerente' }).hace(ponerCortesia, { cuentaId: cuenta.id, lineaId: tacos, cortesia });
    expect((await regalar({ motivo: 'Se cayó' })).descuentoQuitado).toBe('ya_no_cabe_en_el_tope');
    const elDescuento = (senas: OtrasSenas = {}) =>
      mesera(senas).intenta(regresarDescuento, { cuentaId: cuenta.id });
    expect(await elDescuento()).toMatchObject(regla('DESCUENTO_INVALIDO'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBeNull();
    await regalar(null);
    expect(await elDescuento({ ahora: enMinutos(11) })).toMatchObject(regla('DESCUENTO_INVALIDO'));
    expect(await elDescuento()).toMatchObject({
      ok: true,
      datos: { cuenta: { totalCentavos: TACOS + SOPA - 5_000 } },
    });
    expect(await elDescuento()).toMatchObject(regla('DESCUENTO_INVALIDO'));
    expect((await descuentoDe(cuenta.id)).descuento_valor).toBe(5_000n);
  });
});

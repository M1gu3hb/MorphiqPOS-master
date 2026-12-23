import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta } from './ajustes-de-venta.ts';
import { ponerCortesia } from './cortesia.ts';
import { descontar } from './descuento.ts';
import { verCuenta } from './ver-cuenta.ts';

/** Un porcentaje se autoriza para una cuenta: si ella crece, el descuento no pasa del tope de quien lo puso. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await tope('mesero', 1_000, 5_000n);
});
afterAll(cerrarDb);

const TACOS = 17_201;
const mesera = (senas: OtrasSenas = {}) => s.como('Mesera', senas);
const DIEZ = { tipo: 'porcentaje' as const, valor: 1_000, motivo: 'Cliente frecuente' };

const tope = async (rol: string, tope_bp: number, tope_centavos: bigint) => {
  await obtenerDb()
    .insertInto('topes_descuento')
    .values({ organizacion_id: s.negocio.organizacionId, rol, tope_bp, tope_centavos })
    .onConflict((ya) => ya.columns(['organizacion_id', 'rol']).doUpdateSet({ tope_bp, tope_centavos }))
    .execute();
};
const agregarTacos = (cuentaId: string, cantidad: number, senas: OtrasSenas = {}) =>
  mesera(senas).hace(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo('Tacos'), cantidad }],
  });
const pedirAgua = (cuentaId: string) =>
  mesera().hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }] });
const alMeseroLeDejan = (puntosBase: number) =>
  s.como('Dueña').hace(fijarAjustesDeVenta, {
    descuentos: { topes: { mesero: { puntosBase, centavos: 5_000 } } },
  });
/** Como quedó el que se puso antes de que se anotara. */
const sinSuTope = (cuentaId: string) =>
  obtenerDb()
    .updateTable('ordenes')
    .set({ descuento_tope_bp: null, descuento_tope_centavos: null })
    .where('id', '=', cuentaId)
    .execute();
const topeAnotado = async (cuentaId: string) => {
  const fila = await obtenerDb()
    .selectFrom('ordenes')
    .select(['descuento_tope_bp', 'descuento_tope_centavos'])
    .where('id', '=', cuentaId)
    .executeTakeFirstOrThrow();
  return [fila.descuento_tope_bp, fila.descuento_tope_centavos];
};
const auditado = async (cuentaId: string) =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('entidad_id', '=', cuentaId)
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow()
  ).payload;

describe('un descuento en porcentaje cuando la cuenta crece', () => {
  it('se queda en el tope de quien lo puso, lo dice, y gerencia puede autorizar más', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    // Mientras cabe, crece con la cuenta.
    expect(await agregarTacos(cuentaId, 1)).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 3_440 } },
    });
    // El 10 % ya serían $172.01.
    expect(await agregarTacos(cuentaId, 8)).toMatchObject({
      descuentoQuitado: null,
      descuentoTopadoCentavos: 5_000,
      cuenta: {
        totalCentavos: 10 * TACOS - 5_000,
        descuento: { tipo: 'porcentaje', valor: 1_000, montoCentavos: 5_000, autorizo: 'Mesera' },
      },
    });
    expect(await auditado(cuentaId)).toMatchObject({ descuentoTopadoCentavos: '5000' });

    expect(
      await mesera({ autoriza: 'Gerente' }).hace(descontar, { cuentaId, descuento: DIEZ }),
    ).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 17_201, autorizo: 'Gerente' } },
    });
    // El que autorizó gerencia sí se recalcula.
    expect(await agregarTacos(cuentaId, 10)).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 34_402 } },
    });
  });

  it('lo dice una vez: sólo cuando el tope lo recorta de nuevo; al ver la cuenta se sabe siempre', async () => {
    const topado = async () => (await mesera().hace(verCuenta, { cuentaId })).descuento?.topado;
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos'], ['Tacos', 9], ['Sopa']]);
    const lineaDe = (i: number) => ({ cuentaId, lineaId: renglones[i]?.id ?? '' });
    const conPin = mesera({ autoriza: 'Gerente' });
    const cancelar = (i: number, piezas: number) =>
      conPin.hace(cancelarRenglon, { ...lineaDe(i), piezas, motivo: 'Se arrepintió' });
    // Cabe justo antes del tope y se pasa con lo siguiente.
    await cancelar(1, 8);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    expect(await topado()).toBe(false);
    expect(await agregarTacos(cuentaId, 8)).toMatchObject({ descuentoTopadoCentavos: 5_000 });
    expect(await topado()).toBe(true);

    // Otros cambios, todavía en el tope: ya se dijo.
    expect(await agregarTacos(cuentaId, 1)).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 5_000, topado: true } },
    });
    const cortesia = { motivo: 'Tardó mucho' };
    expect(await conPin.hace(ponerCortesia, { ...lineaDe(2), cortesia })).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 5_000, topado: true } },
    });
    expect(await cancelar(0, 1)).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 5_000, topado: true } },
    });

    // Baja, vuelve a caber, y al crecer otra vez se vuelve a decir.
    const { cuenta } = await mesera().hace(guardarRenglones, {
      cuentaId,
      quitar: (await mesera().hace(verCuenta, { cuentaId })).renglones
        .filter((uno) => !uno.enviado)
        .map((uno) => uno.id),
    });
    expect(cuenta.descuento).toMatchObject({ montoCentavos: 1_720, topado: false });
    expect(await agregarTacos(cuentaId, 9)).toMatchObject({ descuentoTopadoCentavos: 5_000 });
  });

  it('una ya recortada se queda en el tope con que se dio, lo bajen o lo suban', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await agregarTacos(cuentaId, 9);
    for (const [tope_bp, tope_centavos] of [[1_000, 3_000n], [1_000, 9_000n], [100, 90_000n], [0, 0n]] as const) {
      await tope('mesero', tope_bp, tope_centavos);
      expect(await agregarTacos(cuentaId, 1)).toMatchObject({
        descuentoTopadoCentavos: null,
        descuentoQuitado: null,
        cuenta: { descuento: { montoCentavos: 5_000 } },
      });
    }
    // El que se da de nuevo ya va con el de hoy.
    expect(await mesera().intenta(descontar, { cuentaId, descuento: DIEZ })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
  });

  it('el de monto y el que se da completo nunca salen como topados', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos', 2]]);
    for (const descuento of [DIEZ, { ...DIEZ, tipo: 'monto' as const, valor: 100 }]) {
      expect(await mesera().hace(descontar, { cuentaId, descuento })).toMatchObject({
        cuenta: { descuento: { topado: false } },
      });
    }
  });

  it('si la cuenta baja, baja con ella', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    const { cuenta } = await agregarTacos(cuentaId, 9);
    const nuevo = cuenta.renglones.at(-1)?.id ?? '';
    expect(
      await mesera({ autoriza: 'Gerente' }).hace(cancelarRenglon, {
        cuentaId,
        lineaId: nuevo,
        piezas: 8,
        motivo: 'Se arrepintió',
      }),
    ).toMatchObject({
      descuentoTopadoCentavos: null,
      cuenta: { descuento: { montoCentavos: 3_440 } },
    });
  });

  it('el tope que el negocio le puso a gerencia también cuenta', async () => {
    await tope('gerente', 3_000, 10_000n);
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    const treinta = { ...DIEZ, valor: 3_000 };
    await mesera({ autoriza: 'Gerente' }).hace(descontar, { cuentaId, descuento: treinta });
    expect(await agregarTacos(cuentaId, 9)).toMatchObject({
      descuentoTopadoCentavos: 10_000,
      cuenta: { descuento: { montoCentavos: 10_000, autorizo: 'Gerente' } },
    });
  });

  it('el negocio baja el tope a 5 %: la cuenta abierta sigue con su 10 %', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos', 2]]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await alMeseroLeDejan(500);
    expect(await pedirAgua(cuentaId)).toMatchObject({
      descuentoQuitado: null,
      descuentoTopadoCentavos: null,
      cuenta: { totalCentavos: 36_271, descuento: { montoCentavos: 4_030 } },
    });
  });

  it('el que ya estaba puesto y no traía su tope se queda con el que valía', async () => {
    const puesto = async (mesa: number, descuento: object, senas: OtrasSenas = {}) => {
      const { id: cuentaId } = await atender(s, mesa, [['Tacos', 2]]);
      await mesera(senas).hace(descontar, { cuentaId, descuento: { ...DIEZ, ...descuento } });
      await sinSuTope(cuentaId);
      return cuentaId;
    };
    const suyo = await puesto(1, {});
    const deGerencia = await puesto(2, { valor: 3_000 }, { autoriza: 'Gerente' });
    const enMonto = await puesto(3, { tipo: 'monto', valor: 3_000 });
    const { id: sinDescuento } = await atender(s, 4, [['Tacos']]);
    await alMeseroLeDejan(500);
    expect(await topeAnotado(suyo)).toEqual([1_000, 5_000n]);
    expect(await topeAnotado(deGerencia)).toEqual([10_000, null]);
    expect(await topeAnotado(enMonto)).toEqual([1_000, 5_000n]);
    expect(await topeAnotado(sinDescuento)).toEqual([null, null]);
    // Otro cambio después no vuelve a anotarle nada.
    await alMeseroLeDejan(0);
    expect(await topeAnotado(suyo)).toEqual([1_000, 5_000n]);
    expect((await pedirAgua(suyo)).cuenta.totalCentavos).toBe(36_271);
    expect((await pedirAgua(deGerencia)).cuenta.descuento).toMatchObject({ montoCentavos: 12_090 });
    expect((await pedirAgua(enMonto)).cuenta.descuento).toMatchObject({ montoCentavos: 3_000 });
  });

  it('lo cobrado y lo de otro negocio no se tocan', async () => {
    const con = async () => {
      const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
      await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
      await sinSuTope(cuentaId);
      return cuentaId;
    };
    const cobrada = await con();
    await obtenerDb()
      .updateTable('ordenes')
      .set({ estado: 'pagada', folio: 1n, cerrada_en: new Date() })
      .where('id', '=', cobrada)
      .execute();
    const deEste = s;
    s = await servicioDePrueba();
    const ajena = await con();
    s = deEste;
    await alMeseroLeDejan(500);
    for (const cuentaId of [cobrada, ajena]) expect(await topeAnotado(cuentaId)).toEqual([null, null]);
  });

  it('el de monto tampoco cambia, y nunca pasa de lo que se debe', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos', 2], ['Agua']]);
    await mesera().hace(descontar, { cuentaId, descuento: { ...DIEZ, tipo: 'monto', valor: 3_000 } });
    await alMeseroLeDejan(500);
    expect((await pedirAgua(cuentaId)).cuenta).toMatchObject({
      totalCentavos: 2 * TACOS + 2 * 5_899 - 3_000,
      descuento: { montoCentavos: 3_000 },
    });
    // Se cancelan los tacos: $30 ya serían más del 10 % de lo que queda.
    expect(
      await mesera({ autoriza: 'Gerente' }).hace(cancelarRenglon, {
        cuentaId,
        lineaId: renglones[0]?.id ?? '',
        piezas: 2,
        motivo: 'Se arrepintió',
      }),
    ).toMatchObject({
      descuentoQuitado: 'ya_no_cabe_en_el_tope',
      cuenta: { totalCentavos: 2 * 5_899, descuento: null },
    });
  });

  it('al quitarlo se va también su tope', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    expect(await topeAnotado(cuentaId)).toEqual([1_000, 5_000n]);
    // Más de lo que ella puede: el tope es el de quien puso su PIN.
    const treinta = { ...DIEZ, valor: 3_000 };
    await mesera({ autoriza: 'Gerente' }).hace(descontar, { cuentaId, descuento: treinta });
    expect(await topeAnotado(cuentaId)).toEqual([10_000, null]);
    await mesera().hace(descontar, { cuentaId, descuento: null });
    expect(await topeAnotado(cuentaId)).toEqual([null, null]);
  });

  it('si quien lo puso ya no trabaja aquí, se quita y se dice', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await obtenerDb()
      .updateTable('empleos')
      .set({ activo: false })
      .where('id', '=', s.empleo('Mesera'))
      .execute();
    expect(
      await s.como('Gerente').hace(guardarRenglones, {
        cuentaId,
        agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
      }),
    ).toMatchObject({
      descuentoQuitado: 'sin_quien_lo_respalde',
      descuentoTopadoCentavos: null,
      cuenta: { totalCentavos: 2 * TACOS, descuento: null },
    });
  });
});

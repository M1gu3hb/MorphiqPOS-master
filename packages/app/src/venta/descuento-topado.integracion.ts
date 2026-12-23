import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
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

  it('si a una ya recortada le bajan el tope, se vuelve a decir; si se lo suben, no', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await agregarTacos(cuentaId, 9);
    const con = async (tope_bp: number, tope_centavos: bigint) => {
      await tope('mesero', tope_bp, tope_centavos);
      const { cuenta, descuentoTopadoCentavos } = await agregarTacos(cuentaId, 1);
      return [cuenta.descuento?.montoCentavos, descuentoTopadoCentavos];
    };
    expect(await con(1_000, 3_000n)).toEqual([3_000, 3_000]);
    expect(await con(1_000, 3_000n)).toEqual([3_000, null]);
    expect(await con(1_000, 4_000n)).toEqual([4_000, null]);
    // Con un tope en porcentaje, lo recortado sigue creciendo con la cuenta: tampoco es noticia.
    expect(await con(100, 90_000n)).toEqual([2_408, 2_408]);
    expect(await con(100, 90_000n)).toEqual([2_580, null]);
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

  it('si el negocio le bajó el tope, no sigue creciendo con el de antes', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await tope('mesero', 500, 5_000n);
    expect(await agregarTacos(cuentaId, 1)).toMatchObject({
      descuentoTopadoCentavos: 1_720,
      cuenta: { descuento: { montoCentavos: 1_720 } },
    });
  });

  it('si ya no puede dar nada, se quita y se dice', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos']]);
    await mesera().hace(descontar, { cuentaId, descuento: DIEZ });
    await tope('mesero', 0, 0n);
    expect(await agregarTacos(cuentaId, 1)).toMatchObject({
      descuentoQuitado: 'ya_no_cabe_en_el_tope',
      descuentoTopadoCentavos: null,
      cuenta: { totalCentavos: 2 * TACOS, descuento: null },
    });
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

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cancelarRenglon } from '../orden/cancelar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { descontar } from '../venta/descuento.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { abrirMesa } from './abrir.ts';
import { unirMesas } from './unir.ts';

/** Al unir mesas manda la cuenta que tiene consumo, y ningún descuento se pierde sin decirlo. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const SOPA = 9_633;
const DIEZ = { tipo: 'porcentaje' as const, valor: 1_000, motivo: 'Cliente frecuente' };
const sentar = async (mesa: number) =>
  (await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 3 })).cuentaId;
const descontada = async (mesa: number) => {
  const { id } = await atender(s, mesa, [['Sopa']]);
  await s.como('Gerente').hace(descontar, { cuentaId: id, descuento: DIEZ });
  return id;
};
/** Pidió, le hicieron descuento y lo canceló todo: se quedó con el descuento y sin consumo. */
const vaciada = async (mesa: number) => {
  const { id, renglones } = await atender(s, mesa, [['Sopa']]);
  await s.como('Gerente').hace(descontar, { cuentaId: id, descuento: DIEZ });
  await s.como('Gerente').hace(cancelarRenglon, {
    cuentaId: id,
    lineaId: renglones[0]?.id ?? '',
    motivo: 'Se arrepintió',
  });
  return id;
};
const unir = (...mesas: number[]) =>
  s.como('Mesera').hace(unirMesas, { mesas: mesas.map((mesa) => s.mesa(mesa)), juntarCuentas: true });
const cuenta = (cuentaId: string) => s.como('Mesera').hace(verCuenta, { cuentaId });
const estadoDe = async (cuentaId: string) =>
  (
    await obtenerDb()
      .selectFrom('ordenes')
      .select('estado')
      .where('id', '=', cuentaId)
      .executeTakeFirstOrThrow()
  ).estado;

describe('una sin consumo con otra que tiene consumo y descuento', () => {
  it.each([
    ['tocando primero la vacía', [1, 2]],
    ['tocando primero la que consumió', [2, 1]],
  ])('%s: se queda la que consumió, con su descuento', async (_, orden) => {
    const vacia = await sentar(1);
    const conDescuento = await descontada(2);
    const unidas = await unir(...orden);
    const queda = await cuenta(unidas.cuentaId ?? '');
    expect([queda.totalCentavos, unidas.descuentoQuitado]).toEqual([SOPA - 963, null]);
    expect(unidas).toMatchObject({ mesaId: s.mesa(2), cuentaId: conDescuento });
    expect(queda).toMatchObject({
      mesas: [1, 2],
      personas: 5,
      descuento: { tipo: 'porcentaje', valor: 1_000, montoCentavos: 963, autorizo: 'Gerente' },
    });
    expect(await estadoDe(vacia)).toBe('absorbida');
  });

  it('en un grupo que ya existía: la mesa principal no cambia, pero la cuenta sí', async () => {
    const vacia = await sentar(1);
    await unir(1, 3);
    const conDescuento = await descontada(2);
    expect(await unir(2, 1)).toEqual({
      mesaId: s.mesa(1),
      cuentaId: conDescuento,
      descuentoQuitado: null,
    });
    expect(await cuenta(conDescuento)).toMatchObject({ totalCentavos: SOPA - 963, personas: 5 });
    const { mesas } = await s.como('Mesera').hace(verSalon, {});
    const deQuien = (numero: number) => mesas.find((mesa) => mesa.numero === numero);
    expect(deQuien(1)).toMatchObject({ cuentaId: conDescuento, consumoCentavos: SOPA - 963 });
    expect([deQuien(2)?.unidaA, deQuien(3)?.unidaA]).toEqual([s.mesa(1), s.mesa(1)]);
    const movimiento = await obtenerDb()
      .selectFrom('movimientos_cuenta')
      .select('lineas')
      .where('orden_origen_id', '=', conDescuento)
      .where('tipo', '=', 'union')
      .executeTakeFirstOrThrow();
    expect(movimiento.lineas).toMatchObject([
      { mesa: 1, orden_absorbida_id: vacia },
      { mesa: 2, orden_absorbida_id: null },
    ]);
  });
});

describe('cuando el descuento no puede seguir, se dice', () => {
  it('el de una cuenta que se quedó sin consumo no pasa a lo de la otra', async () => {
    await vaciada(1);
    const { id } = await atender(s, 2, [['Sopa']]);
    const { cuentaId, descuentoQuitado } = await unir(1, 2);
    const queda = await cuenta(cuentaId ?? '');
    expect(queda).toMatchObject({ totalCentavos: SOPA, descuento: null });
    expect(cuentaId).toBe(id);
    expect(descuentoQuitado).toContain('sin consumo');
  });

  it.each([
    ['la primera', 1],
    ['la segunda', 2],
  ])('con consumo en las dos, el de %s no vale para las dos', async (_, cual) => {
    const conDescuento = await descontada(cual);
    const { id: sinDescuento } = await atender(s, 3 - cual, [['Sopa']]);
    const { cuentaId, descuentoQuitado } = await unir(1, 2);
    expect(cuentaId).toBe(cual === 1 ? conDescuento : sinDescuento);
    expect(descuentoQuitado).toContain('vuelve a poner el descuento');
    expect(await cuenta(cuentaId ?? '')).toMatchObject({ totalCentavos: 2 * SOPA, descuento: null });
  });
});

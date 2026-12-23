import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { pasarMesa } from '../mesas/mover.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte, debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { agregarCaja, quitarCaja } from './cajas-del-negocio.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { contarCaja } from './contar.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { entregarPropinas } from './propinas.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

/** Al cerrar: primero la propina en efectivo del equipo, luego el fondo de mañana y lo demás al banco. */

const SOPA = 9_633;
let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const conPin = () => cajero({ autoriza: 'Dueña' });
const abrir = (fondoCentavos: number) => cajero().hace(abrirCaja, { fondoCentavos });
const cobrada = async (mesa: number, propinaCentavos: number, metodo: 'efectivo' | 'tarjeta' = 'efectivo') => {
  const { id } = await atender(s, mesa, [['Sopa']]);
  await cajero().hace(cobrar, {
    cuentaId: id,
    totalCentavos: SOPA,
    pagos: [{ metodo, montoCentavos: SOPA, propinaCentavos }],
  });
  return id;
};
const retirar = (montoCentavos: number) =>
  conPin().hace(moverCaja, { tipo: 'retiro', montoCentavos, motivo: 'A la caja fuerte' });
const cerrar = async (fondoDeMananaCentavos: number, contadoCentavos?: number) =>
  cajero().hace(cerrarCaja, {
    contadoCentavos: contadoCentavos ?? (await debeHaber(s)),
    fondoDeMananaCentavos,
    motivo: 'No se sabe',
  });
const dar = async (centavos: number) =>
  conPin().hace(entregarPropinas, {
    cajaId: (await cajaConCorte(s)).id,
    entregas: [{ a: s.empleo('Mesera'), centavos }],
  });

describe('lo del equipo al cerrar', () => {
  it('se aparta la de efectivo; la de tarjeta no, pero dice cuánta se debe', async () => {
    await abrir(200_000);
    await cobrada(1, 140_750);
    await cobrada(2, 3_000, 'tarjeta');
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorApartarCentavos: 140_750,
      propinaPorEntregarCentavos: 143_750,
      propinaPorEntregarDe: [
        { metodo: 'efectivo', centavos: 140_750 },
        { metodo: 'tarjeta', centavos: 3_000 },
      ],
    });
    const { caja } = await cerrar(200_000);
    expect(caja.cierre).toMatchObject({
      contadoCentavos: 200_000 + SOPA + 140_750,
      delEquipoCentavos: 140_750,
      fondoDeMananaCentavos: 200_000,
      retiradoCentavos: SOPA,
      faltaParaElFondoCentavos: 0,
      diferenciaCentavos: 0,
    });
  });

  it('la forma de pago que ya no debe nada no sale en la lista', async () => {
    await abrir(200_000);
    await cobrada(1, 3_000, 'tarjeta');
    // Como lo entrega el motor viejo: sin decir de qué cuenta.
    await obtenerDb()
      .insertInto('pasivos_terceros')
      .values({
        organizacion_id: s.negocio.organizacionId,
        sucursal_id: s.negocio.sucursalId,
        titular_tipo: 'empleo',
        titular_id: s.empleo('Mesera'),
        naturaleza: 'propina_por_entregar',
        monto_centavos: -3_000n,
        referencia_tipo: 'entrega_propina',
      })
      .execute();
    await cobrada(2, 1_000);
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorEntregarCentavos: 1_000,
      propinaPorEntregarDe: [{ metodo: 'efectivo', centavos: 1_000 }],
    });
  });

  it('si no alcanza, primero el equipo; dice cuánto le falta al fondo, y mañana abre con los dos', async () => {
    await abrir(200_000);
    await cobrada(1, 140_750);
    await retirar(200_000 + SOPA + 140_750 - 300_000);
    const { caja: cerrada } = await cerrar(200_000);
    expect(cerrada.cierre).toMatchObject({
      contadoCentavos: 300_000,
      delEquipoCentavos: 140_750,
      fondoDeMananaCentavos: 159_250,
      retiradoCentavos: 0,
      faltaParaElFondoCentavos: 40_750,
    });
    const { libres, ultimoCorte } = await cajero().hace(verCaja, {});
    const dejado = { dejadoCentavos: 159_250, delEquipoCentavos: 140_750 };
    expect(libres[0]).toMatchObject(dejado);
    expect(ultimoCorte).toMatchObject(dejado);

    // Mañana: el fondo se dice sin lo del equipo, que se suma solo y sale aparte.
    expect(await abrir(159_250)).toMatchObject({
      fondoCentavos: 159_250,
      delEquipoCentavos: 140_750,
      esperadoCentavos: 159_250,
      diferenciaCentavos: 0,
    });
    const abierta = await cajaConCorte(s);
    expect(abierta.corte).toMatchObject({
      esperadoCentavos: 300_000,
      cajon: [
        { concepto: 'fondo', montoCentavos: 159_250 },
        { concepto: 'propina_guardada', montoCentavos: 140_750 },
      ],
    });
    // Si no está, lo que falta es esa propina, no el fondo.
    const { pistas } = await cajero().hace(contarCaja, { cajaId: abierta.id, contadoCentavos: 159_250 });
    expect(pistas).toMatchObject([{ tipo: 'propina', centavos: 140_750 }]);
    // Se sigue debiendo, y al darla sale una sola vez.
    expect(abierta).toMatchObject({
      propinaPorApartarCentavos: 140_750,
      propinaPorEntregarCentavos: 140_750,
    });
    await dar(140_750);
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorApartarCentavos: 0,
      propinaPorEntregarCentavos: 0,
      propinaPorEntregarDe: [],
      corte: { esperadoCentavos: 159_250 },
    });
    expect((await cerrar(159_250)).caja.cierre).toMatchObject({ delEquipoCentavos: 0, retiradoCentavos: 0 });
  });

  it('si tampoco se entrega el segundo día, se vuelve a quedar, con la de ese día', async () => {
    await abrir(50_000);
    await cobrada(1, 1_000);
    await cerrar(50_000);
    await abrir(50_000);
    await cobrada(2, 500);
    await dar(300);
    expect((await cerrar(50_000)).caja.cierre).toMatchObject({
      delEquipoCentavos: 1_200,
      fondoDeMananaCentavos: 50_000,
      retiradoCentavos: SOPA,
    });
  });

  it('dar en efectivo la de tarjeta de una persona no deja sin la suya a otra', async () => {
    await abrir(10_000);
    await cobrada(1, 5_000, 'tarjeta');
    const { id: cuentaId } = await atender(s, 2, [['Sopa']]);
    await s.como('Gerente').hace(pasarMesa, { cuentaId, meseroId: s.empleo('Otro mesero') });
    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: SOPA, propinaCentavos: 3_000 }],
    });
    await dar(5_000);
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorApartarCentavos: 3_000,
      propinaPorEntregarCentavos: 3_000,
    });
    const { caja } = await cerrar(10_000);
    expect(caja.cierre).toMatchObject({
      delEquipoCentavos: 3_000,
      fondoDeMananaCentavos: 10_000,
      retiradoCentavos: SOPA - 5_000,
    });
  });

  it('si el cajón no alcanza para el equipo, dice cuánto falta; al otro día se aparta completa', async () => {
    await abrir(0);
    await cobrada(1, 3_000);
    await retirar(SOPA + 2_000);
    const cerrada = await cerrar(0);
    expect(cerrada).toMatchObject({ faltaAlEquipoCentavos: 2_000, caja: { cierre: { delEquipoCentavos: 1_000 } } });
    const anotado = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('entidad_id', '=', cerrada.caja.id)
      .where('accion', '=', cerrarCaja.nombre)
      .executeTakeFirst();
    expect(anotado?.payload).toMatchObject({ faltaAlEquipoCentavos: '2000' });
    await abrir(0);
    expect(await cajaConCorte(s)).toMatchObject({ propinaPorApartarCentavos: 3_000 });
    await cobrada(2, 0);
    expect(await cerrar(0)).toMatchObject({
      faltaAlEquipoCentavos: 0,
      caja: { cierre: { delEquipoCentavos: 3_000, retiradoCentavos: SOPA - 2_000 } },
    });
  });

  it('si se deshace una entrega, se vuelve a apartar', async () => {
    await abrir(50_000);
    await cobrada(1, 1_000);
    await dar(1_000);
    const { id: cajaId, movimientos } = await cajaConCorte(s);
    await conPin().hace(deshacerMovimiento, { cajaId, movimientoId: movimientos[0]?.id ?? '' });
    expect(await cajaConCorte(s)).toMatchObject({ propinaPorApartarCentavos: 1_000 });
  });

  it('la que se entregó, se devolvió o se dio en otra caja ya no se aparta', async () => {
    await abrir(50_000);
    const cancelada = await cobrada(1, 1_000);
    await cobrada(2, 700);
    expect(await cajaConCorte(s)).toMatchObject({ propinaPorApartarCentavos: 1_700 });
    await conPin().hace(cancelarCobro, { cuentaId: cancelada, motivo: 'Se cobró mal' });
    expect(await cajaConCorte(s)).toMatchObject({ propinaPorApartarCentavos: 700 });
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    const otra = s.como('Dueña', { aparato: 'barra' });
    const { cajaId } = await otra.hace(abrirCaja, { fondoCentavos: 5_000 });
    await otra.hace(entregarPropinas, { cajaId, entregas: [{ a: s.empleo('Mesera'), centavos: 600 }] });
    // Salió del otro cajón, pero nunca se aparta más de lo que se debe.
    expect(await cajaConCorte(s)).toMatchObject({ propinaPorApartarCentavos: 100 });
    // En el otro no entró ninguna: no tiene de qué apartar.
    expect(await cajaConCorte(s, cajaId)).toMatchObject({ propinaPorApartarCentavos: 0 });
  });

  it('al reabrir, lo del equipo se reparte otra vez con lo que se cuente', async () => {
    await abrir(50_000);
    await cobrada(1, 1_000);
    const { caja } = await cerrar(50_000, 50_500);
    expect(caja.cierre).toMatchObject({
      delEquipoCentavos: 1_000,
      fondoDeMananaCentavos: 49_500,
      faltaParaElFondoCentavos: 500,
    });
    const abierta = await conPin().hace(reabrirCaja, { cajaId: caja.id, motivo: 'Se contó mal' });
    expect(abierta).toMatchObject({ cierre: null, propinaPorApartarCentavos: 1_000 });
    const guardada = await obtenerDb()
      .selectFrom('sesiones_caja')
      .select(['del_equipo_centavos', 'falta_para_el_fondo_centavos'])
      .where('id', '=', caja.id)
      .executeTakeFirst();
    expect(guardada).toEqual({ del_equipo_centavos: null, falta_para_el_fondo_centavos: null });
    expect((await cerrar(50_000)).caja.cierre).toMatchObject({
      delEquipoCentavos: 1_000,
      fondoDeMananaCentavos: 50_000,
      retiradoCentavos: SOPA,
      faltaParaElFondoCentavos: 0,
    });
  });

  it('un corte del motor viejo no lo dice: todo lo que dejó es fondo', async () => {
    await abrir(50_000);
    await cobrada(1, 1_000);
    const { caja } = await cerrar(50_000);
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ del_equipo_centavos: null, falta_para_el_fondo_centavos: null })
      .where('id', '=', caja.id)
      .execute();
    const { libres } = await cajero().hace(verCaja, {});
    expect(libres[0]).toMatchObject({ dejadoCentavos: 51_000, delEquipoCentavos: 0 });
    const { caja: vieja } = await cajero().hace(verCaja, { cajaId: caja.id });
    expect(vieja?.cierre).toMatchObject({
      fondoDeMananaCentavos: 51_000,
      delEquipoCentavos: 0,
      faltaParaElFondoCentavos: null,
    });
    // Se sigue debiendo, pero el viejo ya la contó en el fondo: en ese cajón no está aparte.
    await abrir(51_000);
    await cobrada(2, 200);
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorApartarCentavos: 200,
      propinaPorEntregarCentavos: 1_200,
    });
  });

  it('otra caja puesta en su lugar no aparta lo que entró en la de antes', async () => {
    const duena = s.como('Dueña');
    for (const nombre of ['Salón', 'Terraza', 'Evento']) await duena.hace(agregarCaja, { nombre });
    await cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 4 });
    await cobrada(1, 1_000);
    await cerrar(0);
    await duena.hace(quitarCaja, { lugar: 4 });
    await duena.hace(agregarCaja, { nombre: 'Para llevar' });
    await cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 4 });
    expect(await cajaConCorte(s)).toMatchObject({
      propinaPorApartarCentavos: 0,
      propinaPorEntregarCentavos: 1_000,
    });
  });
});

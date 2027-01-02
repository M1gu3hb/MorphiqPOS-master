import type { BilletesDelCorte } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { deshacerOperacion } from '../inventario/deshacer.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta, verAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverPago } from '../venta/devolver-pago.ts';
import { corregirPago } from '../ventas/corregir.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { abrirCaja } from './abrir.ts';
import { cambiarBilletes } from './cambiar-billetes.ts';
import { cerrarCaja } from './cerrar.ts';
import { contarCaja } from './contar.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { fijarReglas } from './reglas.ts';
import { verCaja } from './ver.ts';

/** Con qué billetes se pagó y qué se dio de cambio: opcional, apagado de fábrica, y nunca cambia lo que debe haber. */

const SOPA = 9_633;
const GERENCIA = { autoriza: 'Gerente' } as const;
type Cuantas = Readonly<Record<number, number>>;

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const piezas = (cuantas: Cuantas) =>
  Object.entries(cuantas).map(([denominacion, n]) => ({ denominacionCentavos: Number(denominacion), piezas: n }));
const anota = (entran: Cuantas, salen: Cuantas = {}) => ({ entran: piezas(entran), salen: piezas(salen) });
/** Con $100 se paga la sopa de $96.33: tocan $3.67 y se dan $3.50. */
const CIEN = { recibidoCentavos: 10_000, billetes: anota({ 10_000: 1 }, { 200: 1, 100: 1, 50: 1 }) };

const encender = (anotarBilletes = true) => s.como('Dueña').hace(fijarAjustesDeVenta, { anotarBilletes });
const abrir = (mas: object = {}) => cajero().hace(abrirCaja, { fondoCentavos: 50_000, ...mas });
/** Una sopa por mesa. */
async function sopa(mesa: number, pago: object = {}, senas: OtrasSenas = {}) {
  const { id } = await atender(s, mesa, [['Sopa']]);
  const pide = { cuentaId: id, totalCentavos: SOPA, pagos: [{ metodo: 'efectivo', montoCentavos: SOPA, ...pago }] };
  return { cuentaId: id, cobro: await cajero(senas).intenta(cobrar, pide as never) };
}
async function cobrada(mesa: number, pago: object = {}): Promise<string> {
  const { cuentaId, cobro } = await sopa(mesa, pago);
  expect(cobro).toMatchObject({ ok: true, datos: { terminada: true } });
  return cuentaId;
}
/** Los del corte, ya revisado que con lo que quedó sin anotar den justo lo que debe haber. */
async function billetes(cajaId?: string): Promise<BilletesDelCorte | null> {
  const { corte } = await cajaConCorte(s, cajaId);
  const { billetes: suyos, esperadoCentavos } = corte;
  if (suyos === null) return null;
  const sinAnotar = suyos.sinAnotar.reduce((suma, uno) => suma + uno.centavos, 0);
  expect(suyos.anotadoCentavos + sinAnotar + suyos.sueltosCentavos).toBe(esperadoCentavos);
  expect(suyos.piezas.reduce((suma, una) => suma + una.denominacionCentavos * una.deberiaHaber, 0)).toBe(suyos.anotadoCentavos);
  expect(suyos.piezas.every((una) => una.entraron - una.salieron === una.deberiaHaber)).toBe(true);
  return suyos;
}
/** De cuáles quedan; las que entraron y salieron completas no. */
const debeHaber = async (cajaId?: string): Promise<Cuantas> =>
  Object.fromEntries(
    ((await billetes(cajaId))?.piezas ?? []).filter((una) => una.deberiaHaber !== 0).map((una) => [una.denominacionCentavos, una.deberiaHaber]),
  );
const esperado = async () => (await cajaConCorte(s)).corte.esperadoCentavos;
const DE_LA_SOPA = { 10_000: 1, 200: -1, 100: -1, 50: -1 };
const guardado = async (tabla: 'pagos' | 'movimientos_caja' | 'devoluciones' | 'sesiones_caja') =>
  (await obtenerDb().selectFrom(tabla).select('billetes').where('organizacion_id', '=', s.negocio.organizacionId).execute()).map(
    ({ billetes: suyos }) => suyos,
  );
const rastro = async (accion: string) =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', accion)
      .execute()
  ).map(({ payload }) => JSON.stringify(payload));

describe('apagado, de fábrica', () => {
  it('se cobra igual que siempre: no se revisa, no se guarda y no sale en el corte', async () => {
    expect(await s.como('Mesera').hace(verAjustesDeVenta, {})).toMatchObject({ anotarBilletes: false });
    await abrir({ piezas: piezas({ 20_000: 9 }) });
    // Un aparato que no se ha enterado de que se apagó, y además con algo que no suma.
    await cobrada(1, { recibidoCentavos: 10_000, billetes: anota({ 50_000: 7 }) });
    await cajero().hace(moverCaja, { tipo: 'deposito', montoCentavos: 5_000, motivo: 'Cambio', billetes: anota({ 100: 1 }) });
    const cuentaId = await cobrada(2);
    await cajero(GERENCIA).hace(cancelarCobro, { cuentaId, motivo: 'Se fueron', billetes: anota({ 100: 3 }) });
    expect(await billetes()).toBeNull();
    expect(await esperado()).toBe(50_000 + SOPA + 5_000);
    for (const tabla of ['pagos', 'movimientos_caja', 'devoluciones', 'sesiones_caja'] as const) {
      const todos = await guardado(tabla);
      expect(todos.length).toBeGreaterThan(0);
      expect(todos.every((uno) => uno === null)).toBe(true);
    }
    for (const accion of ['caja.abrir', 'cuenta.cobrar', 'caja.mover', 'cuenta.cancelar_cobro']) {
      const suyos = await rastro(accion);
      expect(suyos.length).toBeGreaterThan(0);
      expect(suyos.join()).not.toMatch(/billetes|piezas/);
    }
  });

  const MAL_ESCRITOS: readonly (readonly [string, unknown])[] = [
    ['nulos', null],
    ['en negativo', { entran: [{ denominacionCentavos: 500, piezas: -1 }], salen: [] }],
    ['a medias', { entran: [{ denominacionCentavos: 500, piezas: 1 }] }],
    ['otra cosa', 'cien pesos'],
  ];
  it.each(MAL_ESCRITOS)('venga como venga, no detiene nada: %s', async (_que, mal) => {
    await abrir({ piezas: mal });
    const cuentaId = await cobrada(1, { recibidoCentavos: 10_000, billetes: mal });
    const mueve = { tipo: 'deposito', montoCentavos: 5_000, motivo: 'Cambio', billetes: mal };
    await cajero().hace(moverCaja, mueve as never);
    await cajero(GERENCIA).hace(cancelarCobro, { cuentaId, motivo: 'Se fueron', billetes: mal } as never);
    expect(await billetes()).toBeNull();
    expect(await esperado()).toBe(55_000);
    for (const accion of ['caja.abrir', 'cuenta.cobrar', 'caja.mover', 'cuenta.cancelar_cobro']) {
      expect((await rastro(accion)).join()).not.toMatch(/billetes|piezas|mal_escritos/);
    }
  });

  it('sólo la dirección lo enciende, y lo demás no se mueve', async () => {
    const antes = await s.como('Dueña').hace(verAjustesDeVenta, {});
    expect(await cajero().intenta(fijarAjustesDeVenta, { anotarBilletes: true })).toMatchObject({ ok: false });
    expect(await encender()).toEqual({ ...antes, anotarBilletes: true });
    expect(await encender(false)).toEqual(antes);
  });
});

describe('encendido', () => {
  beforeEach(async () => {
    await encender();
  });

  it('si no se anota se cobra igual, y esa venta cuenta como sin anotar', async () => {
    await abrir();
    await cobrada(1);
    expect(await billetes()).toBeNull();
    await cobrada(2, CIEN);
    await cobrada(3, { recibidoCentavos: 20_000, billetes: anota({}) });
    expect(await debeHaber()).toEqual(DE_LA_SOPA);
    expect(await billetes()).toMatchObject({
      cobrosAnotados: 1,
      anotadoCentavos: 9_650,
      sueltosCentavos: -17,
      sinAnotar: [
        { concepto: 'fondo', cuantos: 1, centavos: 50_000 },
        { concepto: 'cobros', cuantos: 2, centavos: 2 * SOPA },
      ],
    });
    // Lo que debe haber es lo de siempre, al centavo.
    expect(await esperado()).toBe(50_000 + 3 * SOPA);
    expect((await rastro('cuenta.cobrar')).join()).toMatch(/"billetes"/);
  });

  it('si no suma lo recibido o el cambio no se cobra, y lo dice', async () => {
    await abrir();
    const mal = await sopa(1, { recibidoCentavos: 20_000, billetes: anota({ 10_000: 1 }) });
    expect(mal.cobro).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(mal.cobro).toMatchObject({ error: { mensaje: expect.stringMatching(/no suman lo que dieron/) as string } });
    const otro = { metodo: 'efectivo', montoCentavos: SOPA, recibidoCentavos: 20_000 };
    const intenta = (pago: object) =>
      cajero().intenta(cobrar, { cuentaId: mal.cuentaId, totalCentavos: SOPA, pagos: [pago] } as never);
    expect(await intenta({ ...otro, billetes: anota({ 20_000: 1 }, { 10_000: 1 }) })).toMatchObject({
      error: { mensaje: expect.stringMatching(/no suma el cambio/) as string },
    });
    expect(await intenta({ metodo: 'tarjeta', montoCentavos: SOPA, billetes: anota({ 10_000: 1 }) })).toMatchObject(
      regla('IMPORTE_INVALIDO'),
    );
    expect(await guardado('pagos')).toEqual([]);
    expect(await esperado()).toBe(50_000);
    expect(await intenta(otro)).toMatchObject({ ok: true });
  });

  it('encendido, los mal escritos sí se dicen; nulos es que nadie los anotó', async () => {
    const mal = { entran: [{ denominacionCentavos: 10_000, piezas: -1 }], salen: [] };
    expect(await cajero().intenta(abrirCaja, { fondoCentavos: 50_000, piezas: mal.entran })).toMatchObject(
      regla('IMPORTE_INVALIDO'),
    );
    await abrir({ piezas: null });
    expect((await sopa(1, { recibidoCentavos: 10_000, billetes: mal })).cobro).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await guardado('pagos')).toEqual([]);
    await cobrada(2, { recibidoCentavos: 10_000, billetes: null });
    expect(await guardado('pagos')).toEqual([null]);
  });

  it('en una cuenta pagada de varias formas, cada pago lleva los suyos', async () => {
    await abrir();
    const { id } = await atender(s, 1, [['Sopa']]);
    await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [
        { metodo: 'tarjeta', montoCentavos: 4_633 },
        { metodo: 'efectivo', montoCentavos: 3_000, propinaCentavos: 1_000, recibidoCentavos: 5_000, billetes: anota({ 5_000: 1 }, { 1_000: 1 }) },
        { metodo: 'efectivo', montoCentavos: 2_000, recibidoCentavos: 2_000 },
      ],
    });
    expect(await debeHaber()).toEqual({ 5_000: 1, 1_000: -1 });
    expect(await billetes()).toMatchObject({
      sinAnotar: [{ concepto: 'fondo' }, { concepto: 'cobros', cuantos: 1, centavos: 2_000 }],
    });
  });

  it('el fondo se puede contar por billetes al abrir; si no suma, no abre', async () => {
    const mal = await cajero().intenta(abrirCaja, { fondoCentavos: 50_000, piezas: piezas({ 20_000: 2 }) });
    expect(mal).toMatchObject(regla('IMPORTE_INVALIDO'));
    await abrir({ piezas: piezas({ 20_000: 2, 5_000: 2, 100: 0 }) });
    expect(await billetes()).toMatchObject({ cobrosAnotados: 0, sinAnotar: [], sueltosCentavos: 0 });
    await cobrada(1, CIEN);
    expect(await debeHaber()).toEqual({ ...DE_LA_SOPA, 20_000: 2, 5_000: 2 });
  });

  it('la propina que se quedó en el cajón no es del fondo: cuenta sin anotar', async () => {
    await abrir({ fondoCentavos: 0 });
    await cobrada(1, { propinaCentavos: 367, recibidoCentavos: 10_000 });
    const { id } = await cajaConCorte(s);
    await s.como('Gerente').hace(cerrarCaja, { cajaId: id, contadoCentavos: 10_000, fondoDeMananaCentavos: 5_000 });
    await abrir({ fondoCentavos: 5_000, piezas: piezas({ 5_000: 1 }) });
    expect(await billetes()).toMatchObject({
      anotadoCentavos: 5_000,
      sinAnotar: [{ concepto: 'propina_guardada', cuantos: 1, centavos: 367 }],
    });
  });

  it('lo que entra y sale sin ser venta también, y deshacerlo lo deja como estaba', async () => {
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    const cambia = (montoCentavos: number, tipo: 'retiro' | 'deposito', mas: object = {}) =>
      cajero().intenta(moverCaja, { tipo, montoCentavos, motivo: 'Para el gas', ...mas });
    expect(await cambia(30_000, 'retiro', { billetes: anota({ 20_000: 1 }) })).toMatchObject(regla('IMPORTE_INVALIDO'));
    // Sacó uno de $500 y regresó uno de $200.
    expect(await cambia(30_000, 'retiro', { billetes: anota({ 20_000: 1 }, { 50_000: 1 }) })).toMatchObject({ ok: true });
    expect(await debeHaber()).toEqual({ 20_000: 1 });
    expect(await cambia(1_000, 'retiro')).toMatchObject({ ok: true });
    expect(await billetes()).toMatchObject({ sinAnotar: [{ concepto: 'movimientos', cuantos: 1, centavos: -1_000 }] });

    const { id, movimientos } = await cajaConCorte(s);
    for (const { id: movimientoId } of movimientos) {
      await cajero(GERENCIA).hace(deshacerMovimiento, { cajaId: id, movimientoId });
    }
    expect(await debeHaber()).toEqual({ 50_000: 1 });
    expect(await billetes()).toMatchObject({ sinAnotar: [] });
  });

  it('uno de $500 por cinco de $100: el total no cambia, sólo de cuáles hay; y al revés se deshace', async () => {
    await abrir({ piezas: piezas({ 10_000: 5 }) });
    const cambia = (billetes: unknown, senas: OtrasSenas = {}) => cajero(senas).intenta(cambiarBilletes, { billetes } as never);
    const cinco = anota({ 50_000: 1 }, { 10_000: 5 });
    const antes = await cajaConCorte(s);
    const clave = '0b7c2f0e-5c1b-4b52-9a51-3c5a8d0c9f01';
    expect(await cambia(cinco, { clave })).toMatchObject({ ok: true, datos: { id: antes.id } });
    expect(await cambia(cinco, { clave })).toMatchObject({ ok: true });
    expect(await debeHaber()).toEqual({ 50_000: 1 });
    const despues = await cajaConCorte(s);
    expect({ ...despues, corte: { ...despues.corte, billetes: null } }).toEqual({ ...antes, corte: { ...antes.corte, billetes: null } });
    expect(await billetes()).toMatchObject({ sinAnotar: [], sueltosCentavos: 0, anotadoCentavos: 50_000 });

    for (const mal of [anota({ 50_000: 1 }, { 10_000: 4 }), anota({}), anota({ 30_000: 1 }, { 10_000: 3 })]) {
      expect(await cambia(mal)).toMatchObject(regla('IMPORTE_INVALIDO'));
    }
    expect(await cambia({ entran: [] })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await debeHaber()).toEqual({ 50_000: 1 });
    expect(await cambia(anota({ 10_000: 5 }, { 50_000: 1 }))).toMatchObject({ ok: true });
    expect(await debeHaber()).toEqual({ 10_000: 5 });
  });

  it('no se dan de los que no hay, tampoco en dos aparatos a la vez; si algo quedó sin anotar sólo se revisa el total', async () => {
    await abrir({ piezas: piezas({ 10_000: 5 }) });
    const cambia = (entran: Cuantas, salen: Cuantas) => cajero().intenta(cambiarBilletes, { billetes: anota(entran, salen) });
    const dos = await Promise.all([1, 2].map(() => cambia({ 50_000: 1 }, { 10_000: 5 })));
    expect(dos.filter(({ ok }) => ok)).toHaveLength(1);
    expect(dos.find(({ ok }) => !ok)).toMatchObject({ error: { datos: { regla: 'IMPORTE_INVALIDO', denominacionCentavos: '10000', hay: 0 } } });
    expect(await cambia({ 100_000: 1 }, { 50_000: 2 })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await debeHaber()).toEqual({ 50_000: 1 });
    // Esa sopa pudo traer uno de $20, pero nunca más de lo que hay en total.
    await cobrada(1);
    expect(await cambia({ 1_000: 2 }, { 2_000: 1 })).toMatchObject({ ok: true });
    expect(await cambia({ 100_000: 1 }, { 2_000: 50 })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await debeHaber()).toEqual({ 50_000: 1, 2_000: -1, 1_000: 2 });
  });

  it('a quien cuenta a ciegas no se le dice si alcanza: probando sabría cuánto hay', async () => {
    await s.como('Dueña').hace(fijarReglas, { aCiegas: true });
    await abrir({ piezas: piezas({ 10_000: 5 }) });
    const billetes = anota({ 100_000: 1 }, { 50_000: 2 });
    expect(await cajero().intenta(cambiarBilletes, { billetes })).toMatchObject({ ok: true, datos: { aCiegas: true, corte: null } });
    expect(await s.como('Dueña', { aparato: 'caja' }).intenta(cambiarBilletes, { billetes })).toMatchObject(regla('IMPORTE_INVALIDO'));
  });

  it('lo que se cambió en una caja no sale en la siguiente', async () => {
    await abrir({ piezas: piezas({ 10_000: 5 }) });
    await cajero().hace(cambiarBilletes, { billetes: anota({ 50_000: 1 }, { 10_000: 5 }) });
    const { id: cajaId } = await cajaConCorte(s);
    await cajero().hace(cerrarCaja, { cajaId, contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 });
    await abrir({ piezas: piezas({ 10_000: 5 }) });
    expect(await debeHaber()).toEqual({ 10_000: 5 });
  });

  it('se cambian sólo en una caja abierta, y no lo hace el mesero ni otra sucursal', async () => {
    const billetes = anota({ 50_000: 1 }, { 10_000: 5 });
    expect(await cajero().intenta(cambiarBilletes, { billetes })).toMatchObject({ ok: false });
    await abrir();
    const { id: cajaId } = await cajaConCorte(s);
    expect(await s.como('Mesera').intenta(cambiarBilletes, { cajaId, billetes })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await s.como('Dueña', { aparato: 'alla' }).intenta(cambiarBilletes, { cajaId, billetes })).toMatchObject({ ok: false });
    await encender(false);
    expect(await cajero().intenta(cambiarBilletes, { cajaId, billetes })).toMatchObject({
      error: { mensaje: 'Aquí no se anota con qué billetes se paga.' },
    });
    await encender();
    await cajero().hace(cerrarCaja, { cajaId, contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 });
    expect(await cajero().intenta(cambiarBilletes, { cajaId, billetes })).toMatchObject({ ok: false });
    expect(await obtenerDb().selectFrom('cambios_de_billetes').selectAll().where('sesion_caja_id', '=', cajaId).execute()).toEqual([]);
  });

  const devolver = async (cuentaId: string, mas: object) => {
    const { version } = await s.como('Gerente').hace(verVenta, { cuentaId });
    const pide = { cuentaId, version, todo: true, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal' };
    return cajero(GERENCIA).intenta(devolverVenta, { ...pide, ...mas } as never);
  };

  it('al devolver una venta se anota qué se regresó, y al deshacerlo vuelve', async () => {
    await abrir({ piezas: piezas({ 20_000: 2, 5_000: 2 }) });
    const cuentaId = await cobrada(1, CIEN);
    const antes = await billetes();
    expect(await devolver(cuentaId, { billetes: anota({}, { 5_000: 1 }) })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await billetes()).toEqual(antes);
    // Se le dio uno de $100 y él puso los $3.50.
    const hecha = await devolver(cuentaId, { billetes: anota({ 200: 1, 100: 1, 50: 1 }, { 10_000: 1 }) });
    if (!hecha.ok) throw new Error('No se devolvió.');
    expect(await debeHaber()).toEqual({ 20_000: 2, 5_000: 2 });
    expect(await billetes()).toMatchObject({ sinAnotar: [], sueltosCentavos: 0 });
    await cajero(GERENCIA).hace(deshacerOperacion, { operacionId: hecha.datos.operacionId });
    expect(await billetes()).toEqual(antes);
  });

  it('una devolución de dos pagos en efectivo es una sola; sin anotar, también', async () => {
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    const dosPagos = async (mesa: number) => {
      const { id } = await atender(s, mesa, [['Sopa']]);
      const pagos = [5_000, SOPA - 5_000].map((montoCentavos) => ({ metodo: 'efectivo' as const, montoCentavos }));
      await cajero().hace(cobrar, { cuentaId: id, totalCentavos: SOPA, pagos });
      return id;
    };
    const una = await dosPagos(1);
    expect(await devolver(una, { billetes: anota({ 200: 1, 100: 1, 50: 1 }, { 10_000: 1 }) })).toMatchObject({ ok: true });
    expect((await billetes())?.sinAnotar).toEqual([{ concepto: 'cobros', cuantos: 2, centavos: SOPA }]);
    expect(await devolver(await dosPagos(2), {})).toMatchObject({ ok: true });
    expect((await billetes())?.sinAnotar).toEqual([
      { concepto: 'cobros', cuantos: 4, centavos: 2 * SOPA },
      { concepto: 'devoluciones', cuantos: 1, centavos: -SOPA },
    ]);
  });

  it('si se devuelve por la terminal no hay billetes que anotar', async () => {
    await abrir();
    const cuentaId = await cobrada(1, { metodo: 'tarjeta' });
    expect(await devolver(cuentaId, { billetes: anota({}, { 10_000: 1 }) })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await devolver(cuentaId, {})).toMatchObject({ ok: true });
    // Ni lo cobrado ni lo regresado con tarjeta cuenta como sin anotar.
    await cobrada(2, CIEN);
    expect(await billetes()).toMatchObject({ sinAnotar: [{ concepto: 'fondo', cuantos: 1, centavos: 50_000 }] });
  });

  it('cancelar un cobro o quitar un pago también dice con qué se regresó', async () => {
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    const regresa = { billetes: anota({ 200: 1, 100: 1, 50: 1 }, { 10_000: 1 }) };
    const cuentaId = await cobrada(1, CIEN);
    const cancela = (mas: object) => cajero(GERENCIA).intenta(cancelarCobro, { cuentaId, motivo: 'Se fueron', ...mas });
    expect(await cancela({ billetes: anota({}, { 100: 1 }) })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await cancela(regresa)).toMatchObject({ ok: true });
    // Otra vez: ya estaba cancelada, y no se anota nada más.
    expect(await cancela(regresa)).toMatchObject({ ok: true });
    expect(await debeHaber()).toEqual({ 50_000: 1 });

    const { id } = await atender(s, 2, [['Sopa']]);
    const { cuenta } = await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      abono: true,
      pagos: [{ metodo: 'efectivo', montoCentavos: 5_000, billetes: anota({ 5_000: 1 }) }],
    });
    expect(await debeHaber()).toEqual({ 50_000: 1, 5_000: 1 });
    const quita = (mas: object) => cajero().intenta(devolverPago, { cuentaId: id, pagoId: cuenta.pagos[0]?.id, ...mas } as never);
    expect(await quita({ billetes: anota({}, { 2_000: 2 }) })).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect(await quita({ billetes: anota({}, { 2_000: 2, 1_000: 1 }) })).toMatchObject({ ok: true });
    expect(await debeHaber()).toEqual({ 50_000: 1, 5_000: 1, 2_000: -2, 1_000: -1 });
    expect(await billetes()).toMatchObject({ sinAnotar: [] });
  });

  it('cancelar lo que se pagó en dos cajas: cada una anota los suyos, y sus cortes quedan completos', async () => {
    await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
    const enLaBarra = s.como('Gerente', { aparato: 'barra' });
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    const { cajaId: barra } = await enLaBarra.hace(abrirCaja, { fondoCentavos: 20_000, piezas: piezas({ 20_000: 1 }) });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const paga = (montoCentavos: number, mas: object) => [{ metodo: 'efectivo' as const, montoCentavos, ...mas }];
    const alla = paga(5_000, { billetes: anota({ 5_000: 1 }) });
    await enLaBarra.hace(cobrar, { cuentaId, totalCentavos: SOPA, abono: true, pagos: alla });
    const aqui = paga(SOPA - 5_000, { recibidoCentavos: 10_000, billetes: anota({ 10_000: 1 }, { 5_000: 1, 200: 1, 100: 1, 50: 1 }) });
    await cajero().hace(cobrar, { cuentaId, totalCentavos: SOPA - 5_000, pagos: aqui });

    // Con los de las dos no suma: de aquí sólo sale lo que entró aquí.
    const pide = { cuentaId, motivo: 'Se fueron' };
    const deLasDos = anota({ 200: 1, 100: 1, 50: 1 }, { 10_000: 1 });
    expect(await cajero(GERENCIA).intenta(cancelarCobro, { ...pide, billetes: deLasDos })).toMatchObject(regla('IMPORTE_INVALIDO'));
    const suyos = anota({ 5_000: 1, 200: 1, 100: 1, 50: 1 }, { 10_000: 1 });
    const { enOtrasCajas } = await cajero(GERENCIA).hace(cancelarCobro, { ...pide, billetes: suyos });
    expect(enOtrasCajas).toMatchObject([{ cajaId: barra, montoCentavos: 5_000 }]);
    expect([await debeHaber(), await debeHaber(barra)]).toEqual([{ 50_000: 1 }, { 20_000: 1, 5_000: 1 }]);

    await enLaBarra.hace(cancelarCobro, { ...pide, billetes: anota({}, { 5_000: 1 }) });
    expect([await debeHaber(), await debeHaber(barra)]).toEqual([{ 50_000: 1 }, { 20_000: 1 }]);
    for (const una of [undefined, barra]) expect(await billetes(una)).toMatchObject({ sinAnotar: [], sueltosCentavos: 0 });
  });

  it('si se corrige el pago, lo que se anotó ya no vale', async () => {
    await abrir();
    const cuentaId = await cobrada(1, CIEN);
    await cobrada(2, CIEN);
    const corrige = async (metodo: 'efectivo' | 'tarjeta', propinaCentavos: number) => {
      const { version, regresaPor } = await s.como('Gerente').hace(verVenta, { cuentaId });
      const pagoId = regresaPor[0]?.pagoId ?? '';
      await cajero(GERENCIA).hace(corregirPago, { cuentaId, version, pagoId, metodo, propinaCentavos });
    };
    await corrige('efectivo', 300);
    expect(await billetes()).toMatchObject({
      cobrosAnotados: 1,
      sinAnotar: [{ concepto: 'fondo' }, { concepto: 'cobros', cuantos: 1, centavos: SOPA + 300 }],
    });
    await corrige('tarjeta', 0);
    expect(await debeHaber()).toEqual(DE_LA_SOPA);
    expect(await billetes()).toMatchObject({ cobrosAnotados: 1, sinAnotar: [{ concepto: 'fondo' }] });
  });

  it('en el corte se ve cuántos debería haber contra los que se contaron', async () => {
    await abrir({ piezas: piezas({ 20_000: 2, 5_000: 2 }) });
    await cobrada(1, CIEN);
    expect((await billetes())?.piezas.every((una) => una.contadas === null)).toBe(true);
    const { id, corte } = await cajaConCorte(s);
    const { caja } = await s.como('Gerente').hace(cerrarCaja, {
      cajaId: id,
      contadoCentavos: 59_650,
      piezas: piezas({ 20_000: 2, 10_000: 1, 5_000: 1 }),
      sueltoCentavos: 4_650,
      fondoDeMananaCentavos: 0,
    });
    expect(caja.cierre).toMatchObject({ esperadoCentavos: corte.esperadoCentavos });
    expect(caja.corte?.billetes?.piezas).toEqual([
      { denominacionCentavos: 20_000, entraron: 2, salieron: 0, deberiaHaber: 2, contadas: 2 },
      { denominacionCentavos: 10_000, entraron: 1, salieron: 0, deberiaHaber: 1, contadas: 1 },
      { denominacionCentavos: 5_000, entraron: 2, salieron: 0, deberiaHaber: 2, contadas: 1 },
      { denominacionCentavos: 200, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
      { denominacionCentavos: 100, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
      { denominacionCentavos: 50, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
    ]);
  });

  it('dice cuántos entraron y cuántos salieron, aunque de ésos ya no quede ninguno', async () => {
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    await cobrada(1, CIEN);
    await cajero().hace(moverCaja, { tipo: 'gasto', montoCentavos: 10_000, motivo: 'Hielo', billetes: anota({}, { 10_000: 1 }) });
    const cuantos = (await billetes())?.piezas.map((una) => [una.denominacionCentavos, una.entraron, una.salieron]);
    expect(cuantos).toEqual([
      [50_000, 1, 0],
      [10_000, 1, 1],
      [200, 0, 1],
      [100, 0, 1],
      [50, 0, 1],
    ]);
  });

  it('a quien cuenta a ciegas no se le dice cuántos hasta que cuenta', async () => {
    await s.como('Dueña').hace(fijarReglas, { aCiegas: true });
    const { cajaId } = await abrir({ piezas: piezas({ 50_000: 1 }) });
    const vista = await cajero().hace(verCaja, { cajaId });
    expect(vista.caja).toMatchObject({ aCiegas: true, corte: null });
    expect(JSON.stringify(vista)).not.toMatch(/deberiaHaber/);
    const { caja } = await cajero().hace(contarCaja, { cajaId, contadoCentavos: 50_000 });
    expect(caja.corte?.billetes).toMatchObject({ anotadoCentavos: 50_000 });
  });

  it('si se apaga a medio turno, lo ya anotado se queda y lo que sigue cuenta sin anotar', async () => {
    await abrir({ piezas: piezas({ 50_000: 1 }) });
    await cobrada(1, CIEN);
    await encender(false);
    await cobrada(2, CIEN);
    expect(await debeHaber()).toEqual({ ...DE_LA_SOPA, 50_000: 1 });
    expect((await billetes())?.sinAnotar).toEqual([{ concepto: 'cobros', cuantos: 1, centavos: SOPA }]);
  });
});

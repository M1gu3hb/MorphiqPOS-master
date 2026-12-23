import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { descontar } from './descuento.ts';
import { dividirCuenta } from './dividir.ts';
import { verCuenta } from './ver-cuenta.ts';

/** El IVA cambia a medio servicio: cada cuenta sigue con el que tenía al abrirse. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const DENTRO_16 = { puntosBase: 1600, incluido: true };
const APARTE_8 = { puntosBase: 800, incluido: false };
const APARTE_16 = { puntosBase: 1600, incluido: false };
/** Sopa 9 633 · Tacos 17 201 · Agua 5 899. */
const elNegocioCambiaA = async ({ puntosBase, incluido }: typeof DENTRO_16) => {
  const valores = JSON.stringify({ impuesto: { puntosBase, incluidoEnPrecio: incluido } });
  await obtenerDb()
    .insertInto('configuracion')
    .values({ organizacion_id: s.negocio.organizacionId, valores })
    .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
    .execute();
};
const cuenta = (cuentaId: string) => s.como('Mesera').hace(verCuenta, { cuentaId });
const agregarAgua = (cuentaId: string) =>
  s.como('Mesera').hace(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
  });
const cajero = () => s.como('Cajero', { aparato: 'caja' });
const cobrarla = (cuentaId: string, totalCentavos: number, parte?: number) =>
  cajero().hace(cobrar, {
    cuentaId,
    totalCentavos,
    pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos }],
    ...(parte !== undefined && { parte }),
  });
const ivaDelCorte = async () => (await cajero().hace(verCaja, {})).caja?.corte.iva;
/** Como la deja el motor viejo, que no conoce la columna. */
const sinSuIva = (cuentaId: string) =>
  obtenerDb()
    .updateTable('ordenes')
    .set({ iva_bp: null, iva_incluido: null })
    .where('id', '=', cuentaId)
    .execute();

describe('sin haber tocado el IVA', () => {
  it('no hay: ni en la cuenta, ni en su ticket, ni en el corte', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    expect(await cuenta(cuentaId)).toMatchObject({
      totalCentavos: 9_633,
      impuestosCentavos: 0,
      iva: { puntosBase: 0, incluido: true },
    });
    await cobrarla(cuentaId, 9_633);
    expect(await ivaDelCorte()).toEqual([{ puntosBase: 0, ventaCentavos: 9_633, impuestosCentavos: 0 }]);
  });

  it('la que abrió el motor viejo sigue con el 16 % que él supone: mismo total, y el corte dice su ticket', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await obtenerDb()
      .updateTable('ordenes')
      .set({ iva_bp: null, iva_incluido: null, impuestos_centavos: 1_329n })
      .where('id', '=', cuentaId)
      .execute();
    expect(await cuenta(cuentaId)).toMatchObject({ totalCentavos: 9_633, iva: DENTRO_16 });
    await cobrarla(cuentaId, 9_633);
    expect(await cuenta(cuentaId)).toMatchObject({ impuestosCentavos: 1_329, iva: DENTRO_16 });
    expect(await ivaDelCorte()).toEqual([
      { puntosBase: 1600, ventaCentavos: 9_633, impuestosCentavos: 1_329 },
    ]);
  });

  it('y si esa cuenta pide más, se suma con el suyo', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({
      totalCentavos: 15_532,
      impuestosCentavos: 2_142,
      iva: DENTRO_16,
    });
  });
});

describe('el IVA cambia con cuentas abiertas', () => {
  beforeEach(() => elNegocioCambiaA(DENTRO_16));

  it('las abiertas siguen con el suyo aunque pidan más; las nuevas, con el nuevo; y el ticket lo dice', async () => {
    const quieta = await atender(s, 1, [['Sopa']]);
    const pideMas = await atender(s, 2, [['Sopa']]);
    await elNegocioCambiaA(APARTE_8);
    expect(await cuenta(quieta.id)).toMatchObject({
      totalCentavos: 9_633,
      impuestosCentavos: 1_329,
      impuestoIncluido: true,
      iva: DENTRO_16,
    });
    expect((await agregarAgua(pideMas.id)).cuenta).toMatchObject({
      totalCentavos: 15_532,
      impuestosCentavos: 2_142,
      impuestoIncluido: true,
      iva: DENTRO_16,
    });
    expect(await atender(s, 3, [['Sopa']])).toMatchObject({
      subtotalCentavos: 9_633,
      totalCentavos: 10_404,
      impuestosCentavos: 771,
      impuestoIncluido: false,
      iva: APARTE_8,
    });
  });

  it('una recién abierta y vacía ya trae el suyo', async () => {
    const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await elNegocioCambiaA(APARTE_8);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ totalCentavos: 5_899, iva: DENTRO_16 });
  });

  it('descuento, cancelar, mudar de mesa y dividir: ninguno le cambia el IVA', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos', 2], ['Sopa']]);
    await elNegocioCambiaA(APARTE_8);
    const descuento = { tipo: 'porcentaje', valor: 1_000, motivo: 'Cliente frecuente' } as const;
    await s.como('Mesera').hace(descontar, { cuentaId, descuento });
    await s.como('Gerente').hace(cancelarRenglon, {
      cuentaId,
      lineaId: renglones[1]?.id ?? '',
      motivo: 'Se arrepintió',
    });
    await s.como('Mesera').hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(4) });
    const dividida = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 2 });
    // 34 402 menos su 10 %, con el IVA adentro.
    expect(dividida).toMatchObject({ totalCentavos: 30_962, impuestosCentavos: 4_271, iva: DENTRO_16 });
    expect(dividida.partes.map((parte) => parte.totalCentavos)).toEqual([15_481, 15_481]);
  });

  it('el corte dice cuánto IVA hay de cada uno, y cuadra con sus tickets', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const vieja = await atender(s, 1, [['Sopa']]);
    const partida = await atender(s, 2, [['Tacos']]);
    await elNegocioCambiaA(APARTE_8);
    const nueva = await atender(s, 3, [['Sopa']]);
    expect(await ivaDelCorte()).toEqual([]);

    await cobrarla(vieja.id, vieja.totalCentavos);
    await cobrarla(nueva.id, nueva.totalCentavos);
    const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId: partida.id, personas: 3 });
    for (const { indice, totalCentavos } of partes) await cobrarla(partida.id, totalCentavos, indice);
    expect(await ivaDelCorte()).toEqual([
      {
        puntosBase: 1600,
        ventaCentavos: vieja.totalCentavos + partida.totalCentavos,
        impuestosCentavos: vieja.impuestosCentavos + partida.impuestosCentavos,
      },
      { puntosBase: 800, ventaCentavos: 10_404, impuestosCentavos: nueva.impuestosCentavos },
    ]);

    // Lo que se devuelve sale del suyo.
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, {
      cuentaId: nueva.id,
      motivo: 'Se cobró mal',
    });
    expect((await ivaDelCorte())?.map((uno) => uno.puntosBase)).toEqual([1600]);
  });

  it('lo que se devuelve en otra caja resta con el IVA con que se cobró', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const vieja = await atender(s, 1, [['Sopa']]);
    await cobrarla(vieja.id, 9_633);
    await cajero().hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    await elNegocioCambiaA(APARTE_8);
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, {
      cuentaId: vieja.id,
      motivo: 'Se cobró mal',
    });
    expect(await ivaDelCorte()).toEqual([
      { puntosBase: 1600, ventaCentavos: -9_633, impuestosCentavos: -1_329 },
    ]);
  });
});

describe('dos cuentas con IVA distinto que se unen', () => {
  beforeEach(() => elNegocioCambiaA(DENTRO_16));

  const juntar = async (primera: number, segunda: number) => {
    const { cuentaId } = await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(primera), s.mesa(segunda)] });
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('accion', '=', 'mesa.unir')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('entidad_id', 'is not', null)
      .executeTakeFirstOrThrow();
    return { quedo: await cuenta(cuentaId ?? ''), iva: (payload as { iva: unknown }).iva };
  };

  it('manda la que se queda, y queda escrito cuál traía la otra', async () => {
    await atender(s, 1, [['Sopa']]);
    await elNegocioCambiaA(APARTE_8);
    const otra = await atender(s, 2, [['Agua']]);
    const { quedo, iva } = await juntar(1, 2);
    expect(quedo).toMatchObject({ totalCentavos: 15_532, impuestosCentavos: 2_142, iva: DENTRO_16 });
    expect(iva).toEqual({ queda: DENTRO_16, otras: [{ cuentaId: otra.id, ...APARTE_8 }] });
  });

  it('al revés, manda la otra; la misma tasa sumada aparte también es distinta', async () => {
    const una = await atender(s, 1, [['Sopa']]);
    await elNegocioCambiaA(APARTE_16);
    await atender(s, 2, [['Agua']]);
    const { quedo, iva } = await juntar(2, 1);
    expect(quedo).toMatchObject({ subtotalCentavos: 15_532, totalCentavos: 18_017, iva: APARTE_16 });
    expect(iva).toEqual({ queda: APARTE_16, otras: [{ cuentaId: una.id, ...DENTRO_16 }] });
  });

  it('con el mismo no hay nada que anotar', async () => {
    await atender(s, 1, [['Sopa']]);
    await atender(s, 2, [['Agua']]);
    expect((await juntar(1, 2)).iva).toBeNull();
  });
});

describe('una cuenta que no trae el suyo', () => {
  beforeEach(() => elNegocioCambiaA(DENTRO_16));

  it('usa el del negocio, y se lo queda la primera vez que se vuelve a sumar', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    await elNegocioCambiaA(APARTE_8);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ totalCentavos: 16_775, iva: APARTE_8 });
    await elNegocioCambiaA(DENTRO_16);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ subtotalCentavos: 21_431, iva: APARTE_8 });
  });

  it('ya cobrada, su ticket no se inventa el IVA de hoy', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await cobrarla(cuentaId, 9_633);
    await sinSuIva(cuentaId);
    expect(await cuenta(cuentaId)).toMatchObject({ iva: DENTRO_16 });
    await elNegocioCambiaA(APARTE_8);
    expect(await cuenta(cuentaId)).toMatchObject({
      impuestosCentavos: 1_329,
      impuestoIncluido: true,
      iva: { puntosBase: null, incluido: true },
    });
  });
});

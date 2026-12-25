import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { fijarAjustesDeVenta } from './ajustes-de-venta.ts';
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

interface Iva {
  readonly puntosBase: 0 | 800 | 1600;
  readonly incluido: boolean;
}
const DENTRO_16: Iva = { puntosBase: 1600, incluido: true };
const APARTE_8: Iva = { puntosBase: 800, incluido: false };
const APARTE_16: Iva = { puntosBase: 1600, incluido: false };
/** Sopa 9 633 · Tacos 17 201 · Agua 5 899. */
const elNegocioCambiaA = async ({ puntosBase, incluido }: Iva) => {
  const valores = JSON.stringify({ impuesto: { puntosBase, incluidoEnPrecio: incluido } });
  await obtenerDb()
    .insertInto('configuracion')
    .values({ organizacion_id: s.negocio.organizacionId, valores })
    .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
    .execute();
};
/** Como lo cambia la dueña, con su PIN. */
const laDuenaLoCambiaA = (iva: Iva) =>
  s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarAjustesDeVenta, { iva });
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
const ivaDelCorte = async () => (await cajaConCorte(s)).corte.iva;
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

describe('una cuenta que se paga en dos cajas', () => {
  it('entre las dos suman el IVA de su ticket, y si se devuelve no queda nada', async () => {
    await elNegocioCambiaA(APARTE_16);
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    const { cajaId: una } = await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const enBarra = s.como('Gerente', { aparato: 'barra' });
    const { cajaId: otra } = await enBarra.hace(abrirCaja, { fondoCentavos: 0 });
    const ivaDe = async (cajaId: string) =>
      (await cajaConCorte(s, cajaId)).corte.iva.reduce((suma, tasa) => suma + tasa.impuestosCentavos, 0);
    const { id: cuentaId, totalCentavos, impuestosCentavos } = await atender(s, 1, [['Sopa', 3], ['Agua']]);
    const efectivo = (montoCentavos: number) => [{ metodo: 'efectivo' as const, montoCentavos }];
    await cajero().hace(cobrar, { cuentaId, totalCentavos, abono: true, pagos: efectivo(10_001) });
    const delAbono = await ivaDe(una);
    const falta = totalCentavos - 10_001;
    await enBarra.hace(cobrar, { cuentaId, totalCentavos: falta, pagos: efectivo(falta) });
    // La que cobró antes no cambia: el centavo lo toma la que cerró la cuenta.
    expect(await ivaDe(una)).toBe(delAbono);
    expect((await ivaDe(una)) + (await ivaDe(otra))).toBe(impuestosCentavos);
    await enBarra.hace(cancelarCobro, { cuentaId, motivo: 'No les gustó' });
    expect((await ivaDe(una)) + (await ivaDe(otra))).toBe(delAbono);
    const conPin = s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' });
    await conPin.hace(cancelarCobro, { cuentaId, motivo: 'No les gustó' });
    expect([await ivaDe(una), await ivaDe(otra)]).toEqual([0, 0]);
  });
});

describe('dos cuentas con IVA distinto que se unen', () => {
  beforeEach(() => elNegocioCambiaA(DENTRO_16));

  const juntar = async (primera: number, segunda: number) => {
    const { cuentaId } = await s.como('Mesera').hace(unirMesas, {
      mesas: [s.mesa(primera), s.mesa(segunda)],
      juntarCuentas: true,
    });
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

  it('si la dueña cambia el IVA, se queda con el que valía: abierta no cambia', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    await laDuenaLoCambiaA(APARTE_8);
    expect(await cuenta(cuentaId)).toMatchObject({ totalCentavos: 9_633, iva: DENTRO_16 });
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ totalCentavos: 15_532, iva: DENTRO_16 });
    // La que se abre después ya va con el nuevo.
    expect(await atender(s, 2, [['Sopa']])).toMatchObject({ totalCentavos: 10_404, iva: APARTE_8 });
  });

  it('y si lo vuelve a cambiar, sigue con el primero', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    await laDuenaLoCambiaA(APARTE_8);
    await laDuenaLoCambiaA(APARTE_16);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ totalCentavos: 15_532, iva: DENTRO_16 });
  });

  it('aunque le agreguen algo en ese mismo instante', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    await Promise.all([laDuenaLoCambiaA(APARTE_8), agregarAgua(cuentaId), agregarAgua(cuentaId)]);
    expect(await cuenta(cuentaId)).toMatchObject({ totalCentavos: 21_431, iva: DENTRO_16 });
  });

  it('también la que ya pagó algo; la cobrada y la de otro negocio no se tocan', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const abonada = await atender(s, 1, [['Sopa']]);
    await cajero().hace(cobrar, {
      cuentaId: abonada.id,
      totalCentavos: 9_633,
      pagos: [{ metodo: 'tarjeta', montoCentavos: 1_000 }],
      abono: true,
    });
    const cobrada = await atender(s, 2, [['Sopa']]);
    await cobrarla(cobrada.id, 9_633);
    const deEste = s;
    s = await servicioDePrueba();
    const ajena = await atender(s, 1, [['Sopa']]);
    s = deEste;
    for (const { id } of [abonada, cobrada, ajena]) await sinSuIva(id);
    await laDuenaLoCambiaA(APARTE_8);
    const anotado = async (cuentaId: string) =>
      obtenerDb()
        .selectFrom('ordenes')
        .select(['iva_bp', 'iva_incluido'])
        .where('id', '=', cuentaId)
        .executeTakeFirstOrThrow();
    expect(await anotado(abonada.id)).toEqual({ iva_bp: 1600, iva_incluido: true });
    for (const { id } of [cobrada, ajena]) {
      expect(await anotado(id)).toEqual({ iva_bp: null, iva_incluido: null });
    }
  });

  it('cambiar otra cosa no le anota nada, y al volver a sumar se queda con el del negocio', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await sinSuIva(cuentaId);
    await s.como('Dueña').hace(fijarAjustesDeVenta, { dividir: false });
    // Lo cambia el motor viejo, que no le anota nada a nadie.
    await elNegocioCambiaA(APARTE_8);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ totalCentavos: 16_775, iva: APARTE_8 });
    await elNegocioCambiaA(DENTRO_16);
    expect((await agregarAgua(cuentaId)).cuenta).toMatchObject({ subtotalCentavos: 21_431, iva: APARTE_8 });
  });

  it('cobrada, el IVA de su corte ya no se mueve aunque el negocio lo cambie', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await cobrarla(cuentaId, 9_633);
    await sinSuIva(cuentaId);
    const { id: cajaId } = await cajaConCorte(s);
    await cajero().hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    const elDelCorte = async () => (await cajaConCorte(s, cajaId)).corte.iva;
    const antes = [{ puntosBase: 1600, ventaCentavos: 9_633, impuestosCentavos: 1_329 }];
    expect(await elDelCorte()).toEqual(antes);
    for (const iva of [APARTE_8, { puntosBase: 0, incluido: true }] as const) {
      await laDuenaLoCambiaA(iva);
      expect(await elDelCorte()).toEqual(antes);
    }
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

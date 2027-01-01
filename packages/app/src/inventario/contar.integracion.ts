import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { anotarConteo, explicarDiferencia, verPorContar, verResumenDelConteo } from './contar.ts';
import { deshacerOperacion } from './deshacer.ts';
import { registrarConsumo, registrarEntrada, registrarMerma, verMotivos } from './mermar.ts';
import { verMovimientos } from './movimientos.ts';
import { verInventario } from './ver.ts';

/** Contar y sacar del inventario: lo contado manda, llegue cuando llegue lo demás. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const MINUTO = 60_000;
/** Una tarde cualquiera, para que ningún conteo caiga en otro día de trabajo. */
const DIA = '2026-03-10';
const base = Date.parse(`${DIA}T18:00:00Z`);
const a = (minutos: number) => new Date(base + minutos * MINUTO);

const contar = (
  insumoId: string,
  cuantas: string,
  minuto: number,
  { quien = 'Gerente', llega = minuto }: { quien?: Quien; llega?: number } = {},
) =>
  s.como(quien, { ahora: a(llega) }).hace(anotarConteo, {
    insumoId,
    partes: [{ presentacionId: null, cuantas }],
    hechoEn: a(minuto).toISOString(),
  });
const mermar = (insumoId: string, cantidad: string, minuto: number, llega = minuto) =>
  s.como('Gerente', { ahora: a(llega) }).hace(registrarMerma, {
    que: { tipo: 'insumo', id: insumoId },
    cantidad,
    motivoId: 'caducado',
    nota: null,
    hechoEn: a(minuto).toISOString(),
  });
const deshacer = (operacionId: string, minuto: number, quien: Quien = 'Gerente') =>
  s.como(quien, { ahora: a(minuto) }).hace(deshacerOperacion, { operacionId });
const hay = async (nombre: string) =>
  llamado((await s.como('Gerente').hace(verInventario, {})).insumos, nombre).existencia;

describe('contar', () => {
  it('ajusta a lo contado, y dice lo que faltó y lo que vale', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', costoCentavos: 20_000, contado: true, desde: a(0) });
    expect(await contar(queso, '850', 10)).toMatchObject({
      primero: false,
      conto: '850',
      debia: '1000',
      diferencia: '-150',
      diferenciaCentavos: -3_000,
      raro: false,
      choca: null,
    });
    expect(await hay('Queso')).toBe('850');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('la primera vez, capturar después la nota de ayer no inventa un faltante', async () => {
    const jitomate = await insumo(s, 'Jitomate');
    const conteo = await contar(jitomate, '10000', 0);
    const entra = (cantidad: string, minuto: number, llega: number) =>
      s.como('Gerente', { ahora: a(llega) }).hace(registrarEntrada, {
        insumoId: jitomate, cantidad, costoCentavos: 20_000, nota: null, hechoEn: a(minuto).toISOString(),
      });
    const ver = async () => s.como('Dueña', { ahora: a(60) }).hace(verResumenDelConteo, {});
    const antes = await ver();
    await entra('10000', -24 * 60, 5);
    expect(await hay('Jitomate')).toBe('10000');
    expect(await ver()).toEqual(antes);
    const { operacionId } = conteo;
    expect(await s.como('Gerente').intenta(explicarDiferencia, { operacionId, motivoId: 'caducado' })).toMatchObject(
      regla('INVENTARIO_INVALIDO'),
    );
    // Desde el segundo conteo, lo que falta sí falta.
    await contar(jitomate, '9000', 30);
    expect(await ver()).not.toEqual(antes);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('si el primero se contó mal y se deshace, el que lo corrige vuelve a ser el primero', async () => {
    const queso = await insumo(s, 'Queso');
    const mal = await contar(queso, '100', 0);
    await deshacer(mal.operacionId, 1);
    await contar(queso, '1000', 2);
    const resumen = await s.como('Dueña', { ahora: a(3) }).hace(verResumenDelConteo, {});
    expect(resumen).toMatchObject({ faltaCentavos: 0, sobraCentavos: 0, peores: [] });
    expect(await hay('Queso')).toBe('1000');
  });

  it('suma las presentaciones como se contaron', async () => {
    const leche = await insumo(s, 'Leche', {
      unidad: 'ml',
      hay: '24000',
      contado: true,
      presentaciones: [{ nombre: 'Caja', trae: '12000' }],
      desde: a(0),
    });
    const [caja] = llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Leche').presentaciones;
    const contado = await s.como('Cocinero', { ahora: a(5) }).hace(anotarConteo, {
      insumoId: leche,
      partes: [
        { presentacionId: caja?.id ?? null, cuantas: '1.5' },
        { presentacionId: null, cuantas: '300' },
      ],
      hechoEn: a(5).toISOString(),
    });
    expect(contado).toMatchObject({ conto: '18300', raro: true });
    const deMas = { insumoId: leche, partes: [{ presentacionId: caja?.id ?? null, cuantas: '99999999' }] };
    expect(await s.como('Gerente').intenta(anotarConteo, { ...deMas, hechoEn: a(6).toISOString() })).toMatchObject(
      regla('INVENTARIO_INVALIDO'),
    );
    // Quien no es gerencia no ve cuánto debía haber.
    expect(contado).toMatchObject({ debia: null, diferencia: null, diferenciaCentavos: null });
  });

  it('se compara con lo que había al contar, no con lo que hay cuando llega', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', contado: true, desde: a(0) });
    await mermar(queso, '200', 20);
    // Se contó en el minuto 10, sin señal, y llegó en el 30.
    expect(await contar(queso, '1000', 10, { llega: 30 })).toMatchObject({ debia: '1000', diferencia: '0' });
    expect(await hay('Queso')).toBe('800');
  });

  it('lo que pasó antes de contar y llega después no cambia lo contado', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', contado: true, desde: a(0) });
    const conteo = await contar(queso, '700', 20);
    const merma = await mermar(queso, '200', 10, 40);
    expect(await hay('Queso')).toBe('700');
    // Ya no faltan 300: 200 eran merma.
    const resumen = () => s.como('Gerente').hace(verResumenDelConteo, { dia: DIA });
    expect((await resumen()).peores).toMatchObject([{ nombre: 'Queso', diferencia: '-100' }]);
    // Deshacer la merma devuelve el faltante al conteo; deshacer el conteo deja lo que había sin él.
    await deshacer(merma.operacionId, 50);
    expect(await hay('Queso')).toBe('700');
    expect((await resumen()).peores).toMatchObject([{ diferencia: '-300' }]);
    await mermar(queso, '200', 10, 52);
    await deshacer(conteo.operacionId, 55);
    expect(await hay('Queso')).toBe('800');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('dos conteos que llegan al revés: vale el último que se hizo', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', desde: a(0) });
    await contar(queso, '900', 20);
    const viejo = await contar(queso, '950', 10, { llega: 30, quien: 'Cocinero' });
    expect(viejo.choca).toMatchObject({ quien: { nombre: 'Gerente' }, conto: '900' });
    expect(await hay('Queso')).toBe('900');
    expect(await noCuadra(s)).toEqual([]);
  });

  it.each([
    ['sin nada anotado', undefined, '500'],
    ['con más de lo que decía la nota', '10000', '15000'],
    ['con menos', '10000', '8000'],
  ])('la primera vez no falta ni sobra, es lo que había: %s', async (_, anotado, conto) => {
    const sal = await insumo(s, 'Sal', { costoCentavos: 20_000, desde: a(0), ...(anotado && { hay: anotado }) });
    const { operacionId, ...conteo } = await contar(sal, conto, 5);
    expect(conteo).toMatchObject({
      conto,
      primero: true,
      debia: null,
      diferencia: null,
      diferenciaCentavos: null,
      raro: false,
    });
    expect(await hay('Sal')).toBe(conto);
    expect(await s.como('Gerente').hace(verResumenDelConteo, { dia: DIA })).toMatchObject({
      contados: 1,
      deCuantos: 1,
      faltaCentavos: 0,
      sobraCentavos: 0,
      peores: [],
    });
    expect(await s.como('Gerente').intenta(explicarDiferencia, { operacionId, motivoId: 'caducado' })).toMatchObject(
      regla('INVENTARIO_INVALIDO'),
    );
    expect(await noCuadra(s)).toEqual([]);
  });

  it('el primero es el que se contó antes, no el que llegó antes', async () => {
    const queso = await insumo(s, 'Queso', { hay: '9999', costoCentavos: 9_999, desde: a(0) });
    const resumen = () => s.como('Gerente').hace(verResumenDelConteo, { dia: DIA });
    const segundo = await contar(queso, '700', 20);
    expect(segundo.primero).toBe(true);
    // Uno que se hizo antes, sin señal: ése es el primero, y al otro le faltan 300.
    expect(await contar(queso, '1000', 10, { llega: 30 })).toMatchObject({ primero: true });
    expect((await resumen()).peores).toMatchObject([{ nombre: 'Queso', diferencia: '-300' }]);
    await deshacer(segundo.operacionId, 31);
    expect(await resumen()).toMatchObject({ contados: 1, faltaCentavos: 0, sobraCentavos: 0 });
    expect(await hay('Queso')).toBe('1000');
  });

  it('dos en el mismo instante exacto: vale el que llegó después', async () => {
    const queso = await insumo(s, 'Queso', { costoCentavos: 0, desde: a(0) });
    await contar(queso, '7000', 5);
    expect(await contar(queso, '10000', 5, { llega: 6 })).toMatchObject({ debia: '7000', diferencia: '3000' });
    expect(await contar(queso, '9000', 5, { llega: 7 })).toMatchObject({ debia: '10000', diferencia: '-1000' });
    expect(await hay('Queso')).toBe('9000');
    const { peores } = await s.como('Gerente').hace(verResumenDelConteo, { dia: DIA });
    expect(peores).toMatchObject([{ diferencia: '2000' }]);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('dos primeros a la vez: uno es el primero y el otro se compara con él', async () => {
    const queso = await insumo(s, 'Queso', { costoCentavos: 0, desde: a(0) });
    const cuenta = (quien: Quien, cuantas: string, minuto: number, senas = {}) =>
      s.como(quien, { ahora: a(minuto), ...senas }).hace(anotarConteo, {
        insumoId: queso,
        partes: [{ presentacionId: null, cuantas }],
        hechoEn: a(minuto).toISOString(),
      });
    const contados = await mientrasGuarda(
      (antesDeGuardar) => cuenta('Gerente', '1000', 5, { antesDeGuardar }),
      () => cuenta('Dueña', '900', 6),
    );
    expect(contados).toMatchObject([{ primero: true }, { primero: false, debia: '1000', diferencia: '-100' }]);
    expect(await hay('Queso')).toBe('900');
  });

  it('explicar lo que faltó lo pasa a merma sin mover lo contado, una sola vez', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', costoCentavos: 10_000, contado: true, desde: a(0) });
    const conteo = await contar(queso, '800', 10);
    const explicar = () =>
      s.como('Cocinero', { ahora: a(12) }).intenta(explicarDiferencia, {
        operacionId: conteo.operacionId,
        motivoId: 'caducado',
      });
    expect(await explicar()).toMatchObject({ ok: true });
    expect(await hay('Queso')).toBe('800');
    expect((await s.como('Gerente').hace(verResumenDelConteo, { dia: DIA })).faltaCentavos).toBe(0);
    expect(await explicar()).toMatchObject(regla('INVENTARIO_INVALIDO'));
    const { movimientos } = await s.como('Gerente').hace(verMovimientos, { insumoId: queso });
    expect(movimientos.filter((uno) => uno.tipo === 'merma')).toMatchObject([
      { cantidad: '-200', de: { texto: 'Caducado' } },
    ]);
  });

  it('propone primero lo que está en negativo, y no dice cuánto debería haber', async () => {
    const queso = await insumo(s, 'Queso', { hay: '100', desde: a(0) });
    await insumo(s, 'Aceite', { hay: '9000', costoCentavos: 90_000, desde: a(0) });
    await mermar(queso, '300', 5);
    const lista = await s.como('Cocinero').hace(verPorContar, {});
    expect(lista.hoy.map((uno) => uno.nombre)).toEqual(['Queso', 'Aceite']);
    expect(lista.lugares).toMatchObject([{ id: null, nombre: 'Sin lugar' }]);
    expect(JSON.stringify(lista)).not.toMatch(/existencia|debia|-200/);
  });
});

describe('la historia de un insumo', () => {
  const historia = async (insumoId: string, sigue: string | null = null) =>
    s.como('Gerente', { ahora: a(60) }).hace(verMovimientos, { insumoId, sigue });

  it('un conteo deshecho sigue diciendo lo que se contó, y lo que se deshizo va después', async () => {
    // Uno solo saldría bien la mitad de las veces: los dos traen la misma hora.
    for (const nombre of ['Harina', 'Sal', 'Azúcar', 'Arroz', 'Frijol', 'Avena']) {
      const id = await insumo(s, nombre, { hay: '4000', desde: a(0) });
      const { operacionId } = await contar(id, '3500', 10);
      await deshacer(operacionId, 12);
      expect((await historia(id)).movimientos).toMatchObject([
        { tipo: 'deshecho', cantidad: '500', quedo: '4000' },
        { tipo: 'conteo', cantidad: '-500', quedo: '3500', deshecho: true },
        { tipo: 'entrada', cantidad: '4000', quedo: '4000' },
      ]);
    }
  });

  it('por páginas no se repite ni se brinca nada, aunque dos traigan la misma hora', async () => {
    const id = await insumo(s, 'Harina', { hay: '4000', desde: a(0) });
    for (let vez = 1; vez <= 21; vez += 1) {
      const { operacionId } = await contar(id, String(4000 - vez), vez);
      await deshacer(operacionId, 30);
    }
    const primera = await historia(id);
    const segunda = await historia(id, primera.sigue);
    expect([primera.movimientos.length, segunda.movimientos.length, segunda.sigue]).toEqual([40, 3, null]);
    const todos = [...primera.movimientos, ...segunda.movimientos];
    expect(new Set(todos.map((uno) => uno.id)).size).toBe(43);
    // Cada «quedó» es el del renglón de abajo más lo suyo.
    const [, ...deAbajo] = todos.map((uno) => Number(uno.quedo));
    expect(todos.map((uno) => Number(uno.quedo) - Number(uno.cantidad))).toEqual([...deAbajo, 0]);
  });
});

describe('merma, consumo y entrada', () => {
  it('la merma de un platillo saca sus insumos, y más de lo que hay se acepta', async () => {
    const carne = await insumo(s, 'Carne', { hay: '300', costoCentavos: 6_000, desde: a(0) });
    await receta(s, 'Arrachera', [[carne, '200']]);
    const tirar = (quien: Quien, cantidad: string) =>
      s.como(quien).hace(registrarMerma, {
        que: { tipo: 'platillo', id: s.platillo('Arrachera') },
        cantidad,
        motivoId: 'platillo_rehecho',
        nota: 'Se cayó',
        hechoEn: new Date().toISOString(),
      });
    // La cocina cuenta a ciegas y no ve costos: a ella no se le dice ninguno de los dos.
    expect(await tirar('Cocinero', '1')).toMatchObject({ valorCentavos: null, quedo: [] });
    const hecho = await tirar('Gerente', '1');
    expect(hecho).toMatchObject({ valorCentavos: 4_000, quedo: [{ nombre: 'Carne', existencia: '-100' }] });
    expect(
      await s.como('Cocinero').intenta(registrarMerma, {
        que: { tipo: 'platillo', id: s.platillo('Sopa') },
        cantidad: '1',
        motivoId: 'caducado',
        nota: null,
        hechoEn: new Date().toISOString(),
      }),
    ).toMatchObject(regla('INVENTARIO_INVALIDO'));
  });

  it('el consumo lo anota gerencia, o cocina con su PIN', async () => {
    const pan = await insumo(s, 'Pan', { unidad: 'pieza', hay: '20', desde: a(0) });
    const entrada = {
      que: { tipo: 'insumo', id: pan },
      cantidad: '3',
      para: 'personal',
      nota: null,
      hechoEn: new Date().toISOString(),
    };
    expect(await s.como('Cocinero').intenta(registrarConsumo, entrada)).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await s.como('Cocinero', { autoriza: 'Gerente' }).intenta(registrarConsumo, entrada)).toMatchObject({
      ok: true,
      datos: { quedo: [] },
    });
    expect(await hay('Pan')).toBe('17');
  });

  it('una entrada con costo entra al promedio; deshacerla regresa los dos', async () => {
    const cafe = await insumo(s, 'Café', { hay: '1000', costoCentavos: 20_000, desde: a(0) });
    const entrada = await s.como('Gerente').hace(registrarEntrada, {
      insumoId: cafe,
      cantidad: '1000',
      costoCentavos: 30_000,
      nota: null,
      hechoEn: new Date().toISOString(),
    });
    const ver = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Café');
    expect(await ver()).toMatchObject({ existencia: '2000', costo: 250_000, valorCentavos: 50_000 });
    await s.como('Gerente').hace(deshacerOperacion, { operacionId: entrada.operacionId });
    expect(await ver()).toMatchObject({ existencia: '1000', costo: 200_000 });
  });

  it('si después entró otra con otro costo, deshacer la primera no le quita el suyo', async () => {
    const cafe = await insumo(s, 'Café', { hay: '1000', costoCentavos: 20_000, desde: a(0) });
    const entra = (costoCentavos: number) =>
      s.como('Gerente').hace(registrarEntrada, {
        insumoId: cafe,
        cantidad: '1000',
        costoCentavos,
        nota: null,
        hechoEn: new Date().toISOString(),
      });
    const ver = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Café');
    const { operacionId } = await entra(30_000);
    await entra(40_000);
    const { costo } = await ver();
    await s.como('Gerente').hace(deshacerOperacion, { operacionId });
    expect(await ver()).toMatchObject({ existencia: '2000', costo });
  });

  it('lo deshace solo quien lo hizo en media hora; después o si fue otro, con gerencia', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', desde: a(0) });
    const merma = async (minuto: number) =>
      s.como('Cocinero', { ahora: a(minuto) }).hace(registrarMerma, {
        que: { tipo: 'insumo', id: queso },
        cantidad: '10',
        motivoId: 'caducado',
        nota: null,
        hechoEn: a(minuto).toISOString(),
      });
    const { operacionId } = await merma(10);
    const intentar = (minuto: number, senas = {}) =>
      s.como('Cocinero', { ahora: a(minuto), ...senas }).intenta(deshacerOperacion, { operacionId });
    expect(await intentar(41)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await s.como('Cajero', { ahora: a(11) }).intenta(deshacerOperacion, { operacionId })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await intentar(39, { aparato: 'alla' })).toMatchObject(regla('INVENTARIO_INVALIDO'));
    expect(await intentar(39)).toMatchObject({ ok: true });
    expect(await intentar(39)).toMatchObject(regla('INVENTARIO_INVALIDO'));
    const otra = await merma(50);
    await expect(
      s
        .como('Cocinero', { ahora: a(200), autoriza: 'Gerente' })
        .hace(deshacerOperacion, { operacionId: otra.operacionId }),
    ).resolves.toMatchObject({ deshacer: { no: expect.any(String) } });
    expect(await hay('Queso')).toBe('1000');
  });

  it('los motivos son los de un restaurante, y el más usado va primero', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', desde: a(0) });
    await mermar(queso, '1', 1);
    const { motivos } = await s.como('Cocinero').hace(verMotivos, {});
    expect(motivos[0]).toEqual({ id: 'caducado', nombre: 'Caducado' });
    expect(motivos.map((uno) => uno.id)).toContain('platillo_rehecho');
    expect(motivos.map((uno) => uno.id)).not.toContain('retazo_invendible');
  });

  it('cuántas veces este mes en esta sucursal: a quien lleva el almacén, y sin lo que se deshizo', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', desde: a(0) });
    await mermar(queso, '1', 1);
    await mermar(queso, '2', 2);
    const una = await s.como('Cocinero', { ahora: a(3) }).hace(registrarMerma, {
      que: { tipo: 'insumo', id: queso },
      cantidad: '3',
      motivoId: 'caducado',
      nota: null,
      hechoEn: a(3).toISOString(),
    });
    await s.como('Cocinero', { ahora: a(4) }).hace(deshacerOperacion, { operacionId: una.operacionId });
    const veces = async (quien: 'Gerente' | 'Cocinero', senas: OtrasSenas = {}) =>
      (await s.como(quien, { ahora: a(5), ...senas }).hace(verMotivos, { con: 'veces' })).motivos.find((uno) => uno.id === 'caducado');
    expect(await veces('Gerente')).toEqual({ id: 'caducado', nombre: 'Caducado', veces: 2 });
    expect(await veces('Gerente', { aparato: 'alla' })).toMatchObject({ veces: 0 });
    const elMesQueEntra = new Date(a(5).getTime() + 32 * 86_400_000);
    expect(await veces('Gerente', { ahora: elMesQueEntra })).toMatchObject({ veces: 0 });
    // La cocina cuenta a ciegas: no se entera de cuánto se tira.
    expect(await veces('Cocinero')).toEqual({ id: 'caducado', nombre: 'Caducado' });
  });
});

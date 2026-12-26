import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { deshacerOperacion } from '../inventario/deshacer.ts';
import { verInventario } from '../inventario/ver.ts';
import { insumo, llamado, receta } from '../pruebas/almacen.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from './costo.ts';
import { guardarPreparacion, guardarReceta } from './guardar.ts';
import { recetasPorEscribir, verPreparaciones, verReceta } from './ver.ts';

/** Las recetas: lo que lleva un platillo, lo que cuesta y para cuántos alcanza. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const siempre = { mermaPb: 0, cuando: 'siempre' } as const;
const lleva = (id: string, cantidad: string, demas = {}) => ({
  de: { tipo: 'insumo' as const, id },
  cantidad,
  ...siempre,
  ...demas,
});
const conSalsa = (id: string, cantidad: string) => ({
  de: { tipo: 'preparacion' as const, id },
  cantidad,
  ...siempre,
});
const platillo = (nombre: string) => ({ tipo: 'platillo' as const, id: s.platillo(nombre) });
const preparacion = (nombre: string, rinde: string) =>
  gerente().hace(guardarPreparacion, { id: null, nombre, unidad: 'g', rinde });
const escribir = (
  de: { readonly tipo: 'platillo' | 'preparacion'; readonly id: string },
  renglones: readonly ReturnType<typeof lleva | typeof conSalsa>[],
  demas = {},
) => gerente().intenta(guardarReceta, { de, version: 1, rinde: '1', renglones, ...demas });

describe('la receta de un platillo', () => {
  it('dice cuánto cuesta, qué queda y para cuántos alcanza', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000', costoCentavos: 20_000 });
    const tortilla = await insumo(s, 'Tortilla', { unidad: 'pieza', hay: '30', costoCentavos: 3_000 });
    const hecha = await escribir(platillo('Tacos'), [
      // 160 g al plato con 20 % de merma son 200 g del almacén.
      lleva(carne, '160', { mermaPb: 2_000 }),
      lleva(tortilla, '3'),
    ]);
    expect(hecha).toMatchObject({
      ok: true,
      datos: {
        de: { nombre: 'Tacos' },
        costoCentavos: 4_300,
        precioCentavos: 17_201,
        margenPb: 7_500,
        margenDeSuSeccionPb: null,
        alcanzaPara: 5,
        seAcabaPrimero: { nombre: 'Carne' },
        sinCosto: [],
        version: 2,
        renglones: [
          { cantidad: '160', costoCentavos: 4_000, de: { insumo: { nombre: 'Carne', existencia: '1000' } } },
          { cantidad: '3', costoCentavos: 300 },
        ],
      },
    });
    await receta(s, 'Arrachera', [[carne, '385']]);
    expect(await gerente().hace(verReceta, platillo('Tacos'))).toMatchObject({ margenDeSuSeccionPb: 8_000 });
  });

  it('escrita para cuatro, se guarda lo de una y se enseña lo que se escribió', async () => {
    const arroz = await insumo(s, 'Arroz', { hay: '1000', costoCentavos: 4_000 });
    await escribir(platillo('Sopa'), [lleva(arroz, '100')], { rinde: '3' });
    expect(await gerente().hace(verReceta, platillo('Sopa'))).toMatchObject({
      rinde: '3',
      renglones: [{ cantidad: '100', costoCentavos: 400 }],
      costoCentavos: 133,
      alcanzaPara: 30,
    });
  });

  it('sin costo no se suma a medias; y lo gratis sí es cero', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000', costoCentavos: 20_000 });
    const agua = await insumo(s, 'Agua de la llave', { unidad: 'ml', llevaCuenta: false });
    await escribir(platillo('Sopa'), [lleva(carne, '100'), lleva(agua, '300')]);
    const ver = () => gerente().hace(verReceta, platillo('Sopa'));
    expect(await ver()).toMatchObject({ costoCentavos: null, margenPb: null, sinCosto: ['Agua de la llave'] });
    const puesto = await gerente().hace(ponerCosto, { insumoId: agua, centavos: 0, por: '1000' });
    expect(await ver()).toMatchObject({ costoCentavos: 2_000, sinCosto: [], alcanzaPara: 10 });
    await gerente().hace(deshacerOperacion, { operacionId: puesto.operacionId });
    expect(await ver()).toMatchObject({ costoCentavos: null });
  });

  it('dos que cambian el mismo costo: el segundo se entera, y no se guarda encima', async () => {
    const queso = await insumo(s, 'Queso', { hay: '1000', costoCentavos: 20_000 });
    const poner = (centavos: number, antes?: number | null, quien: 'Gerente' | 'Dueña' = 'Gerente') =>
      s.como(quien).intenta(ponerCosto, { insumoId: queso, centavos, por: '1000', antes });
    const costo = async () => llamado((await gerente().hace(verInventario, {})).insumos, 'Queso').costo;
    expect(await poner(25_000, 200_000)).toMatchObject({ ok: true });
    expect(await poner(30_000, 200_000, 'Dueña')).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await poner(30_000, null, 'Dueña')).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await costo()).toBe(250_000);
    expect(await poner(30_000, 250_000, 'Dueña')).toMatchObject({ ok: true });
    // Sin decir cuál se veía, como hasta ahora.
    expect(await poner(35_000)).toMatchObject({ ok: true });
    expect(await costo()).toBe(350_000);
  });

  it('un insumo nuevo se crea ahí mismo, y si ya había uno con ese nombre se usa', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000' });
    const nuevo = (nombre: string, unidad = 'g') => ({
      de: { tipo: 'nuevo' as const, nombre, unidad },
      cantidad: '10',
      ...siempre,
    });
    const guardar = (renglones: readonly unknown[], version: number) =>
      gerente().intenta(guardarReceta, { de: platillo('Sopa'), version, rinde: '1', renglones });
    expect(await guardar([nuevo('Cilantro'), nuevo('CARNE')], 1)).toMatchObject({
      ok: true,
      datos: {
        renglones: [{ de: { insumo: { nombre: 'Cilantro', costo: null } } }, { de: { insumo: { id: carne } } }],
      },
    });
    expect(await guardar([nuevo('carne', 'pieza')], 2)).toMatchObject(regla('CATALOGO_INVALIDO'));
    expect(await guardar([lleva(carne, '10'), nuevo('Carne')], 2)).toMatchObject(regla('CATALOGO_INVALIDO'));
  });

  it('si alguien la cambió antes, no se pisa; y sólo la escribe gerencia', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000' });
    await receta(s, 'Tacos', [[carne, '100']]);
    expect(await escribir(platillo('Tacos'), [lleva(carne, '50')])).toMatchObject({
      ok: false,
      error: { codigo: 'CONFLICTO_ESTADO', datos: { version: 2 } },
    });
    expect(await s.como('Mesera').intenta(verReceta, platillo('Tacos'))).toMatchObject({
      ok: false,
      error: { codigo: 'SIN_PERMISO' },
    });
  });
});

describe('las preparaciones', () => {
  it('se escriben una vez, van dentro de otra y gastan sus insumos', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '10000', costoCentavos: 20_000 });
    const chile = await insumo(s, 'Chile', { hay: '1000', costoCentavos: 10_000 });
    const salsa = await preparacion('Salsa roja', '1000');
    const adobo = await preparacion('Adobo', '500');
    await escribir({ tipo: 'preparacion', id: salsa.id }, [lleva(jitomate, '1200'), lleva(chile, '100')], {
      rinde: '1000',
    });
    await escribir({ tipo: 'preparacion', id: adobo.id }, [conSalsa(salsa.id, '250'), lleva(chile, '50')], {
      rinde: '500',
    });
    // La tanda de salsa cuesta $34; la cuarta parte, $8.50. Con $5 de chile, el adobo sale en $13.50.
    expect((await gerente().hace(verPreparaciones, {})).preparaciones).toMatchObject([
      { nombre: 'Adobo', costoDeLaTandaCentavos: 1_350 },
      { nombre: 'Salsa roja', costoDeLaTandaCentavos: 3_400 },
    ]);
    await escribir(platillo('Tacos'), [conSalsa(adobo.id, '100')]);
    expect(await gerente().hace(verReceta, platillo('Tacos'))).toMatchObject({
      costoCentavos: 270,
      // 15 g de chile por orden, y hay mil.
      alcanzaPara: 66,
      seAcabaPrimero: { nombre: 'Chile' },
    });
    const { insumos } = await gerente().hace(verInventario, {});
    expect(llamado(insumos, 'Chile').loUsan).toEqual([
      { platilloId: s.platillo('Tacos'), nombre: 'Tacos', alcanzaPara: 66 },
    ]);
  });

  it('una dentro de otra, hasta ocho: más hondo ya no se cuenta lo que gasta', async () => {
    const chile = await insumo(s, 'Chile', { hay: '1000', costoCentavos: 1_000 });
    let anterior = await preparacion('Salsa 1', '1');
    await escribir({ tipo: 'preparacion', id: anterior.id }, [lleva(chile, '1')]);
    const meter = async (cual: number) => {
      const esta = await preparacion(`Salsa ${String(cual)}`, '1');
      const guardada = await escribir({ tipo: 'preparacion', id: esta.id }, [conSalsa(anterior.id, '1')]);
      if (guardada.ok) anterior = esta;
      return guardada;
    };
    for (const cual of [2, 3, 4, 5, 6, 7, 8]) expect(await meter(cual)).toMatchObject({ ok: true });
    expect(await meter(9)).toMatchObject({
      error: { mensaje: 'Salsa 8 ya lleva demasiadas preparaciones una dentro de otra.' },
    });
    expect(await escribir(platillo('Tacos'), [conSalsa(anterior.id, '100')])).toMatchObject({
      datos: { costoCentavos: 100, sinCosto: [] },
    });
  });

  it('ninguna puede llevarse a sí misma, ni dando la vuelta', async () => {
    const [masa, relleno] = [await preparacion('Masa', '100'), await preparacion('Relleno', '100')];
    const guardar = (en: string, lleva_: string) =>
      escribir({ tipo: 'preparacion', id: en }, [conSalsa(lleva_, '10')], { rinde: '100' });
    expect(await guardar(masa.id, masa.id)).toMatchObject(regla('CATALOGO_INVALIDO'));
    expect(await guardar(masa.id, relleno.id)).toMatchObject({ ok: true });
    expect(await guardar(relleno.id, masa.id)).toMatchObject({
      error: { mensaje: 'Masa ya lleva Relleno: no puede ir también dentro.' },
    });
  });

  it('dos no se llaman igual, y su medida no cambia si ya va en otra', async () => {
    const salsa = await preparacion('Salsa verde', '100');
    const guardar = (cambios: object) =>
      gerente().intenta(guardarPreparacion, { id: null, nombre: 'salsa  VERDE', unidad: 'g', rinde: '5', ...cambios });
    expect(await guardar({})).toMatchObject(regla('CATALOGO_INVALIDO'));
    expect(await guardar({ id: salsa.id, unidad: 'ml' })).toMatchObject({ ok: true, datos: { version: 2 } });
    await escribir(platillo('Sopa'), [conSalsa(salsa.id, '10')]);
    expect(await guardar({ id: salsa.id, unidad: 'g' })).toMatchObject(regla('CATALOGO_INVALIDO'));
  });
});

it('por escribir: lo que se vende y no tiene receta, lo más vendido primero', async () => {
  const carne = await insumo(s, 'Carne', { hay: '1000' });
  await receta(s, 'Agua', [[carne, '200']]);
  await atender(s, 1, [['Sopa'], ['Tacos', 3], ['Agua', 5]]);
  expect(await gerente().hace(recetasPorEscribir, {})).toEqual({
    platillos: [
      { id: s.platillo('Tacos'), nombre: 'Tacos', vendidosEnTreintaDias: 3 },
      { id: s.platillo('Sopa'), nombre: 'Sopa', vendidosEnTreintaDias: 1 },
    ],
  });
});

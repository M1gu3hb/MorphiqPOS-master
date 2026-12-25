import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verInventario } from '../inventario/ver.ts';
import { insumo, llamado } from '../pruebas/almacen.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from './costo.ts';
import { guardarReceta } from './guardar.ts';
import { recetasPorEscribir, verReceta } from './ver.ts';

/** Lo que en el motor viejo se vende por kilo o por copa: sin receta, descuenta un solo insumo. Aquí se lee como la suya. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const ver = (nombre: string) => gerente().hace(verReceta, { tipo: 'platillo', id: s.platillo(nombre) });

/** Como lo dejó el motor viejo. */
const viejo = async (nombre: string, insumoId: string, como: Readonly<Record<string, unknown>>): Promise<void> => {
  const { numUpdatedRows } = await obtenerDb()
    .updateTable('productos')
    .set({ estrategia_consumo: 'insumo_base', insumo_base_id: insumoId, ...como })
    .where('id', '=', s.platillo(nombre))
    .executeTakeFirstOrThrow();
  expect(numUpdatedRows).toBe(1n);
};
const porMedida = (unidad: string, precio: bigint) => ({
  tipo_venta: 'variable_medida', unidad_variable: unidad, precio_por_unidad_variable_centavos: precio, precio_venta_centavos: 0n,
});
const COPA = {
  tipo_venta: 'porcion_contenedor', capacidad_contenedor_ml: '750', porciones_por_contenedor: '25', ml_por_porcion: '30',
  precio_por_porcion_centavos: 9_000n, precio_venta_centavos: 0n,
};

describe('lo que descuenta un solo insumo', () => {
  it.each([
    ['el kilo', 'g', 'kg', 48_000n],
    ['el gramo', 'g', 'g', 48n],
    ['el litro', 'ml', 'l', 48_000n],
    ['el mililitro', 'ml', 'ml', 48n],
  ] as const)('por peso con el precio por %s: la receta es de un kilo o un litro', async (_, unidad, vende, precio) => {
    const barbacoa = await insumo(s, 'Barbacoa', { unidad, hay: '2500', costoCentavos: 30_000 });
    await viejo('Tacos', barbacoa, porMedida(vende, precio));
    expect(await ver('Tacos')).toMatchObject({
      renglones: [{ de: { insumo: { id: barbacoa } }, cantidad: '1000', mermaPb: 0, cuando: 'siempre', costoCentavos: 12_000 }],
      costoCentavos: 12_000,
      precioCentavos: 48_000,
      margenPb: 7_500,
      alcanzaPara: 2,
      seAcabaPrimero: { nombre: 'Barbacoa' },
    });
  });

  it('por copa: los mililitros de una', async () => {
    const tequila = await insumo(s, 'Tequila', { unidad: 'ml', hay: '750', costoCentavos: 37_500 });
    await viejo('Agua', tequila, COPA);
    expect(await ver('Agua')).toMatchObject({
      renglones: [{ cantidad: '30' }], costoCentavos: 1_500, precioCentavos: 9_000, margenPb: 8_333, alcanzaPara: 25,
    });
  });

  it('sin costo del insumo no se inventa: dice cuál falta, y al ponerlo ya sale', async () => {
    const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000' });
    await viejo('Tacos', queso, porMedida('kg', 48_000n));
    expect(await ver('Tacos')).toMatchObject({ costoCentavos: null, margenPb: null, sinCosto: ['Queso Oaxaca'] });
    await gerente().hace(ponerCosto, { insumoId: queso, centavos: 18_000, por: '1000' });
    expect(await ver('Tacos')).toMatchObject({ costoCentavos: 18_000, sinCosto: [] });
  });

  it('si las unidades no se entienden entre sí, es que no se sabe: ni costo ni gasto', async () => {
    const pieza = await insumo(s, 'Pollo entero', { unidad: 'pieza', hay: '10', costoCentavos: 90_000 });
    await viejo('Tacos', pieza, porMedida('kg', 48_000n));
    await viejo('Agua', pieza, COPA);
    for (const nombre of ['Tacos', 'Agua']) expect(await ver(nombre)).toMatchObject({ renglones: [], costoCentavos: null, alcanzaPara: null });
  });

  it('si se le escribe receta, manda la receta; si se le quita, vuelve su insumo', async () => {
    const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
    const chile = await insumo(s, 'Chile', { hay: '1000', costoCentavos: 5_000 });
    await viejo('Tacos', queso, porMedida('kg', 48_000n));
    const escribir = async (cantidades: readonly string[]) =>
      gerente().hace(guardarReceta, {
        de: { tipo: 'platillo', id: s.platillo('Tacos') },
        version: (await ver('Tacos')).version,
        rinde: '1',
        renglones: cantidades.map((cantidad) => ({ de: { tipo: 'insumo' as const, id: chile }, cantidad, mermaPb: 0, cuando: 'siempre' as const })),
      });
    await escribir(['200']);
    expect(await ver('Tacos')).toMatchObject({ renglones: [{ de: { insumo: { id: chile } }, cantidad: '200' }], costoCentavos: 1_000 });
    await escribir([]);
    expect(await ver('Tacos')).toMatchObject({ renglones: [{ de: { insumo: { id: queso } } }], costoCentavos: 18_000 });
  });

  it('el almacén dice que ese platillo lo usa, y ya no sale entre los que faltan de escribir', async () => {
    const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
    await atender(s, 1, [['Tacos', 1], ['Sopa', 1]]);
    const faltan = async () => (await gerente().hace(recetasPorEscribir, {})).platillos.map(({ nombre }) => nombre).sort();
    expect(await faltan()).toEqual(['Sopa', 'Tacos']);
    await viejo('Tacos', queso, porMedida('kg', 48_000n));
    expect(await faltan()).toEqual(['Sopa']);
    const { insumos } = await gerente().hace(verInventario, {});
    expect(llamado(insumos, 'Queso Oaxaca')).toMatchObject({ loUsan: [{ nombre: 'Tacos', alcanzaPara: 1 }] });
  });
});

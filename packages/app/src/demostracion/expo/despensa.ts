import { repoExpo } from '@morphiqpos/data';

import { guardarGrupo } from '../../carta/grupos.ts';
import { verCartaParaEditar } from '../../carta/ver.ts';
import { guardarProveedor } from '../../compras/proveedores.ts';
import { guardarInsumo } from '../../inventario/insumos.ts';
import { guardarPreparacion, guardarReceta } from '../../recetas/guardar.ts';
import {
  EXTRAS,
  INSUMOS,
  leerReceta,
  PREPARACIONES,
  PROVEEDORES,
  RECETAS,
  type ClaveDeInsumo,
  type ClaveDePreparacion,
  type ClaveDeProveedor,
  type Insumo,
} from './almacen-inventado.ts';
import { masTarde, type Calendario } from './calendario.ts';
import type { Como, Taller } from './taller.ts';

/** El almacén: quién trae cada cosa, cómo se compra, con qué se hace cada platillo y qué gasta de más cada extra. */

export const pasosDeLaDespensa =
  Object.keys(PROVEEDORES).length + Object.keys(INSUMOS).length + Object.keys(PREPARACIONES).length * 2 + Object.keys(RECETAS).length + 1;

interface Guardado {
  readonly id: string;
}
interface InsumoGuardado extends Guardado {
  readonly presentaciones: readonly { readonly id: string; readonly nombre: string }[];
}

export const llaves = <K extends string>(de: Readonly<Record<K, unknown>>): readonly K[] => Object.keys(de) as K[];

export const proveedorDe = (taller: Taller, clave: ClaveDeProveedor): string => taller.dio<Guardado>(`proveedor:${clave}`).id;
export const insumoDe = (taller: Taller, clave: ClaveDeInsumo): string => taller.dio<InsumoGuardado>(`insumo:${clave}`).id;

/** Como se compra de siempre. */
export function presentacionDe(taller: Taller, clave: ClaveDeInsumo): { readonly id: string | null; readonly nombre: string; readonly trae: string } {
  const { presentacion, cuanto } = INSUMOS[clave];
  const suya = taller.dio<InsumoGuardado>(`insumo:${clave}`).presentaciones.find(({ nombre }) => nombre === presentacion);
  return { id: suya?.id ?? null, nombre: presentacion, trae: String(cuanto) };
}

export async function llenarLaDespensa(taller: Taller, calendario: Calendario): Promise<void> {
  const { gerente } = taller.negocio.equipo;
  const como = { quien: gerente, en: calendario.a(calendario.inicio, '10:20') };

  for (const clave of llaves(PROVEEDORES)) {
    const { nombre, telefono, contacto, vieneLos, diasDeCredito } = PROVEEDORES[clave];
    await taller.hace(`proveedor:${clave}`, guardarProveedor, { id: null, version: null, nombre, telefono, contacto, vieneLos: [...vieneLos], diasDeCredito }, como);
  }
  for (const clave of llaves(INSUMOS)) await guardarUno(taller, clave, como);

  const aLasOnce = { ...como, en: masTarde(como.en, 40) };
  for (const clave of llaves(PREPARACIONES)) {
    const { nombre, rinde, lleva } = PREPARACIONES[clave];
    const { id, version } = await taller.hace(`preparacion:${clave}`, guardarPreparacion, { id: null, version: null, nombre, unidad: 'g', rinde: String(rinde) }, aLasOnce);
    await taller.hace(
      `receta:@${clave}`,
      guardarReceta,
      { de: { tipo: 'preparacion', id }, version, rinde: String(rinde), renglones: renglonesDe(taller, lleva) },
      aLasOnce,
    );
  }
  await escribirRecetas(taller, aLasOnce);
  await gastarLosExtras(taller, aLasOnce);
}

async function guardarUno(taller: Taller, clave: ClaveDeInsumo, como: Como): Promise<void> {
  const { nombre, unidad, categoria, trae, presentacion, cuanto, minimo, llevaCuenta }: Insumo = INSUMOS[clave];
  await taller.hace(
    `insumo:${clave}`,
    guardarInsumo,
    {
      id: null,
      version: null,
      nombre,
      unidad,
      categoria,
      lugarId: null,
      proveedorId: proveedorDe(taller, trae),
      presentaciones: [{ nombre: presentacion, trae: String(cuanto) }],
      minimo: minimo === null ? null : String(minimo),
      llevaCuenta,
    },
    como,
  );
}

const renglonesDe = (taller: Taller, lleva: string) =>
  leerReceta(lleva).map(({ clave, esPreparacion, cantidad, mermaPb, cuando }) => ({
    de: esPreparacion
      ? { tipo: 'preparacion' as const, id: taller.dio<Guardado>(`preparacion:${clave as ClaveDePreparacion}`).id }
      : { tipo: 'insumo' as const, id: insumoDe(taller, clave as ClaveDeInsumo) },
    cantidad,
    mermaPb,
    cuando,
  }));

/** Sólo a los de la carta que se conocen. Si Miguel agregó otro, se queda como lo dejó. */
async function escribirRecetas(taller: Taller, como: Como): Promise<void> {
  const carta = await taller.lee((tx) => repoExpo.loQueSeVende(tx, taller.negocio.id));
  for (const { id, nombre, version } of carta) {
    const lleva = RECETAS[nombre];
    if (lleva === undefined) continue;
    await taller.hace(`receta:${id}`, guardarReceta, { de: { tipo: 'platillo', id }, version, rinde: '1', renglones: renglonesDe(taller, lleva) }, como);
  }
}

async function gastarLosExtras(taller: Taller, como: Como): Promise<void> {
  if (taller.hecho('extras')) return;
  const { grupos } = await taller.ve(verCartaParaEditar, {}, como);
  const extras = grupos.find(({ opciones }) => opciones.some(({ nombre }) => nombre in EXTRAS));
  if (extras === undefined) return;
  const { id, version, nombre, minimo, maximo, opciones } = extras;
  await taller.hace(
    'extras',
    guardarGrupo,
    {
      id,
      version,
      nombre,
      minimo,
      maximo,
      soloEn: null,
      opciones: opciones.map((una) => ({
        id: una.id,
        nombre: una.nombre,
        precioCentavos: una.precioCentavos,
        gasta: leerExtra(una.nombre).map(({ clave, cantidad }) => ({ insumoId: insumoDe(taller, clave as ClaveDeInsumo), cantidad })),
      })),
    },
    como,
  );
}

const leerExtra = (nombre: string) => {
  const lleva = EXTRAS[nombre];
  return lleva === undefined ? [] : leerReceta(lleva);
};

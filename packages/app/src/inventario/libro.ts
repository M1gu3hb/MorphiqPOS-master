import type { InsumoCorto, UnidadBase } from '@morphiqpos/contracts';
import { repoInsumos, repoInventario, repoRecetas, type Transaccion } from '@morphiqpos/data';
import { gastaDe, nivelDe, type Cantidad, type Insumo, type Libro, type Renglon } from '@morphiqpos/domain/inventario';

import type { Ajustes } from '../ajustes.ts';
import { gastoDiario, pasaEn, ritmoDe } from './ritmo.ts';

/** Todo lo que se sabe del almacén de una sucursal, de una vez: insumos, recetas, preparaciones y lo que se gasta. */
export interface Almacen {
  readonly insumos: readonly repoInsumos.InsumoGuardado[];
  readonly porId: ReadonlyMap<string, repoInsumos.InsumoGuardado>;
  readonly preparaciones: readonly repoRecetas.PreparacionGuardada[];
  /** Como lo entienden las cuentas del dominio. */
  readonly libro: Libro;
  /** Lo que se va de un insumo en un día normal, o nulo. */
  readonly gastoDe: (insumoId: string) => Cantidad | null;
  readonly corto: (insumo: repoInsumos.InsumoGuardado) => InsumoCorto;
}

const comoRenglon = (uno: repoRecetas.RenglonGuardado): Renglon => ({
  de: uno.de,
  id: uno.cosaId,
  cantidad: uno.cantidad,
  mermaPb: uno.mermaPb,
  cuando: uno.cuando,
});

/** Un kilo guardado por el motor viejo se queda como está: en un restaurante la base sólo acepta estas tres. */
export const unidadDe = (unidad: string): UnidadBase => {
  if (unidad === 'g' || unidad === 'ml' || unidad === 'pieza') return unidad;
  throw new Error(`Un insumo se mide en «${unidad}», y un restaurante sólo usa g, ml o pieza.`);
};

const comoInsumo = (uno: repoInsumos.InsumoGuardado): Insumo => ({
  id: uno.id,
  nombre: uno.nombre,
  unidad: unidadDe(uno.unidad),
  existencia: uno.existencia,
  costo: uno.costo,
  minimo: uno.minimo,
});

/** Lo que hace falta para las cuentas de una receta. Sin platillos: todas. */
export async function leerLibro(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  productoIds: readonly string[] | null = null,
): Promise<{
  readonly insumos: readonly repoInsumos.InsumoGuardado[];
  readonly preparaciones: readonly repoRecetas.PreparacionGuardada[];
  readonly recetas: ReadonlyMap<string, readonly repoRecetas.RenglonGuardado[]>;
  readonly libro: Libro;
}> {
  const insumos = await repoInsumos.leerInsumos(tx, organizacionId, sucursalId);
  const preparaciones = await repoRecetas.leerPreparaciones(tx, organizacionId);
  const recetas = await repoRecetas.leerRecetas(tx, organizacionId, productoIds);
  return {
    insumos,
    preparaciones,
    recetas,
    libro: {
      insumos: insumos.map(comoInsumo),
      preparaciones: preparaciones.map((una) => ({
        id: una.id,
        nombre: una.nombre,
        unidad: unidadDe(una.unidad),
        rinde: una.rinde,
        renglones: una.renglones.map(comoRenglon),
      })),
      recetas: Object.fromEntries([...recetas].map(([id, suyos]) => [id, suyos.map(comoRenglon)])),
    },
  };
}

export async function leerAlmacen(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ajustes: Ajustes,
): Promise<Almacen> {
  const { insumos, preparaciones, libro } = await leerLibro(tx, organizacionId, sucursalId);
  const gastos = await repoInventario.loGastado(tx, organizacionId, sucursalId, ajustes);
  const vinieron = await repoInventario.yaVinieron(tx, organizacionId, sucursalId, ajustes.hoy);
  const gastoDe = (insumoId: string) => gastoDiario(gastos.gastado.get(insumoId), gastos);
  return {
    insumos,
    porId: new Map(insumos.map((uno) => [uno.id, uno])),
    preparaciones,
    libro,
    gastoDe,
    corto: (uno) => ({
      id: uno.id,
      nombre: uno.nombre,
      unidad: unidadDe(uno.unidad),
      existencia: uno.existencia,
      costo: uno.costo,
      nivel: nivelDe(
        uno,
        // Si hoy ya trajo lo suyo, lo que hay tiene que durar hasta la otra vez.
        ritmoDe(gastoDe(uno.id), pasaEn(uno.proveedor?.pasa, ajustes.hoy, vinieron.has(uno.proveedor?.id ?? '') ? 1 : 0)),
      ),
    }),
  };
}

/** Qué platillos gastan cada insumo, directo o dentro de una preparación. Se arma una vez para todos. */
export function quienesLoUsan(libro: Libro): ReadonlyMap<string, readonly string[]> {
  const usan = new Map<string, Set<string>>();
  for (const platillo of Object.keys(libro.recetas)) {
    for (const canal of ['aqui', 'llevar'] as const) {
      for (const insumo of gastaDe(libro, platillo, canal).keys()) {
        usan.set(insumo, (usan.get(insumo) ?? new Set()).add(platillo));
      }
    }
  }
  return new Map([...usan].map(([insumo, platillos]) => [insumo, [...platillos]]));
}

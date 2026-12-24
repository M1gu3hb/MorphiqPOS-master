import type { InsumoEnInventario, UnidadBase } from '@morphiqpos/contracts';
import { obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';

import { anotarConteo } from '../inventario/contar.ts';
import { guardarInsumo } from '../inventario/insumos.ts';
import { registrarEntrada } from '../inventario/mermar.ts';
import { guardarReceta } from '../recetas/guardar.ts';
import type { Servicio } from './servicio.ts';

/** Un almacén con lo que haga falta para la prueba. */

export interface InsumoDePrueba {
  readonly unidad?: UnidadBase;
  /** Lo que hay al empezar. */
  readonly hay?: string;
  /** Lo que costó todo lo que hay. */
  readonly costoCentavos?: number;
  readonly presentaciones?: readonly { readonly nombre: string; readonly trae: string }[];
  readonly llevaCuenta?: boolean;
  readonly minimo?: string;
  /** Lo que había ya se contó una vez: desde ahí, lo que falte o sobre es diferencia. */
  readonly contado?: boolean;
  readonly desde?: Date;
}

/** Lo agrega y, si se dice, mete lo que había. Devuelve su id. */
export async function insumo(
  s: Servicio,
  nombre: string,
  { unidad = 'g', hay, costoCentavos, presentaciones = [], llevaCuenta = true, minimo, contado, desde }: InsumoDePrueba = {},
): Promise<string> {
  const gerente = s.como('Gerente', desde === undefined ? {} : { ahora: desde });
  const { id } = await gerente.hace(guardarInsumo, {
    id: null,
    version: null,
    nombre,
    unidad,
    categoria: null,
    lugarId: null,
    proveedorId: null,
    presentaciones: [...presentaciones],
    minimo: minimo ?? null,
    llevaCuenta,
  });
  if (hay !== undefined) {
    await gerente.hace(registrarEntrada, {
      insumoId: id,
      cantidad: hay,
      costoCentavos: costoCentavos ?? null,
      nota: null,
      hechoEn: (desde ?? new Date()).toISOString(),
    });
  }
  if (contado) {
    await gerente.hace(anotarConteo, {
      insumoId: id,
      partes: [{ presentacionId: null, cuantas: hay ?? '0' }],
      hechoEn: (desde ?? new Date()).toISOString(),
    });
  }
  return id;
}

/** Escribe la receta de un platillo con insumos por su id. */
export const receta = (
  s: Servicio,
  platillo: string,
  lleva: readonly (readonly [insumoId: string, cantidad: string])[],
) =>
  s.como('Gerente').hace(guardarReceta, {
    de: { tipo: 'platillo', id: s.platillo(platillo) },
    version: 1,
    rinde: '1',
    renglones: lleva.map(([id, cantidad]) => ({
      de: { tipo: 'insumo' as const, id },
      cantidad,
      mermaPb: 0,
      cuando: 'siempre' as const,
    })),
  });

export const llamado = (insumos: readonly InsumoEnInventario[], nombre: string): InsumoEnInventario => {
  const uno = insumos.find((otro) => otro.nombre === nombre);
  if (uno === undefined) throw new Error(`No está ${nombre} en el inventario.`);
  return uno;
};

/** La regla de siempre: la suma de los movimientos es la existencia. Devuelve lo que no cuadra. */
export async function noCuadra(s: Servicio): Promise<readonly unknown[]> {
  const { rows } = await sql`
    select i.nombre, e.cantidad, coalesce(sum(m.cantidad), 0) as suma
      from existencias e
      join insumos i on i.id = e.insumo_id
      left join movimientos_stock m on m.almacen_id = e.almacen_id and m.insumo_id = e.insumo_id
     where e.organizacion_id = ${s.negocio.organizacionId}
     group by i.nombre, e.almacen_id, e.insumo_id, e.cantidad
    having e.cantidad <> coalesce(sum(m.cantidad), 0)
  `.execute(obtenerDb());
  return rows;
}

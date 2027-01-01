import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { gruposDe, MEDIDAS, MEDIDAS_A_LA_VISTA, seAgoto, type GrupoDeOpciones, type MedidaGuardada } from './carta.ts';

/** La carta que ve el comensal: lo que se vende por pieza y el negocio enseña en su menú digital. */
export interface PlatilloDelMenu {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly foto: string | null;
  readonly precioCentavos: bigint;
  readonly costoCentavos: bigint;
  readonly medidas: readonly MedidaGuardada[];
  readonly area: string;
  readonly agotado: boolean;
  readonly grupos: readonly GrupoDeOpciones[];
  readonly seccionId: string;
  readonly seccion: string;
}

/** Un platillo (`p`) de una sección (`k`) que el negocio enseña en su menú digital. */
const SE_ENSENA = sql.raw(`k.id = p.categoria_id and k.organizacion_id = p.organizacion_id
  and k.activa and k.tipo = 'producto' and p.activo and p.visible_en_pos and p.visible_en_menu_digital
  and p.destino = 'venta' and p.tipo_venta = 'precio_fijo'`);

/** Los platillos en el orden de la carta, sin las secciones de `fuera` (si están todas, con todas). Con `ids`, sólo ésos. */
export async function leerMenu(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  fuera: readonly string[] = [],
  ids: readonly string[] | null = null,
): Promise<readonly PlatilloDelMenu[]> {
  const { rows } = await sql<PlatilloDelMenu>`
    with visibles as (
      select p.id, k.id = any(${fuera}::uuid[]) as fuera
        from productos p join categorias k on ${SE_ENSENA}
       where p.organizacion_id = ${organizacionId}
    )
    select p.id, p.nombre, p.descripcion, p.imagen_url as foto, p.precio_venta_centavos as "precioCentavos",
           p.costo_unitario_centavos as "costoCentavos", ${MEDIDAS} as medidas, p.area_preparacion as area,
           ${seAgoto(ahora)} as agotado, ${gruposDe(ahora)} as grupos,
           k.id as "seccionId", k.nombre as seccion
      from visibles v
      join productos p on p.id = v.id
      join categorias k on k.id = p.categoria_id
     where (${ids}::uuid[] is null or p.id = any(${ids}::uuid[]))
       and (not v.fuera or not exists (select 1 from visibles where not fuera))
     order by k.orden, k.nombre, k.id, p.orden_en_categoria nulls last, p.nombre, p.id
  `.execute(tx);
  return rows;
}

/** Cambia si cambia algo de lo que el menú enseña; lo que le cuesta al negocio no cuenta. La saca la base, sin que el menú salga de ahí. */
export async function versionDelMenu(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  fuera: readonly string[] = [],
): Promise<string> {
  // Las secciones de `fuera` no cuentan, igual que no salen: ni por ella se sabe que algo de ahí cambió.
  const { rows } = await sql<{ version: string }>`
    with visibles as (
      select p.id, k.id = any(${fuera}::uuid[]) as fuera
        from productos p join categorias k on ${SE_ENSENA}
       where p.organizacion_id = ${organizacionId}
    )
    select md5(coalesce(json_agg(m order by m.lugar)::text, '')) as version
      from (
        select row_number() over (order by k.orden, k.nombre, k.id, p.orden_en_categoria nulls last, p.nombre, p.id) as lugar,
               p.id, p.nombre, p.descripcion, p.imagen_url, p.precio_venta_centavos, ${MEDIDAS_A_LA_VISTA} as medidas,
               ${seAgoto(ahora)} as agotado, ${gruposDe(ahora)} as grupos, k.id as seccion_id, k.nombre as seccion
          from visibles v
          join productos p on p.id = v.id
          join categorias k on k.id = p.categoria_id
         where not v.fuera or not exists (select 1 from visibles where not fuera)
      ) m`.execute(tx);
  return rows[0]?.version ?? '';
}

/** Las secciones con algo que enseñar, en el orden de la carta, y cuántos platillos. */
export async function contarSecciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly nombre: string; readonly platillos: number }[]> {
  const { rows } = await sql<{ id: string; nombre: string; platillos: number }>`
    select k.id, k.nombre, count(*)::int as platillos
      from productos p join categorias k on ${SE_ENSENA}
     where p.organizacion_id = ${organizacionId}
     group by k.id order by k.orden, k.nombre, k.id
  `.execute(tx);
  return rows;
}

/** Cómo se llama el negocio y la sucursal de esa mesa, para el encabezado del teléfono. */
export async function leerLetrero(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<{ readonly nombre: string; readonly lugar: string }> {
  return tx
    .selectFrom('organizaciones as o')
    .innerJoin('sucursales as s', 's.organizacion_id', 'o.id')
    .select(['o.nombre', 's.nombre as lugar'])
    .where('o.id', '=', organizacionId)
    .where('s.id', '=', sucursalId)
    .executeTakeFirstOrThrow();
}

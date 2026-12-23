import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { guardarAjustes } from './ajustes.ts';

/**
 * Las cajas que tiene una sucursal, estén abiertas o no: cuántas, cómo se llaman, su color y su orden.
 *
 * Una caja es un lugar, y no cambia de lugar nunca: por él se encuentran sus cortes. El motor viejo sólo
 * conoce el cupo (`cajas_simultaneas`) y los nombres del negocio (`nombres_de_cajas`).
 */

/**
 * El tope de la base: `sucursales_cajas_simultaneas_check` y `sesiones_caja_lugar_valido`. El motor viejo lo
 * trae además en su código, y rechaza guardar más de cuatro nombres.
 */
export const LUGARES_DE_CAJA = 4;

/**
 * El nombre de la caja de un lugar, o «Caja 1» si nadie le ha puesto. Nulo si no hay lugar. Pide `cajas` como
 * `k` y `configuracion` como `cf`.
 */
export const nombreDelLugar = (lugar: RawBuilder<unknown>) => sql<string>`coalesce(
  k.nombre,
  nullif(left(trim(cf.valores -> 'nombres_de_cajas' ->> (${lugar} - 1)::int), 40), ''),
  'Caja ' || ${lugar})`;

/**
 * De lo que se quedó al cerrar la caja `c`, lo que es del equipo. Nunca más de lo que se quedó: el motor viejo puede
 * haber corregido ese corte.
 */
export const loDelEquipoQueSeQuedo = sql<bigint>`least(coalesce(c.del_equipo_centavos, 0), greatest(0,
  coalesce(c.efectivo_contado_centavos, 0) - coalesce(c.efectivo_retirado_centavos, 0)))`;

export interface CajaDelNegocio {
  readonly lugar: number;
  readonly nombre: string;
  readonly color: string | null;
  /** Falso: se quitó, o su lugar nunca ha tenido caja. */
  readonly activa: boolean;
  /** Su lugar ya tuvo caja alguna vez. */
  readonly conocida: boolean;
  readonly abierta: boolean;
  /** El fondo que se quedó en su cajón en su último corte, o nulo si nunca se ha cortado. */
  readonly dejadoCentavos: bigint | null;
  /** La propina del equipo que también se quedó ahí. */
  readonly delEquipoCentavos: bigint;
  /** Con cuánto abre ella. Nulo: con lo de todas. */
  readonly fondoFijoCentavos: bigint | null;
}

/** Los cuatro lugares de una sucursal, en el orden que les puso. */
export async function leerCajasDelNegocio(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<readonly CajaDelNegocio[]> {
  const { rows } = await sql<CajaDelNegocio>`
    select n.lugar, ${nombreDelLugar(sql`n.lugar`)} as nombre, k.color,
           n.lugar <= s.cajas_simultaneas and coalesce(k.activa, true) as activa,
           n.lugar <= s.cajas_simultaneas or k.lugar is not null or exists (
             select 1 from sesiones_caja c
              where c.organizacion_id = s.organizacion_id and c.sucursal_id = s.id
                and c.lugar = n.lugar
           ) as conocida,
           exists (
             select 1 from sesiones_caja c
              where c.organizacion_id = s.organizacion_id and c.sucursal_id = s.id
                and c.lugar = n.lugar and c.estado = 'abierta'
           ) as abierta,
           u.dejado - u.del_equipo as "dejadoCentavos", coalesce(u.del_equipo, 0) as "delEquipoCentavos",
           k.fondo_fijo_centavos as "fondoFijoCentavos"
      from sucursales s
     cross join lateral generate_series(1, ${LUGARES_DE_CAJA}::int) as n(lugar)
      left join cajas k on k.sucursal_id = s.id and k.lugar = n.lugar
      left join configuracion cf on cf.organizacion_id = s.organizacion_id
      left join lateral (
        select c.efectivo_contado_centavos - coalesce(c.efectivo_retirado_centavos, 0) as dejado,
               ${loDelEquipoQueSeQuedo} as del_equipo
          from sesiones_caja c
         where c.organizacion_id = s.organizacion_id and c.sucursal_id = s.id
           and c.lugar = n.lugar and c.estado = 'cerrada' and c.nombre_de_caja is null
         order by c.cerrada_en desc, c.id desc
         limit 1
      ) u on true
     where s.organizacion_id = ${organizacionId} and s.id = ${sucursalId}
     order by coalesce(k.orden, n.lugar), n.lugar
  `.execute(tx);
  return rows;
}

/** Aparta la sucursal: nadie abre, reabre, agrega ni quita una caja suya hasta que esto termine. */
export async function apartarCajasDelNegocio(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<void> {
  await tx
    .selectFrom('sucursales')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', sucursalId)
    .forUpdate()
    .executeTakeFirstOrThrow();
}

/** Guarda lo que se le puso a unas cajas. Lo que no se diga, se queda como estaba. */
export async function guardarCajas(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  cajas: readonly {
    readonly lugar: number;
    readonly nombre?: string;
    readonly color?: string | null;
    readonly orden?: number;
    readonly activa?: boolean;
    readonly fondo_fijo_centavos?: bigint | null;
  }[],
): Promise<void> {
  for (const { lugar, ...cambio } of cajas) {
    await tx
      .insertInto('cajas')
      .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, lugar, ...cambio })
      .onConflict((ya) => ya.columns(['sucursal_id', 'lugar']).doUpdateSet({ lugar, ...cambio }))
      .execute();
  }
}

/** Un lugar va a ser de otra caja: los cortes de la de antes se quedan con el nombre que tenía. */
export async function soltarCortesDelLugar(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  { lugar, nombre }: Pick<CajaDelNegocio, 'lugar' | 'nombre'>,
): Promise<void> {
  await tx
    .updateTable('sesiones_caja')
    .set({ nombre_de_caja: nombre })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('lugar', '=', lugar)
    .where('nombre_de_caja', 'is', null)
    .execute();
}

/**
 * Deja puestas estas cajas y quita las demás. El motor viejo queda con las mismas: su cupo llega hasta la
 * última, y los nombres se le pasan si el negocio tiene una sola sucursal, porque allá son de todo el negocio.
 */
export async function dejarPuestas(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  lugares: readonly number[],
): Promise<void> {
  const cupo = Math.max(...lugares);
  await guardarCajas(
    tx,
    organizacionId,
    sucursalId,
    Array.from({ length: cupo }, (_, i) => ({ lugar: i + 1, activa: lugares.includes(i + 1) })),
  );
  await tx
    .updateTable('sucursales')
    .set({ cajas_simultaneas: cupo })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', sucursalId)
    .execute();
  await pasarNombres(tx, organizacionId, sucursalId);
}

/** Los nombres, para el motor viejo. */
export async function pasarNombres(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<void> {
  const sucursales = await tx
    .selectFrom('sucursales')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('activa', '=', true)
    .execute();
  if (sucursales.length > 1) return;
  const cajas = await leerCajasDelNegocio(tx, organizacionId, sucursalId);
  const cupo = Math.max(0, ...cajas.filter((una) => una.activa).map((una) => una.lugar));
  const nombres = [...cajas].sort((a, b) => a.lugar - b.lugar).slice(0, cupo);
  await guardarAjustes(tx, organizacionId, { nombres_de_cajas: nombres.map((una) => una.nombre) });
}

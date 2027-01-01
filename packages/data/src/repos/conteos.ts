import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { DiaDelNegocio } from './inventario.ts';
import { enEsosDias, type QuePeriodo } from './reporte.ts';

/** Lo contado: quién, cuándo y cuánto. La diferencia es lo que su operación movió, que puede cambiar después. */

const vivo = sql`not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)`;
/**
 * El primero que se hizo de ese insumo en la sucursal, de los que siguen valiendo: lo contado es lo que había. No
 * falta ni sobra, aunque antes o después se anote una nota.
 */
const primero = sql`not exists (
  select 1 from conteos_de_insumo p
   where p.sucursal_id = c.sucursal_id and p.insumo_id = c.insumo_id
     and (p.contado_en, p.operacion_id) < (c.contado_en, c.operacion_id)
     and not exists (select 1 from operaciones d where d.deshace_id = p.operacion_id))`;

export interface UltimoConteo {
  readonly insumoId: string;
  readonly en: Date;
  readonly quien: { readonly id: string; readonly nombre: string };
}

/** Cuándo se contó cada insumo por última vez en esta sucursal, y quién. */
export async function ultimosConteos(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<ReadonlyMap<string, UltimoConteo>> {
  const { rows } = await sql<UltimoConteo>`
    select distinct on (c.insumo_id) c.insumo_id as "insumoId", c.contado_en as en,
           jsonb_build_object('id', em.id, 'nombre', p.nombre) as quien
      from conteos_de_insumo c
      join empleos em on em.id = c.empleado_id
      join personas p on p.id = em.persona_id
     where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId} and ${vivo}
     order by c.insumo_id, c.contado_en desc, c.operacion_id
  `.execute(tx);
  return new Map(rows.map((una) => [una.insumoId, una]));
}

export interface ConteoNuevo {
  readonly operacionId: string;
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly insumoId: string;
  readonly empleadoId: string;
  readonly contadoEn: Date;
  readonly conto: string;
  readonly debia: string;
  readonly partes: readonly unknown[];
  readonly costo: number | null;
}

/** Lo anota y dice si es el primero. */
export async function anotarConteo(tx: Transaccion, nuevo: ConteoNuevo): Promise<boolean> {
  await tx
    .insertInto('conteos_de_insumo')
    .values({
      operacion_id: nuevo.operacionId,
      organizacion_id: nuevo.organizacionId,
      sucursal_id: nuevo.sucursalId,
      insumo_id: nuevo.insumoId,
      empleado_id: nuevo.empleadoId,
      contado_en: nuevo.contadoEn,
      conto: nuevo.conto,
      debia: nuevo.debia,
      partes: JSON.stringify(nuevo.partes),
      costo_exacto_dmc: nuevo.costo === null ? null : BigInt(nuevo.costo),
    })
    .execute();
  const { rows } = await sql`
    select 1 from conteos_de_insumo c where c.operacion_id = ${nuevo.operacionId} and ${primero}
  `.execute(tx);
  return rows.length > 0;
}

/** Lo que contó otra persona cerca de ese momento, si puso otra cosa. El más reciente. */
export async function otroConteo(
  tx: Transaccion,
  que: { readonly organizacionId: string; readonly sucursalId: string; readonly insumoId: string; readonly empleadoId: string },
  { en, minutos, conto }: { readonly en: Date; readonly minutos: number; readonly conto: string },
): Promise<{ readonly quien: UltimoConteo['quien']; readonly conto: string; readonly en: Date } | undefined> {
  const { rows } = await sql<{ quien: UltimoConteo['quien']; conto: string; en: Date }>`
    select jsonb_build_object('id', em.id, 'nombre', p.nombre) as quien, trim_scale(c.conto)::text as conto,
           c.contado_en as en
      from conteos_de_insumo c
      join empleos em on em.id = c.empleado_id
      join personas p on p.id = em.persona_id
     where c.organizacion_id = ${que.organizacionId} and c.sucursal_id = ${que.sucursalId}
       and c.insumo_id = ${que.insumoId} and c.empleado_id <> ${que.empleadoId} and ${vivo}
       and c.contado_en between ${en}::timestamptz - ${minutos} * interval '1 minute'
                            and ${en}::timestamptz + ${minutos} * interval '1 minute'
       and c.conto <> ${conto}::numeric
     order by c.contado_en desc limit 1
  `.execute(tx);
  return rows[0];
}

/** ¿Hay un conteo de ese insumo en ese instante exacto? El que llega después se corre: se hizo después. */
export async function hayConteoEn(
  tx: Transaccion,
  sucursalId: string,
  insumoId: string,
  en: Date,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from conteos_de_insumo
     where sucursal_id = ${sucursalId} and insumo_id = ${insumoId} and contado_en = ${en} limit 1
  `.execute(tx);
  return rows.length > 0;
}

/**
 * Dónde se contó desde ese momento, si se contó. Lo deshecho no cuenta. Primero la sucursal de quien pregunta: es la
 * que puede deshacerlo.
 */
export async function dondeSeContoDesde(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  desde: Date,
  sucursalId: string,
): Promise<{ readonly id: string; readonly nombre: string } | undefined> {
  const { rows } = await sql<{ id: string; nombre: string }>`
    select s.id, s.nombre from conteos_de_insumo c
      join sucursales s on s.id = c.sucursal_id
     where c.organizacion_id = ${organizacionId} and c.insumo_id = ${insumoId}
       and c.contado_en >= ${desde} and ${vivo}
     order by s.id = ${sucursalId} desc, c.contado_en desc limit 1
  `.execute(tx);
  return rows[0];
}

export interface Diferencia {
  readonly insumoId: string;
  readonly nombre: string;
  readonly diferencia: string;
  /** Nulo: sin costo. */
  readonly centavos: bigint | null;
}

const DIFERENCIA = sql`
  select c.insumo_id, sum(coalesce(m.cantidad, 0)) as cantidad,
         case when bool_and(m.id is null or m.costo_exacto_dmc > 0)
              then coalesce(sum(m.cantidad * m.costo_exacto_dmc), 0) end as vale
    from conteos_de_insumo c
    left join movimientos_stock m on m.operacion_id = c.operacion_id and not ${primero}`;

/** Lo que se contó en un día de trabajo, con lo que faltó o sobró de cada insumo. Lo ya explicado no cuenta. */
export async function diferenciasDelDia(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  { zona, horaCambio, hoy }: DiaDelNegocio,
): Promise<readonly Diferencia[]> {
  const inicio = (mas: number) =>
    sql`((${hoy}::date + ${mas}::int + ${horaCambio}::time) at time zone ${zona})`;
  const { rows } = await sql<Diferencia>`
    select x.insumo_id as "insumoId", i.nombre, trim_scale(x.cantidad)::text as diferencia,
           round(x.vale / 10000)::bigint as centavos
      from (
        ${DIFERENCIA}
         where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId} and ${vivo}
           and c.contado_en >= ${inicio(0)} and c.contado_en < ${inicio(1)}
         group by c.insumo_id
      ) x
      join insumos i on i.id = x.insumo_id
     order by i.nombre, i.id
  `.execute(tx);
  return rows;
}

/** Cuánto ha fallado cada insumo desde ese día, en centavos y sin signo. */
export async function loQueHaFallado(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  desde: Date,
): Promise<ReadonlyMap<string, number>> {
  const { rows } = await sql<{ insumoId: string; centavos: number }>`
    select y.insumo_id as "insumoId", (sum(abs(coalesce(y.vale, 0))) / 10000)::float8 as centavos
      from (
        ${DIFERENCIA}
         where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId} and ${vivo}
           and c.contado_en >= ${desde}
         group by c.insumo_id, c.operacion_id
      ) y
     group by y.insumo_id
  `.execute(tx);
  return new Map(rows.map((una) => [una.insumoId, una.centavos]));
}

/** Un conteo que sigue valiendo, y lo que falta o sobra según él. */
export async function leerConteo(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<{ readonly insumoId: string; readonly sucursalId: string; readonly contadoEn: Date; readonly diferencia: string } | undefined> {
  const { rows } = await sql<{ insumoId: string; sucursalId: string; contadoEn: Date; diferencia: string }>`
    select c.insumo_id as "insumoId", c.sucursal_id as "sucursalId", c.contado_en as "contadoEn",
           trim_scale((select coalesce(sum(m.cantidad), 0) from movimientos_stock m
              where m.operacion_id = c.operacion_id and not ${primero}))::text as diferencia
      from conteos_de_insumo c
     where c.organizacion_id = ${organizacionId} and c.operacion_id = ${operacionId} and ${vivo}
  `.execute(tx);
  return rows[0];
}

const GIRO = 'restaurante';

/** Los motivos que le tocan a un restaurante, el más usado en 90 días primero. */
export async function motivosDeMerma(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
): Promise<readonly { readonly id: string; readonly nombre: string }[]> {
  const { rows } = await sql<{ id: string; nombre: string }>`
    select mo.clave as id, mo.etiqueta as nombre
      from motivos_merma mo
      left join lateral (
        select count(*) as veces from operaciones o
         where o.organizacion_id = ${organizacionId} and o.tipo = 'merma' and o.motivo = mo.clave
           and o.hecha_en >= ${ahora}::timestamptz - interval '90 days'
      ) u on true
     where mo.activo and (mo.giro is null or mo.giro = ${GIRO})
       -- Estos dos los pone el sistema: la diferencia de un conteo y lo que se da en especie.
       and mo.clave not in ('ajuste_conteo', 'redondeo_especie', 'reposicion_garantia')
     order by u.veces desc, mo.etiqueta
  `.execute(tx);
  return rows;
}

/** Cuántas veces se tiró algo por cada motivo, en esos días de una sucursal. Lo que se deshizo no cuenta. */
export async function vecesDeMerma(tx: Transaccion, que: QuePeriodo): Promise<ReadonlyMap<string, number>> {
  const { rows } = await sql<{ motivo: string; veces: number }>`
    select o.motivo, count(*)::int as veces
      from operaciones o
     where o.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId}
       and o.tipo = 'merma' and o.motivo is not null and o.deshace_id is null
       and ${enEsosDias(que, sql`o.hecha_en`)}
       and not exists (select 1 from operaciones d where d.deshace_id = o.id)
     group by 1
  `.execute(tx);
  return new Map(rows.map(({ motivo, veces }) => [motivo, veces]));
}

import { sql, type Kysely, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { enEsosDias, inicia, type QuePeriodo } from './reporte.ts';

/**
 * ¿Cambió el reporte de hoy, el que enseña «El día»? La versión lo dice exacto, sin sumar las ventas. La marca cuesta mucho menos y dice si
 * vale la pena preguntarla: pudo cambiar lo que se cobró, se canceló o se devolvió, o ya pasó un minuto.
 */

const UN_MINUTO = 60_000;
const UNA_HORA = 60 * UN_MINUTO;
/** Desde cuándo mira la marca: cubre el día de hoy y una cuenta que lleve abierta otro más. Lo que no alcance a ver, se ve al minuto. */
const DOS_DIAS = 48 * UNA_HORA;
const COBRADA = sql`o.estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada')`;

const deTodo = (consulta: RawBuilder<unknown>) =>
  sql`(select md5(coalesce(string_agg(x::text, ',' order by x), '')) from (${consulta}) x)`;

/** Lo de ayer hasta esta hora: cambia sola, sin que hoy se venda nada. */
function deAyer(que: QuePeriodo, ayer: string, minuto: Date) {
  const { organizacionId, sucursalId, zona } = que;
  const entonces = (cuando: RawBuilder<unknown>) => sql`${cuando} >= ${inicia(que, ayer)}
    and ${cuando} <= (((${minuto}::timestamptz at time zone ${zona}) - interval '1 day') at time zone ${zona})`;
  return sql`
    (select count(*) from ordenes o
      where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and ${COBRADA} and ${entonces(sql`o.cerrada_en`)}),
    (select count(*) from devoluciones d
      where d.organizacion_id = ${organizacionId} and d.sucursal_id = ${sucursalId} and ${entonces(sql`d.created_at`)})`;
}

/** `que`: el día de hoy. `ajustes`: lo que el negocio configuró y el reporte dice. */
export async function versionDeHoy(
  tx: Transaccion,
  que: QuePeriodo,
  { ayer, ahora, ajustes }: { readonly ayer: string; readonly ahora: Date; readonly ajustes: string },
): Promise<string> {
  const { organizacionId, sucursalId } = que;
  // Lo que se sirve cambia a cada rato y sólo mueve un promedio: cuenta una vez por minuto, como lo de ayer a esta hora.
  const minuto = new Date(Math.floor(ahora.getTime() / UN_MINUTO) * UN_MINUTO);
  const { rows } = await sql<{ version: string }>`
    with cobradas as materialized (
      -- Todo lo que se le cambia a una cuenta le sube la versión: el cobro, lo que se le corrige y lo que se le devuelve.
      select o.id, o.version from ordenes o
       where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and ${COBRADA}
         and ${enEsosDias(que, sql`o.cerrada_en`)}
    )
    select md5(concat_ws(' ', ${que.hasta}::text, ${ajustes}::text,
             ${deTodo(sql`select * from cobradas`)},
             -- De quién es una propina se cambia en el pago, sin tocar la cuenta.
             ${deTodo(sql`select q.id, q.empleado_atiende_id from cobradas o join pagos q on q.orden_id = o.id`)},
             -- La venta pudo ser de otro día.
             ${deTodo(sql`
               select d.id from devoluciones d
                where d.organizacion_id = ${organizacionId} and d.sucursal_id = ${sucursalId} and ${enEsosDias(que, sql`d.created_at`)}`)},
             ${deTodo(sql`
               select l.id, l.anulada_en from orden_lineas l join ordenes o on o.id = l.orden_id
                where l.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and ${enEsosDias(que, sql`l.anulada_en`)}`)},
             -- Las de una cuenta ya cobrada se contaron mientras estaba abierta.
             ${deTodo(sql`
               select c.id, c.entregada_en from ordenes o join comandas c on c.orden_id = o.id
                where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and o.cerrada_en is null and o.mesa_id is not null
                  and c.estado = 'entregado' and c.entregada_en < ${minuto}`)},
             -- Con qué nombre sale cada cosa.
             ${deTodo(sql`select p.id, p.nombre, p.categoria_id from productos p where p.organizacion_id = ${organizacionId}`)},
             ${deTodo(sql`select k.id, k.nombre from categorias k where k.organizacion_id = ${organizacionId}`)},
             ${deTodo(sql`
               select e.id, n.nombre from empleos e join personas n on n.id = e.persona_id where e.organizacion_id = ${organizacionId}`)},
             ${deAyer(que, ayer, minuto)}
           )) as version`.execute(tx);
  return rows[0]?.version ?? '';
}

export async function marcaDeHoy(
  db: Kysely<Esquema>,
  { organizacionId, sucursalId }: Pick<QuePeriodo, 'organizacionId' | 'sucursalId'>,
  ahora: Date,
): Promise<string> {
  const cuando = ahora.getTime();
  // Va por horas para que no cambie a cada rato, cuando lo más viejo deja de alcanzar.
  const desde = new Date(Math.floor(cuando / UNA_HORA) * UNA_HORA - DOS_DIAS);
  const { rows } = await sql<{ marca: string }>`
    select left(md5(concat_ws(' ',
             (select coalesce(sum(hashtextextended(o.id::text, o.version)), 0) from ordenes o
               where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
                 and o.created_at >= ${desde} and o.cerrada_en is not null),
             (select coalesce(sum(hashtextextended(concat(l.id, l.anulada_en), 0)), 0) from orden_lineas l
               where l.organizacion_id = ${organizacionId} and l.anulada_en >= ${desde}),
             (select coalesce(sum(hashtextextended(d.id::text, 0)), 0) from devoluciones d
               where d.organizacion_id = ${organizacionId} and d.created_at >= ${desde})
           )), 16) as marca`.execute(db);
  return `${Math.floor(cuando / UN_MINUTO).toString(36)}-${rows[0]?.marca ?? ''}`;
}

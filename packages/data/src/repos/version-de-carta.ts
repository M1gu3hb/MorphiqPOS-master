import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { losGrupos, losQuitados } from './grupos.ts';
import { lasEstaciones, lasSecciones, losPlatillos } from './platillos.ts';
import { lasQuitadas } from './secciones-de-carta.ts';

/**
 * La versión de la carta como la edita la gerencia: cambia si cambia algo de lo que enseña, también lo que no se vende, lo
 * archivado y lo que se quitó. Sale de las mismas consultas con que se lee, y la saca la base: así se pregunta en cada vuelta sin
 * que la carta salga de ahí.
 */

/**
 * Cuánto hay cambia con cada venta. Mientras se vende cuenta una vez por minuto, para no leer todo en cada vuelta; en calma, en
 * cuanto cambia. Se sigue vendiendo si algo se movió hace menos que esto: más de un minuto, para que entre venta y venta no se lea de más.
 */
const SE_ESTA_VENDIENDO = 75_000;
const UN_MINUTO = 60_000;

/** Siempre en el orden en que se ve: si se acomoda de otro modo, también cambió. */
const deTodo = (consulta: RawBuilder<unknown>) =>
  sql`(select md5(coalesce(string_agg(x::text, ','), '')) from (${consulta}) x)`;

/** Qué lleva cada platillo y a cómo está: de ahí sale lo que cuesta. */
const loQueCuestan = (organizacionId: string) => sql`
    select concat_ws(' ', r.producto_id, r.insumo_id, r.cantidad, r.merma_bp, r.aplica_canal) as dice
      from recetas r where r.organizacion_id = ${organizacionId} and r.activa
    union all
    select concat_ws(' ', r.producto_id, r.preparacion_id, r.cantidad, r.merma_bp, r.aplica_canal)
      from receta_preparaciones r where r.organizacion_id = ${organizacionId}
    union all
    select concat_ws(' ', p.id, p.rinde, p.activa) from preparaciones p where p.organizacion_id = ${organizacionId}
    union all
    select concat_ws(' ', r.preparacion_id, r.insumo_id, r.lleva_id, r.cantidad, r.merma_bp)
      from preparacion_renglones r where r.organizacion_id = ${organizacionId}
    union all
    select concat_ws(' ', i.id, i.costo_exacto_dmc, i.gratis, i.lleva_cuenta, i.activo)
      from insumos i where i.organizacion_id = ${organizacionId}
     order by dice`;

const cuantoHay = (organizacionId: string, sucursalId: string, ahora: Date) => sql`(
    select case when max(e.actualizado_en) > ${new Date(ahora.getTime() - SE_ESTA_VENDIENDO)}
                then ${String(Math.floor(ahora.getTime() / UN_MINUTO))}::text
                else md5(coalesce(string_agg(concat_ws(' ', e.insumo_id, e.almacen_id, e.cantidad), ','
                                             order by e.insumo_id, e.almacen_id), '')) end
      from existencias e join almacenes a on a.id = e.almacen_id and a.sucursal_id = ${sucursalId}
     where e.organizacion_id = ${organizacionId})`;

/** `ajuste`: con qué nombre se guarda cómo se enseñan las fotos. */
export async function versionParaEditar(
  tx: Transaccion,
  { organizacionId, sucursalId, ahora, ajuste }: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly ahora: Date;
    readonly ajuste: string;
  },
): Promise<string> {
  const { rows } = await sql<{ version: string }>`
    select md5(concat_ws(' ',
             ${deTodo(lasSecciones(organizacionId))}, ${deTodo(losPlatillos(organizacionId, ahora))},
             ${deTodo(losGrupos(organizacionId, ahora))}, ${deTodo(lasEstaciones(organizacionId))},
             ${deTodo(lasQuitadas(organizacionId))}, ${deTodo(losQuitados(organizacionId))},
             ${deTodo(loQueCuestan(organizacionId))}, ${cuantoHay(organizacionId, sucursalId, ahora)},
             (select c.valores ->> ${ajuste}::text from configuracion c where c.organizacion_id = ${organizacionId})
           )) as version`.execute(tx);
  return rows[0]?.version ?? '';
}

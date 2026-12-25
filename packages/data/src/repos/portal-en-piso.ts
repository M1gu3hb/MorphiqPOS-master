import type { LlamadaDeMesa } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { sigueAhi, type Vigencia } from './portal.ts';

/** Lo del portal que ve quien atiende. */

/** Un lugar del portal (`g`) como lo ve el equipo. */
export const COMO_COMENSAL = sql.raw(`json_build_object(
  'id', g.id, 'numero', g.numero, 'nombre', coalesce(g.nombre, 'Teléfono ' || g.numero),
  'silla', g.silla, 'alergia', g.alergia)`);

const EN_ISO = (columna: string) =>
  sql.raw(`to_char(${columna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);

/** Un renglón de la comanda (`l`) que todavía no se manda. */
const SIN_MANDAR = sql.raw(`l.anulada_en is null and l.estado_preparacion = 'pendiente'
  and not exists (select 1 from comanda_items i where i.orden_linea_id = l.id)`);

/**
 * Las mesas de una sucursal que llaman o que pidieron algo que nadie ha visto, por su id. Lo que espera aparte llama hasta que
 * lo acepten: en ninguna otra parte se ve.
 */
export async function leerLlamadas(
  tx: Transaccion,
  { organizacionId, sucursalId }: { readonly organizacionId: string; readonly sucursalId: string },
  valen: Vigencia,
  ahora: Date,
): Promise<ReadonlyMap<string, LlamadaDeMesa>> {
  const { rows } = await sql<{ mesaId: string; llamada: LlamadaDeMesa }>`
    with visitas as (
      select m.id as mesa, m.empleado_atiende_id as mesero, v.*
        from mesas m
        join portal_visitas v on v.organizacion_id = m.organizacion_id
         and (v.orden_id = m.orden_activa_id
              or (m.orden_activa_id is null and v.orden_id is null and v.cerrada_en is null and v.mesa_id = m.id))
       where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId}
         and m.activa and m.unida_a_mesa_id is null
    ), gente as (
      select l.* from portal_lugares l join visitas v on v.id = l.visita_id
        left join ordenes o on o.id = v.orden_id
       where ${sigueAhi(valen)} or (v.orden_id is not null and l.salio_en is not null)
    ), pedido as (
      select v.id as visita, d.pidio_en, r.created_at, r.id, r.ronda_id, r.lugar_id, r.producto_id,
             l.producto_nombre as nombre, l.cantidad, l.opciones, l.notas as nota, false as aparte
        from visitas v
        join orden_lineas l on l.orden_id = v.orden_id and ${SIN_MANDAR}
        join portal_renglones r on r.id = l.portal_renglon_id
        join portal_rondas d on d.id = r.ronda_id
       where v.atendida_en is null or d.pidio_en > v.atendida_en
      union all
      select v.id, d.pidio_en, r.created_at, r.id, r.ronda_id, r.lugar_id, r.producto_id,
             null, r.cantidad, r.opciones, r.nota, v.orden_id is not null
        from visitas v
        join portal_rondas d on d.visita_id = v.id and d.en_cuenta_en is null
        join portal_renglones r on r.ronda_id = d.id
        join gente g on g.id = r.lugar_id
       where v.orden_id is not null
          or (d.pidio_en >= ${valen.toco} and (v.atendida_en is null or d.pidio_en > v.atendida_en))
    ), junto as (
      select p.visita, min(p.pidio_en) as primero, max(p.pidio_en) as ultimo,
             json_agg(json_build_object(
               'renglonId', p.id, 'ronda', p.ronda_id, 'de', p.lugar_id,
               'nombre', coalesce(p.nombre, x.nombre), 'cantidad', p.cantidad,
               'opciones', coalesce(p.opciones, '[]'::jsonb), 'nota', p.nota, 'aparte', p.aparte,
               'agotado', coalesce(x.agotado_hasta > ${ahora}, false)
             ) order by p.pidio_en, p.created_at, p.id) as renglones
        from pedido p join productos x on x.id = p.producto_id
       group by p.visita
    )
    select v.mesa as "mesaId", json_build_object(
             'motivo', case when j.visita is null then 'mesero' else 'pedido' end,
             'desde', ${EN_ISO('least(v.llama_en, j.primero)')},
             'hasta', ${EN_ISO('greatest(v.llama_en, j.ultimo)')},
             'meseroId', v.mesero, 'sinAbrir', v.orden_id is null,
             'comensales', (select json_agg(${COMO_COMENSAL} order by g.numero) from gente g
                             where g.visita_id = v.id
                               and (g.salio_en is null or g.id in (select p.lugar_id from pedido p))),
             'renglones', coalesce(j.renglones, '[]'::json)) as llamada
      from visitas v left join junto j on j.visita = v.id
     where (v.llama_en is not null or j.visita is not null)
       and exists (select 1 from gente g where g.visita_id = v.id)
  `.execute(tx);
  return new Map(rows.map(({ mesaId, llamada }) => [mesaId, llamada]));
}

/** De lo que está en una cuenta sin mandarse, los renglones del portal que nadie ha visto. */
export async function sinVer(tx: Transaccion, cuentaId: string): Promise<readonly string[]> {
  const { rows } = await sql<{ id: string }>`
    select r.id from orden_lineas l
      join portal_renglones r on r.id = l.portal_renglon_id
      join portal_rondas d on d.id = r.ronda_id
      join portal_visitas v on v.id = r.visita_id
     where l.orden_id = ${cuentaId} and ${SIN_MANDAR}
       and (v.atendida_en is null or d.pidio_en > v.atendida_en)
  `.execute(tx);
  return rows.map(({ id }) => id);
}

/** Quién mandó un renglón a la cocina, y cuándo. Nulo si no pasó por ella. */
export async function quienLoMando(
  tx: Transaccion,
  renglonId: string,
): Promise<{ readonly nombre: string | null; readonly cuando: Date } | null> {
  const { rows } = await sql<{ nombre: string | null; cuando: Date }>`
    select p.nombre, c.created_at as cuando
      from comanda_items i join comandas c on c.id = i.comanda_id
      left join empleos e on e.id = c.empleado_responsable_id
      left join personas p on p.id = e.persona_id
     where i.orden_linea_id = ${renglonId}
     order by c.created_at limit 1
  `.execute(tx);
  return rows[0] ?? null;
}

import type { MesaDelSalon, PisoDelSalon, Salon, ZonaDelSalon } from '@morphiqpos/contracts';
import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';

/** El salón como está en la base. El acomodo va sin revisar. */
export interface SalonGuardado extends Omit<Salon, 'mesas' | 'zonas' | 'pisos'> {
  readonly pisos: readonly PisoDelSalon[];
  readonly zonas: readonly (Required<Omit<ZonaDelSalon, 'cerrada'>> & Pick<ZonaDelSalon, 'cerrada'>)[];
  readonly mesas: readonly (Omit<MesaDelSalon, 'acomodo'> & { readonly acomodo: unknown })[];
}

/**
 * Las mesas activas de una sucursal, sus zonas y sus pisos.
 *
 * Una zona es de su sucursal. Las que hizo el motor viejo son de todo el negocio: ésas sólo salen donde
 * tienen mesas. Una sin piso va en el primero.
 */
export async function leerSalon(
  db: Kysely<Esquema>,
  organizacionId: string,
  sucursalId: string,
  /** El día de trabajo: sólo salen las reservas de ese día. */
  hoy: string,
  {
    /** También los pisos y las zonas que todavía no tienen mesas, para el editor. */
    conVacias = false,
    /** Con ella salen también las reservas en línea que siguen en pie a esa hora. */
    ahora,
    /** Los puestos que atienden mesas: con ellos sale quién la atiende de fijo, mientras trabaje aquí. */
    atienden = [],
  }: { readonly conVacias?: boolean; readonly ahora?: Date; readonly atienden?: readonly string[] } = {},
): Promise<SalonGuardado> {
  const { rows } = await sql<SalonGuardado>`
    with de_aqui as (
      select m.*, z.id as zona_visible, p.nombre as atiende, o.total_centavos as consumo,
             f.id as fijo_id, suya.nombre as fijo,
             o.estado = 'cuenta_solicitada' and o.precuentas_impresas > 0 as con_la_cuenta
        from mesas m
        left join zonas z
          on z.id = m.zona_id and z.organizacion_id = m.organizacion_id and z.activa
        left join empleos e
          on e.id = m.empleado_atiende_id and e.organizacion_id = m.organizacion_id
        left join personas p on p.id = e.persona_id
        left join empleos f
          on f.id = m.empleado_asignado_id and f.organizacion_id = m.organizacion_id and f.activo
         and coalesce(f.sucursal_id, m.sucursal_id) = m.sucursal_id and f.rol = any(${[...atienden]}::text[])
        left join personas suya on suya.id = f.persona_id
        left join ordenes o on o.id = m.orden_activa_id and o.organizacion_id = m.organizacion_id
       where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId} and m.activa
    ), sus_pisos as (
      select id, nombre, orden, row_number() over (order by orden, nombre, id) as lugar
        from pisos
       where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and activo
    ), sus_zonas as (
      select z.id, z.nombre, z.orden,
             coalesce(s.id, (select id from sus_pisos where lugar = 1)) as piso_id
        from zonas z
        left join sus_pisos s on s.id = z.piso_id
       where z.organizacion_id = ${organizacionId} and z.activa
         and (z.id in (select zona_visible from de_aqui)
              or (${conVacias}::boolean and (z.sucursal_id = ${sucursalId} or (
                z.sucursal_id is null
                and not exists (select 1 from mesas x where x.zona_id = z.id and x.activa)))))
    )
    select
      (select coalesce(json_agg(json_build_object('id', id, 'nombre', nombre, 'orden', orden)
                                order by lugar), '[]')
         from sus_pisos
        where ${conVacias}::boolean or id in (select piso_id from sus_zonas)) as pisos,
      (select coalesce(json_agg(json_build_object('id', id, 'nombre', nombre, 'orden', orden,
                                                  'pisoId', piso_id, 'cerrada', exists (
                                                    select 1 from secciones_cerradas c
                                                     where c.zona_id = sus_zonas.id and c.hasta is null
                                                       and c.sucursal_id = ${sucursalId}))
                                order by orden, nombre, id), '[]')
         from sus_zonas) as zonas,
      (select coalesce(json_agg(json_build_object(
                'id', id, 'numero', numero, 'nombre', nombre, 'zonaId', zona_visible,
                'capacidad', capacidad, 'forma', forma, 'tamano', tamano,
                'x', posicion_x, 'y', posicion_y, 'acomodo', acomodo, 'estado', estado,
                'personas', personas_actuales,
                'ocupadaDesde', to_char(ocupada_desde at time zone 'UTC',
                                        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                'atiende', atiende, 'unidaA', unida_a_mesa_id,
                'deFijo', case when fijo_id is not null
                               then json_build_object('id', fijo_id, 'nombre', fijo) end,
                'cuentaId', orden_activa_id, 'consumoCentavos', coalesce(consumo, 0),
                'cuentaEnMesa', coalesce(con_la_cuenta, false),
                'reserva', (select json_build_object('id', r.id, 'hora', r.hora, 'nombre', r.nombre,
                                                     'personas', r.personas)
                              from reservas_mesa r where r.mesa_id = de_aqui.id
                               and r.estado = 'apartada' and r.dia = ${hoy}::date),
                'enLinea', (select coalesce(json_agg(json_build_object(
                                     'id', l.id, 'hora', to_char(time '00:00' + l.desde * interval '1 minute', 'HH24:MI'),
                                     'nombre', coalesce(l.nombre, ''), 'personas', l.personas,
                                     'confirmada', l.estado = 'confirmada') order by l.desde), '[]')
                              from reservas_linea l
                             where l.sucursal_id = ${sucursalId} and l.dia = ${hoy}::date and l.mesa_id = de_aqui.id
                               and (l.estado = 'confirmada' or (l.estado in ('por-pagar', 'por-contestar')
                                                                and l.vence_en > ${ahora ?? null}::timestamptz))),
                'fuera', (select f.motivo from mesas_fuera_de_servicio f
                           where f.mesa_id = de_aqui.id and f.hasta is null)
              ) order by numero), '[]')
         from de_aqui) as mesas
  `.execute(db);
  return rows[0] ?? { pisos: [], zonas: [], mesas: [] };
}

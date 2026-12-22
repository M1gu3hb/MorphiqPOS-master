import type { Salon } from '@morphiqpos/contracts';
import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';

/**
 * Las mesas activas de una sucursal y las zonas donde están.
 *
 * Las zonas son del negocio, no de la sucursal: sólo salen las que tienen mesas en ésta.
 */
export async function leerSalon(
  db: Kysely<Esquema>,
  organizacionId: string,
  sucursalId: string,
): Promise<Salon> {
  const { rows } = await sql<Salon>`
    with de_aqui as (
      select m.*, z.id as zona_visible, p.nombre as atiende
        from mesas m
        left join zonas z
          on z.id = m.zona_id and z.organizacion_id = m.organizacion_id and z.activa
        left join empleos e
          on e.id = m.empleado_atiende_id and e.organizacion_id = m.organizacion_id
        left join personas p on p.id = e.persona_id
       where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId} and m.activa
    )
    select
      (select coalesce(json_agg(json_build_object('id', z.id, 'nombre', z.nombre)
                                order by z.orden, z.nombre), '[]')
         from zonas z where z.id in (select zona_visible from de_aqui)) as zonas,
      (select coalesce(json_agg(json_build_object(
                'id', id, 'numero', numero, 'nombre', nombre, 'zonaId', zona_visible,
                'capacidad', capacidad, 'forma', forma, 'tamano', tamano,
                'x', posicion_x, 'y', posicion_y, 'estado', estado,
                'personas', personas_actuales,
                'ocupadaDesde', to_char(ocupada_desde at time zone 'UTC',
                                        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                'atiende', atiende, 'unidaA', unida_a_mesa_id
              ) order by numero), '[]')
         from de_aqui) as mesas
  `.execute(db);
  return rows[0] ?? { zonas: [], mesas: [] };
}

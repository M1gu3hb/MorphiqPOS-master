import type { FormaCobrada } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { apuntado } from './propinas.ts';

/** Un ticket que se devolvió: de qué caja era el cobro y de cuál salió el dinero. */
export interface TicketDevuelto {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly hora: Date;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  /** De esa propina, la que el equipo todavía tiene: si se deshace su entrega, ya no salió dos veces. */
  readonly propinaYaEntregadaCentavos: bigint;
  readonly metodos: readonly FormaCobrada[];
  readonly cobradoEnId: string | null;
  /** Nulo si lo devolvió el motor viejo sin decir de cuál. */
  readonly devueltoEnId: string | null;
}

/** Los que se cobraron o se devolvieron en una caja. El más reciente primero. */
export async function ticketsDevueltos(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  formas: readonly FormaCobrada[],
): Promise<readonly TicketDevuelto[]> {
  const { rows } = await sql<TicketDevuelto>`
    with suyas as (
      select d.*, coalesce(p.sesion_caja_id, o.sesion_caja_id) as cobrado_en,
             o.serie, o.folio, o.propina_liquidacion_id, m.numero as mesa
        from devoluciones d
        join ordenes o on o.id = d.orden_id
        left join pagos p on p.id = d.pago_id
        left join mesas m on m.id = o.mesa_id
       where d.organizacion_id = ${organizacionId} and d.metodo = any(${formas}::text[])
         and (d.sesion_caja_id = ${cajaId}
              or d.orden_id in (select orden_id from pagos
                                 where organizacion_id = ${organizacionId}
                                   and sesion_caja_id = ${cajaId}))
    )
    select orden_id as "cuentaId", serie, folio, mesa, created_at as hora,
           sum(monto_centavos - propina_centavos)::bigint as "montoCentavos",
           sum(propina_centavos)::bigint as "propinaCentavos",
           -- La que liquidó el motor viejo no se deshace: vale lo anotado al devolver.
           sum(case when propina_liquidacion_id is null then coalesce(a.monto, 0)
                    else propina_entregada_centavos end)::bigint as "propinaYaEntregadaCentavos",
           array_agg(distinct metodo) as metodos,
           cobrado_en as "cobradoEnId", sesion_caja_id as "devueltoEnId"
      from suyas
      left join ${apuntado(sql`q.id in (select pago_id from suyas)`)} a using (pago_id)
     where ${cajaId} in (cobrado_en, sesion_caja_id)
     group by orden_id, serie, folio, mesa, created_at, cobrado_en, sesion_caja_id
     order by created_at desc, orden_id, cobrado_en
  `.execute(tx);
  return rows;
}

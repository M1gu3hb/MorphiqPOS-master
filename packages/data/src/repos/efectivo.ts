import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { BilletesAnotados } from './billetes.ts';
import { DEL_CAJON, saleEn } from './cajas.ts';

export interface MovidoConBilletes {
  readonly concepto: 'fondo' | 'propina_guardada' | 'cobros' | 'movimientos' | 'devoluciones';
  /** Con signo: lo que entró o salió del cajón. */
  readonly centavos: bigint;
  readonly billetes: BilletesAnotados | null;
}

/**
 * Todo el efectivo de una caja, de uno en uno, con lo que se anotó de él: lo mismo que suma su corte. Un movimiento
 * y el que lo deshizo no salen: ese dinero no se movió. Lo que se regresó de una venta es una sola vez, aunque
 * saliera de varios pagos. Unos billetes cambiados por otros valen cero: sólo dicen de cuáles hay.
 */
export async function efectivoDe(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly MovidoConBilletes[]> {
  const { rows } = await sql<MovidoConBilletes>`
    with caja as (
      select c.fondo_inicial_centavos as todo, c.billetes,
             least(coalesce(c.fondo_del_equipo_centavos, 0), c.fondo_inicial_centavos) as equipo
        from sesiones_caja c where c.organizacion_id = ${organizacionId} and c.id = ${cajaId})
    select 'fondo' as concepto, todo - equipo as centavos, billetes from caja
    union all
    select 'propina_guardada', equipo, null from caja
    union all
    select 'cobros', p.monto_centavos + p.propina_centavos, p.billetes
      from pagos p
     where p.organizacion_id = ${organizacionId} and p.sesion_caja_id = ${cajaId}
       and p.estado = 'confirmado' and p.metodo = 'efectivo'
    union all
    select 'movimientos', m.monto_centavos, m.billetes
      from movimientos_caja m
     where m.organizacion_id = ${organizacionId} and m.sesion_caja_id = ${cajaId}
       and m.tipo = any(${DEL_CAJON}::text[]) and m.deshace_id is null
       and not exists (select 1 from movimientos_caja d where d.deshace_id = m.id)
    union all
    select 'devoluciones', -sum(d.monto_centavos)::bigint,
           (array_agg(d.billetes) filter (where d.billetes is not null))[1]
      from devoluciones d
     where d.organizacion_id = ${organizacionId} and ${saleEn(cajaId)} and d.metodo = 'efectivo'
     group by d.orden_id, d.created_at
    union all
    select 'movimientos', 0::bigint, b.billetes
      from cambios_de_billetes b
     where b.organizacion_id = ${organizacionId} and b.sesion_caja_id = ${cajaId}
  `.execute(tx);
  return rows;
}

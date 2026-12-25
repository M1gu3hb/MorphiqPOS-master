import type { FormaDePago, ParaQuienEsLaPropina } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import {
  apuntado,
  deCocinaDeLoQueQueda,
  delViejo,
  faltaSuya,
  leQueda,
  pendientes,
  regresadoEnParte,
  type Donde,
} from './propinas.ts';

/** A quién le toca cada propina, cuánto se le ha dado y qué cuentas no tienen a quién dársela. */

export interface PropinaDeAlguien {
  readonly para: ParaQuienEsLaPropina;
  readonly empleoId: string | null;
  readonly nombre: string | null;
  readonly cuentas: number;
  readonly tocaCentavos: bigint;
  readonly entregadoCentavos: bigint;
  readonly de: readonly { readonly metodo: FormaDePago; readonly centavos: number }[];
  readonly ultimaEntregaId: string | null;
}

type DelViejo = Awaited<ReturnType<typeof delViejo>>;

/**
 * Las pendientes, ya con lo que el viejo entregó sin decir de qué cuenta: se toma de las más viejas, igual que
 * cuando se apunta. Aquí sólo se lee.
 */
const porEntregar = (donde: Donde, viejo: DelViejo) => sql`
  select id, orden_id, created_at, metodo, atiende, propina, de_cocina, a_cocina,
         falta - case when created_at <= ${viejo.hasta}::timestamptz then
           greatest(0, least(falta, ${viejo.centavos}::bigint - coalesce(sum(falta) over (
             order by created_at, id rows between unbounded preceding and 1 preceding), 0)))
           else 0 end as falta
    from (${pendientes(donde)}) q`;

/** Las que se terminaron de entregar desde una caja, para que su renglón no desaparezca al darla. */
const entregadasDesde = ({ organizacionId }: Donde, cajaId: string) => {
  const suyas = sql`
    select e.pago_id from propinas_entregadas e join movimientos_caja m on m.id = e.movimiento_id
     where m.organizacion_id = ${organizacionId} and m.sesion_caja_id = ${cajaId}
       and not exists (select 1 from movimientos_caja d where d.deshace_id = m.id)`;
  return sql`
    select p.id, p.orden_id, p.created_at, p.metodo, p.empleado_atiende_id, ${leQueda}, ${deCocinaDeLoQueQueda},
           a.a_cocina, 0
      from pagos p join ${apuntado(sql`q.id in (${suyas})`)} a on a.pago_id = p.id
      left join ${regresadoEnParte(sql`q.id in (${suyas})`)} r on r.pago_id = p.id
     where p.organizacion_id = ${organizacionId} and p.propina_entregada_en is not null and ${leQueda} > 0
       and not exists (select 1 from devoluciones d where d.pago_id = p.id)`;
};

/** La última que se le dio a alguien desde una caja y sigue en pie. */
const ultimaEntrega = ({ organizacionId }: Donde, cajaId: string | null) => sql`(
  select m.id from movimientos_caja m
   where m.organizacion_id = ${organizacionId} and m.sesion_caja_id = ${cajaId}
     and m.tipo = 'propina_entregada'
     and not exists (select 1 from movimientos_caja d where d.deshace_id = m.id)
     and exists (select 1 from propinas_entregadas e join pagos p on p.id = e.pago_id
                  where e.movimiento_id = m.id and e.para = l.para
                    and (l.para = 'cocina' or p.empleado_atiende_id = l.atiende))
   order by m.created_at desc, m.id desc limit 1)`;

/** Lo que se le debe a cada quien en una sucursal, y lo que ya se le dio de eso. */
export async function propinasDeCadaQuien(
  tx: Transaccion,
  donde: Donde,
  cajaId: string | null,
): Promise<readonly PropinaDeAlguien[]> {
  const viejo = await delViejo(tx, donde);
  const { rows } = await sql<PropinaDeAlguien>`
    with v as (
      ${porEntregar(donde, viejo)}
      ${cajaId === null ? sql`` : sql`union all ${entregadasDesde(donde, cajaId)}`}
    ), lados as (
      select case when v.atiende is null then 'sin_asignar' else 'persona' end as para, v.atiende, v.orden_id,
             v.metodo, v.propina - v.de_cocina as toca, v.propina - v.de_cocina - ${faltaSuya} as entregado
        from v where v.propina > v.de_cocina
      union all
      select 'cocina', null, v.orden_id, v.metodo, v.de_cocina, v.de_cocina - (v.falta - ${faltaSuya})
        from v where v.de_cocina > 0
    ), por_forma as (
      select para, atiende, metodo, sum(toca)::bigint as toca from lados group by para, atiende, metodo
    ), l as (
      select para, atiende, count(distinct orden_id)::int as cuentas, sum(toca)::bigint as toca,
             sum(entregado)::bigint as entregado
        from lados group by para, atiende
    )
    select l.para, l.atiende as "empleoId", n.nombre, l.cuentas, l.toca as "tocaCentavos",
           l.entregado as "entregadoCentavos", ${ultimaEntrega(donde, cajaId)} as "ultimaEntregaId",
           (select json_agg(json_build_object('metodo', f.metodo, 'centavos', f.toca) order by f.metodo)
              from por_forma f
             where f.para = l.para and f.atiende is not distinct from l.atiende) as de
      from l
      left join empleos e on e.id = l.atiende
      left join personas n on n.id = e.persona_id
     order by array_position(array['persona', 'cocina', 'sin_asignar'], l.para), l.toca desc, n.nombre
  `.execute(tx);
  return rows;
}

/** De lo que se le debe al equipo en una sucursal, cuánto entró por cada forma. */
export async function porEntregarPorForma(
  tx: Transaccion,
  donde: Donde,
): Promise<readonly { readonly metodo: FormaDePago; readonly centavos: bigint }[]> {
  const viejo = await delViejo(tx, donde);
  const { rows } = await sql<{ metodo: FormaDePago; centavos: bigint }>`
    select metodo, sum(falta)::bigint as centavos from (${porEntregar(donde, viejo)}) v
     where falta > 0 group by metodo order by metodo
  `.execute(tx);
  return rows;
}

/**
 * Lo mismo, y si entró en el cajón de esa caja: en su turno, o en uno anterior del mismo lugar, donde se quedó
 * apartada. Un corte del motor viejo no la aparta: la que había hasta ahí ya se contó en el fondo o se fue al banco.
 * Si ese lugar ya es de otra caja, la de la anterior tampoco está en su cajón.
 */
export async function porEntregarPorCajon(
  tx: Transaccion,
  donde: Donde,
  caja: { readonly id: string; readonly lugar: number | null; readonly abiertaEn: Date },
): Promise<
  readonly { readonly metodo: FormaDePago; readonly deEsteCajon: boolean; readonly centavos: bigint }[]
> {
  const viejo = await delViejo(tx, donde);
  const delLugar = (una: string) => sql`${sql.ref(`${una}.organizacion_id`)} = ${donde.organizacionId}
    and ${sql.ref(`${una}.sucursal_id`)} = ${donde.sucursalId} and ${sql.ref(`${una}.lugar`)} = ${caja.lugar}
    and ${sql.ref(`${una}.nombre_de_caja`)} is null and ${sql.ref(`${una}.abierta_en`)} < ${caja.abiertaEn}`;
  const { rows } = await sql<{ metodo: FormaDePago; deEsteCajon: boolean; centavos: bigint }>`
    select metodo, "deEsteCajon", sum(falta)::bigint as centavos from (
      select v.metodo, v.falta,
             coalesce(c.id = ${caja.id} or (${delLugar('c')} and not exists (
               select 1 from sesiones_caja r
                where ${delLugar('r')} and r.abierta_en >= c.abierta_en and r.del_equipo_centavos is null
             )), false) as "deEsteCajon"
        from (${porEntregar(donde, viejo)}) v
        join pagos p on p.id = v.id
        left join sesiones_caja c on c.id = p.sesion_caja_id
       where v.falta > 0
    ) w group by metodo, "deEsteCajon"
  `.execute(tx);
  return rows;
}

export interface CuentaSinAsignar {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly hora: Date;
  readonly centavos: bigint;
}

const CUANTAS_SE_ENSENAN = 100;

/** Las cuentas con propina que no tiene a quién dársele, la más reciente primero. */
export async function cuentasSinAsignar(tx: Transaccion, donde: Donde): Promise<readonly CuentaSinAsignar[]> {
  const viejo = await delViejo(tx, donde);
  const { rows } = await sql<CuentaSinAsignar>`
    select o.id as "cuentaId", o.serie, o.folio, m.numero as mesa, max(v.created_at) as hora,
           sum(${faltaSuya})::bigint as centavos
      from (${porEntregar(donde, viejo)}) v
      join ordenes o on o.id = v.orden_id
      left join mesas m on m.id = o.mesa_id
     where v.atiende is null and ${faltaSuya} > 0
     group by o.id, m.numero
     order by hora desc, o.id
     limit ${CUANTAS_SE_ENSENAN}
  `.execute(tx);
  return rows;
}

/**
 * Le da a alguien la propina de unas cuentas que era de otra persona, o de nadie. Sólo la que no se ha
 * entregado. Contesta de cuáles cuentas se la dio. Con las propinas apartadas y las del viejo ya apuntadas.
 */
export async function cambiarDeDueno(
  tx: Transaccion,
  donde: Donde,
  cambio: { readonly cuentas: readonly string[]; readonly de: string | null; readonly a: string },
): Promise<ReadonlySet<string>> {
  const { rows } = await sql<{ cuentaId: string }>`
    update pagos g set empleado_atiende_id = ${cambio.a}::uuid
      from (${pendientes(donde)}) v
     where g.id = v.id and v.orden_id = any(${cambio.cuentas}::uuid[])
       and v.atiende is not distinct from ${cambio.de}::uuid
       and v.propina > v.de_cocina and v.falta = v.propina - v.a_cocina
    returning g.orden_id as "cuentaId"
  `.execute(tx);
  return new Set(rows.map((fila) => fila.cuentaId));
}

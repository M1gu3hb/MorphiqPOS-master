import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Una venta completa: lo que se cobró de cada platillo y todo lo que le ha pasado. */

export interface RenglonCobrado {
  readonly id: string;
  readonly nombre: string;
  readonly cantidad: string;
  readonly importeCentavos: bigint;
  readonly devuelta: string;
  readonly seGuarda: boolean;
  /** Salió algo del almacén por él, y no ha vuelto. */
  readonly gasto: boolean;
}

export interface VentaCobrada {
  readonly version: number;
  readonly cajaId: string | null;
  readonly telefono: string | null;
  readonly totalCentavos: bigint;
  /** El motor viejo le regresó algo sin decir de cuál pago: no se sabe qué queda de cada uno. */
  readonly devueltaSinDecir: boolean;
  readonly renglones: readonly RenglonCobrado[];
}

export async function leerVendido(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<VentaCobrada | undefined> {
  const { rows } = await sql<Omit<VentaCobrada, 'renglones'>>`
    select o.version, o.sesion_caja_id as "cajaId", o.telefono_pedido as telefono, o.total_centavos as "totalCentavos",
           exists (select 1 from devoluciones d
                    where d.orden_id = o.id and d.pago_id is null and d.de_pago_id is null) as "devueltaSinDecir"
      from ordenes o where o.organizacion_id = ${organizacionId} and o.id = ${cuentaId}
  `.execute(tx);
  const [venta] = rows;
  if (venta === undefined) return undefined;
  const { rows: renglones } = await sql<RenglonCobrado>`
    select l.id, l.producto_nombre as nombre, l.cantidad::text, l.total_centavos as "importeCentavos",
           coalesce((select sum(x.cantidad) from devoluciones_lineas x where x.orden_linea_id = l.id), 0)::text as devuelta,
           coalesce(l.area_preparacion_snapshot, 'ninguno') = 'ninguno'
             or coalesce(p.estrategia_consumo = 'sku', false) as "seGuarda",
           coalesce(jsonb_array_length(l.gasto) > 0, false) and not l.gasto_regresado as gasto
      from orden_lineas l left join productos p on p.id = l.producto_id
     where l.organizacion_id = ${organizacionId} and l.orden_id = ${cuentaId} and l.anulada_en is null
     order by l.orden_visual, l.created_at, l.id
  `.execute(tx);
  return { ...venta, renglones };
}

export interface PasoGuardado {
  readonly que: 'cobro' | 'devolucion' | 'correccion' | 'deshecho';
  readonly cuando: Date;
  readonly quien: string | null;
  readonly autorizo: string | null;
  /** Lo que se escribió, o la forma de pago de un cobro. */
  readonly nota: string | null;
  readonly centavos: bigint | null;
  readonly operacionId: string | null;
  readonly detalle: unknown;
  readonly empleadoId: string | null;
  /** Ya se deshizo. */
  readonly deshecha: boolean;
  /** De una devolución: por la terminal, y si salió de una caja que ya se cortó. */
  readonly porTerminal: number;
  readonly terminalHecha: boolean;
  readonly cajaCortada: boolean;
}

/** Los cobros, las devoluciones y las correcciones de una venta, en orden. Lo que se quitó mientras se cobraba, no. */
export async function leerHistoria(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly PasoGuardado[]> {
  const { rows } = await sql<PasoGuardado>`
    with pasos as (
      select 'cobro' as que, p.created_at as cuando, p.id as orden, coalesce(p.empleado_cobra_id, o.empleado_cobra_id) as empleado_id,
             null::uuid as autoriza_id, p.metodo as nota, p.monto_centavos + p.propina_centavos as centavos,
             null::uuid as operacion_id, null::jsonb as detalle, false as deshecha
        from pagos p join ordenes o on o.id = p.orden_id
       where p.organizacion_id = ${organizacionId} and p.orden_id = ${cuentaId}
         and not exists (select 1 from devoluciones d where d.pago_id = p.id and d.created_at < o.cerrada_en)
      union all
      select case when p.deshace_id is null then p.tipo else 'deshecho' end, p.hecha_en, p.id, p.empleado_id, p.autoriza_id,
             p.nota, null, p.id, p.detalle, exists (select 1 from operaciones d where d.deshace_id = p.id)
        from operaciones p
       where p.organizacion_id = ${organizacionId} and p.orden_id = ${cuentaId}
      union all
      -- Las que canceló el ticket completo, o el motor viejo: no llevan operación. Con la última se contestó qué volvía al almacén.
      select 'devolucion', d.created_at, min(d.id::text)::uuid, d.empleado_id, d.autoriza_id, d.motivo,
             sum(d.monto_centavos)::bigint, null,
             case when d.created_at = max(d.created_at) over () then (
               select jsonb_build_object('platillos', a.payload -> 'platillos')
                 from auditoria a
                where a.organizacion_id = ${organizacionId} and a.entidad = 'orden' and a.entidad_id = ${cuentaId}
                  and a.accion = 'cuenta.cancelar_cobro' and coalesce(a.payload ->> 'resultado', 'ok') = 'ok'
                  and a.payload -> 'platillos' <> '[]'::jsonb
                order by a.created_at desc limit 1) end,
             false
        from devoluciones d join ordenes o on o.id = d.orden_id
       where d.organizacion_id = ${organizacionId} and d.orden_id = ${cuentaId} and d.operacion_id is null
         and not coalesce(d.created_at < o.cerrada_en, false)
       group by d.created_at, d.empleado_id, d.autoriza_id, d.motivo
      union all
      -- La de $0 no devuelve dinero: que se canceló sólo quedó en el rastro.
      select 'devolucion', a.created_at, null, (a.payload ->> 'empleoId')::uuid, (a.payload #>> '{autoriza,empleoId}')::uuid,
             a.payload ->> 'motivo', 0, null, jsonb_build_object('platillos', a.payload -> 'platillos'), false
        from auditoria a join ordenes o on o.id = a.entidad_id
       where a.organizacion_id = ${organizacionId} and a.entidad = 'orden' and a.entidad_id = ${cuentaId}
         and a.accion = 'cuenta.cancelar_cobro' and coalesce(a.payload ->> 'resultado', 'ok') = 'ok'
         and a.payload -> 'yaEstaba' = 'false'::jsonb and o.estado = 'reembolsada'
         and not exists (select 1 from devoluciones d where d.orden_id = o.id)
    )
    select s.que, s.cuando, nq.nombre as quien,
           case when s.autoriza_id is distinct from s.empleado_id then na.nombre end as autorizo,
           s.nota, s.centavos, s.operacion_id as "operacionId", s.detalle, s.empleado_id as "empleadoId", s.deshecha,
           t.cuantas as "porTerminal", t.hecha as "terminalHecha", t.cortada as "cajaCortada"
      from pasos s
      left join empleos eq on eq.id = s.empleado_id
      left join personas nq on nq.id = eq.persona_id
      left join empleos ea on ea.id = s.autoriza_id
      left join personas na on na.id = ea.persona_id
      left join lateral (
        select count(*) filter (where d.metodo in ('tarjeta', 'transferencia'))::int as cuantas,
               coalesce(bool_and(d.terminal_en is not null) filter (where d.metodo in ('tarjeta', 'transferencia')), false) as hecha,
               coalesce(bool_or(c.cerrada_en is not null), false) as cortada
          from devoluciones d left join sesiones_caja c on c.id = coalesce(d.sesion_caja_id, d.corte_id)
         where d.operacion_id = s.operacion_id
      ) t on true
     order by s.cuando, s.que = 'deshecho', s.orden
  `.execute(tx);
  return rows;
}

/** ¿Ya la abrió esta persona, sabiendo que queda anotado? */
export async function yaLaAbrio(
  tx: Transaccion,
  { organizacionId, identidadId, cuentaId }: Readonly<Record<'organizacionId' | 'identidadId' | 'cuentaId', string>>,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from auditoria
     where organizacion_id = ${organizacionId} and entidad = 'orden' and entidad_id = ${cuentaId}
       and accion = 'ventas.abrir' and identidad_id = ${identidadId} and coalesce(payload ->> 'resultado', 'ok') = 'ok'
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

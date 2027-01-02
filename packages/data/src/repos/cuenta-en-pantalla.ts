import type { CuentaEnPantalla, PagoEnPantalla } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { AnticipoGuardado } from './anticipos.ts';
import { nombreDelLugar } from './cajas-del-negocio.ts';
import { prometidaDe } from './para-llevar.ts';
import { COMO_COMENSAL } from './portal-en-piso.ts';
import { medidaDe, notaDe, pesoDe } from './renglones.ts';

type LoQueDiceUnaRegla =
  | 'folio'
  | 'impuestoIncluido'
  | 'iva'
  | 'descuento'
  | 'partes'
  | 'faltaCentavos'
  | 'pagos'
  | 'anticipo';

export type PagoLeido = Omit<PagoEnPantalla, 'sePuedeQuitar' | 'caja'> & {
  /** La caja donde entró, si sigue sin su corte. */
  readonly cajaAbierta: { readonly id: string; readonly nombre: string; readonly terminalId: string; readonly abiertaEn: string } | null;
  readonly propinaEntregada: boolean;
};

/** La cuenta completa en una consulta. Lo que depende de una regla lo dice quien la pinta. */
export type CuentaLeida = Omit<CuentaEnPantalla, LoQueDiceUnaRegla> & {
  readonly partes: readonly Omit<CuentaEnPantalla['partes'][number], 'faltaCentavos'>[];
  readonly pagos: readonly PagoLeido[];
  /** Nulo si la cuenta no trae el suyo. */
  readonly iva: { readonly puntosBase: number; readonly incluido: boolean } | null;
  readonly descuento: Omit<NonNullable<CuentaEnPantalla['descuento']>, 'topado'> | null;
  readonly anticipos: readonly Omit<AnticipoGuardado, 'reservaId'>[];
  readonly serie: string;
  readonly folio: number | null;
};

const UTC = sql.raw(`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`);

export async function leerCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  zona: string,
  ahora: Date,
): Promise<CuentaLeida | null> {
  const { rows } = await sql<{ cuenta: CuentaLeida }>`
    with renglones as (
      select l.*, a.nombre as autorizo,
             (select max(c.ronda) from comanda_items i join comandas c on c.id = i.comanda_id
               where i.orden_linea_id = l.id and i.organizacion_id = l.organizacion_id) as ronda,
             (l.estado_preparacion <> 'pendiente' or exists (
               select 1 from comanda_items i
                where i.orden_linea_id = l.id and i.organizacion_id = l.organizacion_id)) as enviado
        from orden_lineas l
        left join empleos e on e.id = l.cortesia_autoriza_id
        left join personas a on a.id = e.persona_id
       where l.organizacion_id = ${organizacionId} and l.orden_id = ${cuentaId}
    )
    select json_build_object(
      'id', o.id, 'estado', o.estado, 'serie', o.serie, 'folio', o.folio,
      'comensales', (select coalesce(json_agg(${COMO_COMENSAL} order by g.numero), '[]')
                       from portal_visitas v join portal_lugares g on g.visita_id = v.id
                      where v.orden_id = o.id
                        and (g.salio_en is null or exists (
                          select 1 from renglones r join portal_renglones t on t.id = r.portal_renglon_id
                           where t.lugar_id = g.id))),
      'propinaElegida', (select json_build_object('modo', v.propina_modo, 'valor', v.propina_valor)
                           from portal_visitas v
                          where v.orden_id = o.id and v.propina_modo is not null
                            and o.estado in ('cuenta_solicitada', 'parcialmente_pagada', 'pagada')),
      'mesaId', o.mesa_id, 'personas', o.personas, 'nombre', o.cliente_nombre, 'clienteId', o.cliente_id,
      'atiende', pa.nombre,
      'abiertaEn', to_char(o.created_at at time zone 'UTC', ${UTC}),
      'mesas', (select coalesce(json_agg(m.numero order by m.numero), '[]')
                  from mesas p join mesas m
                    on m.organizacion_id = p.organizacion_id and m.activa
                   and coalesce(m.unida_a_mesa_id, m.id) = p.id
                 where p.organizacion_id = o.organizacion_id and p.orden_activa_id = o.id),
      'paraLlevar', case when o.canal = 'llevar' and o.mesa_id is null and o.numero_pedido is not null
        then json_build_object('numero', o.numero_pedido, 'nombre', o.nombre_pedido,
                               'telefono', o.telefono_pedido, 'prometida', ${prometidaDe(zona)}) end,
      'subtotalCentavos', o.subtotal_centavos,
      'cortesiasCentavos', (select coalesce(sum(r.subtotal_centavos), 0)::bigint from renglones r
                             where r.cortesia_motivo is not null and r.anulada_en is null),
      'descuento', case when o.descuento_tipo is null then null else json_build_object(
        'tipo', o.descuento_tipo, 'valor', o.descuento_valor, 'motivo', o.descuento_motivo,
        'autorizo', pd.nombre,
        'montoCentavos', (select coalesce(sum(r.descuento_centavos), 0)::bigint from renglones r
                           where r.cortesia_motivo is null and r.anulada_en is null)) end,
      'iva', case when o.iva_bp is null then null else json_build_object(
        'puntosBase', o.iva_bp, 'incluido', o.iva_incluido) end,
      'impuestosCentavos', o.impuestos_centavos, 'totalCentavos', o.total_centavos,
      'vecesImpresa', o.precuentas_impresas,
      'partes', (select coalesce(json_agg(json_build_object(
                          'indice', q.indice, 'totalCentavos', q.total_centavos,
                          'pagada', q.pagada_en is not null) order by q.indice), '[]')
                   from partes_cuenta q where q.orden_id = o.id),
      'anticipos', (select coalesce(json_agg(json_build_object(
                          'folio', v.folio, 'centavos', a.centavos, 'usadoCentavos', a.usado_centavos)
                          order by a.puesto_en, a.reserva_id), '[]')
                      from reservas_anticipos a join reservas_linea v on v.id = a.reserva_id
                     where a.organizacion_id = o.organizacion_id and a.orden_id = o.id),
      'pagos', (select coalesce(json_agg(json_build_object(
                          'id', g.id, 'parte', g.parte, 'metodo', g.metodo,
                          'montoCentavos', g.monto_centavos, 'propinaCentavos', g.propina_centavos,
                          'recibidoCentavos', g.recibido_centavos, 'cambioCentavos', g.cambio_centavos,
                          'cobro', (select p.nombre from empleos e join personas p on p.id = e.persona_id
                                     where e.id = coalesce(g.empleado_cobra_id, o.empleado_cobra_id)),
                          'cobradoEn', to_char(g.created_at at time zone 'UTC', ${UTC}),
                          'devuelto', g.estado = 'reembolsado' or exists (
                            select 1 from devoluciones d where d.pago_id = g.id),
                          'cajaAbierta', (select json_build_object('id', c.id, 'terminalId', c.terminal_id,
                              'nombre', coalesce(c.nombre_de_caja, ${nombreDelLugar(sql`c.lugar`)}, t.nombre),
                              'abiertaEn', to_char(c.abierta_en at time zone 'UTC', ${UTC}))
                            from sesiones_caja c join terminales t on t.id = c.terminal_id
                            left join cajas k on k.sucursal_id = c.sucursal_id and k.lugar = c.lugar
                            left join configuracion cf on cf.organizacion_id = c.organizacion_id
                           where c.id = g.sesion_caja_id and c.cerrada_en is null),
                          'propinaEntregada', g.propina_centavos > 0 and (
                            g.propina_entregada_en is not null or o.propina_liquidacion_id is not null
                            or exists (select 1 from propinas_entregadas e where e.pago_id = g.id
                                 and not exists (select 1 from movimientos_caja m
                                                  where m.deshace_id = e.movimiento_id)))
                        ) order by g.created_at, g.parte, g.id), '[]')
                  from pagos g where g.organizacion_id = o.organizacion_id and g.orden_id = o.id),
      'renglones', (select coalesce(json_agg(json_build_object(
          'id', r.id, 'productoId', r.producto_id, 'nombre', r.producto_nombre,
          'cantidad', r.cantidad, 'precioCentavos', r.precio_unitario_centavos,
          'valorCentavos', r.subtotal_centavos,
          'importeCentavos', case when r.anulada_en is null then r.total_centavos else 0 end,
          'opciones', coalesce(r.opciones, '[]'::jsonb), 'nota', ${notaDe('r')},
          'medida', ${medidaDe('r', 'r.medida_id')}, 'peso', ${pesoDe('r')}, 'paraLlevar', r.para_llevar,
          'vaDespues', r.marcha_estado = 'retenida', 'enviado', r.enviado, 'ronda', r.ronda,
          'estado', r.estado_preparacion,
          'cancelado', case when r.anulada_en is null then null
                            else json_build_object('motivo', r.motivo_anulacion) end,
          'cortesia', case when r.cortesia_motivo is null then null
                           else json_build_object('motivo', r.cortesia_motivo,
                                                  'autorizo', r.autorizo) end,
          'delAlmacen', case when o.estado <> 'reembolsada' and r.anulada_en is null and not r.gasto_regresado and jsonb_array_length(r.gasto) > 0
            then r.cantidad - coalesce((select sum(x.cantidad) from devoluciones_lineas x where x.orden_linea_id = r.id), 0)
            else 0 end,
          'portal', (select json_build_object('renglonId', t.id, 'ronda', t.ronda_id, 'de', t.lugar_id,
                                              'agotado', coalesce(x.agotado_hasta > ${ahora}, false))
                       from portal_renglones t join productos x on x.id = t.producto_id
                      where t.id = r.portal_renglon_id)
        ) order by r.orden_visual, r.created_at, r.anulada_en nulls first, r.id), '[]') from renglones r)
    ) as cuenta
      from ordenes o
      left join empleos ea on ea.id = o.empleado_atiende_id
      left join personas pa on pa.id = ea.persona_id
      left join empleos ed on ed.id = o.descuento_autoriza_id
      left join personas pd on pd.id = ed.persona_id
     where o.organizacion_id = ${organizacionId} and o.id = ${cuentaId}
  `.execute(tx);
  return rows[0]?.cuenta ?? null;
}

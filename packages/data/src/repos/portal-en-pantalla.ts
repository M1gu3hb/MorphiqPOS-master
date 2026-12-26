import type { LoQueCambio, OpcionesElegidas, PropinaDelPortal } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { COMO_SE_LLAMA, sigueAhi, SILLAS_DEL_GRUPO, type Vigencia } from './portal.ts';

/** Todo lo que ve un teléfono, en una consulta: se pregunta cada pocos segundos. Los instantes, en milisegundos. */

interface RenglonLeido {
  readonly id: string;
  readonly de: string;
  readonly rondaId: string | null;
  readonly productoId: string;
  readonly nombre: string;
  readonly cantidad: number;
  readonly opciones: readonly OpcionesElegidas[];
  readonly nota: string | null;
  readonly precioCentavos: number;
}

export interface MesaDelPortal {
  readonly yo: string;
  readonly cuentaId: string | null;
  readonly estadoDeLaCuenta: string | null;
  readonly visitaCerrada: boolean;
  readonly mesa: { readonly nombre: string; readonly sillas: number; readonly atiende: string | null };
  readonly alergia: string | null;
  readonly calificada: boolean;
  readonly llamaEn: number | null;
  readonly cuentaEn: number | null;
  readonly propina: PropinaDelPortal | null;
  readonly dice: LoQueCambio | null;
  /** Cuándo se pidió lo último que ya no vale porque nadie lo confirmó. */
  readonly vencioLoDe: number | null;
  readonly gente: readonly {
    readonly id: string;
    readonly numero: number;
    readonly nombre: string | null;
    readonly silla: number;
  }[];
  readonly rondas: readonly { readonly id: string; readonly pidio: number }[];
  /** Lo que se está juntando, y lo pedido que espera a que abran la mesa o a que el mesero lo acepte. */
  readonly juntando: readonly RenglonLeido[];
  /** Lo que ya está en la comanda y salió de un teléfono de los que siguen, como lo tiene la comanda. */
  readonly pedido: readonly (RenglonLeido & {
    readonly estado: string;
    readonly enviado: boolean;
    /** La que escribió el comensal. */
    readonly notaPedida: string | null;
    /** La medida que lleva, si en el teléfono se eligió. */
    readonly medidaId: string | null;
  })[];
  /** Lo demás de la comanda: lo que anotó el mesero y lo de los teléfonos que ya sacaron. */
  readonly delMesero: readonly { readonly nombre: string; readonly cantidad: number; readonly importe: number }[];
  /** Nulo si la mesa no se ha abierto. */
  readonly importes: {
    /** Descuentos y cortesías. */
    readonly rebajaCentavos: number;
    readonly totalCentavos: number;
    readonly ivaBp: number | null;
    readonly ivaIncluido: boolean | null;
    readonly pagos: number;
    readonly pagadoCentavos: number;
    /** El anticipo de su reserva, mientras la cuenta sigue abierta. Después ya es un pago. */
    readonly anticipoCentavos: number;
    readonly propinaPagadaCentavos: number;
  } | null;
}

const milis = (columna: string) => sql.raw(`floor(extract(epoch from ${columna}) * 1000)::bigint`);

export async function leerMesaDelPortal(
  tx: Transaccion,
  organizacionId: string,
  huella: string,
  valen: Vigencia,
): Promise<MesaDelPortal | null> {
  const { rows } = await sql<{ mesa: MesaDelPortal }>`
    with visita as (
      select v.*, l.id as yo, l.alergia, l.calificada_en, o.estado, o.empleado_atiende_id,
             o.total_centavos, o.iva_bp, o.iva_incluido, coalesce(o.mesa_id, v.mesa_id) as en_mesa
        from portal_lugares l
        join portal_visitas v on v.id = l.visita_id
        left join ordenes o on o.id = v.orden_id
       where l.organizacion_id = ${organizacionId} and l.llave_huella = ${huella}
         and ${sigueAhi(valen)}
    ), gente as (
      select l.* from portal_lugares l join visita v on v.id = l.visita_id
        left join ordenes o on o.id = v.orden_id
       where ${sigueAhi(valen)}
    ), rondas as (
      select r.* from portal_rondas r join visita v on v.id = r.visita_id
       where v.orden_id is not null or r.pidio_en >= ${valen.toco}
    ), comanda as (
      select l.* from orden_lineas l join visita v on v.orden_id = l.orden_id where l.anulada_en is null
    ), pagado as (
      select g.* from pagos g join visita v on v.orden_id = g.orden_id
       where g.estado <> 'reembolsado' and not exists (select 1 from devoluciones d where d.pago_id = g.id)
    )
    select json_build_object(
      'yo', v.yo, 'cuentaId', v.orden_id, 'estadoDeLaCuenta', v.estado,
      'visitaCerrada', v.cerrada_en is not null,
      'mesa', (select json_build_object(
                 'nombre', ${COMO_SE_LLAMA}, 'sillas', ${SILLAS_DEL_GRUPO},
                 'atiende', (select q.nombre from empleos e join personas q on q.id = e.persona_id
                              where e.id = v.empleado_atiende_id))
                 from mesas m where m.id = v.en_mesa),
      'alergia', v.alergia, 'calificada', v.calificada_en is not null,
      'llamaEn', ${milis('v.llama_en')}, 'cuentaEn', ${milis('v.cuenta_en')},
      'propina', case when v.propina_modo is null then null else json_build_object(
        'modo', v.propina_modo, 'valor', v.propina_valor) end,
      'dice', case when v.dice_que is null then null else json_strip_nulls(json_build_object(
        'que', v.dice_que, 'platillos', v.dice_platillos, 'cuando', ${milis('v.dice_en')})) end,
      'vencioLoDe', case when v.orden_id is null then (
        select ${milis('max(r.pidio_en)')} from portal_rondas r
         where r.visita_id = v.id and r.pidio_en < ${valen.toco}) end,
      'gente', (select json_agg(json_build_object('id', g.id, 'numero', g.numero, 'nombre', g.nombre,
                                                  'silla', g.silla) order by g.numero) from gente g),
      'rondas', (select coalesce(json_agg(json_build_object('id', r.id, 'pidio', ${milis('r.pidio_en')})
                                          order by r.pidio_en, r.id), '[]') from rondas r),
      'juntando', (select coalesce(json_agg(json_build_object(
                            'id', r.id, 'de', r.lugar_id, 'rondaId', r.ronda_id,
                            'productoId', r.producto_id, 'nombre', p.nombre, 'cantidad', r.cantidad,
                            'opciones', r.opciones, 'nota', r.nota, 'precioCentavos', r.precio_centavos
                          ) order by r.created_at, r.id), '[]')
                     from portal_renglones r
                     join gente g on g.id = r.lugar_id
                     join productos p on p.id = r.producto_id
                     left join rondas d on d.id = r.ronda_id
                    where r.visita_id = v.id and (r.ronda_id is null or (d.id is not null and d.en_cuenta_en is null))),
      'pedido', (select coalesce(json_agg(json_build_object(
                          'id', c.id, 'de', r.lugar_id, 'rondaId', r.ronda_id,
                          'productoId', c.producto_id, 'nombre', c.producto_nombre, 'cantidad', c.cantidad,
                          'opciones', coalesce(c.opciones, '[]'::jsonb), 'nota', c.notas, 'notaPedida', r.nota,
                          'medidaId', case when r.opciones @> '[{"grupoId":"medida"}]' then c.medida_id end,
                          'precioCentavos', c.precio_unitario_centavos, 'estado', c.estado_preparacion,
                          'enviado', c.estado_preparacion <> 'pendiente' or exists (
                            select 1 from comanda_items i where i.orden_linea_id = c.id)
                        ) order by c.orden_visual, c.created_at, c.id), '[]')
                   from comanda c join portal_renglones r on r.id = c.portal_renglon_id
                   join gente g on g.id = r.lugar_id),
      'delMesero', (select coalesce(json_agg(json_build_object(
                             'nombre', j.nombre, 'cantidad', j.cantidad, 'importe', j.importe)
                           order by j.primero, j.nombre), '[]')
                      from (select c.producto_nombre as nombre, sum(c.cantidad) as cantidad,
                                   sum(c.subtotal_centavos)::bigint as importe, min(c.orden_visual) as primero
                              from comanda c
                             where not exists (select 1 from portal_renglones r join gente g on g.id = r.lugar_id
                                                where r.id = c.portal_renglon_id)
                             group by c.producto_nombre) j),
      'importes', case when v.orden_id is null then null else json_build_object(
        'rebajaCentavos', (select coalesce(sum(c.subtotal_centavos - c.total_centavos), 0)::bigint from comanda c),
        'totalCentavos', v.total_centavos, 'ivaBp', v.iva_bp, 'ivaIncluido', v.iva_incluido,
        'pagos', (select count(*) from pagado),
        'pagadoCentavos', (select coalesce(sum(g.monto_centavos), 0)::bigint from pagado g),
        'anticipoCentavos', (select coalesce(sum(a.centavos), 0)::bigint from reservas_anticipos a
                              where a.orden_id = v.orden_id and a.usado_centavos is null),
        'propinaPagadaCentavos', (select coalesce(sum(g.propina_centavos), 0)::bigint from pagado g)) end
    ) as mesa
      from visita v
  `.execute(tx);
  return rows[0]?.mesa ?? null;
}

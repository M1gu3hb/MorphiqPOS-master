import type { PedidoParaLlevar } from '@morphiqpos/contracts';
import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { IvaDeCuenta } from './cuentas.ts';

/** Los pedidos para llevar: órdenes sin mesa, con número, nombre, teléfono y hora prometida. */

const UTC = sql.raw(`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`);

/** La hora prometida de la orden `o`, como la dice el negocio y como instante. */
export const prometidaDe = (zona: string): RawBuilder<unknown> => sql`
  case when o.prometida_para is null then null else json_build_object(
    'hora', to_char(o.prometida_para at time zone ${zona}, 'HH24:MI'),
    'en', to_char(o.prometida_para at time zone 'UTC', ${UTC})) end`;

/** El instante de una «HH:MM» de ese día de trabajo: antes del cambio de día, ya es la madrugada siguiente. */
export async function instanteDe(
  tx: Transaccion,
  { dia, hora, horaCambio, zona }: Readonly<Record<'dia' | 'hora' | 'horaCambio' | 'zona', string>>,
): Promise<Date> {
  const { rows } = await sql<{ en: Date }>`
    select (${dia}::date + ${hora < horaCambio ? 1 : 0}::int + ${hora}::time) at time zone ${zona} as en
  `.execute(tx);
  const en = rows[0]?.en;
  if (en === undefined) throw new Error('No se pudo saber qué hora es ésa.');
  return en;
}

/**
 * El siguiente número del día, de todo el negocio. El candado es el del motor viejo, con su mismo nombre:
 * mientras vivan los dos, tampoco se lo quitan entre ellos. Se suelta al terminar la transacción.
 */
export async function siguienteNumero(
  tx: Transaccion,
  organizacionId: string,
  dia: string,
): Promise<number> {
  await sql`
    select pg_advisory_xact_lock(hashtext('morphiqpos.venta.numero_para_llevar'), hashtext(${organizacionId}))
  `.execute(tx);
  const { rows } = await sql<{ numero: number }>`
    select coalesce(max(numero_pedido), 0)::int + 1 as numero from ordenes
     where organizacion_id = ${organizacionId} and dia_del_pedido = ${dia}::date
  `.execute(tx);
  return rows[0]?.numero ?? 1;
}

export async function crear(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly terminalId: string | null;
    readonly atiendeId: string;
    readonly numero: number;
    readonly dia: string;
    readonly nombre: string | null;
    readonly telefono: string | null;
    readonly prometida: Date | null;
    readonly iva: IvaDeCuenta;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('ordenes')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      terminal_id: datos.terminalId,
      empleado_atiende_id: datos.atiendeId,
      canal: 'llevar',
      numero_pedido: datos.numero,
      dia_del_pedido: datos.dia,
      nombre_pedido: datos.nombre,
      telefono_pedido: datos.telefono,
      prometida_para: datos.prometida,
      iva_bp: datos.iva.tasaPuntosBase,
      iva_incluido: datos.iva.incluidoEnPrecio,
      estrategia_captura: 'mostrador',
      estrategia_cumplimiento: 'preparacion',
      // Nunca `borrador`: el motor viejo toma el de su aparato como su carrito, y lo vacía.
      estado: 'confirmada',
      created_at: datos.ahora,
      updated_at: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export type PedidoLeido = Omit<PedidoParaLlevar, 'estado' | 'pago'> & {
  /** El de la cuenta. */
  readonly estadoDeLaCuenta: string;
  /** Comandas en el fuego. */
  readonly pendientes: number;
  readonly renglones: number;
  readonly sinMandar: number;
};

/** Uno que nadie entregó en estos días ya no se entregó: se deja de enseñar. El que se debe, nunca. */
const DIAS_DE_GRACIA = 2;

/** Los que faltan de cobrar o de entregar en una sucursal. */
export async function pendientes(
  tx: Transaccion,
  { organizacionId, sucursalId, hoy, zona }: Readonly<
    Record<'organizacionId' | 'sucursalId' | 'hoy' | 'zona', string>
  >,
): Promise<readonly PedidoLeido[]> {
  const { rows } = await sql<PedidoLeido>`
    select o.id as "cuentaId", o.numero_pedido as numero, o.nombre_pedido as nombre,
           o.telefono_pedido as telefono, ${prometidaDe(zona)} as prometida,
           o.estado as "estadoDeLaCuenta", o.total_centavos::float8 as "totalCentavos",
           to_char(o.created_at at time zone 'UTC', ${UTC}) as "abiertoEn",
           to_char(k.lista at time zone 'UTC', ${UTC}) as "listoEn",
           o.dia_del_pedido <> ${hoy}::date as "deOtroDia",
           k.pendientes, r.renglones, r."sinMandar"
      from ordenes o
     cross join lateral (
       select count(*) filter (where c.estado in ('nuevo', 'en_preparacion'))::int as pendientes,
              count(*) filter (where c.estado = 'listo')::int as listas, max(c.lista_en) as lista
         from comandas c where c.organizacion_id = o.organizacion_id and c.orden_id = o.id) k
     cross join lateral (
       select count(*)::int as renglones,
              count(*) filter (where l.estado_preparacion = 'pendiente' and not exists (
                select 1 from comanda_items i where i.orden_linea_id = l.id))::int as "sinMandar"
         from orden_lineas l
        where l.organizacion_id = o.organizacion_id and l.orden_id = o.id and l.anulada_en is null) r
     where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
       and o.canal = 'llevar' and o.numero_pedido is not null
       and (o.estado in ('confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada', 'parcialmente_pagada')
            or (o.estado in ('pagada', 'reembolsada') and k.pendientes + k.listas > 0
                and o.dia_del_pedido >= ${hoy}::date - ${DIAS_DE_GRACIA}::int))
     order by coalesce(o.prometida_para, o.created_at), o.dia_del_pedido, o.numero_pedido
  `.execute(tx);
  return rows;
}

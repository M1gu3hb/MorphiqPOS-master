import type { FormaCobrada } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { enSuColumna, type BilletesAnotados } from './billetes.ts';
import { saleEn } from './cajas.ts';
import { apuntado, yaEntregadaEnLaDevolucion } from './propinas.ts';

/** Un ticket que se devolvió: de qué caja era el cobro y en el corte de cuál sale. */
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
  /** Nulo si todavía no sale en ninguno, o si lo devolvió el motor viejo sin decir de cuál. */
  readonly devueltoEnId: string | null;
  /** No había ninguna abierta: se regresó por la terminal o el banco. */
  readonly sinCaja: boolean;
}

/** Los que se cobraron o se devolvieron en una caja. El más reciente primero. */
export async function ticketsDevueltos(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  formas: readonly FormaCobrada[],
): Promise<readonly TicketDevuelto[]> {
  const deEstaCaja = sql`d.organizacion_id = ${organizacionId} and d.metodo = any(${formas}::text[])
         and (${saleEn(cajaId)}
              or d.orden_id in (select orden_id from pagos
                                 where organizacion_id = ${organizacionId}
                                   and sesion_caja_id = ${cajaId}))`;
  const { rows } = await sql<TicketDevuelto>`
    with suyas as (
      select d.*, coalesce(p.sesion_caja_id, o.sesion_caja_id) as cobrado_en,
             case when ${saleEn(cajaId)} then ${cajaId}::uuid else coalesce(d.sesion_caja_id, d.corte_id) end as devuelto_en,
             o.serie, o.folio, m.numero as mesa,
             -- La que liquidó el motor viejo no se deshace: vale lo anotado al devolver.
             case when o.propina_liquidacion_id is null then ${yaEntregadaEnLaDevolucion}
                  else d.propina_entregada_centavos end as ya_entregada
        from devoluciones d
        join ordenes o on o.id = d.orden_id
        left join pagos p on p.id = coalesce(d.pago_id, d.de_pago_id)
        left join ${apuntado(sql`q.orden_id in (select d.orden_id from devoluciones d where ${deEstaCaja})`)} a
          on a.pago_id = p.id
        left join mesas m on m.id = o.mesa_id
       where ${deEstaCaja}
    )
    select orden_id as "cuentaId", serie, folio, mesa, created_at as hora,
           sum(monto_centavos - propina_centavos)::bigint as "montoCentavos",
           sum(propina_centavos)::bigint as "propinaCentavos",
           sum(ya_entregada)::bigint as "propinaYaEntregadaCentavos",
           array_agg(distinct metodo) as metodos,
           cobrado_en as "cobradoEnId", devuelto_en as "devueltoEnId", sesion_caja_id is null as "sinCaja"
      from suyas
     where ${cajaId} in (cobrado_en, devuelto_en)
     group by orden_id, serie, folio, mesa, created_at, cobrado_en, devuelto_en, sesion_caja_id
     order by created_at desc, orden_id, cobrado_en
  `.execute(tx);
  return rows;
}

/** Lo que se regresa de un pago. `entero`: con esto ya no le queda nada. */
export interface PagoRegresado {
  readonly pagoId: string;
  /** De cuál caja sale. Nula: no había ninguna abierta y salió por la terminal o el banco. */
  readonly cajaId: string | null;
  readonly entero: boolean;
  readonly metodo: FormaCobrada;
  /** Sin la propina. */
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  readonly propinaEntregadaCentavos: bigint;
}

/**
 * Anota lo que se regresó de una venta: una por pago, cada una en el corte de su caja, y los platillos en la primera. El
 * pago no se toca: el corte donde entró no cambia.
 */
export async function anotarDevolucion(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly cuentaId: string;
    readonly operacionId: string;
    readonly motivo: string;
    readonly empleadoId: string;
    readonly autorizaId: string;
    /** La cuenta sigue cobrada: no se canceló. */
    readonly enParte: boolean;
    /** Algo de lo devuelto se puede volver a vender: regresó al almacén. */
    readonly alAlmacen: boolean;
    /** En cuáles se regresó el efectivo, todo junto: entonces sale de una sola caja. */
    readonly billetes: BilletesAnotados | null;
    readonly ahora: Date;
  },
  pagos: readonly PagoRegresado[],
  platillos: readonly {
    readonly id: string;
    readonly cantidad: string;
    readonly importeCentavos: bigint;
  }[],
): Promise<void> {
  const elPrimero = pagos.find((pago) => pago.metodo === 'efectivo');
  const hechas = await tx
    .insertInto('devoluciones')
    .values(
      pagos.map((pago) => ({
        organizacion_id: datos.organizacionId,
        sucursal_id: datos.sucursalId,
        orden_id: datos.cuentaId,
        sesion_caja_id: pago.cajaId,
        pago_id: pago.entero ? pago.pagoId : null,
        de_pago_id: pago.entero ? null : pago.pagoId,
        operacion_id: datos.operacionId,
        en_parte: datos.enParte,
        metodo: pago.metodo,
        monto_centavos: pago.montoCentavos + pago.propinaCentavos,
        propina_centavos: pago.propinaCentavos,
        propina_entregada_centavos: pago.propinaEntregadaCentavos,
        motivo: datos.motivo,
        empleado_id: datos.empleadoId,
        autoriza_id: datos.autorizaId,
        // De cuál platillo, y lo que se contestó de cada uno, queda en la operación.
        regresa_al_inventario: datos.alAlmacen,
        billetes: pago === elPrimero ? enSuColumna(datos.billetes) : null,
        created_at: datos.ahora,
      })),
    )
    .returning('id')
    .execute();
  const [primera] = hechas;
  if (primera === undefined || platillos.length === 0) return;
  await tx
    .insertInto('devoluciones_lineas')
    .values(
      platillos.map((uno) => ({
        organizacion_id: datos.organizacionId,
        devolucion_id: primera.id,
        orden_linea_id: uno.id,
        cantidad: uno.cantidad,
        monto_centavos: uno.importeCentavos,
        created_at: datos.ahora,
      })),
    )
    .execute();
}

/**
 * Lo que se regresó sin ninguna caja abierta y todavía no sale en un corte sale en éste, y en ninguno más. Dice
 * cuánto fue.
 */
export async function anotarCorte(
  tx: Transaccion,
  { organizacionId, sucursalId }: { readonly organizacionId: string; readonly sucursalId: string },
  cajaId: string,
): Promise<bigint> {
  const hechas = await tx
    .updateTable('devoluciones')
    .set({ corte_id: cajaId })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('sesion_caja_id', 'is', null)
    .where('corte_id', 'is', null)
    .where('operacion_id', 'is not', null)
    .returning('monto_centavos')
    .execute();
  return hechas.reduce((suma, una) => suma + una.monto_centavos, 0n);
}

/** Las aparta: si un corte las está firmando, se espera a que termine. */
export async function apartarDevoluciones(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<void> {
  await tx
    .selectFrom('devoluciones')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('operacion_id', '=', operacionId)
    .orderBy('id')
    .forUpdate()
    .execute();
}

export interface DevolucionHecha {
  readonly id: string;
  readonly cuando: Date;
  readonly cajaId: string | null;
  readonly cajaCortada: boolean;
  readonly porTerminal: boolean;
  readonly terminalEn: Date | null;
  /** Después de ésta se le regresó algo más a la misma cuenta. */
  readonly hayOtraDespues: boolean;
}

/** Lo que regresó una operación. */
export async function devolucionesDeLaOperacion(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<readonly DevolucionHecha[]> {
  const { rows } = await sql<DevolucionHecha>`
    select d.id, d.created_at as cuando, d.sesion_caja_id as "cajaId", c.cerrada_en is not null as "cajaCortada",
           d.metodo in ('tarjeta', 'transferencia') as "porTerminal", d.terminal_en as "terminalEn",
           exists (select 1 from devoluciones r
                    where r.orden_id = d.orden_id and r.operacion_id is distinct from d.operacion_id
                      and r.created_at >= d.created_at) as "hayOtraDespues"
      from devoluciones d left join sesiones_caja c on c.id = coalesce(d.sesion_caja_id, d.corte_id)
     where d.organizacion_id = ${organizacionId} and d.operacion_id = ${operacionId}
     order by d.id
  `.execute(tx);
  return rows;
}

/**
 * Quita lo que regresó una operación: el dinero vuelve a estar cobrado en todas las cuentas a la vez. Lo que se hizo
 * y quién lo deshizo se queda en las operaciones, que no se borran.
 */
export async function quitarDevolucion(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<void> {
  const suyas = tx
    .selectFrom('devoluciones')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('operacion_id', '=', operacionId);
  await tx
    .deleteFrom('devoluciones_lineas')
    .where('organizacion_id', '=', organizacionId)
    .where('devolucion_id', 'in', suyas)
    .execute();
  await tx
    .deleteFrom('devoluciones')
    .where('organizacion_id', '=', organizacionId)
    .where('operacion_id', '=', operacionId)
    .execute();
}

/** Ya se regresó en la terminal o en el banco, y vale lo que dijo el primero. `hecha` nula: todavía no. */
export async function anotarEnLaTerminal(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly operacionId: string;
    readonly hecha: { readonly empleadoId: string; readonly ahora: Date } | null;
  },
): Promise<void> {
  await tx
    .updateTable('devoluciones')
    .set({ terminal_en: datos.hecha?.ahora ?? null, terminal_por: datos.hecha?.empleadoId ?? null })
    .where('organizacion_id', '=', datos.organizacionId)
    .where('operacion_id', '=', datos.operacionId)
    .where('metodo', 'in', ['tarjeta', 'transferencia'])
    .where('terminal_en', datos.hecha === null ? 'is not' : 'is', null)
    .execute();
}

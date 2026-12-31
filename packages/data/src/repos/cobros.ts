import type { FormaCobrada } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { enSuColumna, type BilletesAnotados } from './billetes.ts';
import { leQueda, regresadoEnParte } from './propinas.ts';

/** Los pagos de una cuenta y lo que se devolvió de ellos. Se escriben con la cuenta y la caja apartadas. */

export interface PagoNuevo {
  readonly metodo: FormaCobrada;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  readonly recibidoCentavos: bigint | null;
  readonly cambioCentavos: bigint;
  readonly referencia: string | null;
  /** Con cuáles pagó y cuáles se le dieron, si se dijo. */
  readonly billetes?: BilletesAnotados | null;
}

export async function guardarPagos(
  tx: Transaccion,
  donde: {
    readonly organizacionId: string;
    readonly cuentaId: string;
    readonly cajaId: string;
    readonly parte: number | null;
    readonly cobraId: string;
    /** De quién es la propina. Nulo: de nadie todavía. */
    readonly atiendeId: string | null;
    /** Qué parte de la propina es de cocina, en porcentaje. */
    readonly cocinaPct: number;
    readonly ahora: Date;
  },
  pagos: readonly PagoNuevo[],
): Promise<void> {
  if (pagos.length === 0) return;
  await tx
    .insertInto('pagos')
    .values(
      pagos.map((pago) => ({
        organizacion_id: donde.organizacionId,
        orden_id: donde.cuentaId,
        sesion_caja_id: donde.cajaId,
        parte: donde.parte,
        empleado_cobra_id: donde.cobraId,
        empleado_atiende_id: donde.atiendeId,
        propina_cocina_pct: donde.cocinaPct,
        metodo: pago.metodo,
        monto_centavos: pago.montoCentavos,
        propina_centavos: pago.propinaCentavos,
        recibido_centavos: pago.recibidoCentavos,
        cambio_centavos: pago.cambioCentavos,
        referencia: pago.referencia,
        billetes: enSuColumna(pago.billetes),
        created_at: donde.ahora,
      })),
    )
    .execute();
}

export interface PagoCobrado {
  readonly id: string;
  /** `text`: el motor viejo también cobró a crédito y con puntos. */
  readonly metodo: string;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  /** Nula si pagó de la cuenta entera. */
  readonly parte: number | null;
  /** La caja donde entró. */
  readonly cajaId: string | null;
  /** Nulo si no se sabe quién. */
  readonly cobraId: string | null;
  readonly cobradoEn: Date;
  /** El billete que dieron, en efectivo. */
  readonly recibidoCentavos: bigint | null;
  /** Ya se regresó algo de él. */
  readonly enParte: boolean;
}

/** Lo que se cobró de una cuenta y sigue sin devolverse. De uno que se regresó en parte, lo que le queda. */
export async function pagosVigentes(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly PagoCobrado[]> {
  const { rows } = await sql<PagoCobrado>`
    select p.id, p.metodo, p.monto_centavos - coalesce(r.monto, 0) as "montoCentavos",
           ${leQueda} as "propinaCentavos", p.parte, p.sesion_caja_id as "cajaId",
           coalesce(p.empleado_cobra_id, o.empleado_cobra_id) as "cobraId", p.created_at as "cobradoEn",
           p.recibido_centavos as "recibidoCentavos",
           r.pago_id is not null as "enParte"
      from pagos p join ordenes o on o.id = p.orden_id
      left join ${regresadoEnParte(sql`q.organizacion_id = ${organizacionId} and q.orden_id = ${cuentaId}`)} r
        on r.pago_id = p.id
     where p.organizacion_id = ${organizacionId} and p.orden_id = ${cuentaId} and p.estado = 'confirmado'
       and not exists (select 1 from devoluciones d where d.pago_id = p.id)
     order by p.created_at, p.id
  `.execute(tx);
  return rows;
}

/**
 * Anota lo devuelto, un renglón por pago, y cuánta de su propina ya se le había entregado al equipo. El pago no
 * se toca: el corte donde entró no cambia.
 */
export async function devolverPagos(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly cuentaId: string;
    readonly cajaId: string;
    readonly motivo: string;
    readonly empleadoId: string;
    readonly autorizaId: string;
    /** Algo de la cuenta se puede volver a vender: regresó al almacén. */
    readonly alAlmacen: boolean;
    /** En cuáles se regresó el efectivo, todo junto. */
    readonly billetes: BilletesAnotados | null;
    readonly ahora: Date;
  },
  pagos: readonly (PagoCobrado & { readonly propinaEntregadaCentavos: bigint })[],
): Promise<void> {
  if (pagos.length === 0) return;
  const elPrimero = pagos.find((pago) => pago.metodo === 'efectivo');
  await tx
    .insertInto('devoluciones')
    .values(
      pagos.map((pago) => ({
        organizacion_id: datos.organizacionId,
        sucursal_id: datos.sucursalId,
        orden_id: datos.cuentaId,
        sesion_caja_id: datos.cajaId,
        pago_id: pago.id,
        metodo: pago.metodo,
        // Todo lo que se regresa; la propina dice cuánto de eso no era venta.
        monto_centavos: pago.montoCentavos + pago.propinaCentavos,
        propina_centavos: pago.propinaCentavos,
        propina_entregada_centavos: pago.propinaEntregadaCentavos,
        motivo: datos.motivo,
        empleado_id: datos.empleadoId,
        autoriza_id: datos.autorizaId,
        regresa_al_inventario: datos.alAlmacen,
        billetes: pago === elPrimero ? enSuColumna(datos.billetes) : null,
        created_at: datos.ahora,
      })),
    )
    .execute();
}

/**
 * Corrige cómo se anotó un pago; su importe no cambia. La propina que creció se debe otra vez, aunque la de antes ya
 * se hubiera entregado. Con la cuenta, sus propinas y su caja apartadas.
 */
export async function corregirPago(
  tx: Transaccion,
  organizacionId: string,
  pagoId: string,
  queda: Pick<PagoNuevo, 'metodo' | 'propinaCentavos' | 'recibidoCentavos' | 'cambioCentavos'> & {
    readonly seDebeOtraVez: boolean;
    /** Otra forma de pago: el número de la de antes ya no es suyo. */
    readonly otraForma: boolean;
  },
): Promise<void> {
  await tx
    .updateTable('pagos')
    .set({
      metodo: queda.metodo,
      propina_centavos: queda.propinaCentavos,
      recibido_centavos: queda.recibidoCentavos,
      cambio_centavos: queda.cambioCentavos,
      ...(queda.otraForma ? { referencia: null } : {}),
      ...(queda.seDebeOtraVez ? { propina_entregada_en: null } : {}),
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', pagoId)
    .execute();
}

/** `pagadaEn` nula: se le devolvió un pago y otra vez debe. */
export async function marcarParte(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  indice: number,
  pagadaEn: Date | null,
): Promise<void> {
  await tx
    .updateTable('partes_cuenta')
    .set({ pagada_en: pagadaEn })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .where('indice', '=', indice)
    .execute();
}

/** La cuenta quedó pagada, y hasta aquí la atendió quien la tenía. */
export async function cerrarCobrada(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly cuentaId: string;
    readonly cajaId: string;
    readonly folio: bigint;
    readonly cobraId: string;
    readonly totalCentavos: bigint;
    readonly ahora: Date;
  },
): Promise<void> {
  await tx
    .updateTable('ordenes')
    .set({
      estado: 'pagada',
      folio: datos.folio,
      sesion_caja_id: datos.cajaId,
      empleado_cobra_id: datos.cobraId,
      cerrada_en: sql<Date>`greatest(created_at, ${datos.ahora}::timestamptz)`,
      version: sql<number>`version + 1`,
      updated_at: datos.ahora,
    })
    .where('organizacion_id', '=', datos.organizacionId)
    .where('id', '=', datos.cuentaId)
    .execute();
  await tx
    .updateTable('relevos_atencion')
    .set({
      hasta: sql<Date>`greatest(desde, ${datos.ahora}::timestamptz)`,
      consumo_fin_centavos: sql<bigint>`greatest(consumo_inicio_centavos, ${datos.totalCentavos}::bigint)`,
    })
    .where('organizacion_id', '=', datos.organizacionId)
    .where('orden_id', '=', datos.cuentaId)
    .where('hasta', 'is', null)
    .execute();
}

/** Si uno de esos cobros de la terminal ya está en la cuenta. */
export async function pagoConReferencia(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  referencias: readonly string[],
): Promise<boolean> {
  const uno = await tx
    .selectFrom('pagos')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .where('estado', '=', 'confirmado')
    .where('referencia', 'in', referencias)
    .limit(1)
    .executeTakeFirst();
  return uno !== undefined;
}

/** Si alguien ya dijo que uno de esos cobros de la terminal no pasó. */
export async function seDijoQueNoPaso(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  referencias: readonly string[],
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from auditoria a
     where a.organizacion_id = ${organizacionId} and a.entidad = 'orden' and a.entidad_id = ${cuentaId}
       and a.accion = 'cuenta.tarjeta_no_paso' and a.payload->>'resultado' = 'ok'
       and a.payload->>'referencia' = any(${referencias}::text[])
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

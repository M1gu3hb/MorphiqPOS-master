import type { FormaDePago, TipoDeMovimientoDeCaja } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import {
  apartarCajasDelNegocio,
  leerCajasDelNegocio,
  nombreDelLugar,
  type CajaDelNegocio,
} from './cajas-del-negocio.ts';

/** Una caja abierta en un aparato (`sesiones_caja`), sus movimientos y sus cierres. */

export interface CajaGuardada {
  readonly id: string;
  readonly sucursalId: string;
  readonly terminalId: string;
  /** El nombre del aparato donde está ahora. */
  readonly aparato: string;
  /** El aparato de donde se trajo, mientras se pueda devolver. */
  readonly vieneDeId: string | null;
  readonly vieneDe: string | null;
  /** Qué caja de la sucursal es, desde 1. Va con ella si cambia de aparato. Nulo en las muy viejas. */
  readonly lugar: number | null;
  /** El que le puso el negocio, o «Caja 1». El de una sin lugar es el de su aparato. */
  readonly nombre: string;
  readonly color: string | null;
  /** El negocio ya quitó esa caja. Sus cortes se siguen viendo. */
  readonly quitada: boolean;
  readonly abrioId: string;
  readonly abrio: string | null;
  readonly abiertaEn: Date;
  readonly fondoCentavos: bigint;
  readonly serie: string;
  readonly folio: bigint | null;
  /** Nulo mientras sigue abierta. */
  readonly cierre: CierreGuardado | null;
}

export interface CierreGuardado {
  readonly cerradaEn: Date;
  readonly cerroId: string | null;
  readonly cerro: string | null;
  /** Nulo en los cortes del motor viejo que no lo guardaban. */
  readonly esperadoCentavos: bigint | null;
  readonly contadoCentavos: bigint;
  readonly retiradoCentavos: bigint;
}

type FilaDeCaja = Omit<CajaGuardada, 'cierre'> &
  Omit<CierreGuardado, 'cerradaEn'> & { readonly cerradaEn: Date | null };

const COLUMNAS = sql`
  c.id, c.sucursal_id as "sucursalId", c.terminal_id as "terminalId", t.nombre as aparato,
  c.viene_de_id as "vieneDeId", vd.nombre as "vieneDe",
  c.lugar, coalesce(c.nombre_de_caja, ${nombreDelLugar(sql`c.lugar`)}, t.nombre) as nombre,
  case when c.nombre_de_caja is null then k.color end as color,
  c.nombre_de_caja is not null or not coalesce(k.activa, true) as quitada,
  c.empleado_abre_id as "abrioId", pa.nombre as abrio, c.abierta_en as "abiertaEn",
  c.fondo_inicial_centavos as "fondoCentavos", c.serie, c.folio,
  c.cerrada_en as "cerradaEn", c.empleado_cierra_id as "cerroId", pc.nombre as cerro,
  c.efectivo_esperado_centavos as "esperadoCentavos",
  coalesce(c.efectivo_contado_centavos, 0) as "contadoCentavos",
  coalesce(c.efectivo_retirado_centavos, 0) as "retiradoCentavos"
  from sesiones_caja c
  join terminales t on t.id = c.terminal_id
  left join terminales vd on vd.id = c.viene_de_id
  left join cajas k on k.sucursal_id = c.sucursal_id and k.lugar = c.lugar
  left join configuracion cf on cf.organizacion_id = c.organizacion_id
  left join empleos ea on ea.id = c.empleado_abre_id
  left join personas pa on pa.id = ea.persona_id
  left join empleos ec on ec.id = c.empleado_cierra_id
  left join personas pc on pc.id = ec.persona_id`;

function comoCaja(fila: FilaDeCaja): CajaGuardada {
  const { cerradaEn, cerroId, cerro, esperadoCentavos, contadoCentavos, retiradoCentavos, ...caja } = fila;
  return {
    ...caja,
    cierre:
      cerradaEn === null
        ? null
        : { cerradaEn, cerroId, cerro, esperadoCentavos, contadoCentavos, retiradoCentavos },
  };
}

export async function leerCaja(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<CajaGuardada | null> {
  const { rows } = await sql<FilaDeCaja>`
    select ${COLUMNAS} where c.organizacion_id = ${organizacionId} and c.id = ${cajaId}
  `.execute(tx);
  return rows[0] === undefined ? null : comoCaja(rows[0]);
}

/** Las abiertas de una sucursal, por id. */
export async function cajasAbiertas(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<readonly CajaGuardada[]> {
  const { rows } = await sql<FilaDeCaja>`
    select ${COLUMNAS}
     where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId}
       and c.estado = 'abierta'
     order by c.id
  `.execute(tx);
  return rows.map(comoCaja);
}

/** Cuándo se abrió la última caja de una sucursal, siga abierta o no. */
export async function ultimaApertura(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<Date | null> {
  const fila = await tx
    .selectFrom('sesiones_caja')
    .select('abierta_en')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .orderBy('abierta_en', 'desc')
    .limit(1)
    .executeTakeFirst();
  return fila?.abierta_en ?? null;
}

/** El último corte que se hizo en un aparato. */
export async function ultimoCorte(
  tx: Transaccion,
  organizacionId: string,
  terminalId: string,
): Promise<CajaGuardada | null> {
  const { rows } = await sql<FilaDeCaja>`
    select ${COLUMNAS}
     where c.organizacion_id = ${organizacionId} and c.terminal_id = ${terminalId}
       and c.estado = 'cerrada'
     order by c.cerrada_en desc, c.id desc
     limit 1
  `.execute(tx);
  return rows[0] === undefined ? null : comoCaja(rows[0]);
}

/**
 * Aparta cajas, siempre por id. `cobrar`: varios pueden cobrar a la vez en la misma. `mover`: lo que
 * depende de cuánto hay en el cajón, o lo cierra, va de uno en uno y espera a los cobros que ya empezaron.
 */
export async function apartarCajas(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  para: 'cobrar' | 'mover',
): Promise<void> {
  if (ids.length === 0) return;
  const consulta = tx
    .selectFrom('sesiones_caja')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .orderBy('id');
  await (para === 'cobrar' ? consulta.forShare() : consulta.forUpdate()).execute();
}

/**
 * Las que se pueden abrir en una sucursal, en su orden. `apartar`: nadie más abre ni reabre una ahí hasta
 * que esto termine.
 */
export async function cajasLibres(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  { apartar = false } = {},
): Promise<readonly CajaDelNegocio[]> {
  if (apartar) await apartarCajasDelNegocio(tx, organizacionId, sucursalId);
  const activas = (await leerCajasDelNegocio(tx, organizacionId, sucursalId)).filter(
    (caja) => caja.activa,
  );
  const abiertas = await cajasAbiertas(tx, organizacionId, sucursalId);
  // Una abierta sin lugar, de las muy viejas, también ocupa uno.
  const caben = Math.max(activas.length - abiertas.length, 0);
  return activas.filter((caja) => !caja.abierta).slice(0, caben);
}

/**
 * ¿Ese aparato tiene abierta una caja del motor viejo? Él no anota el día, así que el índice no la ve chocar
 * con otra; y trabaja en la primera que encuentre, sin ver que hay dos.
 */
export async function tieneUnaDelViejo(
  tx: Transaccion,
  organizacionId: string,
  terminalId: string,
): Promise<boolean> {
  const fila = await tx
    .selectFrom('sesiones_caja')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('terminal_id', '=', terminalId)
    .where('estado', '=', 'abierta')
    .where('dia_de_trabajo', 'is', null)
    .executeTakeFirst();
  return fila !== undefined;
}

/** Cambia de aparato una caja abierta. Lo demás, también quién la abrió, sigue igual. */
export async function cambiarDeAparato(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  a: {
    readonly terminalId: string;
    /** De dónde viene, si se va a poder devolver. */
    readonly vieneDeId: string | null;
    /** El suyo, no el de hoy. Las que abrió el motor viejo no lo traen. */
    readonly dia: string | null;
  },
): Promise<void> {
  await tx
    .updateTable('sesiones_caja')
    .set({ terminal_id: a.terminalId, viene_de_id: a.vieneDeId, dia_de_trabajo: a.dia })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cajaId)
    .where('estado', '=', 'abierta')
    .execute();
}

export async function abrir(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly terminalId: string;
    readonly lugar: number;
    readonly empleadoId: string;
    readonly serie: string;
    readonly fondoCentavos: bigint;
    readonly esperadoCentavos: bigint;
    /** El día de trabajo: sólo cabe una por aparato en cada uno. */
    readonly dia: string;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('sesiones_caja')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      terminal_id: datos.terminalId,
      lugar: datos.lugar,
      empleado_abre_id: datos.empleadoId,
      serie: datos.serie,
      fondo_inicial_centavos: datos.fondoCentavos,
      fondo_esperado_centavos: datos.esperadoCentavos,
      abierta_en: datos.ahora,
      dia_de_trabajo: datos.dia,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export interface PiezasGuardadas {
  readonly denominacionCentavos: bigint;
  readonly piezas: number;
}

export async function cerrar(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  cierre: {
    readonly folio: bigint;
    readonly empleadoId: string;
    readonly esperadoCentavos: bigint;
    readonly contadoCentavos: bigint;
    readonly diferenciaCentavos: bigint;
    readonly retiradoCentavos: bigint;
    readonly ahora: Date;
  },
): Promise<void> {
  await tx
    .updateTable('sesiones_caja')
    .set({
      estado: 'cerrada',
      folio: cierre.folio,
      empleado_cierra_id: cierre.empleadoId,
      cerrada_en: sql<Date>`greatest(abierta_en, ${cierre.ahora}::timestamptz)`,
      efectivo_esperado_centavos: cierre.esperadoCentavos,
      efectivo_contado_centavos: cierre.contadoCentavos,
      efectivo_retirado_centavos: cierre.retiradoCentavos,
      diferencia_centavos: cierre.diferenciaCentavos,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cajaId)
    .execute();
}

/** Lo contado al cerrar. En un cierre corregido, lo que ya no se contó queda en cero. */
export async function guardarPiezas(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  piezas: readonly PiezasGuardadas[],
  empleadoId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('conteos_denominacion')
    .set({ piezas: 0 })
    .where('organizacion_id', '=', organizacionId)
    .where('sesion_caja_id', '=', cajaId)
    .where('momento', '=', 'cierre')
    .execute();
  if (piezas.length === 0) return;
  await tx
    .insertInto('conteos_denominacion')
    .values(
      piezas.map((una) => ({
        organizacion_id: organizacionId,
        sesion_caja_id: cajaId,
        momento: 'cierre',
        denominacion_centavos: una.denominacionCentavos,
        piezas: una.piezas,
        contado_por: empleadoId,
        contado_en: ahora,
      })),
    )
    .onConflict((ya) =>
      ya.columns(['sesion_caja_id', 'momento', 'denominacion_centavos']).doUpdateSet((e) => ({
        piezas: e.ref('excluded.piezas'),
        contado_por: e.ref('excluded.contado_por'),
        contado_en: e.ref('excluded.contado_en'),
      })),
    )
    .execute();
}

export async function leerPiezas(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly PiezasGuardadas[]> {
  return tx
    .selectFrom('conteos_denominacion')
    .select(['denominacion_centavos as denominacionCentavos', 'piezas'])
    .where('organizacion_id', '=', organizacionId)
    .where('sesion_caja_id', '=', cajaId)
    .where('momento', '=', 'cierre')
    .where('piezas', '>', 0)
    .orderBy('denominacion_centavos', 'desc')
    .execute();
}

/** Si esa misma caja se volvió a abrir después de aquel cierre, en el aparato que sea. */
export async function seAbrioOtraDespues(
  tx: Transaccion,
  organizacionId: string,
  caja: Pick<CajaGuardada, 'id' | 'sucursalId' | 'terminalId' | 'lugar' | 'abiertaEn'>,
): Promise<boolean> {
  const fila = await tx
    .selectFrom('sesiones_caja')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', caja.sucursalId)
    .where((e) =>
      caja.lugar === null ? e('terminal_id', '=', caja.terminalId) : e('lugar', '=', caja.lugar),
    )
    .where('id', '<>', caja.id)
    .where('abierta_en', '>', caja.abiertaEn)
    .limit(1)
    .executeTakeFirst();
  return fila !== undefined;
}

/** Guarda el cierre como estaba y deja la caja abierta otra vez, con su folio. */
export async function reabrir(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly cajaId: string;
    readonly cierre: CierreGuardado & { readonly cerroId: string; readonly esperadoCentavos: bigint };
    readonly piezas: readonly PiezasGuardadas[];
    readonly empleadoId: string;
    readonly autorizaId: string;
    readonly motivo: string;
    readonly ahora: Date;
  },
): Promise<void> {
  const { organizacionId, cajaId, cierre } = datos;
  await tx
    .insertInto('cortes_corregidos')
    .values({
      organizacion_id: organizacionId,
      sesion_caja_id: cajaId,
      cerrada_en: cierre.cerradaEn,
      empleado_cierra_id: cierre.cerroId,
      efectivo_esperado_centavos: cierre.esperadoCentavos,
      efectivo_contado_centavos: cierre.contadoCentavos,
      efectivo_retirado_centavos: cierre.retiradoCentavos,
      piezas: JSON.stringify(
        datos.piezas.map((una) => ({
          denominacionCentavos: Number(una.denominacionCentavos),
          piezas: una.piezas,
        })),
      ),
      reabierta_en: datos.ahora,
      empleado_reabre_id: datos.empleadoId,
      autoriza_id: datos.autorizaId,
      motivo: datos.motivo,
    })
    .execute();
  await tx
    .updateTable('sesiones_caja')
    .set({
      estado: 'abierta',
      cerrada_en: null,
      empleado_cierra_id: null,
      efectivo_esperado_centavos: null,
      efectivo_contado_centavos: null,
      efectivo_retirado_centavos: null,
      diferencia_centavos: null,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cajaId)
    .execute();
}

export interface CorteCorregido {
  readonly reabiertaEn: Date;
  readonly reabrio: string | null;
  readonly autorizo: string | null;
  readonly motivo: string;
  readonly esperadoCentavos: bigint;
  readonly contadoCentavos: bigint;
  readonly retiradoCentavos: bigint;
}

export async function cortesCorregidos(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly CorteCorregido[]> {
  const { rows } = await sql<CorteCorregido>`
    select c.reabierta_en as "reabiertaEn", pr.nombre as reabrio, pa.nombre as autorizo, c.motivo,
           c.efectivo_esperado_centavos as "esperadoCentavos",
           c.efectivo_contado_centavos as "contadoCentavos",
           c.efectivo_retirado_centavos as "retiradoCentavos"
      from cortes_corregidos c
      left join empleos er on er.id = c.empleado_reabre_id
      left join personas pr on pr.id = er.persona_id
      left join empleos ea on ea.id = c.autoriza_id
      left join personas pa on pa.id = ea.persona_id
     where c.organizacion_id = ${organizacionId} and c.sesion_caja_id = ${cajaId}
     order by c.reabierta_en, c.id
  `.execute(tx);
  return rows;
}

// ── Movimientos ───────────────────────────────────────────────────────────────

export interface MovimientoGuardado {
  readonly id: string;
  readonly tipo: TipoDeMovimientoDeCaja;
  readonly montoCentavos: bigint;
  readonly motivo: string;
  readonly quien: string | null;
  readonly autorizo: string | null;
  readonly hora: Date;
  readonly deshaceId: string | null;
  readonly deshecho: boolean;
  /** Entregó propina que el motor viejo lleva en otra tabla: anotar el contrario no la vuelve a deber. */
  readonly esPropinaDelViejo: boolean;
}

/**
 * El motor viejo anotaba cada cobro también como movimiento (`venta`, `propina`, `devolucion`). Esos
 * gemelos no se leen: lo cobrado sale de los pagos.
 */
const DEL_CAJON: readonly TipoDeMovimientoDeCaja[] = [
  'retiro',
  'gasto',
  'propina_entregada',
  'deposito',
  'entrada_cambio',
  'ajuste',
];

export async function movimientosDe(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly MovimientoGuardado[]> {
  const { rows } = await sql<MovimientoGuardado>`
    select m.id, m.tipo, m.monto_centavos as "montoCentavos", coalesce(m.motivo, '') as motivo,
           pq.nombre as quien, pa.nombre as autorizo, m.created_at as hora, m.deshace_id as "deshaceId",
           exists (select 1 from movimientos_caja d where d.deshace_id = m.id) as deshecho,
           coalesce(m.referencia_tipo in ('liquidacion', 'pasivo'), false) as "esPropinaDelViejo"
      from movimientos_caja m
      left join empleos eq on eq.id = m.empleado_id
      left join personas pq on pq.id = eq.persona_id
      left join empleos ea on ea.id = m.autoriza_id
      left join personas pa on pa.id = ea.persona_id
     where m.organizacion_id = ${organizacionId} and m.sesion_caja_id = ${cajaId}
       and m.tipo = any(${DEL_CAJON}::text[])
     order by m.created_at, m.id
  `.execute(tx);
  return rows;
}

export async function anotarMovimiento(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly cajaId: string;
    readonly tipo: string;
    readonly montoCentavos: bigint;
    readonly motivo: string;
    readonly empleadoId: string;
    /** Nulo si lo hizo solo. */
    readonly autorizaId: string | null;
    readonly deshaceId: string | null;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('movimientos_caja')
    .values({
      organizacion_id: datos.organizacionId,
      sesion_caja_id: datos.cajaId,
      tipo: datos.tipo,
      monto_centavos: datos.montoCentavos,
      motivo: datos.motivo,
      referencia_tipo: 'manual',
      empleado_id: datos.empleadoId,
      autoriza_id: datos.autorizaId,
      deshace_id: datos.deshaceId,
      created_at: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

// ── Lo que entra en el corte ──────────────────────────────────────────────────

export interface PagoDeCaja {
  readonly ordenId: string;
  readonly metodo: FormaDePago;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  /** El IVA de su cuenta, en puntos base. Nulo si no lo trae. */
  readonly ivaBp: number | null;
  /** Quién lo cobró: lo dice el pago y, si no, su cuenta. */
  readonly cobraId: string | null;
  readonly cobra: string | null;
}

/** Las que entran al corte. El crédito y los puntos del motor viejo no mueven dinero de la caja. */
export const FORMAS: readonly FormaDePago[] = ['efectivo', 'tarjeta', 'transferencia'];

/** Lo que se cobró en una caja, también lo que después se canceló. */
export async function cobrosDe(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly PagoDeCaja[]> {
  const { rows } = await sql<PagoDeCaja>`
    select p.orden_id as "ordenId", p.metodo, p.monto_centavos as "montoCentavos",
           p.propina_centavos as "propinaCentavos", o.iva_bp as "ivaBp",
           e.id as "cobraId", n.nombre as cobra
      from pagos p join ordenes o on o.id = p.orden_id
      left join empleos e on e.id = coalesce(p.empleado_cobra_id, o.empleado_cobra_id)
      left join personas n on n.id = e.persona_id
     where p.organizacion_id = ${organizacionId} and p.sesion_caja_id = ${cajaId}
       and p.estado = 'confirmado' and p.metodo = any(${FORMAS}::text[])
  `.execute(tx);
  return rows;
}

/** Lo que se devolvió desde una caja, aunque se hubiera cobrado en otra. */
export async function devolucionesDe(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly PagoDeCaja[]> {
  const { rows } = await sql<PagoDeCaja>`
    select d.orden_id as "ordenId", d.metodo, d.monto_centavos - d.propina_centavos as "montoCentavos",
           d.propina_centavos as "propinaCentavos", o.iva_bp as "ivaBp",
           e.id as "cobraId", n.nombre as cobra
      from devoluciones d join ordenes o on o.id = d.orden_id
      left join pagos p on p.id = d.pago_id
      left join empleos e on e.id = coalesce(p.empleado_cobra_id, o.empleado_cobra_id)
      left join personas n on n.id = e.persona_id
     where d.organizacion_id = ${organizacionId} and d.sesion_caja_id = ${cajaId}
       and d.metodo = any(${FORMAS}::text[])
  `.execute(tx);
  return rows;
}

export interface CuentaCobradaEnCaja {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly hora: Date;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  readonly metodos: readonly FormaDePago[];
  readonly cancelada: boolean;
}

/** Las cuentas que se cobraron en una caja, la más reciente primero. Una en ceros no tiene pagos. */
export async function cuentasCobradasEn(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly CuentaCobradaEnCaja[]> {
  const { rows } = await sql<CuentaCobradaEnCaja>`
    select o.id as "cuentaId", o.serie, o.folio, m.numero as mesa,
           coalesce(p.hora, o.cerrada_en) as hora,
           coalesce(p.monto, 0) as "montoCentavos", coalesce(p.propina, 0) as "propinaCentavos",
           coalesce(p.metodos, '{}') as metodos, coalesce(p.cancelada, o.estado = 'reembolsada') as cancelada
      from ordenes o
      left join mesas m on m.id = o.mesa_id
      left join lateral (
        select max(q.created_at) as hora, sum(q.monto_centavos)::bigint as monto,
               sum(q.propina_centavos)::bigint as propina, array_agg(distinct q.metodo) as metodos,
               bool_and(exists (select 1 from devoluciones d where d.pago_id = q.id)) as cancelada
          from pagos q
         where q.organizacion_id = o.organizacion_id and q.orden_id = o.id
           and q.sesion_caja_id = ${cajaId} and q.estado = 'confirmado'
      ) p on true
     where o.organizacion_id = ${organizacionId}
       and (o.sesion_caja_id = ${cajaId}
            or o.id in (select orden_id from pagos
                         where organizacion_id = ${organizacionId} and sesion_caja_id = ${cajaId}))
     order by hora desc, o.id
  `.execute(tx);
  return rows;
}

/** Las cuentas de una sucursal que tienen algo por cobrar: el número de su mesa, o el de su pedido. */
export async function cuentasSinCobrar(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<{ readonly mesas: readonly number[]; readonly paraLlevar: readonly number[] }> {
  const { rows } = await sql<{ numero: number; esMesa: boolean }>`
    select m.numero, true as "esMesa" from mesas m
     where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId}
       and m.orden_activa_id is not null
       and exists (select 1 from orden_lineas l
                    where l.orden_id = m.orden_activa_id and l.anulada_en is null)
    union all
    select o.numero_pedido, false from ordenes o
     where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
       and o.canal = 'llevar' and o.mesa_id is null and o.numero_pedido is not null
       and o.estado in ('confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada', 'parcialmente_pagada')
       and exists (select 1 from orden_lineas l where l.orden_id = o.id and l.anulada_en is null)
     order by 1
  `.execute(tx);
  const numeros = (deMesa: boolean) => rows.filter((r) => r.esMesa === deMesa).map((r) => r.numero);
  return { mesas: numeros(true), paraLlevar: numeros(false) };
}

export interface CanceladoSinCobrar {
  readonly canceladoEn: Date;
  readonly canceloId: string;
  readonly cajaId: string | null;
  readonly importeCentavos: bigint;
  readonly cantidad: string;
  readonly cantidadHecha: string;
}

/** Los platillos que se cancelaron en una sucursal desde un momento. */
export async function canceladosDesde(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  desde: Date,
): Promise<readonly CanceladoSinCobrar[]> {
  const { rows } = await sql<CanceladoSinCobrar>`
    select l.anulada_en as "canceladoEn",
           coalesce((select v.empleado_id from movimientos_cuenta v
                      where v.organizacion_id = l.organizacion_id and v.tipo = 'anulacion_linea'
                        and v.lineas @> jsonb_build_array(jsonb_build_object('renglon_id', l.id))
                      limit 1),
                    l.empleado_anula_id, o.empleado_atiende_id, o.id) as "canceloId",
           o.sesion_caja_id as "cajaId", l.total_centavos as "importeCentavos",
           l.cantidad::text,
           (select coalesce(sum(i.cantidad), 0) from comanda_items i
             where i.orden_linea_id = l.id and i.listo_en is not null)::text as "cantidadHecha"
      from orden_lineas l join ordenes o on o.id = l.orden_id
     where l.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
       and l.anulada_en >= ${desde}
  `.execute(tx);
  return rows;
}

/** Las cajas de una sucursal que estuvieron abiertas desde un momento. */
export async function cajasDesde(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  desde: Date,
): Promise<
  readonly {
    readonly id: string;
    readonly abrioId: string;
    readonly abiertaEn: Date;
    readonly cerradaEn: Date | null;
  }[]
> {
  return tx
    .selectFrom('sesiones_caja')
    .select([
      'id',
      'empleado_abre_id as abrioId',
      'abierta_en as abiertaEn',
      'cerrada_en as cerradaEn',
    ])
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where((e) => e.or([e('cerrada_en', 'is', null), e('cerrada_en', '>=', desde)]))
    .execute();
}

import { useSyncExternalStore } from 'react'

import type { Metodo } from '~/data/caja'
import type { Cliente } from '~/data/clientes'
import { faseDeComanda, hechasDe, idDeRonda, pendiente, type Comanda } from '~/data/cocina'
import { totalDe, type Linea } from '~/data/menu'
import { siguienteNumero } from '~/data/papel'
import { subyacente, type CocinaDeMesa, type Mesa } from '~/data/salon'

import type { Fase } from '../idavuelta'
import { ajustesPapel } from '../papel-negocio'
import { EJEMPLO } from './ejemplo'
import { MOTOR } from './encendido'

// Lo que pasa en el turno mientras la página está abierta: el estado de las mesas, la mesa que se
// atiende, la comanda de cada una, lo que hay en cocina y lo cobrado, y lo que se calcula de ahí. Es lo que une el mapa
// de mesas con tomar orden, cocina, cobrar y el corte. Las pantallas lo leen de aquí (site/sesion.ts) venga de donde
// venga: de la memoria (el ejemplo, que vuelve al recargar) o del motor.

/**
 * Un pago: una cuenta completa o una de sus partes (todas llevan el folio del ticket). `total` es el consumo ya con
 * descuento; la propina va aparte. `ejemplo`: es de antes de abrir la página y su venta ya va en las cifras del día.
 */
export type Pago = { folio: string; hora: string; mesa: number; metodo: Metodo; total: number; propina: number; cliente?: string; cancelado?: { motivo: string; autorizo: string }; ejemplo?: boolean; /** El folio del turno en que se cobró. */ turno?: string }

/**
 * El turno de caja abierto: quién lo abrió, a qué hora y con cuánto. `dia`: sólo si se abrió otro día («2026-12-21»);
 * no cobra hasta hacer su corte. `ejemplo`: de qué día son las cifras que ya traía al abrir la página.
 */
export type Turno = { abrio: string; quien: string; fondo: number; folio: string; dia?: string; ejemplo?: 'hoy' | 'ayer' }
/** Efectivo que entra o sale del cajón sin ser una venta. */
export type Movimiento = { id: string; hora: string; concepto: string; monto: number; quien?: string }
/** Un descuento a toda la cuenta, con su porqué y, si pasó del tope, quién lo autorizó. */
export type Descuento = { tipo: 'pct' | 'monto'; valor: number; motivo: string; autorizo?: string }
/** Lo que se canceló después de mandado o de cobrado: es lo que la dueña revisa. */
export type Cancelacion = { id: string; hora: string; clase: 'platillo' | 'ticket'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo: string }
/** Una cortesía o un descuento ya aplicado, para el reporte. */
export type Rebaja = { id: string; hora: string; clase: 'descuento' | 'cortesia'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo?: string }

/** Lo que guarda una caja, esté en el aparato que esté. */
export type EnCaja = {
  /** `null` es cerrada: no se cobra hasta abrirla. */
  turno: Turno | null
  /** El turno que se acaba de cerrar, por si se reabre. */
  turnoPrevio: Turno | null
  /** Lo que el último corte dejó en el cajón: con eso se espera que abra el siguiente turno. `null`: no se ha usado. */
  fondoDejado: number | null
  /** Entradas y salidas de efectivo de este turno (el fondo va en el turno). */
  movimientos: readonly Movimiento[]
}
/** `donde`: el otro aparato en que está abierta. Sin él, está en éste. */
export type OtraCaja = EnCaja & { donde?: string }

export type Sesion = EnCaja & {
  mesas: readonly Mesa[]
  /** La mesa que se está atendiendo. */
  mesa: number
  comandas: Readonly<Record<number, readonly Linea[]>>
  /** Lo que cada mesa ya consumió sin detalle de platillos (las que no son la del ejemplo). */
  previo: Readonly<Record<number, number>>
  /** Las comandas de cocina: las que van en camino, las que se cocinan, las del pase y las ya servidas. Nunca se borran. */
  cocina: readonly Comanda[]
  /** Los pagos del día que se pueden ver: los últimos del ejemplo y lo cobrado desde que se abrió la página. */
  pagos: readonly Pago[]
  /** Cuál caja usa este aparato: `turno`, `movimientos` y lo demás son de ella. `null`: todas están en otros aparatos. */
  aqui: string | null
  /** Las demás cajas del negocio, con lo suyo. */
  otras: Readonly<Record<string, OtraCaja>>
  descuentos: Readonly<Record<number, Descuento>>
  cancelaciones: readonly Cancelacion[]
  rebajas: readonly Rebaja[]
  clientes: readonly Cliente[]
  /** El cliente de cada mesa (su id), si se le puso nombre a la cuenta. */
  clienteDe: Readonly<Record<number, string>>
  /** Sólo con el motor: por qué no hay mesas que enseñar (se están trayendo, no hay, o no se puede). */
  sinMesas?: string
}

// ─── Lo que cada mesa tiene en cocina ───────────────────────────────────────
// Se deriva de las comandas cada vez que algo cambia, y se guarda en la mesa: así el mapa, el selector de mesas y lo
// que dice el lector de pantalla lo traen sin preguntar por la cocina.

/** Qué ronda le importa primero al mesero: la que no llegó, la que ya puede llevar, la que va en camino, y luego las demás. */
const PRIMERO: Record<Fase, number> = { fallo: 0, listo: 1, enviando: 2, encurso: 3, recibido: 4 }

function resumenDeCocina(cocina: readonly Comanda[], n: number): { cocina?: CocinaDeMesa; desde?: number } {
  let mejor: Comanda | undefined
  let desde: number | undefined
  for (const c of cocina) {
    if (c.mesa !== n || !pendiente(c)) continue
    if (desde === undefined || c.entro < desde) desde = c.entro
    if (!mejor || PRIMERO[faseDeComanda(c)] < PRIMERO[faseDeComanda(mejor)]) mejor = c
  }
  if (!mejor) return {}
  const fase = faseDeComanda(mejor)
  return { desde, cocina: { ronda: mejor.id, fase, hechas: hechasDe(mejor), total: mejor.piezas.length, desde: fase === 'listo' ? mejor.salio! : mejor.entro } }
}

const mismaCocina = (a?: CocinaDeMesa, b?: CocinaDeMesa) => a === b || (!!a && !!b && a.ronda === b.ronda && a.fase === b.fase && a.hechas === b.hechas && a.total === b.total && a.desde === b.desde)

/** Pone en cada mesa lo que tiene en cocina y, si espera su comida, los minutos que lleva desde que salió la comanda. */
function conCocina(s: Sesion): Sesion {
  let cambio = false
  const ahora = Date.now()
  const mesas = s.mesas.map((m) => {
    const r = resumenDeCocina(s.cocina, m.n)
    const espera = subyacente(m) === 'esperando' && r.desde !== undefined ? Math.max(0, Math.floor((ahora - r.desde) / 60_000)) : m.espera
    if (mismaCocina(m.cocina, r.cocina) && espera === m.espera) return m
    cambio = true
    return { ...m, cocina: r.cocina, espera }
  })
  return cambio ? { ...s, mesas } : s
}

/** Con el motor encendido no hay ejemplo: todo empieza vacío y lo llena lo que conteste el servidor. */
export const VACIA: Sesion = { mesas: [], mesa: 0, comandas: {}, previo: {}, cocina: [], pagos: [], turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [], aqui: null, otras: {}, descuentos: {}, cancelaciones: [], rebajas: [], clientes: [], clienteDe: {}, sinMesas: 'Trayendo las mesas…' }

/** El turno, ahora. Se lee; quien lo cambia (memoria.ts o lo que contesta el motor) lo hace con `poner`. */
export let estado: Sesion = conCocina(MOTOR ? VACIA : EJEMPLO)
const oyentes = new Set<() => void>()
export function poner(siguiente: Sesion) {
  estado = conCocina(siguiente)
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Para lo que vive fuera de React (la cocina simulada): avisa cada vez que cambia el turno. */
export const alCambiarSesion = suscribir

export const sesion = () => estado
export const useSesion = () => useSyncExternalStore(suscribir, sesion)

export const centavos = (x: number) => Math.round(x * 100) / 100

export const lineasDe = (s: Sesion, n: number) => s.comandas[n] ?? []
/** Lo consumido antes de descuentos: lo previo sin detalle más su comanda (las cortesías suman cero). */
export const brutoDe = (s: Sesion, n: number) => (s.previo[n] ?? 0) + totalDe(lineasDe(s, n))
/** Cuánto baja un descuento una cuenta de `bruto`. */
export const montoDescuento = (d: Descuento | undefined, bruto: number) => (!d ? 0 : centavos(Math.min(bruto, d.tipo === 'pct' ? (bruto * d.valor) / 100 : d.valor)))
/** Qué parte de la cuenta es: un descuento en monto también se dice en porcentaje (el tope de gerencia va en %). */
export const pctDescuento = (d: Descuento | undefined, bruto: number) => (!d || bruto <= 0 ? 0 : d.tipo === 'pct' ? d.valor : (Math.min(bruto, d.valor) / bruto) * 100)
export const descuentoDe = (s: Sesion, n: number) => montoDescuento(s.descuentos[n], brutoDe(s, n))
/** Lo que la mesa debe: su consumo menos el descuento de la cuenta. */
export const consumoDe = (s: Sesion, n: number) => centavos(brutoDe(s, n) - descuentoDe(s, n))

/** El id que llevará la siguiente ronda de una mesa: lo por enviar ya es esa pieza en pantalla, antes de mandarla. */
export const rondaAbierta = (s: Sesion, n: number) => idDeRonda(n, s.cocina.filter((c) => c.mesa === n).length + 1)
/** Las rondas de una mesa que el mesero todavía sigue (de la más vieja a la más nueva). */
export const rondasDe = (s: Sesion, n: number) => s.cocina.filter((c) => c.mesa === n && pendiente(c))

/**
 * Lo que sale en el siguiente envío: lo nuevo que no «va después». Si sólo queda lo que va después, eso es lo que
 * sale (el mesero ya está avisando que es su momento).
 */
export function porSalir(lineas: readonly Linea[]) {
  const nuevas = lineas.filter((l) => !l.enviada)
  const ya = nuevas.filter((l) => !l.despues)
  return ya.length ? ya : nuevas
}

/** El folio del siguiente ticket: sigue al último del día. */
export const numeroDeFolio = (s: Sesion) => siguienteNumero(s.pagos.map((p) => p.folio), 4176, ajustesPapel().folioDesde)
export const folioNuevo = (s: Sesion) => `MP-${numeroDeFolio(s)}`

/** Los tickets de unos pagos, del más nuevo al más viejo: cada uno con los suyos (uno, o las partes en que se dividió). */
export function ticketsDe(suyos: readonly Pago[]) {
  const porFolio = new Map<string, Pago[]>()
  for (const p of suyos) porFolio.set(p.folio, [...(porFolio.get(p.folio) ?? []), p])
  return [...porFolio.entries()]
    .map(([folio, pagos]) => ({
      folio,
      pagos,
      hora: pagos[pagos.length - 1].hora,
      mesa: pagos[0].mesa,
      total: centavos(pagos.reduce((t, p) => t + p.total, 0)),
      propina: centavos(pagos.reduce((t, p) => t + p.propina, 0)),
      metodos: [...new Set(pagos.map((p) => p.metodo))],
      cancelado: pagos[0].cancelado,
      cliente: pagos[0].cliente,
    }))
    .reverse()
}
export type Ticket = ReturnType<typeof ticketsDe>[number]

/** Los pagos que le tocan al turno abierto (o al que se acaba de cerrar). */
export const pagosDelTurno = (s: Sesion) => {
  const folio = (s.turno ?? s.turnoPrevio)?.folio
  return folio === undefined ? [] : s.pagos.filter((p) => p.turno === folio)
}

/**
 * Lo cobrado en el turno con un método, sobre las cifras del día de ejemplo: lo cobrado aquí suma; un ticket del
 * ejemplo cancelado resta (su venta ya iba dentro); uno cobrado y cancelado aquí no cuenta.
 */
export const cobradoCon = (s: Sesion, m: Metodo) => centavos(pagosDelTurno(s).reduce((t, p) => t + (p.metodo !== m ? 0 : p.ejemplo ? (p.cancelado ? -p.total : 0) : p.cancelado ? 0 : p.total), 0))
export const propinasCobradas = (s: Sesion) => centavos(pagosDelTurno(s).reduce((t, p) => t + (p.ejemplo ? (p.cancelado ? -p.propina : 0) : p.cancelado ? 0 : p.propina), 0))

/**
 * El número que tendrá el próximo turno, en la caja que sea. Los que están abiertos ya tienen el suyo, y uno con pagos no
 * se repite aunque su caja ya no lo recuerde: contaría como suyo lo que cobró el otro.
 */
export const numeroDeCorte = (s: Sesion) => siguienteNumero([...[s, ...Object.values(s.otras)].map((c) => (c.turno ?? c.turnoPrevio)?.folio ?? ''), ...s.pagos.map((p) => p.turno ?? '')], 214, ajustesPapel().corteDesde)

// ─── Las cajas ──────────────────────────────────────────────────────────────

const SIN_USAR: OtraCaja = { turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [] }
export const cajaDe = (s: Sesion, id: string): OtraCaja => (id === s.aqui ? { turno: s.turno, turnoPrevio: s.turnoPrevio, fondoDejado: s.fondoDejado, movimientos: s.movimientos } : (s.otras[id] ?? SIN_USAR))

/** En cuál cobra este aparato: la que tiene abierta hoy. La que se quedó abierta de otro día no cobra. */
export function cajaQueCobra(s: Sesion): string | null {
  if (s.aqui !== null && s.turno && !s.turno.dia) return s.aqui
  return Object.entries(s.otras).find(([, c]) => c.turno && !c.turno.dia && !c.donde)?.[0] ?? null
}

/** Se puede recibir una cuenta: una mesa libre (o recién desocupada por otra mudanza). */
export const recibeCuenta = (m: Mesa) => m.estado === 'libre' || (m.estado === 'limpiar' && m.cobrado === undefined && !m.parcial)

export type Reserva = NonNullable<Mesa['reserva']>

// ─── Lo que sólo es de esta pantalla ────────────────────────────────────────
// No cambia nada del negocio: igual con el motor encendido o apagado.

export function elegirMesa(n: number) {
  if (n !== estado.mesa) poner({ ...estado, mesa: n })
}
/** Vuelve a contar los minutos de espera de las mesas (los relojes de cocina avanzan solos; los del mapa, con esto). */
export const latir = () => poner({ ...estado })

import { useSyncExternalStore } from 'react'

import type { Metodo } from '~/data/caja'
import type { Cliente } from '~/data/clientes'
import { faseDeComanda, hechasDe, idDeRonda, pendiente, type Comanda } from '~/data/cocina'
import { conCuenta, estaAbierta, leerMapa, libre, MAPA_DE_SIEMPRE, mismoMapa, puesta, zonasDe, type Mapa } from '~/data/mapa'
import { totalDe, type Linea } from '~/data/menu'
import { siguienteNumero } from '~/data/papel'
import { enServicio } from '~/data/restaurante'
import { subyacente, ZONAS, type CocinaDeMesa, type Mesa, type Zonas } from '~/data/salon'

import type { Fase } from '../idavuelta'
import { ajustesPapel } from '../papel-negocio'
import type { ModoDividir } from '../prefs'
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
export type Pago = { folio: string; hora: string; mesa: number; /** Cómo se llamaba la mesa al cobrarla, si tenía nombre propio. */ lugar?: string; metodo: Metodo; total: number; propina: number; cliente?: string; cancelado?: { motivo: string; autorizo: string }; ejemplo?: boolean; /** El folio del turno en que se cobró. */ turno?: string }

/**
 * El turno de caja abierto: quién lo abrió, a qué hora y con cuánto. `dia`: sólo si se abrió otro día («2026-12-21»);
 * no cobra hasta hacer su corte. `ejemplo`: de qué día son las cifras que ya traía al abrir la página.
 */
export type Turno = { abrio: string; quien: string; fondo: number; folio: string; dia?: string; ejemplo?: 'hoy' | 'ayer' }
/** Efectivo que entra o sale del cajón sin ser una venta. */
export type Movimiento = { id: string; hora: string; concepto: string; monto: number; quien?: string }
/** Un descuento a toda la cuenta, con su porqué y, si pasó del tope, quién lo autorizó. */
export type Descuento = { tipo: 'pct' | 'monto'; valor: number; motivo: string; autorizo?: string }
/** La propina: un porcentaje de la cuenta o un monto fijo. */
export type Propina = { modo: 'pct' | 'monto'; valor: number }
/**
 * Una cuenta con alguna parte ya cobrada: su folio, y la propina y la división con que se cobró. Cuánto se ha pagado no se
 * anota aquí: son los pagos de ese folio.
 */
export type CobroAbierto = { folio: string; propina: Propina; partes: number; modo: ModoDividir; /** De quién es cada pieza. */ reparto: Readonly<Record<string, number>>; /** Qué partes ya pagaron (desde 0), en el orden de sus pagos. */ pagaron: readonly number[] }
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
  /** Las cuentas a medio cobrar, por su mesa. */
  cobros?: Readonly<Record<number, CobroAbierto>>
  cancelaciones: readonly Cancelacion[]
  rebajas: readonly Rebaja[]
  clientes: readonly Cliente[]
  /** El cliente de cada mesa (su id), si se le puso nombre a la cuenta. */
  clienteDe: Readonly<Record<number, string>>
  /** Sólo con el motor: por qué no hay mesas que enseñar (se están trayendo, no hay, o no se puede). */
  sinMesas?: string
  /** El mapa de mesas: pisos, secciones y lugares (site/mapa.ts lo cambia). Con el motor todavía no hay. */
  mapa?: Mapa
  /** Cómo estaban las mesas que ahora no se ven (su sección está cerrada, o se quitaron): al volver, vuelven así. Por su id. */
  aparte?: Readonly<Record<string, Mesa>>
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

// ─── El mapa de mesas ───────────────────────────────────────────────────────

/** Donde este aparato guarda el mapa que se editó. Sin nada, es el de siempre. */
export const CLAVE_DEL_MAPA = 'morphiqpos-mapa'
export function mapaGuardado(): Mapa {
  try {
    return leerMapa(JSON.parse(localStorage.getItem(CLAVE_DEL_MAPA) ?? 'null')) ?? MAPA_DE_SIEMPRE
  } catch {
    return MAPA_DE_SIEMPRE
  }
}

/** El mismo número en todo lo que se guarda por mesa. `null`: esa mesa ya no se ve. */
type NumeroNuevo = (n: number) => number | null
const rellavar = <T,>(por: Readonly<Record<number, T>>, a: NumeroNuevo) =>
  Object.fromEntries(Object.entries(por).flatMap(([k, v]) => (a(Number(k)) === null ? [] : [[a(Number(k)), v]]))) as Record<number, T>

/**
 * Pasa la sesión de un mapa a otro. Las mesas toman su lugar, su tamaño, su nombre y su número; su estado, su cuenta, su
 * comanda y lo que tienen en cocina van con ellas. Quien las atiende sólo cambia si el mapa lo cambió y nadie más las tomó
 * entretanto. Lo ya cobrado o cancelado conserva el número que salió en su papel.
 */
export function conMapa(s: Sesion, antes: Mapa, mapa: Mapa): Sesion {
  const vivas = new Map(s.mesas.map((m) => [m.n, m]))
  const eran = new Map(antes.mesas.map((m) => [m.id, m]))
  const era = (id: string) => vivas.get(eran.get(id)?.n ?? NaN)
  const visibles = mapa.mesas.filter((m) => estaAbierta(mapa, m.zona)).sort((x, y) => x.n - y.n)
  const numeros = new Map(visibles.flatMap((m) => (eran.has(m.id) ? [[eran.get(m.id)!.n, m.n] as const] : [])))
  const a: NumeroNuevo = (n) => numeros.get(n) ?? (vivas.has(n) ? null : n)
  const pasan = new Map<number, number>()
  const mesas = visibles.map((m): Mesa => {
    const viva = era(m.id) ?? s.aparte?.[m.id] ?? libre(m)
    const previa = eran.get(m.id)
    const conQuien = previa && previa.mesero !== m.mesero && viva.mesero === previa.mesero ? { ...viva, mesero: m.mesero } : viva
    if (conQuien !== viva) pasan.set(m.n, m.mesero)
    const pareja = viva.unidaCon === undefined ? undefined : a(viva.unidaCon)
    // Se quedó sin su pareja: vuelve a lo que era.
    if (pareja === null) return viva.antes === 'libre' ? libre(m) : puesta({ ...conQuien, estado: viva.antes ?? 'comiendo', antes: undefined, unidaCon: undefined }, m)
    return puesta(pareja === viva.unidaCon ? conQuien : { ...conQuien, unidaCon: pareja }, m)
  })
  const seVen = new Set(visibles.map((m) => m.id))
  const guardadas = antes.mesas.flatMap((m) => {
    const viva = seVen.has(m.id) ? undefined : era(m.id)
    return viva ? [[m.id, conCuenta(viva) ? libre(m) : viva] as const] : []
  })
  const cocina = s.cocina.flatMap((c) => {
    const n = a(c.mesa)
    // Lo ya servido se queda en la historia de cocina; lo pendiente de una mesa que no está no tiene a dónde ir.
    if (n === null) return pendiente(c) ? [] : [c]
    const mesero = pendiente(c) ? (pasan.get(n) ?? c.mesero) : c.mesero
    return [n === c.mesa && mesero === c.mesero ? c : { ...c, mesa: n, mesero }]
  })
  return {
    ...s,
    mapa,
    mesas,
    aparte: Object.fromEntries([...Object.entries(s.aparte ?? {}).filter(([id]) => !seVen.has(id)), ...guardadas]),
    mesa: a(s.mesa) ?? (mesas.find((m) => enServicio(m.estado)) ?? mesas[0])?.n ?? s.mesa,
    comandas: rellavar(s.comandas, a),
    previo: rellavar(s.previo, a),
    descuentos: rellavar(s.descuentos, a),
    ...(s.cobros && { cobros: rellavar(s.cobros, a) }),
    clienteDe: rellavar(s.clienteDe, a),
    cocina,
    rebajas: s.rebajas.map((r) => (a(r.mesa) ?? r.mesa) === r.mesa ? r : { ...r, mesa: a(r.mesa)!, id: r.id.replace(`c-${r.mesa}-`, `c-${a(r.mesa)}-`) }),
  }
}

/** El ejemplo con el mapa de este aparato. Sin nada guardado, tal cual. */
function alAbrir(ejemplo: Sesion): Sesion {
  const mapa = mapaGuardado()
  return mismoMapa(mapa, MAPA_DE_SIEMPRE) ? { ...ejemplo, mapa: MAPA_DE_SIEMPRE } : conMapa(ejemplo, MAPA_DE_SIEMPRE, mapa)
}

/** Con el motor encendido no hay ejemplo: todo empieza vacío y lo llena lo que conteste el servidor. */
export const VACIA: Sesion = { mesas: [], mesa: 0, comandas: {}, previo: {}, cocina: [], pagos: [], turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [], aqui: null, otras: {}, descuentos: {}, cancelaciones: [], rebajas: [], clientes: [], clienteDe: {}, sinMesas: 'Trayendo las mesas…' }

/** El turno, ahora. Se lee; quien lo cambia (memoria.ts o lo que contesta el motor) lo hace con `poner`. */
export let estado: Sesion = conCocina(MOTOR ? VACIA : alAbrir(EJEMPLO))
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

let leidas: { de: Mapa; zonas: Zonas } | undefined
/** Las secciones que hay ahora, para nombrarlas y filtrar. Se lee al dibujar: cambian con el mapa. */
export function zonas(): Zonas {
  const { mapa } = estado
  if (!mapa) return ZONAS
  if (leidas?.de !== mapa) leidas = { de: mapa, zonas: zonasDe(mapa) }
  return leidas.zonas
}

export const centavos = (x: number) => Math.round(x * 100) / 100

/** «Mesa 12» o «Privado», con sólo su número: para papeles, cocina y avisos. */
export const nombreDeMesa = (n: number): string => estado.mapa?.mesas.find((m) => m.n === n)?.nombre ?? `Mesa ${n}`

export const lineasDe = (s: Sesion, n: number) => s.comandas[n] ?? []
/** Lo consumido antes de descuentos: lo previo sin detalle más su comanda (las cortesías suman cero). */
export const brutoDe = (s: Sesion, n: number) => (s.previo[n] ?? 0) + totalDe(lineasDe(s, n))
/** Cuánto baja un descuento una cuenta de `bruto`. */
export const montoDescuento = (d: Descuento | undefined, bruto: number) => (!d ? 0 : centavos(Math.min(bruto, d.tipo === 'pct' ? (bruto * d.valor) / 100 : d.valor)))
/** Qué parte de la cuenta es: un descuento en monto también se dice en porcentaje (el tope de gerencia va en %). */
export const pctDescuento = (d: Descuento | undefined, bruto: number) => (!d || bruto <= 0 ? 0 : d.tipo === 'pct' ? d.valor : (Math.min(bruto, d.valor) / bruto) * 100)
export const descuentoDe = (s: Sesion, n: number) => montoDescuento(s.descuentos[n], brutoDe(s, n))
/** La cuenta completa: su consumo menos el descuento, aunque ya se haya pagado una parte. */
export const cuentaDe = (s: Sesion, n: number) => centavos(brutoDe(s, n) - descuentoDe(s, n))
/** Si ya se cobró una parte de su cuenta, cómo va. */
export const cobroAbierto = (s: Sesion, n: number) => s.cobros?.[n]
/** La mesa que se está cobrando en partes con ese folio. */
export function mesaConFolio(s: Sesion, folio: string): number | undefined {
  const una = Object.entries(s.cobros ?? {}).find(([, c]) => c.folio === folio)
  return una && Number(una[0])
}
export function partesPagadas(s: Sesion, n: number): readonly Pago[] {
  const folio = cobroAbierto(s, n)?.folio
  return folio === undefined ? [] : s.pagos.filter((p) => p.folio === folio && !p.cancelado)
}
/** Lo que la mesa todavía debe: su cuenta menos lo que ya se pagó de ella. La propina va aparte. */
export const consumoDe = (s: Sesion, n: number) => Math.max(0, centavos(cuentaDe(s, n) - partesPagadas(s, n).reduce((t, p) => t + p.total, 0)))

/** El id que llevará la siguiente ronda de una mesa: lo por enviar ya es esa pieza en pantalla, antes de mandarla. */
export function rondaAbierta(s: Sesion, n: number) {
  let k = s.cocina.filter((c) => c.mesa === n).length + 1
  // Ese id puede traerlo una comanda que se fue a otra mesa, o que era de otra con ese número.
  while (s.cocina.some((c) => c.id === idDeRonda(n, k))) k++
  return idDeRonda(n, k)
}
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
      // La de la última parte: es la que lleva el papel, aunque se hayan mudado a medio cobro.
      mesa: pagos[pagos.length - 1].mesa,
      lugar: pagos[pagos.length - 1].lugar,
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

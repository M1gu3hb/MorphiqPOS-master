import type { EstadoDeVenta, VentaEntera, VentasEnPantalla, VentasIgual } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { diaDe } from '~/data/cajas'
import type { Persona } from '~/data/personal'

import { FalloMotor, pedir } from './motor'

// LAS VENTAS QUE MANDA EL MOTOR: las de hoy y las de ayer, de cuarenta en cuarenta; lo que se busca, entre todas; y el ticket entero de la
// que se está viendo. Viven sólo en memoria y sólo mientras la misma persona sigue dentro: traen nombres y teléfonos, y nada de eso
// se escribe en el aparato.

export type Filtro = 'todas' | 'abiertas' | 'devueltas' | 'canceladas'
export type Consulta = Readonly<{ filtro: Filtro; busca: string }>
export const ESTADOS: Readonly<Record<Filtro, readonly EstadoDeVenta[]>> = { todas: ['cobrada', 'parte', 'devuelta', 'cancelada'], abiertas: ['abierta'], devueltas: ['parte', 'devuelta'], canceladas: ['cancelada'] }

type Pregunta = Readonly<{ dia?: string; estado?: EstadoDeVenta; busca?: string }>
type Tramo = Readonly<{ pide: Pregunta; paginas: readonly VentasEnPantalla[] }>
/** `porAbrir`: falta contar a ciegas. El servidor lo dice si se le pide aparte, y lo anota. */
export type SinTicket = Readonly<{ porque: string; porAbrir: boolean }>
export type TicketsVivos = Readonly<{
  /** Hoy y, a quien le tocan, ayer: enteros, sin filtro. Vacío: todavía no contesta. */
  dias: readonly Tramo[]
  consulta: Consulta
  /** Lo que se busca o se filtra, como lo contestó el servidor. Nulo: todavía no. */
  hallado: readonly Tramo[] | null
  enteras: ReadonlyMap<string, VentaEntera>
  /** Las que llegaron ya con la lista a la vista. */
  nuevas: ReadonlySet<string>
  /** Por qué no se ve la lista, o ese ticket. */
  porque?: string
  sinTicket: ReadonlyMap<string, SinTicket>
}>
const TODAS: Consulta = { filtro: 'todas', busca: '' }
const NADA: TicketsVivos = { dias: [], consulta: TODAS, hallado: null, enteras: new Map(), nuevas: new Set(), sinTicket: new Map() }
/** Cuántos tickets enteros se recuerdan: al volver a uno se ve al momento. */
const RECUERDA = 30

let yo: Persona | null = null
let vivo = NADA
const oyentes = new Set<() => void>()
function poner(v: TicketsVivos) {
  vivo = v
  oyentes.forEach((o) => o())
}
export const ticketsVivos = () => vivo
export const useTicketsVivos = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, ticketsVivos)

/** Alguien empieza, o se va: de la persona de antes no queda nada. */
export function empezarTickets(persona: Persona | null) {
  yo = persona
  mirando = null
  poner(NADA)
}

// ─── La lista ───────────────────────────────────────────────────────────────

const esTodas = ({ filtro, busca }: Consulta) => filtro === 'todas' && !busca
const ayerDe = (hoy: string) => {
  const [a, m, d] = hoy.split('-').map(Number)
  return diaDe(new Date(a!, m! - 1, d! - 1))
}
export const ultima = (t: Tramo) => t.paginas.at(-1)

/** Lo que se busca sale de todos los días; lo que sólo se filtra, de los que están a la vista. */
function preguntas({ filtro, busca }: Consulta, dias: readonly string[]): Pregunta[] {
  const estados = filtro === 'todas' ? [undefined] : ESTADOS[filtro]
  const de = busca || filtro === 'abiertas' ? [undefined] : dias
  return de.flatMap((dia) => estados.map((estado) => ({ ...(dia && { dia }), ...(estado && { estado }), ...(busca && { busca }) })))
}

/** Las mismas páginas que ya se veían. Las que no cambiaron no viajan otra vez: el servidor las reconoce por su huella. */
async function leer(pide: Pregunta, antes: readonly VentasEnPantalla[], sola: boolean): Promise<Tramo> {
  const paginas: VentasEnPantalla[] = []
  let despuesDe: string | undefined
  do {
    const vieja = antes[paginas.length]
    const esLaMisma = vieja && (paginas.length === 0 || antes[paginas.length - 1]!.siguiente === despuesDe)
    const { datos } = await pedir<VentasEnPantalla | VentasIgual>('ventas', { ...pide, ...(despuesDe && { despuesDe }), ...(esLaMisma && { huella: vieja.huella }) }, { sola })
    paginas.push('igual' in datos ? vieja! : datos)
    despuesDe = paginas.at(-1)!.siguiente ?? undefined
  } while (despuesDe && paginas.length < antes.length)
  return { pide, paginas }
}
const paginasDe = (tramos: readonly Tramo[] | null, pide: Pregunta) => tramos?.find((t) => JSON.stringify(t.pide) === JSON.stringify(pide))?.paginas ?? []

const cobradas = (dias: readonly Tramo[]) => dias.flatMap((t) => t.paginas.flatMap((p) => p.ventas.flatMap((v) => (v.estado === 'abierta' ? [] : [v.cuentaId]))))
/** Lo que se acaba de cobrar: arriba de lo que ya estaba. Lo que sale al pedir más no es nuevo. */
function lasNuevas(dias: readonly Tramo[]): ReadonlySet<string> {
  const antes = new Set(cobradas(vivo.dias))
  if (!vivo.dias.length || vivo.dias[0]!.paginas[0]?.dia !== dias[0]!.paginas[0]?.dia) return vivo.nuevas
  const llegaron = (dias[0]!.paginas[0]?.ventas ?? []).filter((v) => v.estado !== 'abierta' && !antes.has(v.cuentaId))
  return llegaron.length ? new Set([...vivo.nuevas, ...llegaron.map((v) => v.cuentaId)]) : vivo.nuevas
}

let pedidas = 0
let puestas = 0
/** Pide lo que está a la vista. `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. */
export async function traerVentas(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = yo
  if (!de) return
  const turno = ++pedidas
  const { consulta } = vivo
  try {
    const deHoy = await leer({}, vivo.dias[0]?.paginas ?? [], sola)
    const { dia, alcance } = deHoy.paginas[0]!
    const ayer = alcance === 'hoy' || dia === null ? null : { dia: ayerDe(dia) }
    const dias = [deHoy, ...(ayer ? [await leer(ayer, paginasDe(vivo.dias, ayer), sola)] : [])]
    const hallado = esTodas(consulta) ? null : await Promise.all(preguntas(consulta, [dia, ayer?.dia].filter((x) => typeof x === 'string')).map((p) => leer(p, paginasDe(vivo.hallado, p), sola)))
    await cuando?.()
    // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
    if (yo !== de || turno < puestas) return
    puestas = turno
    poner({ ...vivo, dias, nuevas: lasNuevas(dias), porque: undefined, ...(vivo.consulta === consulta && { hallado }) })
  } catch (e) {
    if (e instanceof FalloMotor && yo === de && !vivo.dias.length) poner({ ...vivo, porque: e.message })
    throw e
  }
}

/** Cambia lo que se busca o se filtra. Mientras contesta, la pantalla busca entre las que ya tiene. */
export async function consultar(consulta: Consulta): Promise<void> {
  if (consulta.filtro === vivo.consulta.filtro && consulta.busca === vivo.consulta.busca) return
  poner({ ...vivo, consulta, hallado: null })
  if (!esTodas(consulta)) await traerVentas()
}

let pidiendoMas = false
/** La página que sigue, al llegar abajo. */
export async function traerMas(): Promise<void> {
  const deQuien = yo
  const cual = esTodas(vivo.consulta) ? 'dias' : 'hallado'
  const tramo = vivo[cual]?.find((t) => ultima(t)?.siguiente)
  if (!deQuien || !tramo || pidiendoMas) return
  pidiendoMas = true
  try {
    const { datos } = await pedir<VentasEnPantalla>('ventas', { ...tramo.pide, despuesDe: ultima(tramo)!.siguiente })
    // Si mientras tanto la lista se volvió a traer, esta página ya no le sigue: se pide otra vez al volver a llegar abajo.
    if (yo === deQuien && vivo[cual]?.includes(tramo)) poner({ ...vivo, [cual]: vivo[cual]!.map((t) => (t === tramo ? { ...t, paginas: [...t.paginas, datos] } : t)) })
  } finally {
    pidiendoMas = false
  }
}
export const hayMas = ({ dias, hallado, consulta }: TicketsVivos) => (esTodas(consulta) ? dias : (hallado ?? [])).some((t) => ultima(t)?.siguiente)

// ─── El ticket entero ───────────────────────────────────────────────────────

/** La que se está viendo: se vuelve a pedir en cada vuelta, por si alguien más le hizo algo. */
let mirando: string | null = null
export function mirar(cuentaId: string | null) {
  mirando = cuentaId
}

const pedidaDe = new Map<string, number>()
export async function traerVenta(cuentaId: string, cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = yo
  if (!de) return
  const turno = (pedidaDe.get(cuentaId) ?? 0) + 1
  pedidaDe.set(cuentaId, turno)
  const sigue = () => yo === de && pedidaDe.get(cuentaId) === turno
  const sinEse = (este?: SinTicket) => new Map([...vivo.sinTicket].filter(([id]) => id !== cuentaId).concat(este ? [[cuentaId, este]] : []))
  try {
    const { datos } = await pedir<VentaEntera>('venta', { cuentaId }, { sola })
    await cuando?.()
    if (!sigue()) return
    const antes = vivo.enteras.get(cuentaId)
    if (JSON.stringify(antes) === JSON.stringify(datos) && !vivo.sinTicket.has(cuentaId)) return
    const otras = [...vivo.enteras].filter(([id]) => id !== cuentaId).slice(1 - RECUERDA)
    poner({ ...vivo, enteras: new Map([...otras, [cuentaId, datos]]), sinTicket: sinEse() })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    const porAbrir = e.regla === 'VENTA_POR_ABRIR'
    if (sigue() && !vivo.enteras.has(cuentaId) && !(porAbrir && vivo.sinTicket.get(cuentaId)?.porAbrir)) poner({ ...vivo, sinTicket: sinEse({ porque: e.message, porAbrir }) })
    // Ésa no es una falla: al contar la caja llega sola.
    if (!porAbrir) throw e
  }
}

/** Lo que está a la vista: la lista y su ticket. */
export async function ponerAlDiaLasVentas(cuando?: () => Promise<void>, sola = false) {
  await Promise.all([traerVentas(cuando, sola), mirando !== null && traerVenta(mirando, cuando, sola)])
}
/** Se movió dinero de una cuenta. Sólo si hay un ticket a la vista: fuera de Ventas no se pide nada. */
export const siSeVeUna = async () => void (mirando !== null && (await ponerAlDiaLasVentas()))

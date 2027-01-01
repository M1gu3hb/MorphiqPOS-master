import { useEffect, useState, useSyncExternalStore } from 'react'

import { enCocina, urgenciaDe } from '~/data/cocina'
import type { MomentoId, Origen } from '~/momentos'
import { cocinaGuardada } from '~/site/estaciones'
import { prefs, usePrefs, type RespuestaFondo } from '~/site/prefs'
import { useSesion } from '~/site/sesion'
import { PALETAS, type PaletaId } from '~/tokens'

import { avivarFondo } from './fondo'

// EL FONDO RESPONDE (bloque 5 de la ronda 4). Lo que pasa en el turno llega aquí por `momento()` (momentos.ts),
// en el mismo instante en que suena, y el fondo contesta en uno de cuatro niveles:
//   · susurro: una luz chiquita que nace donde pasó algo y se apaga en un segundo (agregar, tachar, servir).
//   · respuesta: la luz que se abre y viaja por la pantalla (mandar a cocina, una comanda que entra, abrir mesa).
//   · momento: la paleta del significado llega desde el origen, se queda un instante y se va despacio (un cobro,
//     el turno cerrado).
//   · estado lento: lo que dura minutos (una mesa que llama, una comanda atrasada) entibia un rincón del fondo
//     mientras dura. No es un pulso: es la malla con una mancha de otro color.
// Reglas: la luz sale del origen (el elemento, o donde cayó el dedo); el color sale de la paleta y del significado,
// y es la misma malla más viva, no un destello plano; una reacción a la vez (lo que pasa en el mismo toque se junta
// y gana lo más grande, y entre dos hay un respiro); nada mientras se teclea una cifra; sube rápido y se va
// despacio. El vidrio refracta lo que cambia, pero su color no cambia (`data-paleta` es el de la pantalla).
// «Calma» y reducir movimiento: sin pulsos; el cambio de paleta de un momento y los estados lentos se funden
// despacio, sin crecer desde ningún punto.

export type Nivel = 'susurro' | 'respuesta' | 'momento'
/** De qué color es la luz: la de la paleta de la pantalla, o la de un significado. */
type Tono = 'paleta' | 'exito' | 'calido' | 'alerta' | 'cierre'
type Reaccion = { nivel: Nivel; fuerza: number; tono?: Tono; paleta?: PaletaId }

const S = (fuerza = 1, tono?: Tono): Reaccion => ({ nivel: 'susurro', fuerza, tono })
const R = (fuerza: number, tono?: Tono): Reaccion => ({ nivel: 'respuesta', fuerza, tono })

/**
 * Qué hace el fondo en cada momento. Los que no están (tocar un botón, abrir o cerrar, una tecla, una opción, un
 * interruptor, el tema) no lo mueven: pasan decenas de veces por minuto y lo cansarían.
 */
export const REACCIONES: Partial<Record<MomentoId, Reaccion>> = {
  // Otra pantalla: su paleta llega desde el botón que se tocó, con un susurro de luz.
  pantalla: S(0.8),
  // La entrada: el gradiente que se abre es la respuesta (fondo.tsx → veloFondo); la luz lo empuja desde el teclado.
  pinMal: R(0.5, 'alerta'),
  entrar: R(0.9),
  salir: S(1),
  autorizado: S(0.9),
  agregar: S(1),
  quitar: S(0.7),
  enviar: R(0.75),
  // La vuelta de cocina: llegar es un susurro; «lista para servir» es la lámpara del pase, cálida.
  llego: S(0.9),
  listaServir: R(0.8, 'calido'),
  cancelado: S(0.8, 'alerta'),
  abrirMesa: R(0.6),
  unir: S(0.9),
  separar: S(0.8),
  servida: S(0.9),
  cuentaLlevada: S(0.9),
  atendida: S(0.9),
  limpia: S(0.9),
  fueraDeServicio: S(0.7),
  enServicio: S(0.9),
  entraTurno: S(0.8),
  reserva: S(0.8),
  mudanza: S(0.9),
  comandaNueva: R(0.55),
  empezar: S(0.8),
  tachar: S(0.8),
  comandaLista: R(0.7, 'exito'),
  agotado: S(0.8, 'calido'),
  cobro: { nivel: 'momento', fuerza: 1, tono: 'exito', paleta: 'lima' },
  ticket: S(0.9),
  enviado: S(0.9),
  descuento: S(0.8),
  // Abrir la caja es empezar: la luz sale de la cifra del fondo, del color de un cobro.
  turnoAbierto: R(0.8, 'exito'),
  movimiento: S(0.7),
  pasoCierre: S(0.8),
  turnoCerrado: { nivel: 'momento', fuerza: 1, tono: 'cierre', paleta: 'cielo' },
  llamada: R(0.6, 'calido'),
  atencion: R(0.5, 'calido'),
  guardado: S(0.9),
  deshacer: S(0.8),
  error: R(0.55, 'alerta'),
}

/** El color de cada significado: una mancha de su paleta, en el tema de ahora. */
const TONOS: Record<Exclude<Tono, 'paleta'>, { paleta: PaletaId; mancha: number }> = {
  exito: { paleta: 'lima', mancha: 1 },
  calido: { paleta: 'humo', mancha: 1 },
  alerta: { paleta: 'brasa', mancha: 2 },
  cierre: { paleta: 'cielo', mancha: 1 },
}

/** La forma de cada nivel: fuerza de partida, hasta dónde llega el anillo (en altos de ventana) y cuánto dura (ms). */
export const NIVELES: Record<Nivel, { fuerza: number; alcance: number; dura: number }> = {
  susurro: { fuerza: 0.5, alcance: 0.42, dura: 1300 },
  respuesta: { fuerza: 1, alcance: 0.95, dura: 1900 },
  momento: { fuerza: 1, alcance: 2.1, dura: 2600 },
}

/** Cuánto se nota todo según el panel. */
export const ESCALA: Record<RespuestaFondo, { fuerza: number; lento: number }> = {
  sutil: { fuerza: 0.6, lento: 0.5 },
  normal: { fuerza: 1, lento: 0.72 },
  expresiva: { fuerza: 1.4, lento: 1 },
}

/** Los tiempos del cambio de paleta de un momento y de los estados lentos (ms). */
export const TINTE = { llega: 1300, queda: 1500, vuelve: 2600, llegaCalma: 1800 } as const
export const LENTO = { llega: 3200, vuelve: 5000 } as const

/** Respiros: tras algo más grande, lo chico calla este rato; dos del mismo nivel no van más juntos que esto. */
const CALLA_TRAS = { 2: 650, 3: 1600 } as const
const ENTRE = { 1: 260, 2: 450 } as const
/** Tras una tecla del teclado de cifras, el fondo no se mueve este rato: alguien está escribiendo una cifra. */
const QUIETO_TRAS_TECLA = 2200
/** Lo que responde aunque se acabe de teclear: en la entrada, las teclas son el PIN y no una cifra que leer. */
const AUNQUE_SE_TECLEE: ReadonlySet<MomentoId> = new Set(['pinMal', 'entrar', 'salir'])
/** Hasta cuándo vale el último toque como origen de lo que pasó (sin elemento que lo diga). */
const VALE_EL_TOQUE = 1500

const RANGO: Record<Nivel, 1 | 2 | 3> = { susurro: 1, respuesta: 2, momento: 3 }

type Punto = { x: number; y: number }

// ─── Dónde pasó ─────────────────────────────────────────────────────────────

let toque: (Punto & { t: number }) | null = null
if (typeof window !== 'undefined')
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.isTrusted) toque = { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight, t: performance.now() }
    },
    { capture: true, passive: true },
  )

/** El punto de la ventana (0–1) de donde sale lo que pasó: el elemento, el punto que se dio, o donde cayó el dedo. */
function puntoDe(o?: Origen): Punto | null {
  if (typeof window === 'undefined') return null
  const el = o?.desde
  if (el?.isConnected) {
    const r = el.getBoundingClientRect()
    if (r.width || r.height) return { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight }
  }
  if (o?.x !== undefined && o?.y !== undefined) return { x: o.x, y: o.y }
  if (toque && performance.now() - toque.t < VALE_EL_TOQUE) return { x: toque.x, y: toque.y }
  return null
}

// ─── Quietud: alguien escribe una cifra ─────────────────────────────────────

let quietoHasta = 0
/** Pide quietud durante `ms` (por ejemplo, mientras se lee una cifra que importa). */
export function aquietar(ms: number) {
  quietoHasta = Math.max(quietoHasta, performance.now() + ms)
}
const escribeCifra = () => {
  const a = document.activeElement
  return !!a?.matches?.('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]')
}
const quieto = () => performance.now() < quietoHasta || escribeCifra()

// ─── El cambio de paleta de un momento (lo lee fondo.tsx) ───────────────────

export type Tinte = { paleta: PaletaId; desde: Punto | null; n: number }
let tinte: Tinte | null = null
let serie = 0
let soltarTinte = 0
/** De dónde viene el cambio de pantalla más reciente (para que su paleta llegue desde ahí). */
let cambioDesde: (Punto & { t: number }) | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}

function ponerTinte(paleta: PaletaId, desde: Punto | null) {
  tinte = { paleta, desde, n: ++serie }
  avisar()
  window.clearTimeout(soltarTinte)
  const llega = prefs().movimiento === 'calma' ? TINTE.llegaCalma : TINTE.llega
  soltarTinte = window.setTimeout(() => {
    tinte = null
    avisar()
  }, llega + TINTE.queda)
}

/** La paleta que un momento pone en el fondo un instante (o `null`). */
export const useTinte = () => useSyncExternalStore(suscribir, () => tinte, () => null)

/** El punto del último cambio de pantalla, si fue hace menos de `ms`: de ahí llega la paleta nueva. */
export function origenReciente(ms = 1200): Punto | null {
  return cambioDesde && performance.now() - cambioDesde.t < ms ? cambioDesde : null
}

// ─── Los estados lentos ─────────────────────────────────────────────────────

/** Un estado que dura minutos: de qué paleta y de cuál de sus manchas sale el color que entibia el fondo. */
export type EstadoLento = { id: 'retraso' | 'llamada' | 'prueba'; paleta: PaletaId; mancha: number; titulo: string }
const LENTOS = {
  retraso: { id: 'retraso', paleta: 'brasa', mancha: 2, titulo: 'Una comanda va atrasada' },
  llamada: { id: 'llamada', paleta: 'humo', mancha: 1, titulo: 'Una mesa llama al mesero' },
  prueba: { id: 'prueba', paleta: 'humo', mancha: 1, titulo: 'Prueba' },
} as const satisfies Record<string, EstadoLento>

let prueba = false
let soltarPrueba = 0
const usePrueba = () => useSyncExternalStore(suscribir, () => prueba, () => false)

/**
 * El estado que dura minutos, si lo hay: una comanda que ya pasó la meta de cocina, o una mesa que llama. Uno a
 * la vez (la comanda atrasada pesa más). Se vuelve a mirar cada 10 s (lo que entra a destiempo es la cocina).
 */
export function useEstadoLento(): EstadoLento | null {
  const { fondoReacciona, fondoLentos } = usePrefs()
  const s = useSesion()
  const enPrueba = usePrueba()
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 10_000)
    return () => window.clearInterval(id)
  }, [])
  if (enPrueba) return LENTOS.prueba
  if (!fondoReacciona || !fondoLentos) return null
  if (s.cocina.some((c) => enCocina(c) && urgenciaDe((ahora - c.entro) / 1000, cocinaGuardada()) === 'mal')) return LENTOS.retraso
  if (s.mesas.some((m) => m.estado === 'llamando')) return LENTOS.llamada
  return null
}

// ─── Reaccionar ─────────────────────────────────────────────────────────────

let lote: { id: MomentoId; r: Reaccion; punto: Punto | null } | null = null
let ultima = { rango: 0, t: -Infinity }

/** Lo llama `momento()`: el fondo contesta (o calla) según las reglas de arriba. */
export function reaccionar(id: MomentoId, origen?: Origen) {
  if (typeof window === 'undefined') return
  if (id === 'tecla' || id === 'borrar') aquietar(QUIETO_TRAS_TECLA)
  const r = REACCIONES[id]
  if (!r) return
  // El punto se toma ahora: lo que lo causó puede desmontarse antes de que salga la luz.
  const punto = puntoDe(origen)
  // La paleta de la pantalla a la que se llega (al navegar, o al entrar con el PIN) nace de ahí.
  if ((id === 'pantalla' || id === 'entrar') && punto) cambioDesde = { ...punto, t: performance.now() }
  // Lo que pasa en el mismo toque se junta: sale lo más grande, en la tarea siguiente (como el sonido).
  if (!lote) window.setTimeout(soltar, 0)
  if (!lote || RANGO[r.nivel] > RANGO[lote.r.nivel]) lote = { id, r, punto }
}

function soltar() {
  const l = lote
  lote = null
  if (!l) return
  const p = prefs()
  if (!p.fondoReacciona || document.visibilityState !== 'visible') return
  const { r } = l
  const rango = RANGO[r.nivel]
  if (r.nivel === 'susurro' && !p.fondoSusurros) return
  // Nada mientras alguien escribe una cifra (un momento sí: es el final de esa cifra).
  if (rango < 3 && quieto() && !AUNQUE_SE_TECLEE.has(l.id)) return
  const t = performance.now()
  const pasado = t - ultima.t
  if (rango < ultima.rango && pasado < CALLA_TRAS[ultima.rango as 2 | 3]) return
  if (rango === ultima.rango && rango < 3 && pasado < ENTRE[rango as 1 | 2]) return
  // Un susurro sin origen no tiene de dónde salir: calla. Lo demás, sin origen, sale del centro un poco abajo.
  if (!l.punto && rango === 1) return
  ultima = { rango, t }
  lanzar(r, l.punto ?? { x: 0.5, y: 0.55 }, p.fondoRespuesta, l.id)
}

/**
 * Lo que de verdad se ve: el cambio de paleta (si lo hay) y la luz. Como el sonido (`data-ultimo-sonido`), deja
 * en <html> qué respondió por última vez y cómo («cobro·momento», «cobro·color» en calma), para revisarlo.
 */
function lanzar(r: Reaccion, punto: Punto, cuanto: RespuestaFondo, id: string) {
  const p = prefs()
  if (r.paleta) ponerTinte(r.paleta, p.movimiento === 'calma' ? null : punto)
  if (p.movimiento === 'calma') {
    if (r.paleta) document.documentElement.setAttribute('data-ultima-luz', `${id}·color`)
    return
  }
  document.documentElement.setAttribute('data-ultima-luz', `${id}·${r.nivel}`)
  const n = NIVELES[r.nivel]
  const tono = r.tono && r.tono !== 'paleta' ? TONOS[r.tono] : null
  avivarFondo({
    x: punto.x,
    y: punto.y,
    fuerza: n.fuerza * r.fuerza * ESCALA[cuanto].fuerza * (p.movimiento === 'viva' ? 1.15 : 1),
    alcance: n.alcance * (cuanto === 'expresiva' ? 1.15 : cuanto === 'sutil' ? 0.85 : 1),
    dura: n.dura,
    color: tono ? PALETAS[tono.paleta][p.tema].malla[tono.mancha] : undefined,
  })
}

// ─── Las pruebas del panel ──────────────────────────────────────────────────

const PRUEBAS: Record<Nivel, Reaccion> = {
  susurro: S(1),
  respuesta: R(0.8),
  momento: { nivel: 'momento', fuerza: 1, tono: 'exito', paleta: 'lima' },
}

/** Lanza un nivel desde `desde` sin las reglas de espaciado (para verlo); respeta «calma» y la intensidad. */
export function probarNivel(nivel: Nivel, desde?: Element | null) {
  const punto = puntoDe({ desde }) ?? { x: 0.5, y: 0.55 }
  ultima = { rango: RANGO[nivel], t: performance.now() }
  lanzar(PRUEBAS[nivel], punto, prefs().fondoRespuesta, `prueba-${nivel}`)
}

/** Enciende o apaga el estado lento de prueba (se apaga solo a los 12 s). */
export function probarLento(si = !prueba) {
  prueba = si
  window.clearTimeout(soltarPrueba)
  if (si) soltarPrueba = window.setTimeout(() => probarLento(false), 12_000)
  avisar()
}
export const usePruebaLenta = usePrueba

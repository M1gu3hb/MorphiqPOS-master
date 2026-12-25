import { MOMENTO_IDS, MOMENTOS, type Matiz, type MomentoId, type Peso } from '~/momentos'
import { prefs, type PerfilSonido } from '~/site/prefs'

import { receta, type Receta } from './biblioteca'
import { sonidoDe, sonidosDe, type Familia, type SonidosAMano } from './mapa'
import { preparar, tocarSolo } from './prueba'
import felt from './sound-lab/felt'
import { playSound, preloadSound, setSoundVolume, type Tune } from './sound-lab/react-bits-sound'

// EL GESTOR DE SONIDO: el único lugar por donde suena MorphiqPOS. Quien hace algo llama a `momento(id)`
// (momentos.ts) y aquí se decide si suena, con qué y cuándo. La arquitectura es la de MorphiqPOS
// (apps/web/src/sonidos: mapa, `sonar(evento)`, reglas contra encimarse, perfil del aparato). Los sonidos son de
// biblioteca (biblioteca.ts), repartidos en familias (mapa.ts), y encima va lo elegido a mano; el motor que los toca y
// los afina es el de Sound Lab, sin tocar. Las reglas son las mismas para todos.
//
// Las reglas:
//   · Nada antes del primer toque. Lo que quiso sonar antes no se guarda: se pierde.
//   · Un toque, un sonido. Todo lo que se pide en el mismo instante (el mismo evento, con lo que la pantalla
//     hace al responderle) se junta y suena sólo lo que pesa más.
//   · Lo de paso (tocar un botón, abrir, cerrar) espera 32 ms y se calla si en ese rato, o justo antes, sonó otra
//     cosa: el diálogo que abre un botón suena a diálogo, no a botón y diálogo.
//   · Sin ráfagas: un mismo sonido no se repite antes de 80 ms.
//   · Sin encimarse: mientras suena un hito (un cobro, una comanda que entra), lo de paso calla.
//   · Con la pestaña oculta no suena nada. «Calma» y «reducir movimiento» no lo apagan: el perfil, sí.

/** «Suave» es el mismo sonido, más bajo: −9 dB, un poco más de la mitad de fuerte. */
const SUAVE_DB = -9
const ESPERA_DE_PASO = 32
/** Tras algo que sonó, lo de paso calla este rato (tras una acción o un hito, más). */
const CALLA_TRAS_CONTROL = 250
const CALLA_TRAS_ACCION = 400
/** Lo que dura el cuerpo de un hito: ahí lo de paso no entra. */
const CUERPO_DEL_HITO = 600
const ENTRE_REPETICIONES = 80

/** La ganancia lineal (0–1) de este aparato: perfil y volumen. */
export function ganancia(perfil: PerfilSonido = prefs().sonido, volumen = prefs().volumen): number {
  if (perfil === 'apagado') return 0
  const v = Math.min(100, Math.max(0, volumen)) / 100
  return perfil === 'suave' ? v * 10 ** (SUAVE_DB / 20) : v
}

let desbloqueado = false
const ultimas = new Map<Receta, number>()
let calladoHasta = 0

type Pedido = { id: MomentoId | null; peso: Peso | 4; receta: Receta; afinado: Tune; gana: number }

// Lo que se pide en el mismo instante se junta aquí y sale en la siguiente tarea (no en un microtask: entre el
// oyente de toques, en captura, y el de la pantalla, el navegador ya vacía los microtasks).
let lote: Pedido | null = null
// Lo de paso que espera su instante.
let dePaso: Pedido | null = null
let relojDePaso: ReturnType<typeof setTimeout> | undefined

const ahora = () => performance.now()

function pedido(id: MomentoId, matiz?: Matiz): Pedido {
  const p = prefs()
  const { receta: r, afinado } = sonidoDe(id, p.familia, p.teclado, p.aMano)
  // El matiz es afinar, no otro sonido: el mismo, unos semitonos arriba o abajo.
  const fino = matiz?.tono ? { ...afinado, pitch: (afinado.pitch ?? 0) + matiz.tono } : afinado
  return { id, peso: MOMENTOS[id].peso, receta: r, afinado: fino, gana: ganancia() }
}

/** Pasó un momento: si toca, suena. Nunca lanza. */
export function sonar(id: MomentoId, matiz?: Matiz) {
  if (!desbloqueado || typeof document === 'undefined' || document.hidden) return
  if (ganancia() <= 0 || !sonidosDe(prefs().familia)[id]) return
  precargar()
  const p = pedido(id, matiz)
  if (p.peso === 0) return deDePaso(p)
  aLote(p)
}

function aLote(p: Pedido) {
  // Algo con más peso ya está en camino: lo de paso que esperaba se calla.
  clearTimeout(relojDePaso)
  dePaso = null
  if (!lote) setTimeout(soltarLote, 0)
  if (!lote || p.peso >= lote.peso) lote = p
}

function soltarLote() {
  const p = lote
  lote = null
  if (p) tocar(p)
}

/** Entre dos de paso a la vez gana el que dice más: lo que se abre, luego lo que se cierra, luego el toque. */
const DICE: Partial<Record<MomentoId, number>> = { abrir: 2, cerrar: 1, toque: 0 }

function deDePaso(p: Pedido) {
  if (lote || ahora() < calladoHasta) return
  if (!dePaso || (DICE[p.id!] ?? 0) >= (DICE[dePaso.id!] ?? 0)) dePaso = p
  clearTimeout(relojDePaso)
  relojDePaso = setTimeout(() => {
    const q = dePaso
    dePaso = null
    if (q && !lote && ahora() >= calladoHasta) tocar(q)
  }, ESPERA_DE_PASO)
}

function tocar(p: Pedido) {
  // Lo que se pidió justo antes de apagar el sonido (el mismo toque en «Apagado») ya no suena; «Oír», sí.
  if (p.peso !== 4 && ganancia() <= 0) return
  const t = ahora()
  const ultima = ultimas.get(p.receta)
  if (ultima !== undefined && t - ultima < ENTRE_REPETICIONES) return
  ultimas.set(p.receta, t)
  if (p.peso >= 1) calladoHasta = Math.max(calladoHasta, t + (p.peso >= 2 ? CALLA_TRAS_ACCION : CALLA_TRAS_CONTROL))
  if (p.peso === 3) calladoHasta = Math.max(calladoHasta, t + CUERPO_DEL_HITO)
  const d = document.documentElement
  d.setAttribute('data-ultimo-sonido', p.receta)
  d.setAttribute('data-ultimo-momento', p.id ?? 'oir')
  void receta(p.receta)
    .then((r) => {
      setSoundVolume(p.gana)
      return playSound(r, p.afinado)
    })
    .catch(() => undefined)
}

/**
 * Para el panel: la receta suena aunque el aparato esté en «Apagado» (quien pulsa «Oír» quiere oírla), con su
 * volumen o, apagado, con el de «Suave» al 70. Gana a todo lo que se pidió en el mismo toque.
 */
export function oir(r: Receta, afinado: Tune = {}) {
  desbloqueado = true
  const g = ganancia()
  aLote({ id: null, peso: 4, receta: r, afinado, gana: g > 0 ? g : ganancia('suave', 70) })
}

/** Cómo suena un momento con esa receta. La de su familia, con su afinado: «como estaba». */
function comoSuena(id: MomentoId, r: Receta) {
  const p = prefs()
  const suyo = sonidoDe(id, p.familia, p.teclado, {})
  return r === suyo.receta ? suyo : sonidoDe(id, p.familia, p.teclado, { [id]: r })
}
export const alistar = (id: MomentoId, r: Receta) => void preparar(r, comoSuena(id, r).afinado).catch(() => undefined)
/** Para elegir: oír una receta en ese momento. De una en una; contesta con lo que sonó, para dibujarlo. */
export function probar(id: MomentoId, r: Receta): Promise<AudioBuffer | null> {
  desbloqueado = true
  // Quien la toca quiere oírla a ella: lo que el mismo toque haya pedido se calla.
  clearTimeout(relojDePaso)
  dePaso = lote = null
  calladoHasta = ahora() + CALLA_TRAS_ACCION
  document.documentElement.setAttribute('data-ultimo-sonido', r)
  document.documentElement.setAttribute('data-ultimo-momento', 'probar')
  return tocarSolo(r, comoSuena(id, r).afinado, ganancia() || ganancia('suave', 70))
}

/** Oír un momento como suena hoy, con otro sonido o, con `null`, como suena en su familia. */
export function oirMomento(id: MomentoId, otra?: Receta | null) {
  const p = prefs()
  const s = sonidoDe(id, p.familia, p.teclado, otra === undefined ? p.aMano : otra ? { [id]: otra } : {})
  oir(s.receta, s.afinado)
}

// ─── El primer toque y la precarga ──────────────────────────────────────────

/**
 * El primer gesto de la pestaña desbloquea el audio. El contexto de audio del motor nace dentro del gesto (al
 * precargar Felt, que viene con el gestor y pesa nada) y `playSound` lo reanuda si el navegador lo pausó.
 * Después, en ratos libres, se dejan listos los sonidos de la familia elegida (los de archivo, bajados): el
 * primer cobro no espera a nadie. Al cambiar de familia se preparan los de la nueva.
 */
function alGesto(e: Event) {
  if (!e.isTrusted || desbloqueado) return
  desbloqueado = true
  try {
    preloadSound(felt, { variation: 0.12 })
  } catch {}
  precargar()
}

let precargada: { familia: Familia; aMano: SonidosAMano } | null = null
function precargar() {
  const p = prefs()
  if ((precargada?.familia === p.familia && precargada.aMano === p.aMano) || ganancia() <= 0) return
  const esta = { familia: p.familia, aMano: p.aMano }
  precargada = esta
  const vistos = new Set<string>()
  const cola = MOMENTO_IDS.map((id) => sonidoDe(id, p.familia, p.teclado, p.aMano)).filter((s) => {
    const k = s.receta + JSON.stringify(s.afinado)
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
  const libre: (cb: () => void) => void = 'requestIdleCallback' in window ? (cb) => requestIdleCallback(cb, { timeout: 1500 }) : (cb) => setTimeout(cb, 120)
  const siguiente = () => {
    // Si a media precarga se cambió de familia o de sonidos, esta cola se deja: lo suyo ya no hace falta y le quitaría lugar a la nueva.
    const s = precargada === esta ? cola.shift() : undefined
    if (!s) return
    receta(s.receta)
      .then((r) => preloadSound(r, s.afinado))
      .catch(() => undefined)
      .finally(() => libre(siguiente))
  }
  libre(siguiente)
}

let instalado = false
/** Escucha los gestos que desbloquean el audio. Una vez por pestaña (lo llama el marco). */
export function escucharGestos() {
  if (instalado || typeof window === 'undefined') return
  instalado = true
  for (const tipo of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(tipo, alGesto, { capture: true, passive: true })
}

/** Lo de antes de tocar nada, para las pruebas: ¿el audio ya está desbloqueado? */
export const sonidoDesbloqueado = () => desbloqueado

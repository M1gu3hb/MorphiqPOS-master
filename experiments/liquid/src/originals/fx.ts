import { useEffect, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'

import { clamp, getGlassEngine, stepSpring, type Spring } from '@/components/liquid-glass/engine'
import { GATHER, canGather, leanPage, warmLean, type PageLean } from '@/components/liquid-glass/glass-gather'
import { followGlass, lightGlass } from '@/components/liquid-glass/glass-layer'
import { sweepFrom, sweepPage, warmSweep, type SWEEP, type SweepFrom, type SweepWave } from '@/components/liquid-glass/glass-sweep'
import { defaultStyle } from '@/components/liquid-glass/glass-wave-model'

import { mountDroplet } from './droplet'

/**
 * Morphiq Originals · la capa de efectos de pantalla completa.
 *
 * Funciones pequeñas hechas SÓLO con lo que el kit Liquid Glass exporta: el giro de página
 * (`sweepPage`), la página que se inclina (`leanPage`) y el vidrio mismo (`GlassLayer`). Ninguna copia
 * ni toca código del kit.
 *
 * Reglas que cumplen todas:
 * - Con movimiento reducido, con la pestaña oculta o sin WebGL2 no animan nada, pero el resultado
 *   ocurre igual: `turn` y `scan` llaman `change`, `fly` llama `onLand`, `hold` sigue contando y
 *   llama `onDone`. Devuelven `false` (o resuelven `false`) para que sepas que no hubo efecto.
 * - Se pueden llamar dos veces seguidas: la segunda espera, toma el relevo o se descarta, sin
 *   dejar nada colgado.
 * - Limpian todo lo que montan (capas, estilos en línea, escuchas) al terminar.
 * - No interrumpen un giro del kit en curso: si la página ya se está inclinando por otro efecto
 *   (un giro, un toast), los latidos locales se omiten.
 * - Sus líneas de tiempo corren al reloj de cuadros (`clock`): en un equipo que se atora se alargan
 *   en vez de saltarse fases. (El giro y el escáner son del kit y van al reloj de pared.)
 *
 * Mientras la página está inclinada, lo que se ve es una FOTO quieta de la página: lo que cambie
 * debajo no aparece hasta que la inclinación termina, salvo el elemento que se deja vivo (`keep`).
 * Por eso `pulse` y `deny` aceptan `change` (corre antes de la foto) y `fly` llama `onLand` antes
 * del latido. Lo que cambia en vivo durante el efecto (un anillo de progreso) va dentro del elemento vivo.
 *
 * Sólo para momentos de negocio con peso (cobrar, cerrar un trato, llega un pedido, se rechaza una
 * tarjeta). Lo frecuente lleva reacciones locales y discretas.
 */

// ─── Tipos y utilidades ─────────────────────────────────────────────────────

/** Un punto del viewport, en px CSS. */
export type Point = { x: number; y: number }
/** Un elemento (se usa su centro) o un punto del viewport. */
export type Target = Element | Point
/** Los tonos de Morphiq: el color y la forma del movimiento de cada resultado. */
export type Tone = 'exito' | 'error' | 'aviso' | 'marca' | 'oro' | 'noche'
/** Números del giro del kit (`SWEEP`) para una sola llamada. */
export type Tune = Partial<typeof SWEEP>

const noop = () => {}
const ease = (t: number) => t * t * (3 - 2 * t)
const easeOut = (t: number) => 1 - (1 - t) ** 3
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const isElement = (t: Target): t is Element => typeof (t as Element).getBoundingClientRect === 'function'

/** El centro de un elemento en el viewport (px CSS), o el punto tal cual. */
export function centerOf(target: Target): Point {
  if (!isElement(target)) return { x: target.x, y: target.y }
  const box = target.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/** `true` si el usuario pidió movimiento reducido. */
export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Si se puede animar algo: hay ventana, la pestaña está a la vista y no se pidió movimiento reducido. */
export function canMove() {
  return typeof window !== 'undefined' && !document.hidden && !prefersReducedMotion()
}

/** Si los efectos de pantalla completa pueden correr aquí y ahora: además de `canMove`, WebGL2 (el kit lo decide). */
export function canFx() {
  return canMove() && canGather()
}

/**
 * Si la hoja del menú del sitio tapa la página (site/layout.tsx). Un efecto que empezara ahora correría debajo,
 * sin verse, y la foto de la página que toma traería la hoja: al cerrarla, la cola del efecto la mostraba.
 * Se hace sin movimiento, como con la pestaña oculta (lo que cambia, cambia igual).
 */
function covered() {
  return typeof document !== 'undefined' && document.querySelector('.menu-sheet[data-state="open"]') !== null
}

/** Si un efecto de pantalla completa puede empezar ahora: `canFx` y nada del sitio tapa la página. */
function canScreen() {
  return canFx() && !covered()
}

/** Corre `step` en cada cuadro del motor del vidrio (o de `requestAnimationFrame` si no hay motor) hasta que devuelva `false`. */
function drive(step: (dt: number) => boolean): () => void {
  const engine = getGlassEngine()
  if (engine) return engine.drive(step)
  let last = performance.now()
  let id = 0
  let stopped = false
  const tick = (now: number) => {
    if (stopped) return
    const dt = Math.min(1 / 30, Math.max(0, now - last) / 1000)
    last = now
    if (step(dt)) id = requestAnimationFrame(tick)
  }
  id = requestAnimationFrame(tick)
  return () => {
    stopped = true
    cancelAnimationFrame(id)
  }
}

/**
 * Un reloj de animación en ms que avanza con los cuadros, no con la pared: el primer cuadro marca 0 y
 * cada cuadro suma su `dt` (el motor nunca da más de 1/30 s por cuadro). A 60 o 120 Hz es el tiempo
 * real; en un equipo que se atora, la animación se alarga en vez de saltarse sus fases (el «no» no se
 * pierde en un cuadro largo).
 */
function clock() {
  let t = -1
  return (dt: number) => (t = t < 0 ? 0 : t + Math.min(dt, 1 / 30) * 1000)
}

/** Una promesa a partir de lo que se dio como trabajo (promesa, función o nada). Nunca lanza de forma síncrona. */
function settle(work: Promise<unknown> | (() => unknown) | undefined): Promise<unknown> {
  try {
    return Promise.resolve(typeof work === 'function' ? work() : work)
  } catch (error) {
    return Promise.reject(error)
  }
}

/** Corre `change` aplicando de inmediato lo que React tenga pendiente (el giro lo necesita dentro de su transición). */
function flushed(change: (() => unknown) | undefined) {
  if (!change) return undefined
  return flushSync(() => change())
}

/**
 * Corre lo que cambia la página ANTES de fotografiarla para inclinarla: con flushSync, para que la
 * foto ya lo tenga (la página inclinada es una foto quieta: lo que cambie debajo mientras dura no se
 * ve hasta que termina, salvo el elemento que se deja vivo). Un error se reporta y no detiene el efecto.
 */
function apply(change: (() => unknown) | undefined) {
  if (!change) return
  try {
    flushed(change)
  } catch (error) {
    reportError(error)
  }
}

// ─── Lienzos propios y ajenos ───────────────────────────────────────────────

/** Los lienzos de inclinación que abrió este módulo: los demás son del kit (un giro, un toast). */
const ours = new WeakSet<Element>()

/** Si la página ya se inclina por algo que no es de aquí (un giro, un toast): no se le interrumpe. */
function busyElsewhere() {
  if (typeof document === 'undefined') return false
  if (document.documentElement.hasAttribute('data-sweep')) return true
  for (const field of document.querySelectorAll('[data-glass-gather]')) if (!ours.has(field)) return true
  return false
}

/** Abre una inclinación de la página hacia `point` y la marca como propia. */
function openLean(point: Point, options: Parameters<typeof leanPage>[1]): PageLean | null {
  if (busyElsewhere()) return null
  const lean = leanPage(point, options)
  if (lean) ours.add(lean.canvas)
  return lean
}

/** Un cuadro de la inclinación: cuánto entra la página, lo suave del anillo y la onda (dónde va y su fuerza). */
type LeanFrame = { gather: number; haze?: number; along?: number; ring?: number } | null

/** Lleva una inclinación por una línea de tiempo (ms del reloj de cuadros). Termina sola; devuelve lo que la corta antes. */
function play(lean: PageLean, frame: (t: number) => LeanFrame, onEnd: () => void = noop): () => void {
  // El reloj empieza en el primer cuadro dibujado, no en la llamada: la foto de la página puede costar
  // un cuadro largo, y la animación no debe perderse dentro de él.
  const tick = clock()
  let done = false
  let release = noop
  const finish = () => {
    if (done) return
    done = true
    release()
    lean.end()
    onEnd()
  }
  release = drive((dt) => {
    if (done) return false
    // Otra inclinación tomó el relevo, o un scroll la terminó.
    if (!lean.canvas.isConnected) {
      finish()
      return false
    }
    const f = frame(tick(dt))
    if (!f) {
      finish()
      return false
    }
    lean.lean(Math.max(0, f.gather), clamp(f.haze ?? f.gather))
    lean.ripple(clamp(f.along ?? 0), Math.max(0, f.ring ?? 0))
    return true
  })
  return finish
}

/** El anfitrión de vidrio de un elemento (él mismo o su ancestro con `data-glass-host`), para encenderle la luz. */
function lightOf(element: Element) {
  const host = element.closest('[data-glass-host]')
  if (host) lightGlass(host)
}

// ─── Estilos propios (una vez) ──────────────────────────────────────────────

/** Fotogramas de la sacudida: un seno amortiguado de 3.5 ciclos que entra fuerte y se apaga. */
const SHAKE_CYCLES = 3.5
const shakeAt = (k: number) => (k <= 0 || k >= 1 ? 0 : Math.sin(2 * Math.PI * SHAKE_CYCLES * k) * (1 - k) ** 1.6)
const SHAKE_FRAMES = Array.from({ length: 29 }, (_, i) => {
  const k = i / 28
  return `${(k * 100).toFixed(2)}%{translate:calc(var(--fx-shake, 6px) * ${shakeAt(k).toFixed(4)}) 0}`
}).join('')

const CSS = `
html[data-fx-shake]::view-transition-old(root){animation:none;opacity:0}
html[data-fx-shake]::view-transition-group(root){animation:none}
html[data-fx-shake]::view-transition-new(root){animation:fx-shake var(--fx-shake-time,560ms) linear both}
@keyframes fx-shake{${SHAKE_FRAMES}}
`

function ensureCss() {
  if (document.getElementById('morphiq-fx-css')) return
  const style = document.createElement('style')
  style.id = 'morphiq-fx-css'
  style.textContent = CSS
  document.head.appendChild(style)
}

// ─── turn: el giro de pantalla con tono ─────────────────────────────────────

type Four = readonly [string, string, string, string]

/**
 * Los cuatro colores de cada tono, del fondo de la ola a su frente: profundo, vivo, claro y pálido.
 * Úsalos también en la interfaz (el estado de éxito de un botón, el de error) para que la ola y el
 * control hablen el mismo color.
 */
export const TONE_COLORS: Record<Tone, Four> = {
  exito: ['#00592f', '#0e9f6e', '#3ddc97', '#cffbe6'],
  error: ['#6e0a1a', '#e0364b', '#ff7a86', '#ffe1e4'],
  aviso: ['#6b3d00', '#e08600', '#ffbf3d', '#fff1c9'],
  marca: ['#0a2a8a', '#3d7bff', '#38e1ff', '#dff8ff'],
  oro: ['#6e4700', '#c99a2e', '#f5d27a', '#fff7dc'],
  noche: ['#04050d', '#1c2150', '#5056b8', '#c3c8ff'],
}

/** El nombre de cada tono, para mostrarlo. */
export const TONE_LABELS: Record<Tone, string> = {
  exito: 'Éxito',
  error: 'Error',
  aviso: 'Aviso',
  marca: 'Marca',
  oro: 'Oro',
  noche: 'Noche',
}

/**
 * La forma del movimiento de cada tono: números del giro (`tune`) y, para la ola, factores sobre los
 * valores por defecto de su tipo (anillo o frente). El color dice el resultado; la forma lo confirma:
 * - exito: el golpe completo, con un respiro para que el control muestre su palomita.
 * - error: corto y seco; el golpe llega antes y más fuerte, la ola es breve y casi sin partículas.
 * - aviso: lento y suave, sin golpe fuerte; pide atención sin alarmar.
 * - marca: la ola del kit, tal cual.
 * - oro: celebración; más partículas, más grandes y más lejos.
 * - noche: pausado y profundo; para cerrar el día o entrar a modo nocturno.
 */
const SHAPES: Record<Tone, { tune: Tune; wave: Partial<Record<keyof SweepWave, number>> }> = {
  exito: { tune: { strike: 1.85, beat: 140 }, wave: {} },
  error: {
    tune: { gather: 700, hold: 1.15, strike: 2, snap: 300, letGo: 150, ripple: 1.35, rippleRun: 650 },
    wave: { travel: 0.6, amplitude: 0.62, swell: 0.6, particleCount: 0.25, particleLife: 0.55, hairlineLinger: 0.5, rimFade: 0.6 },
  },
  aviso: { tune: { strike: 1.5, snap: 900, ripple: 0.6 }, wave: { travel: 1.2, amplitude: 0.72, particleCount: 0.45 } },
  marca: { tune: {}, wave: {} },
  oro: {
    tune: { strike: 2, beat: 180, ripple: 1.2 },
    wave: { particleCount: 2.6, particleSize: 1.45, particleReach: 1.7, particleLife: 1.15, amplitude: 1.15, travel: 1.08 },
  },
  noche: { tune: { strike: 1.6, snap: 820, dusk: 0.12 }, wave: { travel: 1.3, amplitude: 0.85, particleCount: 0.5 } },
}

/** Los números de la ola de un tono, para un anillo (`center`) o un frente (un lado). */
function waveFor(tone: Tone, ring: boolean): SweepWave {
  const base = defaultStyle(ring ? 'center' : 'vertical') as unknown as Record<string, number>
  const out: Record<string, number> = {}
  for (const [key, factor] of Object.entries(SHAPES[tone].wave)) {
    const value = base[key] * (factor ?? 1)
    if (Number.isFinite(value)) out[key] = key === 'particleCount' ? Math.round(value) : value
  }
  return out as SweepWave
}

export type TurnOptions = {
  /** El resultado que comunica: color y forma del movimiento. Por defecto `marca`. */
  tone?: Tone
  /** De dónde viene la ola: `center` (anillo desde el control, por defecto) o un lado de la pantalla. */
  from?: SweepFrom
  /** Lo que la página espera (una promesa o una función que la devuelve). Mientras tanto, la página se inclina. Si falla, no hay giro. */
  work?: Promise<unknown> | (() => unknown)
  /** Lo que cambia la página. Corre dentro de la transición; las actualizaciones de React se aplican al momento (flushSync). */
  change?: () => unknown
  /** Números del giro para esta llamada, sobre los del tono (`tune.wave` también se mezcla). */
  tune?: Tune
  /** Cuatro colores propios en lugar de los del tono (`null`: la paleta del kit). */
  colors?: readonly string[] | null
  /** El control es vidrio transparente: el anillo también lo cruza (si no, se vería un hueco en la ola). */
  clear?: boolean
}

/**
 * Un giro de pantalla con tono: la página se inclina hacia el control mientras `work` corre, recibe
 * un golpe cuando termina y una ola del color del tono cruza la pantalla con la página nueva detrás.
 * Es `sweepPage` del kit con colores y forma de Morphiq.
 *
 * Si no puede girar (movimiento reducido, sin WebGL2, sin View Transitions, pestaña oculta, otro
 * giro en curso o la hoja del menú tapando la página) igual llama `change` cuando `work` termina bien,
 * como el kit, y devuelve `false`.
 *
 * @example
 * // Cobrar: la página espera al banco y gira en verde al aprobarse.
 * turn(boton, { tone: 'exito', work: cobrar(), change: () => setPantalla('recibo') })
 */
export function turn(control: Element, options: TurnOptions = {}): boolean {
  const tone = options.tone ?? 'marca'
  const from = options.from ?? 'center'
  const work = settle(options.work)
  const change = () => flushed(options.change)
  const fallback = () => {
    work.then(change, noop)
    return false
  }
  if (typeof window === 'undefined' || !control.isConnected || covered()) return fallback()
  const shape = SHAPES[tone]
  const tune: Tune = { ...shape.tune, ...options.tune, wave: { ...waveFor(tone, from === 'center'), ...options.tune?.wave } }
  const where = sweepFrom(control, from)
  if (options.clear) where.under = null
  const colors = options.colors === undefined ? TONE_COLORS[tone] : options.colors
  const played = sweepPage({ ...where, colors, tune, work, change })
  return played || fallback()
}

const warmed = new WeakMap<Element, number>()

/**
 * Prepara el primer giro desde un control mientras la página está quieta (la foto de la página y los
 * shaders de la inclinación y de la ola). Llámalo en `onPointerEnter`/`onFocus` del control: el primer
 * giro ya no pierde cuadros. Repetido sobre el mismo control, no hace nada durante 8 s. Devuelve lo que lo detiene.
 */
export function warmTurn(control: Element, from: SweepFrom = 'center'): () => void {
  if (typeof window === 'undefined') return noop
  const now = performance.now()
  if (now - (warmed.get(control) ?? -1e9) < 8000) return noop
  warmed.set(control, now)
  return warmSweep(control, from)
}

/**
 * Prepara un latido o una sacudida en un punto: el programa de la inclinación y una foto de la página.
 * Para `onPointerEnter` de lo que vas a tocar. Nada si la página ya se inclina.
 */
export function warmPulse(target: Target): void {
  if (!canFx() || busyElsewhere()) return
  const keep = isElement(target) ? target : undefined
  warmLean(centerOf(target), { keep, skip: keep && ((el) => el === keep) })
}

// ─── pulse: un latido en un punto ───────────────────────────────────────────

export type PulseOptions = {
  /** Cuánto entra la página: 1 es un latido normal; hasta 2. */
  strength?: number
  /** Cuánto se sostiene adentro antes de soltarse (ms). Por defecto 0. */
  hold?: number
  /** Hasta dónde llega, en px CSS (por defecto 420: local; usa la pantalla para algo grande). */
  span?: number
  /** Qué tan fuerte es la onda que sale al soltarse (0: ninguna; 1: la de un toast). */
  ripple?: number
  /** Lo que se queda vivo y nítido mientras la página se recoge alrededor (por defecto, el elemento destino). */
  keep?: Element | null
  /**
   * Lo que cambia con el latido (el contador sube, entra una fila). Corre antes de fotografiar la
   * página, con React aplicado al momento, para que la página inclinada ya lo muestre. Corre también
   * cuando no hay latido.
   */
  change?: () => unknown
}

/**
 * Un latido breve de la página en un punto: la página se recoge hacia él, se suelta y una onda sale
 * de ahí. Para donde aterriza un producto en el carrito, donde llega un pedido, donde se guardó algo.
 * Si el destino es un elemento, se queda nítido mientras la página se recoge alrededor.
 * Devuelve `false` si no hubo latido (sin movimiento, sin WebGL2, la página ya se inclina por otro
 * efecto o la hoja del menú la tapa); `change` corre igual. Un latido nuevo toma el relevo del anterior.
 *
 * @example
 * // Llega un pedido: el contador sube y la página late hacia él.
 * pulse(contador, { strength: 0.9, change: () => setPedidos((n) => n + 1) })
 */
export function pulse(target: Target, options: PulseOptions = {}): boolean {
  apply(options.change)
  if (!canScreen()) return false
  const point = centerOf(target)
  const keep = options.keep === null ? undefined : (options.keep ?? (isElement(target) ? target : undefined))
  const lean = openLean(point, { span: options.span ?? GATHER.span, keep, skip: keep && ((el) => el === keep) })
  if (!lean) return false
  const strength = clamp(options.strength ?? 1, 0, 2)
  const hold = Math.max(0, options.hold ?? 0)
  const ripple = Math.max(0, options.ripple ?? 1)
  const IN = 190
  const RELEASE = 260
  const RUN = 1000
  play(lean, (t) => {
    if (t < IN) {
      const k = easeOut(t / IN)
      return { gather: strength * k, haze: Math.min(1, strength) * k }
    }
    if (t < IN + hold) return { gather: strength, haze: Math.min(1, strength) }
    const s = t - IN - hold
    const k = s / RUN
    if (k >= 1) return null
    const gather = strength * Math.max(0, 1 - s / RELEASE) ** 2
    const along = GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4)
    const ring = (1 - k) ** 1.2 * ease(clamp(s / GATHER.ramp)) * ease(clamp(s / GATHER.ringIn)) * ripple * Math.min(1.4, strength)
    return { gather, haze: Math.min(1, gather), along, ring }
  })
  return true
}

// ─── deny: el «no» ──────────────────────────────────────────────────────────

/** Momentos marcados: el elemento lleva `data-fx-deny` mientras dura el «no», para estilos propios. */
const marks = new WeakMap<Element, number>()
function mark(element: Element | null, ms: number) {
  if (!element) return
  window.clearTimeout(marks.get(element))
  element.setAttribute('data-fx-deny', '')
  marks.set(
    element,
    window.setTimeout(() => {
      element.removeAttribute('data-fx-deny')
      marks.delete(element)
    }, ms),
  )
}

/** Un borde de color en la orilla de la pantalla, transparente hasta que se le sube la opacidad. */
function edgeVeil(color: string, quiet: boolean) {
  const veil = document.createElement('div')
  veil.setAttribute('data-glass-skip', '')
  veil.setAttribute('data-fx-layer', 'flash')
  veil.setAttribute('aria-hidden', 'true')
  const inner = quiet ? 70 : 110
  veil.style.cssText = [
    'position:fixed',
    'inset:0',
    'pointer-events:none',
    'z-index:2147483001',
    'opacity:0',
    `box-shadow:inset 0 0 0 1.5px color-mix(in srgb, ${color} 60%, transparent),inset 0 0 ${inner}px color-mix(in srgb, ${color} ${quiet ? 20 : 28}%, transparent)`,
  ].join(';')
  document.body.appendChild(veil)
  return veil
}

/** El borde que aparece y se apaga solo (sólo opacidad: es lo que queda con movimiento reducido). */
function flash(color: string) {
  const veil = edgeVeil(color, true)
  const fade = veil.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 1000, easing: 'ease-out' })
  const gone = () => veil.remove()
  fade.finished.then(gone, gone)
}

/** Si hay una transición de vista en pantalla (un giro del kit, otra sacudida). */
function inTransition() {
  const doc = document as Document & { activeViewTransition?: unknown }
  if (doc.activeViewTransition) return true
  const root = document.documentElement
  if (root.hasAttribute('data-sweep') || root.hasAttribute('data-fx-shake')) return true
  return document.getAnimations().some((animation) => ((animation.effect as KeyframeEffect | null)?.pseudoElement ?? '').startsWith('::view-transition'))
}

/**
 * Una presión que cae durante la sacudida aterriza en la foto de la página, no en lo que hay debajo:
 * se termina la sacudida y el clic que sigue se entrega al elemento que hay en ese punto.
 */
function passPress(press: PointerEvent) {
  const timer = window.setTimeout(() => stop(), 1200)
  const onClick = (event: MouseEvent) => {
    stop()
    if (event.target !== document.documentElement) return
    const under = document.elementFromPoint(press.clientX, press.clientY)
    if (!(under instanceof HTMLElement) || under === document.documentElement) return
    event.stopImmediatePropagation()
    under.closest<HTMLElement>('button, a[href], input, select, textarea, summary, [tabindex]')?.focus({ preventScroll: true })
    under.click()
  }
  function stop() {
    window.clearTimeout(timer)
    removeEventListener('click', onClick, true)
  }
  addEventListener('click', onClick, true)
}

/** La sacudida de la página: empieza cuando la transición está lista y se lleva al cuadro con `at`. */
type PageShake = {
  /** Se resuelve cuando la imagen viva de la página ya está en pantalla (o la sacudida no ocurrió). */
  ready: Promise<void>
  /** Lleva la sacudida a `ms` de su línea de tiempo. */
  at: (ms: number) => void
  /** La termina (idempotente). */
  stop: () => void
}

/**
 * La página entera tiembla de lado a lado: una transición de vista sin cambio cuya imagen nueva (que
 * sigue viva) se mueve con un seno amortiguado. Todo se mueve junto (el campo de la inclinación
 * incluido), sin costuras. La animación queda en pausa y se lleva cuadro a cuadro con `at`, al mismo
 * reloj que la inclinación (y, en pausa, no obliga a volver a fotografiar la página). Nunca queda
 * colgada: se corta sola poco después de `time`. Devuelve `null` si no se pudo.
 */
function shakePage(amplitude: number, time: number): PageShake | null {
  if (amplitude <= 0 || typeof document.startViewTransition !== 'function' || inTransition()) return null
  ensureCss()
  const root = document.documentElement
  root.setAttribute('data-fx-shake', '')
  root.style.setProperty('--fx-shake', `${amplitude}px`)
  root.style.setProperty('--fx-shake-time', `${time}ms`)
  let transition: ViewTransition
  let moving: Animation[] = []
  let tidied = false
  let safety = 0
  const tidy = () => {
    if (tidied) return
    tidied = true
    window.clearTimeout(safety)
    moving = []
    for (const type of ['pointerdown', 'wheel'] as const) removeEventListener(type, cut, true)
    root.removeAttribute('data-fx-shake')
    root.style.removeProperty('--fx-shake')
    root.style.removeProperty('--fx-shake-time')
  }
  const stop = () => {
    try {
      transition.skipTransition()
    } catch {}
    tidy()
  }
  const cut = (event: Event) => {
    stop()
    if (event instanceof PointerEvent && event.isPrimary && event.button === 0) passPress(event)
  }
  try {
    transition = document.startViewTransition(noop)
  } catch {
    tidy()
    return null
  }
  // Mientras dura, la entrada cae en la foto de la página: nunca más de lo debido.
  safety = window.setTimeout(stop, time + 2500)
  transition.updateCallbackDone.catch(noop)
  transition.finished.then(tidy, tidy)
  for (const type of ['pointerdown', 'wheel'] as const) addEventListener(type, cut, { capture: true, passive: true })
  const ready = transition.ready.then(
    () => {
      if (tidied) return
      moving = document.getAnimations().filter((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement === '::view-transition-new(root)')
      for (const animation of moving) {
        animation.pause()
        animation.currentTime = 0
      }
    },
    tidy,
  )
  return {
    ready,
    at: (ms) => {
      for (const animation of moving) animation.currentTime = clamp(ms, 0, time)
    },
    stop,
  }
}

/** Mueve un elemento de lado con `transform` (sin tocar `translate` ni `scale`, que usan el kit y `press`). */
function sideways(element: HTMLElement) {
  const before = element.style.transform
  const base = getComputedStyle(element).transform
  const prefix = base && base !== 'none' ? `${base} ` : ''
  // El vidrio dentro (o el elemento mismo) se vuelve a medir en cada cuadro mientras se mueve.
  followGlass(element)
  return {
    to: (dx: number) => void (element.style.transform = Math.abs(dx) < 0.01 ? before : `${prefix}translate3d(${dx.toFixed(2)}px, 0, 0)`),
    done: () => void (element.style.transform = before),
  }
}

export type DenyOptions = {
  /** Cuánto se recoge la página hacia el elemento (0–2). Por defecto 1.1. */
  strength?: number
  /** Cuánto tiembla el elemento por su cuenta, en px. Por defecto 7 (0: no tiembla). */
  shake?: number
  /** Cuánto tiembla la página entera, en px. Por defecto 5 (0: sólo el elemento). */
  page?: number
  /** Color del borde de la pantalla (cualquier color CSS). Por defecto el rojo del tema. */
  color?: string
  /**
   * Si se enciende el borde de la orilla de la pantalla. Por defecto `true`; `false` para validar un
   * campo al vuelo (con `page: 0`): el «no» se queda en el campo, también sin movimiento.
   */
  edge?: boolean
  /** Hasta dónde se recoge la página (px CSS). Por defecto 0.6 del lado corto de la pantalla (320–560). */
  span?: number
  /** Lo que cambia con el «no» (se vacía el PIN, aparece el mensaje). Corre antes de fotografiar la página, con React aplicado al momento; también sin movimiento. */
  change?: () => unknown
}

/** El «no» en curso, para que uno nuevo tome el relevo. */
let denying: (() => void) | null = null

/**
 * El «no»: PIN incorrecto, tarjeta rechazada, campo inválido. La página da un tirón seco hacia el
 * elemento y tiembla de lado a lado mientras el elemento mismo tiembla un poco más; un borde rojo
 * aparece en la orilla de la pantalla y una onda corta sale del elemento. Dura algo más de medio
 * segundo; la inclinación, las dos sacudidas y el borde van al mismo reloj.
 *
 * El elemento lleva `data-fx-deny` durante 0.9 s (también sin movimiento): úsalo para tu estado de
 * error. Con movimiento reducido o sin WebGL2 sólo aparece el borde (un fundido, sin movimiento; nada
 * con `edge: false`) y devuelve `false`. Llamado otra vez mientras corre, el nuevo toma el relevo. Si
 * la página ya se inclina por otro efecto (un giro, un toast), sólo tiembla el elemento.
 *
 * @example
 * if (pin !== correcto) deny(campoPin, { change: () => setError('PIN incorrecto. Te quedan 2 intentos.') })
 * // Validación al vuelo (RFC, correo): sólo el campo.
 * deny(campoRfc, { page: 0, strength: 0.6, edge: false })
 */
export function deny(target: Target, options: DenyOptions = {}): boolean {
  if (typeof window === 'undefined') return false
  denying?.()
  apply(options.change)
  const element = isElement(target) && target instanceof HTMLElement ? target : null
  const color = options.color ?? 'var(--danger, #ff5d6c)'
  const edge = options.edge ?? true
  mark(element, 900)
  if (!canScreen()) {
    if (edge && !document.hidden && !covered()) flash(color)
    return false
  }
  const TIME = 560
  const LAST = 860
  const amount = Math.max(0, options.shake ?? 7)
  const strength = clamp(options.strength ?? 1.1, 0, 2)
  const tick = clock()
  let lean: PageLean | null = null
  let shake: PageShake | null = null
  let move: ReturnType<typeof sideways> | null = null
  let veil: HTMLElement | null = null
  let started = false
  let ended = false
  let release = noop
  const end = () => {
    if (ended) return
    ended = true
    release()
    move?.done()
    lean?.end()
    shake?.stop()
    veil?.remove()
    if (denying === end) denying = null
  }
  denying = end
  // Este paso se registra ANTES que el de la inclinación, así corre primero en cada cuadro: el hueco
  // que deja la página alrededor del elemento lo sigue sin un cuadro de retraso, y la inclinación usa
  // los valores de este mismo cuadro.
  release = drive((dt) => {
    if (ended) return false
    if (!started) return true
    const t = tick(dt)
    if (t > LAST) {
      end()
      return false
    }
    // El borde: entra en 60 ms, se sostiene un instante y se apaga.
    if (veil) veil.style.opacity = (t < 60 ? easeOut(t / 60) : 1 - ease(clamp((t - 140) / (LAST - 200)))).toFixed(3)
    // La sacudida de la página termina en cuanto se apaga: mientras dura, la entrada cae en su foto.
    if (t < TIME) shake?.at(t)
    else shake?.stop()
    move?.to(amount * shakeAt(t / TIME))
    if (lean?.canvas.isConnected) {
      // Un tirón seco hacia el elemento (90 ms) que se suelta en lo que dura la sacudida, nítido (poca
      // bruma), y una onda corta y suave que sale de él.
      const IN = 90
      const gather = t < IN ? strength * easeOut(t / IN) : strength * Math.max(0, 1 - (t - IN) / (TIME - IN)) ** 2
      const s = t - 50
      const k = clamp(s / 760)
      const ring = s <= 0 ? 0 : (1 - k) ** 1.4 * ease(clamp(s / 120)) * 0.65
      lean.lean(gather, Math.min(0.35, gather * 0.32))
      lean.ripple(GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4), ring)
    }
    return true
  })
  const point = centerOf(target)
  const span = options.span ?? clamp(Math.min(innerWidth, innerHeight) * 0.6, 320, 560)
  lean = openLean(point, { span, keep: element ?? undefined, skip: element ? (el) => el === element : undefined })
  shake = lean || !busyElsewhere() ? shakePage(Math.max(0, options.page ?? 5), TIME) : null
  move = element && amount > 0 ? sideways(element) : null
  veil = edge ? edgeVeil(color, false) : null
  // Con la página sacudiéndose, todo empieza cuando su imagen viva ya está en pantalla.
  const begin = () => void (started = true)
  if (shake) shake.ready.then(begin)
  else begin()
  return true
}

// ─── fly: una gota de vidrio que viaja ──────────────────────────────────────

export type FlyOptions = {
  /**
   * Se llama al aterrizar (o de inmediato si no hay vuelo): actualiza ahí el contador, la columna, etc.
   * Al aterrizar corre con React aplicado al momento (flushSync), justo antes del latido, para que la
   * página que late ya lo muestre.
   */
  onLand?: () => void
  /** Diámetro de la gota en px. Por defecto 44. */
  size?: number
  /** Duración del vuelo en ms. Por defecto según la distancia (460–980 ms). */
  duration?: number
  /** Altura del arco en px. Por defecto según la distancia. */
  arc?: number
  /** Color de la gota: un tono o cualquier color CSS. Por defecto `marca`. */
  tone?: Tone | (string & {})
  /** Cuánto tiñe su color a la gota (0–1). Por defecto 0.22. */
  tint?: number
  /** El latido del destino al aterrizar (`false`: ninguno). */
  pulse?: PulseOptions | false
}

/** Vuelos a la vez como máximo: los demás aterrizan sin vuelo. */
const MOST_FLYING = 4
let flying = 0

/**
 * Una gota de vidrio real del kit sale de un elemento, viaja en arco y aterriza en otro: al llegar se
 * hunde en él (si el destino es vidrio, se funden por cohesión), el destino se enciende y late, y se
 * llama `onLand`. Para «agregar al carrito», «mover a Ganado», «archivar».
 *
 * El destino se sigue mientras la gota viaja (si se mueve, la gota lo alcanza). Se resuelve `true` al
 * aterrizar; `false` si no hubo vuelo (sin movimiento, sin WebGL2 o demasiados a la vez): en ese caso
 * `onLand` se llama de inmediato.
 *
 * @example
 * fly(tarjetaProducto, botonCarrito, { onLand: () => agregar(producto) })
 */
export async function fly(from: Target, to: Target, options: FlyOptions = {}): Promise<boolean> {
  const land = () => {
    try {
      options.onLand?.()
    } catch (error) {
      reportError(error)
    }
  }
  if (!canScreen() || flying >= MOST_FLYING) {
    land()
    return false
  }
  const size = Math.max(16, options.size ?? 44)
  const tone = options.tone ?? 'marca'
  const color = tone in TONE_COLORS ? TONE_COLORS[tone as Tone][1] : tone
  const drop = mountDroplet({ size, tint: clamp(options.tint ?? 0.22), color })
  if (!drop) {
    land()
    return false
  }
  flying++
  try {
    const host = await Promise.race([drop.ready, new Promise<null>((done) => setTimeout(() => done(null), 400))])
    if (!host) {
      land()
      return false
    }
    const a = centerOf(from)
    let b = centerOf(to)
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    const time = options.duration ?? clamp(360 + distance * 0.45, 460, 980)
    const arc = options.arc ?? clamp(distance * 0.3, 40, 180)
    const POP = 170
    let last: Point = a
    const tick = clock()
    await new Promise<void>((done) => {
      drive((dt) => {
        const t = tick(dt)
        if (isElement(to) && to.isConnected) b = centerOf(to)
        const u = clamp(t / time)
        const e = easeInOut(u)
        // Arco: una curva de Bézier con el control sobre la parte más alta del camino.
        const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - arc }
        const x = (1 - e) ** 2 * a.x + 2 * (1 - e) * e * c.x + e * e * b.x
        const y = (1 - e) ** 2 * a.y + 2 * (1 - e) * e * c.y + e * e * b.y
        // Sale chica y se infla con un rebote; al final se hunde en el destino.
        const p = clamp(t / POP)
        const pop = 0.3 + 0.7 * (1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2)
        const scale = pop * (1 - 0.6 * ease(clamp((u - 0.8) / 0.2)))
        // Se estira en la dirección en la que va, según la velocidad.
        const vx = dt > 0 ? (x - last.x) / dt : 0
        const vy = dt > 0 ? (y - last.y) / dt : 0
        last = { x, y }
        const stretch = Math.min(0.2, Math.hypot(vx, vy) / 6000)
        const angle = Math.atan2(vy, vx)
        host.style.transform = `translate3d(${(x - size / 2).toFixed(2)}px, ${(y - size / 2).toFixed(2)}px, 0) rotate(${angle.toFixed(4)}rad) scale(${(scale * (1 + stretch)).toFixed(4)}, ${(scale * (1 - stretch * 0.55)).toFixed(4)}) rotate(${(-angle).toFixed(4)}rad)`
        host.style.opacity = String(1 - ease(clamp((u - 0.9) / 0.1)) * 0.6)
        host.dispatchEvent(new Event('glass-measure'))
        if (u < 1) return true
        done()
        return false
      })
    })
    if (isElement(to)) lightOf(to)
    // Primero lo que cambia (el contador del carrito), luego el latido: así la foto ya lo trae.
    if (options.pulse === false) land()
    else {
      const own = options.pulse ?? {}
      pulse(to, {
        strength: 0.75,
        ...own,
        change: () => {
          land()
          own.change?.()
        },
      })
    }
    return true
  } finally {
    flying--
    drop.remove()
  }
}

let flyWarm = false

/**
 * Prepara la primera gota mientras la página está quieta: monta una invisible sobre el origen y la deja
 * dibujarse una vez. El primer vidrio claro que se dibuja en la página paga una preparación que, en un
 * equipo lento, es un cuadro largo (en el banco de pruebas sin GPU, segundos); así no cae en el vuelo.
 * Para `onPointerEnter`/`onFocus` del origen. Basta una vez por página: luego no hace nada.
 */
export function warmFly(from: Target): void {
  if (flyWarm || flying > 0 || !canFx()) return
  const drop = mountDroplet({ size: 44, tint: 0.22, color: TONE_COLORS.marca[1] }, { hidden: true })
  if (!drop) return
  flyWarm = true
  let alive = true
  let watch: MutationObserver | null = null
  const done = (drawn: boolean) => {
    if (!alive) return
    alive = false
    watch?.disconnect()
    clearTimeout(timer)
    drop.remove()
    // Si no llegó a dibujarse (fuera de la vista, pestaña oculta), la próxima llamada lo intenta otra vez.
    if (!drawn) flyWarm = false
  }
  const timer = setTimeout(() => done(false), 5000)
  void drop.ready.then((host) => {
    if (!alive) return
    const at = centerOf(from)
    host.style.transform = `translate3d(${(at.x - 22).toFixed(2)}px, ${(at.y - 22).toFixed(2)}px, 0)`
    host.dispatchEvent(new Event('glass-measure'))
    if ('glassReady' in host.dataset) return done(true)
    watch = new MutationObserver(() => 'glassReady' in host.dataset && done(true))
    watch.observe(host, { attributes: true, attributeFilter: ['data-glass-ready'] })
  })
}

// ─── hold: mantener presionado para confirmar ───────────────────────────────

export type HoldOptions = {
  /** Cuánto hay que sostener, en ms. Por defecto 1200. */
  duration?: number
  /** Cuánto se recoge la página al final (0–1.6). Por defecto 1.25. */
  strength?: number
  /** El avance (0–1) en cada cuadro: dibuja tu anillo o barra con él. También al regresar. */
  onProgress?: (progress: number) => void
  /** Se completó: confirma aquí. Se llama una vez, en el golpe final. */
  onDone?: () => void
  /** Se soltó antes de tiempo, con el avance que llevaba. */
  onCancel?: (progress: number) => void
}

export type HoldControl = {
  /** Quita las escuchas y suelta la página. */
  dispose: () => void
  /** Cancela un sostenido en curso (regresa con resorte). */
  cancel: () => void
  /** Si se está sosteniendo ahora. */
  readonly holding: boolean
}

/**
 * Mantener presionado para confirmar (cerrar caja, anular una venta, borrar un cliente). Mientras se
 * sostiene, la página se recoge hacia el dedo, más cuanto más se acerca al final. Soltado antes,
 * regresa con un resorte y llama `onCancel`. Completo, da un golpe, suelta una onda y llama `onDone`.
 * Funciona con puntero (el dedo puede salirse del botón) y con teclado (Espacio o Intro sostenidos).
 *
 * Sin movimiento o sin WebGL2 la página no se mueve, pero el avance se sigue reportando y `onDone`
 * llega igual. No le pongas `onClick` al mismo botón.
 *
 * @example
 * const control = hold(boton, { duration: 1400, onProgress: setAvance, onDone: cerrarCaja })
 * // …al desmontar: control.dispose()
 */
export function hold(element: HTMLElement, options: HoldOptions = {}): HoldControl {
  type State = 'idle' | 'holding' | 'back' | 'done'
  let state: State = 'idle'
  let began = 0
  let progress = 0
  let lean: PageLean | null = null
  let stop = noop
  let pointer: number | null = null
  // Ms del golpe final, al reloj de cuadros (-1: aún no empieza).
  let struck = -1
  let top = 0
  const spring: Spring = { x: 0, v: 0 }
  const strength = () => clamp(options.strength ?? 1.25, 0, 1.6)
  const duration = () => Math.max(250, options.duration ?? 1200)
  const report = (p: number) => options.onProgress?.(clamp(p))
  /** Cuánto se recoge la página a un avance dado: empieza suave y se acelera hacia el final. */
  const pull = (p: number) => strength() * (0.15 * p + 0.85 * p * p)

  const run = (step: (dt: number) => boolean) => {
    stop()
    stop = drive(step)
  }
  const endLean = () => {
    lean?.end()
    lean = null
  }

  const step = (dt: number) => {
    const now = performance.now()
    if (lean && !lean.canvas.isConnected) lean = null
    if (state === 'holding') {
      progress = clamp((now - began) / duration())
      spring.x = progress
      spring.v = 0
      lean?.lean(pull(progress), Math.min(1, progress * 1.5))
      report(progress)
      if (progress >= 1) complete()
      return true
    }
    if (state === 'back') {
      // Sin movimiento, regresa de golpe.
      const moving = canMove() ? stepSpring(spring, 0, { omega: 14, zeta: 0.58 }, dt) : ((spring.x = 0), (spring.v = 0), false)
      const p = Math.max(0, spring.x)
      lean?.lean(pull(p), Math.min(1, p * 1.5))
      report(p)
      if (moving) return true
      endLean()
      state = 'idle'
      report(0)
      return false
    }
    if (state === 'done') {
      // El golpe (110 ms) y luego la página se suelta con una onda (al reloj de cuadros).
      const t = (struck = struck < 0 ? 0 : struck + Math.min(dt, 1 / 30) * 1000)
      const STRIKE = 110
      if (t < STRIKE) {
        const g = pull(1) + (top - pull(1)) * easeOut(t / STRIKE)
        lean?.lean(g, 1)
        return true
      }
      const s = t - STRIKE
      const k = s / 1000
      if (lean) {
        const g = top * Math.max(0, 1 - s / 240) ** 2
        lean.lean(g, Math.min(1, g))
        lean.ripple(GATHER.peek + (1 - GATHER.peek) * (1 - (1 - clamp(k)) ** 2.4), (1 - clamp(k)) ** 1.2 * ease(clamp(s / 140)) * 1.2)
      }
      if (k < 1 && lean) return true
      endLean()
      state = 'idle'
      return false
    }
    return false
  }

  const start = (point: Point) => {
    if (state === 'holding' || state === 'done') return
    // Si venía de regreso, sigue desde donde iba.
    const from = state === 'back' ? clamp(spring.x) : 0
    state = 'holding'
    began = performance.now() - from * duration()
    if (!lean && canFx()) lean = openLean(point, { span: Math.min(innerWidth, innerHeight), keep: element, skip: (el) => el === element })
    run(step)
  }
  const complete = () => {
    state = 'done'
    struck = -1
    top = Math.min(2, pull(1) * 1.4)
    report(1)
    try {
      options.onDone?.()
    } catch (error) {
      reportError(error)
    }
  }
  const letGo = () => {
    if (state !== 'holding') return
    state = 'back'
    options.onCancel?.(progress)
  }

  const disabled = () => element.matches(':disabled, [aria-disabled="true"]')
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || pointer !== null || disabled()) return
    pointer = event.pointerId
    try {
      element.setPointerCapture(event.pointerId)
    } catch {}
    start({ x: event.clientX, y: event.clientY })
  }
  const up = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return
    pointer = null
    letGo()
  }
  const isKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter'
  const keyDown = (event: KeyboardEvent) => {
    if (!isKey(event)) return
    event.preventDefault()
    if (event.repeat || disabled()) return
    start(centerOf(element))
  }
  const keyUp = (event: KeyboardEvent) => {
    if (!isKey(event)) return
    event.preventDefault()
    letGo()
  }
  const blur = () => {
    pointer = null
    letGo()
  }
  const menu = (event: Event) => {
    if (state === 'holding') event.preventDefault()
  }

  // Un toque largo en el teléfono no debe abrir el menú ni seleccionar texto.
  const touch = { callout: element.style.getPropertyValue('-webkit-touch-callout'), select: element.style.userSelect, action: element.style.touchAction }
  element.style.setProperty('-webkit-touch-callout', 'none')
  element.style.userSelect = 'none'
  element.style.touchAction = 'manipulation'

  element.addEventListener('pointerdown', down)
  element.addEventListener('pointerup', up)
  element.addEventListener('pointercancel', up)
  element.addEventListener('lostpointercapture', up)
  element.addEventListener('keydown', keyDown)
  element.addEventListener('keyup', keyUp)
  element.addEventListener('blur', blur)
  element.addEventListener('contextmenu', menu)

  return {
    dispose: () => {
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', up)
      element.removeEventListener('lostpointercapture', up)
      element.removeEventListener('keydown', keyDown)
      element.removeEventListener('keyup', keyUp)
      element.removeEventListener('blur', blur)
      element.removeEventListener('contextmenu', menu)
      element.style.setProperty('-webkit-touch-callout', touch.callout)
      element.style.userSelect = touch.select
      element.style.touchAction = touch.action
      stop()
      endLean()
      state = 'idle'
    },
    cancel: letGo,
    get holding() {
      return state === 'holding'
    },
  }
}

/**
 * `hold` como hook de React: devuelve la `ref` para el botón. Las opciones se leen frescas en cada
 * evento (no hace falta memorizarlas).
 *
 * @example
 * const ref = useHold<HTMLButtonElement>({ onProgress: setAvance, onDone: cerrarCaja })
 * <button ref={ref}>Mantén para cerrar caja</button>
 */
export function useHold<T extends HTMLElement = HTMLButtonElement>(options: HoldOptions): RefObject<T | null> {
  const ref = useRef<T>(null)
  const latest = useRef(options)
  latest.current = options
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const control = hold(element, {
      get duration() {
        return latest.current.duration
      },
      get strength() {
        return latest.current.strength
      },
      onProgress: (p) => latest.current.onProgress?.(p),
      onDone: () => latest.current.onDone?.(),
      onCancel: (p) => latest.current.onCancel?.(p),
    })
    return () => control.dispose()
  }, [])
  return ref
}

// ─── scan: una banda que cruza la pantalla ──────────────────────────────────

/** El escáner: la banda angosta del kit (la de glimm), recta, rápida y con estela corta. */
const SCAN: Tune = {
  look: 'band',
  gather: 360,
  hold: 0.5,
  strike: 0.8,
  snap: 240,
  release: 260,
  run: 1150,
  ramp: 120,
  tight: 34,
  curve: 0.06,
  wake: 380,
  line: 26,
  dots: 0.9,
  tones: 0.25,
  linger: 0.35,
  ripple: 0,
  edge: 18,
}

export type ScanOptions = {
  /** Color de la banda. Por defecto `marca`. */
  tone?: Tone
  /** Lo que se espera antes de cruzar (lectura del código, sincronización). Por defecto nada. */
  work?: Promise<unknown> | (() => unknown)
  /** Lo que cambia al pasar la banda (un total que se actualiza, una lista sincronizada). Opcional. */
  change?: () => unknown
  /** Números del giro para esta llamada, sobre los del escáner. */
  tune?: Tune
}

/**
 * Una banda de luz cruza la pantalla: lector de código de barras, «sincronizando», «actualizando
 * precios». Es el giro del kit con la banda angosta y sin cambio de página (o con uno, si pasas
 * `change`). `direction` es de dónde sale. Devuelve `false` si no cruzó (sin movimiento, sin WebGL2,
 * otro giro en pantalla o la hoja del menú tapando la página); `change` se llama igual.
 *
 * @example
 * scan('left', { tone: 'marca', work: leerCodigo(), change: () => agregar(producto) })
 */
export function scan(direction: SweepFrom = 'left', options: ScanOptions = {}): boolean {
  const work = settle(options.work)
  const change = () => flushed(options.change)
  const fallback = () => {
    work.then(change, noop)
    return false
  }
  if (typeof window === 'undefined' || covered()) return fallback()
  const W = innerWidth
  const H = innerHeight
  const at = direction === 'top' ? { x: W / 2, y: 0 } : direction === 'bottom' ? { x: W / 2, y: H } : direction === 'left' ? { x: 0, y: H / 2 } : direction === 'right' ? { x: W, y: H / 2 } : { x: W / 2, y: H / 2 }
  const tone = options.tone ?? 'marca'
  const played = sweepPage({ at, span: Math.min(W, H), from: direction, under: null, colors: TONE_COLORS[tone], tune: { ...SCAN, ...options.tune }, work, change })
  return played || fallback()
}

// ─── sink: la página hundida (para el candado) ──────────────────────────────

export type SinkControl = {
  /** La página regresa con un resorte; se resuelve al quedar plana. */
  release: () => Promise<void>
  /** La página queda plana al instante (bajo un velo ya no se nota) y el motor descansa. */
  rest: () => void
}

/**
 * La página se hunde hacia un punto (por defecto el centro de la pantalla) y se queda ahí hasta que la
 * sueltes: para un candado o un modal que manda. `from` es desde dónde empieza (0: plana; úsalo para
 * soltar una página que quedó plana bajo un velo). Sin movimiento o sin WebGL2 no hace nada.
 */
export function sink(target?: Target, options: { depth?: number; from?: number; span?: number } = {}): SinkControl {
  const flat: SinkControl = { release: () => Promise.resolve(), rest: noop }
  if (!canFx()) return flat
  const point = target ? centerOf(target) : { x: innerWidth / 2, y: innerHeight / 2 }
  const lean = openLean(point, { span: options.span ?? Math.max(innerWidth, innerHeight) * 0.75 })
  if (!lean) return flat
  const spring: Spring = { x: clamp(options.from ?? 0, 0, 2), v: 0 }
  let goal = clamp(options.depth ?? 0.9, 0, 2)
  let ended = false
  let settled: () => void = noop
  const done = new Promise<void>((resolve) => (settled = resolve))
  const finish = () => {
    if (ended) return
    ended = true
    stop()
    lean.end()
    settled()
  }
  const stop = drive((dt) => {
    if (ended) return false
    if (!lean.canvas.isConnected) {
      finish()
      return false
    }
    const moving = stepSpring(spring, goal, { omega: 9, zeta: 0.92 }, dt)
    const g = Math.max(0, spring.x)
    lean.lean(g, clamp(g))
    if (!moving && goal === 0) {
      finish()
      return false
    }
    return true
  })
  return {
    release: () => {
      goal = 0
      return done
    },
    rest: finish,
  }
}

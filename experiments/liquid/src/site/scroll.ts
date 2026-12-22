// Cada entrada del historial vuelve a su punto: al recargar a media página, al volver con Atrás desde otro sitio
// (si el navegador no guardó la página entera) y con Atrás y Adelante dentro del laboratorio. El navegador por sí
// solo no lo logra aquí: cada sección llega después de `load`, cuando él ya dejó de intentarlo, y las
// demostraciones se montan después de la sección, así que lo que crece más arriba corre la vista que él dejó.

import { loading, onIdle } from './load'

const STORE = 'morphiq-liquid-scroll'

const keyNow = () => {
  const key = (history.state as { scrollKey?: unknown } | null)?.scrollKey
  return typeof key === 'string' ? key : undefined
}

/**
 * La clave de la entrada actual del historial, guardada en su `history.state`. Se pone al primer desplazamiento,
 * no al salir: lo que se escribe en el estado mientras la página se descarga no llega a la recarga (Chrome copia la
 * entrada antes), y lo escrito antes sí.
 */
function entryKey(make: boolean): string | undefined {
  const key = keyNow()
  if (key !== undefined || !make) return key
  const fresh = Math.random().toString(36).slice(2, 10)
  try {
    history.replaceState({ ...history.state, scrollKey: fresh }, '')
  } catch {
    return undefined
  }
  return fresh
}

/** Lo guardado al salir de documentos anteriores de esta pestaña. */
function saved(): Record<string, number> {
  try {
    const all: unknown = JSON.parse(sessionStorage.getItem(STORE) ?? '{}')
    return all && typeof all === 'object' ? (all as Record<string, number>) : {}
  } catch {
    return {}
  }
}

/** El último punto de cada entrada visitada en este documento. */
const memory: Record<string, number> = {}

function save() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ ...saved(), ...memory }))
  } catch {}
}

/** La entrada que se está devolviendo a su punto: mientras tanto, lo que la página muestre de paso no se anota. */
let held: string | undefined
let release = () => {}
let recheck = () => {}

/**
 * Lo más que se sostiene un punto con la página a la vista: lo que tarde en llegar por una red muy lenta lo que la
 * página necesita (con 6 s por archivo, la última demostración de un documento llega pasados los 36 s).
 */
const LONGEST = 60000
/** Con todo cargado y la vista en su punto, lo que se sigue sosteniendo desde la última vez que la página crece. */
const SETTLE = 4000
/**
 * Esa calma se cuenta a pasos de 250 ms, y cada paso espera además un momento en que el hilo quede libre: mientras está
 * ocupado, React aún no termina de mostrar lo que llegó (lo prepara a porciones entre un cuadro y otro, y montar las
 * demostraciones toma varios segundos en un equipo lento), y la página crece justo después. Contar ese rato como calma
 * soltaría el punto antes. Un paso que llega tarde vale lo mismo que uno a tiempo.
 */
const TICK = 250
/**
 * Lo más que un paso espera ese momento libre: en un equipo que no lo tiene nunca (una animación pesada a la vista), la
 * espera termina unos 20 s después.
 */
const FREE = 1000
/**
 * Sin requestIdleCallback (Safari) no hay cómo saber si el hilo está libre, y cada paso cuenta al llegar. La calma dura
 * entonces más que los 5 s tras los que React deja de repartir lo que prepara y lo termina de una vez.
 */
const BLIND = 6000

/**
 * Lleva la vista de la entrada `key` a `y` y la sostiene ahí mientras la página crece: hasta que no queda nada en
 * camino, el punto cabe y pasan 4 s de calma en que pudo crecer y no creció (60 s a la vista como mucho). La suelta
 * antes en cuanto la persona se mueve o la entrada deja de ser la actual (otra navegación). Sin punto que devolver,
 * solo suelta la anterior: Atrás hacia una entrada que nunca se movió no hereda el punto de otra.
 */
function hold(key: string | undefined, y: number | undefined) {
  release()
  if (key === undefined || typeof y !== 'number' || y <= 0) return
  held = key
  memory[key] = y
  const root = document.documentElement
  const anchoring = root.style.overflowAnchor
  // Sin anclaje mientras se sostiene: el punto ya es el de la página completa, así que compensar lo que crece arriba
  // sobra. Y así cualquier otro desplazamiento viene de la persona.
  root.style.overflowAnchor = 'none'
  // Y sin la restauración del navegador: Safari la aplica al terminar `load` con un punto que anotó cuando la página
  // aún era corta (o, en iOS tras girar, uno proporcional a esa página corta), y movería la vista.
  history.scrollRestoration = 'manual'
  /** Donde quedó la vista con el último ajuste (más abajo no llega si la página aún es corta). */
  let placed: number | undefined
  /** Lo alto de la página (#app) la última vez que se ajustó la vista. */
  let seen = 0
  const moves = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
  // El tope cuenta solo con la página a la vista: oculta (otra pestaña, otra app) no se dibuja, el aviso que pone la
  // vista no llega y aún no está en su punto. Al volver, cuenta de nuevo.
  let longest: number | undefined
  const cap = () => {
    clearTimeout(longest)
    longest = document.hidden ? undefined : window.setTimeout(() => release(), LONGEST)
  }
  const free = 'requestIdleCallback' in window
  const target = document.getElementById('app') ?? document.body
  let settle: number | undefined
  let idle: number | undefined
  /** Los pasos de calma desde la última vez que la página cambió (con el punto en su sitio y nada en camino). */
  let calm = 0
  const pause = () => {
    clearTimeout(settle)
    if (idle !== undefined) cancelIdleCallback(idle)
    settle = idle = undefined
  }
  const step = () => {
    settle = window.setTimeout(() => {
      if (free) idle = requestIdleCallback(tick, { timeout: FREE })
      else tick()
    }, TICK)
  }
  const tick = () => {
    idle = undefined
    // Al terminar lo que llega, onIdle revisa el punto y la cuenta empieza de nuevo.
    if (loading()) return
    if (++calm * TICK < (free ? SETTLE : BLIND)) return step()
    // React pudo mostrar algo justo antes de este paso, y el aviso del cambio llega hasta el siguiente cuadro: con la
    // página de otro alto, la cuenta sigue y ese aviso vuelve a poner la vista.
    if (target.offsetHeight === seen) return release()
    calm = 0
    step()
  }
  const grows = new ResizeObserver(() => {
    if (keyNow() !== key) return release()
    // De golpe: el sitio no pide desplazamiento suave (y behavior: 'instant' no existe en todos los navegadores).
    scrollTo(0, y)
    placed = scrollY
    seen = target.offsetHeight
    // Cada cambio cuenta de nuevo, y la cuenta solo corre con nada en camino y el punto en su sitio: lo que falte (una
    // imagen, una fuente) llega enseguida. Mientras llegue código (la sección o sus demostraciones, que con una red
    // lenta tardan; tras Atrás sigue en pantalla la sección de antes) se sigue esperando, y mientras el punto no quepa
    // también: la página aún puede crecer hasta él.
    pause()
    calm = 0
    if (!loading() && Math.abs(placed - y) <= 1) step()
  })
  // Al terminar de llegar lo que faltaba se revisa aunque la página no cambie de tamaño: observar de nuevo avisa. La
  // espera cuenta de nuevo desde ahí: React muestra lo que acaba de llegar un poco después (hasta 300 ms), y una
  // cuenta anterior que venciera en ese hueco soltaría el punto justo antes de que la página crezca.
  recheck = () => {
    pause()
    grows.unobserve(target)
    grows.observe(target)
  }
  // Lo que mueve la vista sin pasar por la página (la barra de estado del iPhone, VoiceOver, buscar en la página)
  // también la suelta, y ese punto se anota. Se reconoce porque deja la vista más lejos de su punto que el último
  // ajuste. Menos cuando la página se acorta: eso sube la vista justo hasta su nuevo fondo, y no es la persona.
  const away = () => {
    if (keyNow() !== key) return release()
    if (placed === undefined) return
    const clamped = scrollY < placed && scrollY >= root.scrollHeight - innerHeight - 1
    if (Math.abs(scrollY - y) > Math.abs(placed - y) + 1 && !clamped) {
      release()
      memory[key] = Math.round(scrollY)
    }
  }
  release = () => {
    grows.disconnect()
    clearTimeout(longest)
    document.removeEventListener('visibilitychange', cap)
    pause()
    moves.forEach((type) => removeEventListener(type, release, true))
    removeEventListener('scroll', away)
    root.style.overflowAnchor = anchoring
    // 'auto' siempre: el sitio no usa 'manual', y una entrada recargada a media retención lo trae puesto.
    history.scrollRestoration = 'auto'
    held = undefined
    release = () => {}
    recheck = () => {}
  }
  moves.forEach((type) => addEventListener(type, release, { capture: true, passive: true }))
  addEventListener('scroll', away, { passive: true })
  cap()
  document.addEventListener('visibilitychange', cap)
  grows.observe(target)
}

/** Lleva la cuenta del punto de cada entrada, lo guarda al salir y lo devuelve al volver. */
export function rememberScroll() {
  addEventListener(
    'scroll',
    () => {
      const key = entryKey(true)
      if (key !== undefined && key !== held) memory[key] = Math.round(scrollY)
    },
    { passive: true },
  )
  // Al salir del documento (recargar, irse a otra página) y al ocultarse la pestaña: un teléfono puede cerrarla
  // estando oculta sin que llegue `pagehide`.
  addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save()
  })
  onIdle(() => recheck())
  // Corre antes de que el desplazamiento que restaura el navegador avise: `memory` aún tiene el punto de la salida.
  addEventListener('popstate', () => {
    const key = entryKey(false)
    hold(key, key === undefined ? undefined : (memory[key] ?? saved()[key]))
  })
  // Recargado, devuelto con Atrás o Adelante, o reabierto tras descartarse: el punto se sostiene desde ya, también
  // frente al del navegador, que lo deja en lo que alcanza la página aún sin sección.
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (nav?.type === 'reload' || nav?.type === 'back_forward' || (document as { wasDiscarded?: boolean }).wasDiscarded) {
    const key = entryKey(false)
    hold(key, key === undefined ? undefined : saved()[key])
  }
}

import { useMemo, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'

import { getGlassEngine } from '@/components/liquid-glass/engine'
import { GlassLayer, type GlassOptics } from '@/components/liquid-glass/glass-layer'
import { animacionActiva, efectivo } from '~/site/prefs'

import { retrasarEntradas } from './estirar'

// «Gota líquida» (ronda 3): al agregar un platillo, una gota de VIDRIO DEL KIT del tamaño del control que se tocó se
// despega de él, viaja en arco y se funde en el borde de la comanda (que también es vidrio del kit). El borde la
// absorbe: su color corre por el filo desde donde entró y una onda pequeña se abre adentro. La línea
// nueva aparece en ese momento. En el teléfono la gota se hunde en la píldora «Ver comanda», que es un botón de
// vidrio: al acercarse, el motor las funde por cohesión.
//
// Sólo con lo que el kit exporta (GlassLayer, getGlassEngine), sin tocarlo: cada gota es un GlassLayer
// transparente en una capa fija propia con `data-glass-skip` (ninguna foto de la página la incluye, ni la suya),
// movido con transform en cada cuadro del motor (`engine.drive`). Ver `fly` en experiments/liquid/src/originals/fx.ts,
// de donde sale la idea; aquí está escrita para el POS.
//
// Sin vuelo (se agrega igual, la línea aparece al momento): animación «gota» apagada, «calma» o movimiento reducido,
// pestaña oculta, comanda de vidrio apagada (panel o modo Auto), sin WebGL2, o ya hay MAX gotas en el aire.

/** Gotas en el aire a la vez como máximo: las demás agregan sin vuelo (medido: 12 toques seguidos no se atoran). */
const MAX = 4
/** Lo que tarda el borde en tragarse la gota, en ms, una vez que lo toca. */
const TRAGA = 210
/** Lo que dura la onda en el cuerpo que la recibe, en ms. */
const ONDA = 600
/** Lo que suele tardar una gota en estar lista para volar (montarla y que el vidrio dibuje), en ms. */
const ARRANQUE = 50

let vivas = 0

export type Absorbe = { el: Element; escala: number; origen?: string }
export type Destino = {
  /** El punto de llegada, en coordenadas de la ventana. */
  x: number
  y: number
  /**
   * `borde`: la gota llega por fuera hasta ese punto del filo de un cuerpo de vidrio y se funde en él (`lado` dice
   * de qué lado entra). `centro`: se hunde en el destino (un botón de vidrio, con el que se funde por cohesión).
   */
  modo: 'borde' | 'centro'
  /** Por dónde entra en modo `borde` (por defecto, la izquierda). */
  lado?: 'izquierda' | 'arriba'
  /** El vidrio que la recibe: la onda se abre en él desde el punto de llegada. */
  cuerpo?: HTMLElement | null
  /** Pulsos de escala al recibirla. */
  absorbe?: Absorbe[]
  /** Se llama cuando la gota toca el borde, o sin gota en cuanto la línea aparece (por ejemplo, para mostrarla en la lista). */
  alLlegar?: () => void
}

export type PedirGota = {
  /** El control que se tocó: de ahí sale la gota, de su tamaño. */
  origen: Element | null | undefined
  /** Id de la categoría (da el color, si el gradiente por categoría está encendido); sin él, el acento. */
  categoria?: string
  /** Adónde llega. Se vuelve a pedir en cada cuadro: si el destino se mueve (la lista crece, la página se desliza), la gota lo sigue. */
  destino: () => Destino | null
  /** ms que se espera antes de que salga (la hoja de opciones tarda en cerrarse). */
  espera?: number
  /** Lo que de verdad agrega el platillo: ocurre siempre, con o sin gota. */
  alAgregar: () => void
  /** Cuando la gota toca la comanda (sin gota, al agregar): ahí suena. */
  alTocar?: () => void
}

// ─── El vidrio de la gota ───────────────────────────────────────────────────

/**
 * Una lente: domo completo (bisel hasta el centro), un poco de aumento, dispersión y luz en el filo. Nítida: el kit
 * desenfoca el filo del vidrio claro (2.2 niveles) y en un domo todo es filo, así que sin esto la gota se veía turbia.
 * Sombra suave y corta, nunca negra.
 */
const LENTE: GlassOptics = {
  bendMode: 'bezel',
  bendDepth: 1,
  zoom: 1.2,
  refraction: 2.4,
  dispersion: 1,
  rimShine: 1,
  clearBlur: 0,
  clearBlurEdge: 0.35,
  saturation: 1.25,
  shadow: 0.35,
  shadowSoftness: 0.7,
  shadowOffset: 0.35,
  cursorLight: false,
  borderColor: '#ffffff',
  borderAlpha: 0.4,
}

type Mirada = { tam: number; color: string; tinte: number }
/** Dónde se monta (centro, px de la ventana) y cuánto más ancha que la gota es la foto de la página que toma, de cada lado. */
type Sitio = { x: number; y: number; holguraX: number; holguraY: number }
function Gota({ mirada, sitio, alHost }: { mirada: Mirada; sitio: Sitio; alHost: (host: HTMLElement | null) => void }) {
  const optica = useMemo<GlassOptics>(() => ({ ...LENTE, tintColor: mirada.color, dark: { tint: mirada.tinte * 0.8, tintColor: mirada.color } }), [mirada.color, mirada.tinte])
  // Una sola foto de la página para todo el vuelo (`slack`): se toma con la gota quieta en el centro del recorrido y
  // la gota lee de ella mientras no se salga. Sin esto el kit volvía a fotografiar la página en cada cuadro del vuelo.
  const holgura = useMemo(() => ({ x: sitio.holguraX, y: sitio.holguraY }), [sitio.holguraX, sitio.holguraY])
  const r = mirada.tam / 2
  return (
    <span
      ref={alHost}
      data-glass-host=""
      className="a-gota"
      style={{ width: mirada.tam, height: mirada.tam, opacity: 0, transform: `translate3d(${(sitio.x - r).toFixed(1)}px, ${(sitio.y - r).toFixed(1)}px, 0)`, '--a-gota-color': mirada.color } as CSSProperties}
    >
      {/* El vidrio va primero en el anfitrión. Sin el fondo en su foto (`except`): el kit pinta lo fijo al final, y el
          fondo del POS es fijo, así que tapaba las fichas y la gota se veía como un disco liso del color del fondo.
          Sin él lee lo que cruza (la ficha, el «+», el texto); donde no hay nada, el color de la página. */}
      <GlassLayer material="clear" tint={mirada.tinte} swell pull={false} slack={holgura} except=".a-fondo" optics={optica} />
    </span>
  )
}

/** Un lugar de la reserva: una gota montada (su capa y su raíz de React) que se reusa de vuelo en vuelo. */
type Ranura = { capa: HTMLDivElement; raiz: Root; host: HTMLElement | null; libre: boolean; mirada: Mirada; alHost: (h: HTMLElement | null) => void }

/**
 * La reserva de gotas. Montar un vidrio nuevo es lo caro (en el banco sin GPU, un cuadro de ~400 ms; se midió igual con
 * y sin `slack`): por eso las gotas no se desmontan al aterrizar, se estacionan fuera de la vista, donde el kit no las
 * dibuja (IntersectionObserver) y no cuestan nada. Como mucho MAX; sin vuelos por un rato, se desmontan.
 */
const reserva: Ranura[] = []
let limpieza = 0
const RESERVA_MS = 20000
const FUERA: Sitio = { x: -400, y: -400, holguraX: 0, holguraY: 0 }

function pintar(rn: Ranura, mirada: Mirada, sitio: Sitio) {
  rn.mirada = mirada
  // Al momento: el vuelo empieza en el siguiente cuadro y necesita la gota ya en su sitio.
  flushSync(() => rn.raiz.render(<Gota mirada={mirada} sitio={sitio} alHost={rn.alHost} />))
}

/** Toma una gota libre de la reserva (o monta una, si caben; con `nueva`, siempre) y la pone, invisible, en `sitio`. `null` si no hay cupo. */
function tomar(mirada: Mirada, sitio: Sitio, nueva = false): Ranura | null {
  window.clearTimeout(limpieza)
  let rn = nueva ? undefined : reserva.find((r) => r.libre)
  if (!rn && reserva.length < MAX) {
    const capa = document.createElement('div')
    capa.className = 'a-gota-capa'
    capa.setAttribute('data-glass-skip', '')
    capa.setAttribute('aria-hidden', 'true')
    document.body.appendChild(capa)
    const otra: Ranura = { capa, raiz: createRoot(capa), host: null, libre: true, mirada, alHost: (h) => void (otra.host = h) }
    reserva.push(otra)
    rn = otra
  }
  if (!rn) return null
  rn.libre = false
  pintar(rn, mirada, sitio)
  return rn
}

/** La regresa a la reserva: invisible y fuera de la vista. */
function devolver(rn: Ranura) {
  if (rn.host) {
    rn.host.style.opacity = '0'
    rn.host.style.transform = 'translate3d(-400px, -400px, 0)'
  }
  pintar(rn, rn.mirada, FUERA)
  rn.libre = true
  window.clearTimeout(limpieza)
  limpieza = window.setTimeout(() => {
    for (const r of [...reserva]) {
      if (!r.libre) continue
      reserva.splice(reserva.indexOf(r), 1)
      r.raiz.unmount()
      r.capa.remove()
    }
  }, RESERVA_MS)
}

/** Espera a que el vidrio de la gota haya dibujado, `ms` a lo más. */
function dibujada(host: HTMLElement, ms: number): Promise<boolean> {
  if ('glassReady' in host.dataset) return Promise.resolve(true)
  return new Promise((listo) => {
    const mira = new MutationObserver(() => {
      if (!('glassReady' in host.dataset)) return
      mira.disconnect()
      window.clearTimeout(reloj)
      listo(true)
    })
    mira.observe(host, { attributes: true, attributeFilter: ['data-glass-ready'] })
    const reloj = window.setTimeout(() => {
      mira.disconnect()
      listo(false)
    }, ms)
  })
}

let calentando = false

/**
 * Prepara las primeras gotas mientras la pantalla está quieta (para `onPointerEnter` de la carta): monta dos, una
 * tras otra, las deja dibujarse una vez sin verse y las estaciona. Así ni el primer vidrio claro (que en un equipo
 * lento es un cuadro largo) ni el montaje caen en un vuelo, ni en una ráfaga de toques.
 */
export function calentarGota(cerca: Element | null) {
  if (calentando || !puedeVolar() || !cerca || reserva.length >= 2) return
  calentando = true
  const r = cerca.getBoundingClientRect()
  // Contra el borde izquierdo de la ventana, con un píxel adentro: el motor la dibuja (la cuenta en pantalla) y
  // queda lejos de todo otro vidrio. Invisible en medio de la carta se fundía con los botones de las fichas.
  const sitio: Sitio = { x: 1 - 20, y: r.top + Math.min(r.height / 2, 200), holguraX: 0, holguraY: 0 }
  const una = () => {
    const rn = reserva.length < 2 ? tomar({ tam: 40, color: '#ffffff', tinte: 0.1 }, sitio, true) : null
    if (!rn?.host) return void (calentando = false)
    void dibujada(rn.host, 5000).then(() => {
      devolver(rn)
      if (reserva.length < 2) window.setTimeout(una, 120)
      else calentando = false
    })
  }
  una()
}

// ─── El vuelo ───────────────────────────────────────────────────────────────

const tope = (u: number, a = 0, b = 1) => Math.min(b, Math.max(a, u))
const suave = (u: number) => u * u * (3 - 2 * u)
/** Avance sobre el camino: arranca rápido y llega todavía con casi la mitad de su velocidad (para que «choque» con el borde, no se arrastre hasta él). */
const avance = (u: number) => 0.45 * u + 0.55 * (1 - (1 - u) ** 2)
/** Rebote corto de la salida: de 0 a 1 con un poco de exceso. */
const brota = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2

/** Si puede haber gota ahora (sin contar el cupo). */
export function puedeVolar() {
  return typeof document !== 'undefined' && animacionActiva('gota') && efectivo().comandaLiquida && getGlassEngine() !== null
}

/** El color de la gota: el de la categoría del platillo, o el acento de la paleta. */
function colorDe(origen: Element, categoria?: string) {
  const fuente = (categoria && origen.closest('[data-categoria]')) || document.documentElement
  return getComputedStyle(fuente).getPropertyValue(categoria ? '--a-cat-punto' : '--a-acento').trim() || '#ffffff'
}

/**
 * Agrega y, si se puede, suelta la gota. Sin gota (ver arriba), sólo agrega: la línea aparece de inmediato.
 * Con gota, las líneas que entran por este «agregar» esperan a que la gota toque el borde.
 * Devuelve lo que tarda en tocar su destino (ms; 0 sin gota), para lo que deba seguir desde ahí.
 */
export function soltarGota(p: PedirGota): number {
  const o = p.origen?.getBoundingClientRect()
  const d0 = p.destino()
  if (!puedeVolar() || vivas >= MAX || !o || o.width === 0 || !d0) return sinGota(p)
  const de = { x: o.left + o.width / 2, y: o.top + o.height / 2 }
  const dist = Math.hypot(d0.x - de.x, d0.y - de.y)
  // Corto: se ve decenas de veces por hora tomando órdenes. Un salto de 40 px (el platillo junto a la comanda) dura
  // 300 ms; cruzar la pantalla, poco más de medio segundo.
  const vuelo = Math.round(tope(220 + dist * 0.38, 300, 560))
  const espera = p.espera ?? 0
  const tam = Math.round(tope(Math.min(o.width, o.height), 30, 46))
  const color = colorDe(p.origen!, p.categoria)
  // La zona del vuelo: de la salida a la llegada, con el arco por encima y un margen para seguir al destino.
  const x0 = Math.min(de.x, d0.x) - 70
  const x1 = Math.max(de.x, d0.x) + 70
  const y0 = Math.min(de.y, d0.y) - 150
  const y1 = Math.max(de.y, d0.y) + 70
  const rn = tomar({ tam, color, tinte: 0.1 }, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, holguraX: Math.ceil((x1 - x0) / 2), holguraY: Math.ceil((y1 - y0) / 2) })
  if (!rn?.host) {
    if (rn) devolver(rn)
    return sinGota(p)
  }
  const host = rn.host
  vivas++
  // La línea aparece cuando la gota toca el borde: al soltarla, más lo que tarde el vidrio en dibujarse (ARRANQUE).
  const contacto = performance.now() + espera + vuelo + ARRANQUE
  retrasarEntradas(espera + vuelo + ARRANQUE)
  p.alAgregar()
  // El vuelo se ajusta para tocar el borde justo en `contacto`: ahí, en el mismo cuadro, suena.
  if (p.alTocar) window.setTimeout(p.alTocar, Math.max(0, contacto - performance.now()))
  let terminado = false
  const termina = () => {
    if (terminado) return
    terminado = true
    window.clearTimeout(seguro)
    devolver(rn)
    vivas--
  }
  // Si algo falla, la gota nunca se queda en el aire: a lo más dura esto.
  const seguro = window.setTimeout(termina, espera + vuelo + TRAGA + 1500)
  const sale = () =>
    void dibujada(host, 260).then(() => {
      if (!host.isConnected) return termina()
      // Si el vidrio tardó más o menos en dibujarse, el vuelo se ajusta para tocar el borde a tiempo.
      volar(host, p.origen ?? null, de, d0, p.destino, Math.max(260, contacto - performance.now()), tam, color).then(termina, termina)
    })
  if (espera > 0) window.setTimeout(sale, espera)
  else sale()
  return espera + vuelo + ARRANQUE
}

/** Sin vuelo: agrega, y en el cuadro siguiente (la línea ya está en la lista) hace lo que haría la gota al llegar, como mostrarla. */
function sinGota(p: PedirGota) {
  p.alAgregar()
  p.alTocar?.()
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => p.destino()?.alLlegar?.())
  return 0
}

type Pt = { x: number; y: number }

function volar(host: HTMLElement, origen: Element | null, de: Pt, d0: Destino, pedir: () => Destino | null, vuelo: number, tam: number, color: string): Promise<void> {
  const motor = getGlassEngine()
  if (!motor) return Promise.resolve()
  const r = tam / 2
  let b = d0
  let llego = false
  let t = -1
  let ultimo: Pt = de
  let angulo = -Math.PI / 2
  // El control de donde sale se hunde un poco al soltarla, como si la gota saliera de él.
  if (origen instanceof HTMLElement && origen.isConnected)
    origen.animate([{ scale: '1' }, { scale: '0.86', offset: 0.3 }, { scale: '1' }], { duration: 300, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' })

  // La normal del lado por donde entra (apunta hacia afuera del cuerpo).
  const normal = (d: Destino): Pt => (d.modo === 'centro' ? { x: 0, y: 0 } : d.lado === 'arriba' ? { x: 0, y: -1 } : { x: -1, y: 0 })

  /** Dónde va la gota cuando ya recorrió `e` (0–1) del camino hacia `d`. */
  const camino = (e: number, d: Destino): Pt => {
    const n = normal(d)
    // Modo borde: termina tangente al filo, con el centro a un radio por fuera; llega perpendicular a él.
    const fin = d.modo === 'borde' ? { x: d.x + n.x * r * 0.92, y: d.y + n.y * r * 0.92 } : { x: d.x, y: d.y }
    const dist = Math.hypot(fin.x - de.x, fin.y - de.y)
    const alza = tope(dist * 0.25, 40, 120)
    // En un salto corto el arco sube por los dos lados (si no, la gota sólo se desliza); en uno largo entra derecha.
    const corto = tope(1 - dist / 320) * 0.8
    // Bézier cúbica: sube primero (se separa del control) y entra derecho al borde (o cae sobre el centro).
    const c1 = { x: de.x + (fin.x - de.x) * 0.12, y: de.y - alza }
    const c2 =
      d.modo === 'borde'
        ? { x: fin.x + n.x * dist * 0.38, y: fin.y + n.y * dist * 0.38 - alza * corto }
        : { x: fin.x - (fin.x - de.x) * 0.2, y: Math.min(de.y, fin.y) - alza * 0.6 }
    const k = 1 - e
    return {
      x: k * k * k * de.x + 3 * k * k * e * c1.x + 3 * k * e * e * c2.x + e * e * e * fin.x,
      y: k * k * k * de.y + 3 * k * k * e * c1.y + 3 * k * e * e * c2.y + e * e * e * fin.y,
    }
  }

  return new Promise<void>((listo) => {
    let antes = -1
    motor.drive(() => {
      if (!host.isConnected) {
        listo()
        return false
      }
      // Tiempo real, con tope de 100 ms por cuadro (el motor da `dt` con tope de 1/30 s: en un equipo que va a 20 cuadros
      // por segundo la gota iba en cámara lenta y la línea aparecía antes de que llegara).
      const ahora = performance.now()
      const dt = antes < 0 ? 0 : Math.min(ahora - antes, 100) / 1000
      antes = ahora
      t = t < 0 ? 0 : t + dt * 1000
      // El destino se sigue hasta que la gota lo toca (la lista crece, la página se desliza).
      if (!llego) b = pedir() ?? b
      const n = normal(b)
      let x: number
      let y: number
      let sx = 1
      let sy = 1
      let giro = angulo
      let opacidad = 1
      if (t < vuelo) {
        const u = t / vuelo
        const q = camino(avance(u), b)
        x = q.x
        y = q.y
        // Sale chica, se infla con un rebote corto y se estira según la velocidad en la dirección en que va.
        const s = 0.62 + 0.38 * brota(tope(t / 190))
        const vx = dt > 0 ? (x - ultimo.x) / dt : 0
        const vy = dt > 0 ? (y - ultimo.y) / dt : 0
        const rapidez = Math.hypot(vx, vy)
        if (rapidez > 30) angulo = Math.atan2(vy, vx)
        giro = angulo
        const estira = Math.min(0.24, rapidez / 5200)
        sx = s * (1 + estira)
        sy = s * (1 - estira * 0.55)
        // En modo centro se encoge al final para hundirse en el botón.
        if (b.modo === 'centro') {
          const hunde = 1 - 0.55 * suave(tope((u - 0.72) / 0.28))
          sx *= hunde
          sy *= hunde
          opacidad = 1 - 0.5 * suave(tope((u - 0.85) / 0.15))
        }
      } else {
        if (!llego) {
          llego = true
          recibir(b, color)
          // Con la línea ya entrando: la lista se desliza a mostrarla si quedó fuera de la vista. Antes del
          // contacto se deslizaba hacia una sección todavía invisible y la lista se veía vacía un momento.
          b.alLlegar?.()
        }
        const u = tope((t - vuelo) / TRAGA)
        if (b.modo === 'borde') {
          // El filo se la traga: se aplasta contra él (delgada a lo largo de la normal, ancha a lo largo del borde) y se hunde.
          const e = suave(u)
          const desde = { x: b.x + n.x * r * 0.92, y: b.y + n.y * r * 0.92 }
          x = desde.x - n.x * r * 0.9 * e
          y = desde.y - n.y * r * 0.9 * e
          giro = Math.atan2(-n.y, -n.x)
          sx = 1 - 0.84 * e
          sy = 1 + 0.32 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.25 * e
          opacidad = 1 - suave(tope((u - 0.35) / 0.65))
        } else {
          x = b.x
          y = b.y
          sx = sy = 0.45 * (1 - suave(u))
          opacidad = 0.5 * (1 - u)
        }
        if (u >= 1) {
          host.style.opacity = '0'
          listo()
          return false
        }
      }
      ultimo = { x, y }
      host.style.transform = `translate3d(${(x - r).toFixed(2)}px, ${(y - r).toFixed(2)}px, 0) rotate(${giro.toFixed(4)}rad) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotate(${(-giro).toFixed(4)}rad)`
      host.style.opacity = opacidad.toFixed(3)
      host.dispatchEvent(new Event('glass-measure'))
      return true
    })
  })
}

/**
 * El cuerpo que recibe la gota responde en el momento del contacto con la onda, desde donde entró: el borde de la
 * comanda y también la píldora del teléfono. No se enciende entero (`lightGlass` ilumina toda la superficie, y en
 * oscuro la píldora quedaba naranja casi medio segundo: para una gota es demasiado). La píldora, además, late.
 */
function recibir(d: Destino, color: string) {
  const cuerpo = d.cuerpo
  if (cuerpo?.isConnected) onda(cuerpo, d.x, d.y, color)
  for (const a of d.absorbe ?? []) {
    const el = a.el as HTMLElement
    if (a.origen) {
      el.style.transformOrigin = a.origen
      window.setTimeout(() => (el.style.transformOrigin = ''), 480)
    }
    el.animate([{ scale: '1' }, { scale: String(a.escala), offset: 0.3 }, { scale: '1' }], { duration: 460, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' })
  }
}

/**
 * La onda: la luz corre por el filo desde donde entró la gota, hacia los dos lados, y un anillo suave se abre adentro,
 * por debajo del contenido y encima del vidrio. Sólo transform y opacidad; se retira al terminar.
 */
function onda(cuerpo: HTMLElement, x: number, y: number, color: string) {
  const c = cuerpo.getBoundingClientRect()
  const capa = document.createElement('span')
  capa.className = 'a-onda'
  capa.setAttribute('aria-hidden', 'true')
  capa.style.setProperty('--x', `${(x - c.left).toFixed(1)}px`)
  capa.style.setProperty('--y', `${(y - c.top).toFixed(1)}px`)
  capa.style.setProperty('--c', color)
  capa.innerHTML = '<span class="a-onda-anillo"></span><span class="a-onda-filo"><span></span></span>'
  // En su cupo fijo, no en el anfitrión: el kit redibuja (y vuelve a fotografiar alrededor) un vidrio cuyos hijos
  // cambian, y la comanda es grande. Medido en el banco sin GPU: dos cuadros de ~250 ms por gota menos.
  ;(cuerpo.querySelector(':scope > .a-onda-cupo') ?? cuerpo).appendChild(capa)
  const anillo = capa.firstElementChild as HTMLElement
  const luz = capa.querySelector<HTMLElement>('.a-onda-filo > span')!
  const salida = 'cubic-bezier(0.23, 1, 0.32, 1)'
  const a1 = anillo.animate([{ transform: 'scale(0.08)', opacity: 0 }, { transform: 'scale(0.3)', opacity: 1, offset: 0.12 }, { transform: 'scale(1)', opacity: 0 }], { duration: ONDA, easing: salida })
  const a2 = luz.animate([{ transform: 'scale(0.05)', opacity: 1 }, { transform: 'scale(0.55)', opacity: 0.9, offset: 0.45 }, { transform: 'scale(1)', opacity: 0 }], { duration: ONDA - 80, easing: salida })
  const quita = () => capa.remove()
  Promise.all([a1.finished, a2.finished]).then(quita, quita)
  window.setTimeout(quita, ONDA + 400)
}

// wave — una ola de color que lleva una vista de un elemento a la siguiente.
//
// El aspecto es Distortion Waves de Jakub Antalik (libraries.dev/waves, MIT): su línea de tiempo y su
// shader son archivos suyos, tomados completos en el kit (glass-wave-model.ts, glass-wave-renderer.ts),
// donde Sweep gira una página entera detrás de ellos. Éste es el controlador propio del laboratorio, para
// un elemento con dos vistas, como lo tiene su paquete. Lo que está escrito aquí es la parte que su paquete
// resuelve con una imagen hecha por el navegador (el elemento maquetado otra vez dentro de un SVG y luego
// decodificado): éste toma sus dos imágenes con el `drawDom` del propio kit, que pinta el DOM en un canvas
// dentro de la misma tarea, así que no hay nada que esperar ni un relevo que sincronizar. Lo demás sigue a
// su controlador: un canvas transparente se tiende sobre el elemento y sólo es dueño de los píxeles que la
// ola cambia; el elemento muestra su primera vista hasta que el frente sale del área, y la segunda desde
// entonces, y el canvas se suelta en un desvanecido corto.
//
//   const wave = createWave(root, { content, revealed })
//   wave.play({ source: token })        // la ola sale de `source` y termina en `revealed`
//   wave.reset()                        // la primera vista otra vez, al instante
//
// `root` es una caja posicionada que recorta en sus esquinas; `content` y `revealed` están uno encima del
// otro dentro de ella. Todo lo marcado con `data-wave-skip` (un botón tendido sobre el canvas) queda fuera
// de las imágenes y nunca se dobla.
//
// Copiado de src/site/wave/wave.ts del sitio de Liquid Glass UI (Bilal Abdullah Gürşen, MIT). El código es
// el mismo; sólo los comentarios están en español.

import { drawDom } from '@/components/liquid-glass/dom-snapshot'

import { defaultStyle, duration, lightSinglePalette, lightStyle, makeParticles, newFront, PALETTES, particleAt, rimLumps, singlePalette, hexToRgb, smooth, waveFront } from '@/components/liquid-glass/glass-wave-model'
import type { Front, Palette, PaletteName, Particle, Rect, Spot, WaveStyle, WaveType } from '@/components/liquid-glass/glass-wave-model'
import { WaveRenderer } from '@/components/liquid-glass/glass-wave-renderer'
import type { DotBuffer, ScreenSlot } from '@/components/liquid-glass/glass-wave-renderer'

export type { Palette, PaletteName, Rect, WaveStyle, WaveType }
export { defaultStyle, duration, PALETTES }

/** Cualquiera de los números de la ola, sobre los valores por defecto de su tipo. Las longitudes van en puntos (ver `scale`). */
export type WaveTune = Partial<Omit<WaveStyle, 'type' | 'palette' | 'cornerRadius'>>

export type WaveOptions = {
  /** De dónde sale: un elemento dentro de la raíz, o una caja en px CSS de la propia raíz. Por defecto: el centro. */
  source?: Element | Rect | null
  type?: WaveType
  /** Una paleta por su nombre, un solo color como `#RRGGBB`, o los colores mismos. */
  palette?: PaletteName | Palette | (string & {})
  tune?: WaveTune
  /** El aspecto de la ola según la superficie que tiene debajo. «auto» (por defecto) lee el color de la raíz, o el esquema de color de la página, cuando sale la ola. */
  appearance?: 'auto' | 'light' | 'dark'
  /** px CSS por punto. La ola se afinó en un teléfono (393 × 852): por defecto, una caja más chica recibe una ola más chica. */
  scale?: number | 'auto'
  /** Qué tan rápido corre: 0.5 es la mitad de velocidad. Es para mirar; los tiempos mismos están en `tune`. */
  speed?: number
  onFinish?: () => void
}

export type Wave = {
  play: (options?: WaveOptions) => void
  /** Se queda quieta en `progress` (0–1) de la ola que describen `options`. */
  scrub: (progress: number, options?: WaveOptions) => void
  reset: () => void
  destroy: () => void
  /** Segundos que tarda la ola de estas opciones a velocidad 1. */
  duration: (options?: WaveOptions) => number
}

const PHONE_AREA = 393 * 852
/** Segundos en que el canvas suelta la segunda vista una vez que el frente salió del área. */
const HANDOVER = 0.12
/** El respaldo para movimiento reducido: la segunda vista aparece desvaneciéndose, en ms. */
const FADE = 300
const MAX_PIXELS = 9_000_000
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const px = (v: string) => parseFloat(v) || 0

/** Si un elemento está sobre una superficie clara: onLightSurface de capture.ts de Distortion Waves (el primer color de fondo en él o en un ancestro, por su luminancia; si no hay, el esquema de color de la página). */
function onLightSurface(el: Element): boolean {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const v = getComputedStyle(n).backgroundColor.match(/[\d.]+/g)?.map(Number)
    if (!v || v.length < 3 || (v[3] ?? 1) < 0.5) continue
    const lin = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))
    return 0.2126 * lin(v[0]) + 0.7152 * lin(v[1]) + 0.0722 * lin(v[2]) > 0.3
  }
  const scheme = getComputedStyle(document.documentElement).colorScheme || 'normal'
  if (!/dark/.test(scheme)) return true
  if (!/light/.test(scheme)) return false
  return !matchMedia('(prefers-color-scheme: dark)').matches
}

function paletteOf(given: WaveOptions['palette'], fallback: Palette, light = false): Palette {
  if (!given) return fallback
  if (typeof given !== 'string') return given
  if (given in PALETTES) return PALETTES[given as PaletteName]
  return /^#?[0-9a-f]{6}$/i.test(given) ? (light ? lightSinglePalette : singlePalette)(hexToRgb(given)) : fallback
}

/** El color del primer ancestro que no es transparente: lo que queda debajo del color propio de la raíz. */
function backdropOf(element: Element) {
  for (let n = element.parentElement; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor
    if (c && c !== 'transparent' && !/,\s*0\)$/.test(c)) return c
  }
  return '#fff'
}

type Geometry = { w: number; h: number; bl: number; bt: number; k: number; vw: number; vh: number; bs: number; W: number; H: number; radius: number; radii: string }

export function createWave(root: HTMLElement, views: { content: HTMLElement; revealed: HTMLElement }): Wave {
  const { content, revealed } = views
  let canvas: HTMLCanvasElement | null = null
  let renderer: WaveRenderer | null = null
  let geom: Geometry | null = null
  let style = defaultStyle('center')
  /** Dibujada para una superficie clara (`appearance`). */
  let light = false
  let total = duration(style)
  let particles: Particle[] = []
  let dots: DotBuffer = { data: new Float32Array(0), count: 0 }
  let src: Rect = { x: 0, y: 0, w: 1, h: 1 }
  let clearAt = 1
  let raf = 0
  let fade: Animation | null = null
  let destroyed = false
  const front: Front = newFront()
  const probe: Front = newFront()
  const spot: Spot = { x: 0, y: 0, a: 0 }
  const pictures: Record<ScreenSlot, HTMLCanvasElement | null> = { content: null, revealed: null }
  const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

  /** Qué vista muestra el elemento: 0 la primera, 1 la segunda. */
  const show = (second: boolean) => {
    content.style.visibility = second ? 'hidden' : 'visible'
    revealed.style.visibility = second ? 'visible' : 'hidden'
    content.inert = second
    revealed.inert = !second
  }
  show(false)

  const ensure = () => {
    if (renderer) return renderer.lost ? null : renderer
    const made = document.createElement('canvas')
    made.setAttribute('data-wave-skip', '')
    made.setAttribute('aria-hidden', 'true')
    Object.assign(made.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1', display: 'none' })
    const r = new WaveRenderer(made, { alpha: true })
    if (!r.ok) return null
    // Sin contexto ya no se puede dibujar nada: la ola termina donde iba.
    made.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      if (raf) finish(true)
    })
    root.appendChild(made)
    canvas = made
    renderer = r
    return r
  }

  const measure = (options: WaveOptions) => {
    const box = root.getBoundingClientRect()
    const cs = getComputedStyle(root)
    const bl = px(cs.borderLeftWidth)
    const bt = px(cs.borderTopWidth)
    const w = Math.max(box.width - bl - px(cs.borderRightWidth), 1)
    const h = Math.max(box.height - bt - px(cs.borderBottomWidth), 1)
    const most = Math.min(box.width, box.height) / 2
    const corner = (value: string, border: number) => Math.max(Math.min(px(value.split(' ')[0]), most) - border, 0)
    const corners = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((value) => corner(value, bl))
    const scale = options.scale ?? 'auto'
    const k = typeof scale === 'number' && scale > 0 ? scale : clamp(Math.sqrt((w * h) / PHONE_AREA), 0.6, 2.2)
    const limit = renderer?.maxTextureSize || 4096
    const bs = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h)), limit / w, limit / h)
    geom = { w, h, bl, bt, k, vw: w / k, vh: h / k, bs, W: Math.max(1, Math.round(w * bs)), H: Math.max(1, Math.round(h * bs)), radius: Math.max(...corners), radii: corners.map((c) => `${c}px`).join(' ') }
    if (canvas) {
      if (canvas.width !== geom.W || canvas.height !== geom.H) {
        canvas.width = geom.W
        canvas.height = geom.H
      }
      canvas.style.borderRadius = geom.radii
    }
    return { geom, box }
  }

  /** El estilo de estas opciones, el origen en puntos, y cuándo el frente ya salió del área. */
  const set = (options: WaveOptions) => {
    const { geom: g, box } = measure(options)
    const s = defaultStyle(options.type ?? 'center')
    const into = s as unknown as Record<string, number>
    for (const [key, v] of Object.entries(options.tune ?? {})) if (typeof v === 'number' && Number.isFinite(v)) into[key] = v
    light = (options.appearance ?? 'auto') === 'auto' ? onLightSurface(root) : options.appearance === 'light'
    s.palette = paletteOf(options.palette, s.palette, light)
    s.cornerRadius = g.radius / g.k
    // La línea fina y los puntos crecen con la raíz cuadrada de la escala: una tarjeta del doble de tamaño pide una línea más firme, no una del doble de grosor.
    const thin = Math.sqrt(g.k)
    s.hairlineWidth /= thin
    s.particleSize /= thin
    style = light ? lightStyle(s) : s
    total = duration(s)
    particles = makeParticles(s)
    if (dots.data.length < particles.length * 3) dots = { data: new Float32Array(particles.length * 3), count: 0 }

    const given = options.source
    let css: Rect
    if (given instanceof Element) {
      const r = given.getBoundingClientRect()
      css = { x: r.left - box.left - g.bl, y: r.top - box.top - g.bt, w: r.width, h: r.height }
    } else if (given) css = given
    else if (s.type === 'center') css = { x: g.w / 2 - 29 * g.k, y: g.h / 2 - 29 * g.k, w: 58 * g.k, h: 58 * g.k }
    else if (s.type === 'horizontal') {
      const long = Math.min(g.h * 0.5, 240 * g.k)
      css = { x: -20 * g.k, y: (g.h - long) / 2, w: 40 * g.k, h: long }
    } else {
      const long = Math.min(g.w - 48 * g.k, 345 * g.k)
      css = { x: (g.w - long) / 2, y: g.h - 82 * g.k, w: long, h: 58 * g.k }
    }
    src = { x: css.x / g.k, y: css.y / g.k, w: css.w / g.k, h: css.h / g.k }

    const cleared = (p: number) => waveFront(p, src, g.vw, g.vh, s, null, probe).hasCleared
    clearAt = 1
    if (cleared(1)) {
      let lo = s.anticipation / total
      let hi = 1
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2
        if (cleared(mid)) hi = mid
        else lo = mid
      }
      clearAt = hi
    }
    return g
  }

  /** Una imagen de una vista tal como queda en la caja de relleno de la raíz, con las esquinas cuadradas: donde la lente se asoma más allá del borde, encuentra la tarjeta. */
  const picture = (which: ScreenSlot, g: Geometry) => {
    const r = renderer
    if (!r) return
    let into = pictures[which]
    if (!into) {
      // El texto dibujado en un canvas toma su suavizado del lugar del canvas en el documento: uno que no
      // está en él dibuja cada letra más gruesa que la página, y las palabras de las que la ola es dueña se
      // engrosarían a su paso. Por eso la imagen se toma en un canvas que está, sin verse, dentro de la raíz.
      into = pictures[which] = document.createElement('canvas')
      into.setAttribute('data-wave-skip', '')
      into.setAttribute('aria-hidden', 'true')
      Object.assign(into.style, { position: 'absolute', left: '0', top: '0', width: '0', height: '0', visibility: 'hidden', pointerEvents: 'none' })
      root.appendChild(into)
    }
    if (into.width !== g.W || into.height !== g.H) {
      into.width = g.W
      into.height = g.H
    }
    const ctx = into.getContext('2d')
    if (!ctx) return
    const box = root.getBoundingClientRect()
    ctx.setTransform(g.bs, 0, 0, g.bs, 0, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = backdropOf(root)
    ctx.fillRect(0, 0, g.w, g.h)
    ctx.fillStyle = getComputedStyle(root).backgroundColor
    ctx.fillRect(0, 0, g.w, g.h)
    // La vista se pinta como si fuera la que se muestra; entretanto no se dibuja nada en pantalla.
    const layer = which === 'content' ? content : revealed
    const was = layer.style.visibility
    layer.style.visibility = 'visible'
    try {
      drawDom(ctx, layer, { origin: { left: box.left + g.bl, top: box.top + g.bt }, skip: (el) => el.hasAttribute('data-wave-skip') })
    } finally {
      layer.style.visibility = was
    }
    r.setScreen(into, g.vw, g.vh, style.blur, which)
  }

  const draw = (p: number) => {
    const r = renderer
    const g = geom
    if (!r || !g || r.lost) return
    if (p <= 0 || p >= 1) {
      r.clear()
      show(p >= 1)
      return
    }
    waveFront(p, src, g.vw, g.vh, style, null, front)
    // La primera vista hasta que el frente salió del área, la segunda desde entonces, y el canvas la suelta en un momento.
    const letGo = HANDOVER / total
    const second = p >= clearAt
    show(second)
    const floor = second ? 1 - smooth(clearAt, clearAt + letGo, p) : 0
    r.setSize(g.vw, g.vh)
    r.setBlur(style.blur)
    let count = 0
    if (front.time > 0) {
      for (const particle of particles) {
        particleAt(particle, front, src, style, spot)
        if (spot.a <= 0.002) continue
        dots.data[count * 3] = spot.x
        dots.data[count * 3 + 1] = spot.y
        dots.data[count * 3 + 2] = Math.floor(particle.size * 10) + Math.min(spot.a, 0.999)
        count++
      }
    }
    dots.count = count
    r.render(front, style, rimLumps(p * total, g.vw, g.vh, style.cornerRadius, style.rimPulse), dots, { floor, gain: 1, round: true, same: false, light })
  }

  const halt = () => {
    cancelAnimationFrame(raf)
    raf = 0
    fade?.cancel()
    fade = null
  }

  const finish = (second: boolean, done?: () => void) => {
    halt()
    if (renderer && !renderer.lost) renderer.clear()
    if (canvas) canvas.style.display = 'none'
    show(second)
    done?.()
  }

  const ready = (options: WaveOptions) => {
    const r = ensure()
    if (!r) return null
    const g = set(options)
    canvas!.style.display = 'block'
    picture('content', g)
    picture('revealed', g)
    return g
  }

  return {
    play(options = {}) {
      if (destroyed) return
      halt()
      show(false)
      // Movimiento reducido, o sin WebGL2: la segunda vista aparece desvaneciéndose, y nada se mueve.
      if (still?.matches || !ready(options)) {
        show(true)
        fade = revealed.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease' })
        fade.onfinish = () => finish(true, options.onFinish)
        return
      }
      const speed = options.speed && options.speed > 0 ? options.speed : 1
      let began = -1
      const tick = (now: number) => {
        if (began < 0) began = now
        const p = Math.min(((now - began) * speed) / (total * 1000), 1)
        if (p >= 1) return finish(true, options.onFinish)
        draw(p)
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    scrub(progress, options = {}) {
      if (destroyed) return
      halt()
      show(false)
      if (!ready(options)) return
      draw(clamp(progress, 0, 1))
    },
    reset() {
      finish(false)
    },
    duration(options = {}) {
      const s = defaultStyle(options.type ?? 'center')
      Object.assign(s, options.tune)
      return duration(s)
    },
    destroy() {
      destroyed = true
      halt()
      if (renderer?.ok) {
        renderer.dispose()
        // El canvas es sólo nuestro: su contexto se devuelve ya; los navegadores permiten sólo unos cuantos.
        canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
      }
      canvas?.remove()
      pictures.content?.remove()
      pictures.revealed?.remove()
      pictures.content = pictures.revealed = null
      canvas = null
      renderer = null
      content.style.visibility = revealed.style.visibility = ''
      content.inert = revealed.inert = false
    },
  }
}

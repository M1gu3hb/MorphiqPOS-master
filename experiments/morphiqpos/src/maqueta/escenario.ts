import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { FORMAS_DE_VER, type FormaDeVer, type Vista } from './cuenta-lugares'
import type { Muelle } from './muelle'
import { PIDE_3D, pideTarjeta } from './tarjeta'
import type { Taller } from './taller'

// EL ESCENARIO: lo que toda mesa viva necesita. La cámara, la luz del cuarto, medir el lienzo y dibujar sólo cuando algo se
// mueve. Cómo se ve lo dice la hoja de estilos, en el lienzo, igual que en Ventas:
//   --ver     larga, pie o cerca (maqueta/cuenta-lugares.ts)
//   --sangra  lo que tapa el texto por la izquierda, y --corre y --baja, cuánto se mueve lo dibujado; en px

export type Viva<Que> = {
  vestir: (que: Que, noche: boolean) => Promise<void>
  quieto: (si: boolean) => void
  desmontar: () => void
}
type ConTaller = Readonly<{ taller: Taller }>
type Pieza<Hay extends ConTaller, Que> = Readonly<{
  armar: (noche: boolean, forma: FormaDeVer) => Hay
  /** Ya armada, le pone `que`. `primera`: acaba de llegar a la pantalla. `nueva`: se armó otra vez (de noche, o volteada). */
  poner: (hay: Hay, que: Que, es: { primera: boolean; nueva: boolean }) => void
  /** Avanza lo suyo. Dice si algo sigue moviéndose. */
  paso: (hay: Hay, dt: number) => boolean
  coloca: (hay: Hay) => void
  muelles: readonly Muelle[]
  /** Antes de tirar lo armado. */
  suelta?: () => void
}>
/** Lo que ve la pieza de su escenario. */
export type Tablas = { calma: boolean; pide: () => void }

export async function montarEscenario<Hay extends ConTaller, Que>(lienzo: HTMLCanvasElement, letras: readonly string[], alPerder: () => void, pieza: (t: Tablas) => Pieza<Hay, Que>): Promise<Viva<Que>> {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video')
  await Promise.all(letras.map((l) => document.fonts.load(l)))
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(17, 1, 1, 120)

  let hay: Hay | null = null
  let puesta: { que: Que; noche: boolean } | null = null
  let armada = ''
  let vez = 0
  let cuadro = 0
  let antes = 0
  const tablas: Tablas = {
    calma: false,
    pide: () => {
      cuadro ||= requestAnimationFrame(avanza)
    },
  }
  const suya = pieza(tablas)

  const estilo = (cual: string) => getComputedStyle(lienzo).getPropertyValue(cual).trim()
  const px = (cual: string) => parseFloat(estilo(cual)) || 0
  const formaDeVer = (): FormaDeVer => {
    const f = estilo('--ver')
    return f in FORMAS_DE_VER ? (f as FormaDeVer) : 'larga'
  }
  const pinta = () => {
    if (!hay) return
    suya.coloca(hay)
    dibujo.render(hay.taller.escena, ojo)
  }
  function avanza(ahora: number) {
    cuadro = 0
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016)
    antes = ahora
    for (const m of suya.muelles) {
      if (tablas.calma) m.salta(m.meta)
      else m.paso(dt)
    }
    const sigue = hay ? suya.paso(hay, dt) : false
    pinta()
    if (sigue || suya.muelles.some((m) => !m.quieto)) tablas.pide()
    else antes = 0
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    const sangra = px('--sangra')
    const { vista }: { vista: Vista } = FORMAS_DE_VER[formaDeVer()]
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    const suyo = Math.min(w, lienzo.parentElement?.clientWidth ?? w) - sangra
    ojo.aspect = suyo / h
    const centro = new T.Vector3(...vista.centro)
    ojo.position.set(...vista.desde).multiplyScalar(Math.max(1, vista.cabe / ojo.aspect)).add(centro)
    ojo.lookAt(centro)
    ojo.setViewOffset(suyo, h, -sangra - px('--corre'), -px('--baja'), w, h)
    ojo.updateProjectionMatrix()
    pinta()
  }

  async function vestir(que: Que, noche: boolean) {
    const mia = ++vez
    puesta = { que, noche }
    const forma = formaDeVer()
    if (hay && `${noche} ${forma}` === armada) {
      suya.poner(hay, que, { primera: false, nueva: false })
      return tablas.pide()
    }
    const nueva = suya.armar(noche, forma)
    nueva.taller.escena.environment = estudio.texture
    nueva.taller.escena.environmentIntensity = noche ? 0.22 : 0.78
    await dibujo.compileAsync(nueva.taller.escena, ojo)
    // Entretanto cambió otra vez: ésta ya no.
    if (mia !== vez) return nueva.taller.desmontar()
    const primera = hay === null
    suya.suelta?.()
    hay?.taller.desmontar()
    hay = nueva
    armada = `${noche} ${forma}`
    suya.poner(nueva, que, { primera, nueva: true })
    mide()
    tablas.pide()
  }

  const orilla = new ResizeObserver(() => {
    mide()
    // Se volteó la tableta: la mesa es otra.
    if (puesta && armada && `${puesta.noche} ${formaDeVer()}` !== armada) vestir(puesta.que, puesta.noche).catch(alPerder)
  })
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

  return {
    vestir,
    quieto(si) {
      tablas.calma = si
      tablas.pide()
    },
    desmontar() {
      vez++
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      suya.suelta?.()
      hay?.taller.desmontar()
      hay = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}
/** Pinta otra vez una tela. */
export function escribeEn(tela: T.CanvasTexture, pinta: (c: CanvasRenderingContext2D) => void) {
  const c = (tela.image as HTMLCanvasElement).getContext('2d')
  if (c) pinta(c)
  tela.needsUpdate = true
}

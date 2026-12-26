import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { apartaTarjeta, olvidaTarjeta, PIDE_3D } from './tarjeta'

// EL TABLERO: una sola tarjeta de video para todo el 3D de la app. Antes cada pantalla pedía la suya al entrar y la tiraba al
// salir, y al pasar de una a otra había que volver a preparar la luz y los programas: por eso el 3D llegaba tarde y de golpe.
// Aquí se dibuja en un lienzo que no se ve y se copia al de la pantalla, en el mismo turno. Lo ya preparado sirve para todos.

type Comun = { dibujo: T.WebGLRenderer; lienzo: HTMLCanvasElement; luz: T.WebGLRenderTarget | null; ancho: number; alto: number }

/** Sin nadie que dibuje, la tarjeta se devuelve después de este rato. */
const DESCANSO_MS = 60_000

let comun: Comun | null = null
const tableros = new Set<Tablero>()
let descanso = 0

function prende(): Comun {
  if (comun) return comun
  const tarjeta = apartaTarjeta()
  if (!tarjeta) throw new Error('Sin tarjeta de video')
  const { lienzo, context } = tarjeta
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  // Preguntarle a la tarjeta por cada programa detiene la pantalla hasta que contesta.
  dibujo.debug.checkShaderErrors = false
  dibujo.setPixelRatio(1)
  dibujo.setScissorTest(true)
  lienzo.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    // La siguiente que lo necesite pide otra.
    comun = null
    olvidaTarjeta()
    for (const t of [...tableros]) t.alPerder()
  })
  comun = { dibujo, lienzo, luz: null, ancho: 0, alto: 0 }
  return comun
}

/** La luz del cuarto: tarda, y se hace una vez. */
function prendeLuz(c: Comun) {
  if (c.luz) return c.luz
  const pmrem = new T.PMREMGenerator(c.dibujo)
  c.luz = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  return c.luz
}

function apaga() {
  if (!comun || tableros.size) return
  const { dibujo, luz } = comun
  comun = null
  olvidaTarjeta()
  luz?.dispose()
  dibujo.dispose()
  dibujo.forceContextLoss()
}

/** Deja lista la tarjeta antes de que haga falta. `false`: este equipo no tiene. */
export function calienta() {
  try {
    prendeLuz(prende())
  } catch {
    return false
  }
  clearTimeout(descanso)
  if (!tableros.size) descanso = window.setTimeout(apaga, DESCANSO_MS)
  return true
}

/** Lo de cada pieza: su lienzo (el que se ve), su tamaño y si toca rehacer sus sombras. */
export class Tablero {
  /** Con `true`, el siguiente dibujo rehace las sombras. */
  sombras = true
  private readonly c: CanvasRenderingContext2D
  private readonly orilla: ResizeObserver
  private readonly mio: Comun

  /** Lanza un error si el equipo no tiene con qué dibujar: ahí va la versión ligera. */
  constructor(
    readonly lienzo: HTMLCanvasElement,
    readonly alPerder: () => void,
    alMedir: () => void,
  ) {
    this.mio = prende()
    this.c = lienzo.getContext('2d')!
    clearTimeout(descanso)
    tableros.add(this)
    this.orilla = new ResizeObserver(alMedir)
    this.orilla.observe(lienzo)
  }

  /** La luz del cuarto, la misma para todas. */
  get luz() {
    return prendeLuz(this.mio).texture
  }

  /** Si ya está prendida: entonces armar algo es rápido. */
  get conLuz() {
    return this.mio.luz !== null
  }

  /** Pone el lienzo a la medida en que se ve. `null`: todavía no se ve. */
  mide(): { w: number; h: number } | null {
    const { clientWidth: w, clientHeight: h } = this.lienzo
    if (!w || !h) return null
    const k = Math.min(devicePixelRatio, 2)
    const [ancho, alto] = [Math.floor(w * k), Math.floor(h * k)]
    if (this.lienzo.width !== ancho) this.lienzo.width = ancho
    if (this.lienzo.height !== alto) this.lienzo.height = alto
    const m = this.mio
    if (ancho > m.ancho || alto > m.alto) {
      m.ancho = Math.max(ancho, m.ancho)
      m.alto = Math.max(alto, m.alto)
      m.dibujo.setSize(m.ancho, m.alto, false)
    }
    return { w, h }
  }

  /** Prepara los programas de una escena sin congelar la pantalla. Si ya estaban, contesta en el mismo turno. */
  async prepara(escena: T.Scene, camara: T.Camera) {
    const { dibujo } = this.mio
    await dibujo.compileAsync(escena, camara)
    guarda(dibujo, escena)
  }

  dibuja(escena: T.Scene, camara: T.Camera) {
    if (this.mio !== comun) return
    const { dibujo, lienzo, alto } = this.mio
    const { width: w, height: h } = this.lienzo
    dibujo.setViewport(0, 0, w, h)
    dibujo.setScissor(0, 0, w, h)
    dibujo.shadowMap.needsUpdate = this.sombras
    this.sombras = false
    dibujo.render(escena, camara)
    // En el mismo turno: después, lo dibujado ya no está.
    this.c.globalCompositeOperation = 'copy'
    this.c.drawImage(lienzo, 0, alto - h, w, h, 0, 0, w, h)
  }

  suelta() {
    this.orilla.disconnect()
    tableros.delete(this)
    if (!tableros.size && this.mio === comun) {
      clearTimeout(descanso)
      descanso = window.setTimeout(apaga, DESCANSO_MS)
    }
  }
}

type Programa = { usedTimes: number }
const guardados = new WeakSet<Programa>()

/** Los programas de una pantalla no se tiran con ella: la siguiente usa casi los mismos y así no espera. */
function guarda(dibujo: T.WebGLRenderer, escena: T.Scene) {
  escena.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    for (const m of [o.material].flat() as T.Material[]) {
      const { currentProgram: p } = dibujo.properties.get(m) as { currentProgram?: Programa }
      if (!p || guardados.has(p)) continue
      guardados.add(p)
      p.usedTimes++
    }
  })
}

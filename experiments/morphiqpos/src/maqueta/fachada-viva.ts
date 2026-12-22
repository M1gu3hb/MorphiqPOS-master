import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { armarFachada, repinta, type VestidoFachada } from './fachada'
import type { Taller } from './taller'
import { PIDE_3D, pideTarjeta } from './tarjeta'
import { esquinasDe, type Esquinas } from './viva'

// LA FACHADA VIVA. Se carga aparte y sólo dibuja cuando cambia lo que dice: quieta no gasta nada. Con cada letra se
// repintan tres telas; sólo al cambiar de color o de luz se vuelve a armar.

export type Fachada = {
  vestir: (v: VestidoFachada) => Promise<void>
  /** Dónde quedan las letras en la imagen (scripts/imagenes-maqueta.mjs). */
  esquinas: () => Record<string, Esquinas>
  desmontar: () => void
}
/** `frente`: sin perspectiva, como va en la versión ligera. */
type Opciones = { lienzo: HTMLCanvasElement; alPerder: () => void; frente?: boolean }

const CENTRO = new T.Vector3(-0.05, 2.3, 0.35)
const DESDE = new T.Vector3(-8.4, 7.2, 34).multiplyScalar(0.845)
/** La forma del lienzo en la que la fachada cabe completa; más angosto, la cámara se hace para atrás. */
const FORMA = 1.5
const MEDIO_FRENTE = 5.72

const mismoArmado = (a: VestidoFachada | null, b: VestidoFachada) => !!a && a.noche === b.noche && !!a.prendida === !!b.prendida && a.tono === b.tono && !!a.enBlanco === !!b.enBlanco

/** Lanza un error si el equipo no tiene con qué dibujarla: ahí va la ligera. */
export function montarFachada({ lienzo, alPerder, frente = false }: Opciones): Fachada {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para la fachada')
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  // Preguntarle a la tarjeta por cada programa detiene la pantalla hasta que contesta.
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const camara = frente ? new T.OrthographicCamera(-1, 1, 1, -1, 1, 120) : new T.PerspectiveCamera(17, 1, 1, 120)
  let taller: Taller | null = null
  let puesto: VestidoFachada | null = null
  /** Lo que se está armando: si mientras sólo cambian las letras, se le ponen al terminar. */
  let armando: { v: VestidoFachada; listo: Promise<void> } | null = null
  let vez = 0
  let cuadro = 0

  const acomoda = (w: number, h: number) => {
    if (camara instanceof T.OrthographicCamera) {
      Object.assign(camara, { left: -MEDIO_FRENTE, right: MEDIO_FRENTE, top: (MEDIO_FRENTE * h) / w, bottom: (-MEDIO_FRENTE * h) / w })
      camara.position.set(0, 5.58, 34)
      camara.lookAt(0, 2.18, 0)
    } else {
      camara.aspect = w / h
      camara.position.copy(DESDE).multiplyScalar(Math.max(1, FORMA / camara.aspect)).add(CENTRO)
      camara.lookAt(CENTRO)
    }
    camara.updateProjectionMatrix()
    camara.updateMatrixWorld()
  }
  const pinta = () => {
    cancelAnimationFrame(cuadro)
    cuadro = 0
    if (taller) dibujo.render(taller.escena, camara)
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(pinta)
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    acomoda(w, h)
    // Cambiar de tamaño borra el lienzo: se repinta en el mismo turno para que no parpadee.
    pinta()
  }
  const orilla = new ResizeObserver(mide)
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

  const arma = async (v: VestidoFachada) => {
    const mia = ++vez
    const nuevo = armarFachada(v)
    nuevo.escena.environment = estudio.texture
    nuevo.escena.environmentIntensity = v.noche ? 0.16 : v.prendida ? 0.3 : 0.75
    // Los programas de la tarjeta se preparan aparte, sin congelar la pantalla.
    await dibujo.compileAsync(nuevo.escena, camara)
    // Mientras, pudo cambiar otra vez o cerrarse la pantalla.
    if (mia !== vez) return nuevo.desmontar()
    taller?.desmontar()
    taller = nuevo
    puesto = armando?.v ?? v
    armando = null
    if (puesto !== v) repinta(nuevo, puesto)
    dibujo.shadowMap.needsUpdate = true
    mide()
  }

  return {
    async vestir(v) {
      if (armando && mismoArmado(armando.v, v)) {
        armando.v = v
        return armando.listo
      }
      if (taller && mismoArmado(puesto, v)) {
        // Se volvió a como estaba antes de terminar de armar lo otro.
        vez++
        armando = null
        puesto = v
        repinta(taller, v)
        return pide()
      }
      const listo = arma(v)
      armando = { v, listo }
      return listo
    },
    esquinas: () => esquinasDe(taller, camara),
    desmontar() {
      vez++
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      taller?.desmontar()
      taller = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}

import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import type { Taller } from '~/maqueta/taller'

import { armarFachada, type VestidoFachada } from './fachada'

// Pinta la fachada en un lienzo cada vez que cambia lo que dice. Quieta no gasta nada.

/** Dónde queda el letrero en el lienzo, de 0 a 1: [izquierda, arriba, derecha, abajo]. */
export type Sitio = readonly [number, number, number, number]
export type Fachada = { vestir: (v: VestidoFachada) => void; letrero: () => Sitio; desmontar: () => void }

const CENTRO = new T.Vector3(-0.05, 2.3, 0.35)
const DESDE = new T.Vector3(-8.4, 7.2, 34)

export function montarFachada(lienzo: HTMLCanvasElement, frente = false): Fachada {
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const calle = new T.PerspectiveCamera(17, 1, 1, 120)
  const deFrente = new T.OrthographicCamera(-1, 1, 1, -1, 1, 120)
  let taller: Taller | null = null

  const pinta = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!taller || !w || !h) return
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    if (frente) {
      const medio = 5.72
      Object.assign(deFrente, { left: -medio, right: medio, top: (medio * h) / w, bottom: (-medio * h) / w })
      deFrente.position.set(0, 5.58, 34)
      deFrente.lookAt(0, 2.18, 0)
      deFrente.updateProjectionMatrix()
      deFrente.updateMatrixWorld()
    } else {
      calle.aspect = w / h
      // Cabe completa aunque el lienzo sea más angosto.
      const k = Math.max(1, 1.5 / calle.aspect)
      calle.position.copy(DESDE).multiplyScalar(0.845 * k).add(CENTRO)
      calle.lookAt(CENTRO)
      calle.updateProjectionMatrix()
      calle.updateMatrixWorld()
    }
    dibujo.render(taller.escena, frente ? deFrente : calle)
  }
  const orilla = new ResizeObserver(pinta)
  orilla.observe(lienzo)
  return {
    vestir(v) {
      const nuevo = armarFachada(v)
      nuevo.escena.environment = estudio.texture
      nuevo.escena.environmentIntensity = v.noche ? 0.16 : v.prendida ? 0.3 : 0.75
      taller?.desmontar()
      taller = nuevo
      pinta()
    },
    letrero() {
      const g = taller?.grupos.get('negocio')
      if (!g) return [0, 0, 1, 1]
      const c = frente ? deFrente : calle
      const xs: number[] = []
      const ys: number[] = []
      for (const x of [-2.7, 2.7]) for (const y of [0.26, 1.46]) {
        const p = new T.Vector3(x, y, 0.14).applyMatrix4(g.matrixWorld).project(c)
        xs.push((p.x + 1) / 2)
        ys.push((1 - p.y) / 2)
      }
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    },
    desmontar() {
      orilla.disconnect()
      taller?.desmontar()
      estudio.dispose()
      dibujo.dispose()
      dibujo.forceContextLoss()
    },
  }
}

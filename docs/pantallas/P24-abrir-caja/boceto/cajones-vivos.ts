import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import type { Taller } from '~/maqueta/taller'

import { armarMostrador, type Mostrador } from './cajones'

// Pinta el mostrador en un lienzo cuando algo cambia. Quieto no gasta nada.

export type Vista = { centro: readonly [number, number, number]; desde: readonly [number, number, number]; cabe: number }
export type Recuadro = { id: string; rotulo: number[]; ficha?: number[]; fecha?: number[] }
export type Vivos = { vestir: (v: Mostrador) => void; desmontar: () => void; recuadros: () => Recuadro[] }

export function montarMostrador(lienzo: HTMLCanvasElement, vista: Vista): Vivos {
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(17, 1, 1, 120)
  const centro = new T.Vector3(...vista.centro)
  let taller: Taller | null = null
  const pinta = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!taller || !w || !h) return
    // El lienzo puede salirse por la izquierda (`--sangra`) sin que la escena se agrande.
    const de = (cual: string) => parseFloat(getComputedStyle(lienzo).getPropertyValue(cual)) || 0
    const sangra = de('--sangra')
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    ojo.aspect = (w - sangra) / h
    ojo.position.set(...vista.desde).multiplyScalar(Math.max(1, vista.cabe / ojo.aspect)).add(centro)
    ojo.lookAt(centro)
    ojo.setViewOffset(w - sangra, h, -sangra - de('--corre'), -de('--baja'), w, h)
    ojo.updateProjectionMatrix()
    dibujo.render(taller.escena, ojo)
  }
  const orilla = new ResizeObserver(pinta)
  orilla.observe(lienzo)
  return {
    vestir(v) {
      const nuevo = armarMostrador(v)
      nuevo.escena.environment = estudio.texture
      nuevo.escena.environmentIntensity = v.noche ? 0.2 : 0.75
      taller?.desmontar()
      taller = nuevo
      pinta()
    },
    /** Dónde cae cada rótulo y cada ficha en la imagen: con esto la ligera pone sus letras. */
    recuadros() {
      const { clientWidth: w, clientHeight: h } = lienzo
      const caja = (o: T.Object3D, esquinas?: T.Vector3[]) => {
        const m = (o as T.Mesh).geometry
        m.computeBoundingBox()
        const b = m.boundingBox!
        const p = (esquinas ?? [new T.Vector3(b.min.x, b.min.y, b.max.z), new T.Vector3(b.max.x, b.max.y, b.max.z)]).map((v) => o.localToWorld(v.clone()).project(ojo))
        const xs = p.map((v) => ((v.x + 1) / 2) * w)
        const ys = p.map((v) => ((1 - v.y) / 2) * h)
        return [Math.min(...xs), Math.min(...ys), Math.abs(xs[1]! - xs[0]!), Math.abs(ys[1]! - ys[0]!)].map((n) => Math.round(n * 1.5))
      }
      const lista: Recuadro[] = []
      taller?.escena.traverse((o) => {
        if (!o.name.startsWith('rotulo:')) return
        const ficha = o.parent?.getObjectByName('ficha')
        const rollo = o.parent?.getObjectByName('rollo')
        lista.push({ id: o.name.slice(7), rotulo: caja(o), ...(ficha && { ficha: caja(ficha) }), ...(rollo && { fecha: caja(rollo, rollo.userData.fecha) }) })
      })
      return lista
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

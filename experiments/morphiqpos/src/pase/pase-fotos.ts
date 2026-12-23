import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { LAS_CATEGORIAS } from '~/data/estaciones'
import { cae, LEJOS, LIENZO, MIRA, type Sitio } from './frente'
import { armarPase } from './pase'

// Fotografía el pase de frente, por piezas, para la versión ligera. Sólo se usa al preparar las imágenes.

export type Foto = Sitio & { nombre: string; src: string }

export function capturar(noche: boolean): Foto[] {
  const { ancho: ANCHO, alto: ALTO } = LIENZO
  const dibujo = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  dibujo.setSize(ANCHO, ALTO, false)
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  const pase = armarPase(noche)
  const { escena } = pase.taller
  escena.environment = new T.PMREMGenerator(dibujo).fromScene(new RoomEnvironment(), 0.06).texture
  escena.environmentIntensity = noche ? 0.24 : 0.8
  const ojo = new T.PerspectiveCamera(MIRA.fov, ANCHO / ALTO, 1, 160)
  const centro = new T.Vector3(0, MIRA.y, 0)
  ojo.position.set(0, MIRA.sube, 1).normalize().multiplyScalar(LEJOS).add(centro)
  ojo.lookAt(centro)
  ojo.updateMatrixWorld()
  const mallas: T.Mesh[] = []
  escena.traverse((o) => void (o instanceof T.Mesh && mallas.push(o)))
  const dentroDe = (o: T.Object3D, quien: T.Object3D) => {
    for (let x: T.Object3D | null = o; x; x = x.parent) if (x === quien) return true
    return false
  }
  const lienzo = Object.assign(document.createElement('canvas'), { width: ANCHO, height: ALTO })
  const c = lienzo.getContext('2d', { willReadFrequently: true })!
  const fotos: Foto[] = []
  const toma = (nombre: string, z: number, y: number, va: (o: T.Mesh) => boolean) => {
    for (const m of mallas) m.layers.set(va(m) ? 0 : 1)
    dibujo.render(escena, ojo)
    c.clearRect(0, 0, ANCHO, ALTO)
    c.drawImage(dibujo.domElement, 0, 0)
    const { data } = c.getImageData(0, 0, ANCHO, ALTO)
    let [x0, y0, x1, y1]: [number, number, number, number] = [ANCHO, ALTO, -1, -1]
    for (let j = 0; j < ALTO; j++) {
      for (let i = 0; i < ANCHO; i++) {
        if ((data[(j * ANCHO + i) * 4 + 3] ?? 0) < 3) continue
        x0 = Math.min(x0, i)
        x1 = Math.max(x1, i)
        y0 = Math.min(y0, j)
        y1 = Math.max(y1, j)
      }
    }
    if (x1 < 0) return
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
    const recorte = Object.assign(document.createElement('canvas'), { width: w, height: h })
    recorte.getContext('2d')!.drawImage(lienzo, -x0, -y0)
    const p = cae(0, y, z)
    fotos.push({ nombre, src: recorte.toDataURL('image/webp', 0.88), en: [x0, y0, w, h], pisa: [p.x - x0, p.y - y0], k: p.k })
  }
  const { platillos, humos, bocina } = pase
  for (const { g, sombra } of platillos.values()) {
    g.position.set(0, 0.07, 0.7)
    sombra.position.set(0, 0.078, 0.76)
  }
  const humo = [...humos.values()]
  humo.forEach((h) => h.position.set(0, 1.02, 0.82))
  // La bocina se fotografía más abajo, donde sí la ve la cámara.
  bocina.g.position.y = 1
  escena.updateMatrixWorld(true)
  const sueltas = [...[...platillos.values()].flatMap(({ g, sombra }) => [g as T.Object3D, sombra]), ...humo, bocina.g]
  toma('pase', 0, 0, (m) => !sueltas.some((s) => dentroDe(m, s)))
  for (const k of LAS_CATEGORIAS) {
    const { g, sombra } = platillos.get(k)!
    toma(k, 0.7, 0.07, (m) => m === sombra || dentroDe(m, g))
  }
  toma('humo', 0.82, 0.07, (m) => m === humo[0])
  toma('bocina', -0.55, 1, (m) => dentroDe(m, bocina.g) && !bocina.ondas.includes(m))
  toma('ondas', -0.55, 1, (m) => bocina.ondas.includes(m))
  pase.taller.desmontar()
  dibujo.dispose()
  return fotos
}

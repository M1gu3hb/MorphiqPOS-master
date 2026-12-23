import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { armarMesa } from './cuenta'
import { DE_FRENTE, lugarDeMoneda, MAX_MONEDAS, MONTONES, type Corte, type Lugar } from './cuenta-lugares'

// LAS PIEZAS DE LA MESA DE FRENTE (P03). Sólo lo usa scripts/imagenes-ventas.mjs: fotografía por separado la mesa con su
// tablita, la pinza y cada cosa que cae al pie, y anota dónde va el papel. La versión ligera las junta (ui/mesa-de-frente.tsx).

/** Se dibuja al doble y se reduce: las orillas quedan limpias. */
const DOBLE = 2
type Recuadro = readonly [number, number, number, number]
export type Foto = { nombre: string; lienzo: HTMLCanvasElement; caja: Recuadro }

/** Lo que de veras tiene dibujo, para no guardar aire. */
function orillas(c: CanvasRenderingContext2D, ancho: number, alto: number): Recuadro {
  const { data } = c.getImageData(0, 0, ancho, alto)
  let [x0, y0, x1, y1] = [ancho, alto, -1, -1]
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if ((data[(y * ancho + x) * 4 + 3] ?? 0) < 3) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  return x1 < 0 ? [0, 0, 0, 0] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]
}
const dentroDe = (o: T.Object3D, quien: T.Object3D): boolean => o === quien || (o.parent !== null && dentroDe(o.parent, quien))

export function fotografia(noche: boolean, corte: Corte) {
  const { lienzo: [ancho, alto], mesa, vista } = DE_FRENTE[corte]
  const dibujo = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  dibujo.setSize(ancho * DOBLE, alto * DOBLE, false)
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  const pmrem = new T.PMREMGenerator(dibujo)
  const { taller, piezas, gafete } = armarMesa(noche, mesa)
  const { escena } = taller
  escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.06).texture
  escena.environmentIntensity = noche ? 0.22 : 0.78
  const centro = new T.Vector3(...vista.centro)
  const ojo = new T.PerspectiveCamera(17, ancho / alto, 1, 120)
  ojo.position.set(...vista.desde).multiplyScalar(Math.max(1, vista.cabe / ojo.aspect)).add(centro)
  ojo.lookAt(centro)
  ojo.updateMatrixWorld()
  escena.updateMatrixWorld(true)

  const mallas: T.Mesh[] = []
  escena.traverse((o) => void (o instanceof T.Mesh && mallas.push(o)))
  const hoja = mallas.find((m) => m.name === 'papel') as T.Mesh<T.PlaneGeometry>
  const pinza = escena.getObjectByName('pinza')!
  const sueltas = [...piezas.values()].flatMap(({ g, sombra }) => [g, sombra])
  const toma = (nombre: string, va: (o: T.Mesh) => boolean): Foto => {
    for (const m of mallas) m.visible = va(m)
    dibujo.render(escena, ojo)
    const lienzo = Object.assign(document.createElement('canvas'), { width: ancho, height: alto })
    const c = lienzo.getContext('2d', { willReadFrequently: true })!
    c.imageSmoothingQuality = 'high'
    c.drawImage(dibujo.domElement, 0, 0, ancho, alto)
    return { nombre, lienzo, caja: orillas(c, ancho, alto) }
  }
  const fotos = [toma('mesa', (m) => m !== hoja && !dentroDe(m, pinza) && !sueltas.some((s) => dentroDe(m, s))), toma('pinza', (m) => dentroDe(m, pinza))]
  for (const [id, { g, sombra }] of piezas) {
    const suya = (m: T.Mesh) => dentroDe(m, g) || m === sombra
    if (id === 'gafete') {
      for (const de of ['Mesero', 'Caja'] as const) {
        gafete(de)
        fotos.push(toma(`gafete-${de}`, suya))
      }
    } else if (!id.startsWith('moneda')) fotos.push(toma(id, suya))
    // De cada moneda, una.
    else if (id.endsWith('-0')) fotos.push(toma(id.slice(0, -2), suya))
  }

  const cae = (v: T.Vector3) => {
    const p = v.project(ojo)
    return [((p.x + 1) / 2) * ancho, ((1 - p.y) / 2) * alto] as const
  }
  const lejos = (l: Lugar) => ojo.position.distanceTo(new T.Vector3(l.x, l.y, l.z))
  const { width, height } = hoja.geometry.parameters
  const esquina = (x: number, y: number) => cae(hoja.localToWorld(new T.Vector3((x * width) / 2, (y * height) / 2, 0.06)))
  const [a, b, d] = [esquina(-1, 1), esquina(1, 1), esquina(-1, -1)]
  const primera = lugarDeMoneda(0, 1)
  const pie = cae(new T.Vector3(primera.x, 0, primera.z))
  const monedas = MONTONES.map((cuantas) =>
    Array.from({ length: MAX_MONEDAS }, (_, i) => {
      const l = lugarDeMoneda(i, cuantas)
      const [x, y] = cae(new T.Vector3(l.x, 0, l.z))
      return [x - pie[0], y - pie[1], lejos(primera) / lejos(l)]
    }).slice(0, cuantas),
  )
  taller.desmontar()
  dibujo.dispose()
  dibujo.forceContextLoss()
  return { fotos, papel: [a[0], a[1], b[0] - a[0], d[1] - a[1]], pie, monedas }
}

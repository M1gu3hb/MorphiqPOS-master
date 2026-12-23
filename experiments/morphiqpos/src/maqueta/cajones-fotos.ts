import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { armarMostrador, coloca, type Mostrador } from './cajones'
import { DE_FRENTE, poses } from './cajones-lugares'
import type { Cajon, Escena } from './cajones-pintado'
import { GRIS } from './tinte'

// LAS PIEZAS DEL MOSTRADOR DE FRENTE. Sólo lo usa scripts/imagenes-cajas.mjs: fotografía cada cosa por separado (la caja en
// gris para teñirla de su color, sus detalles, la llave, el dinero, las sombras) para que la versión ligera arme con ellas
// cualquier mostrador sin cargar el 3D.

export const LIENZO = [1080, 1032] as const
/** Se dibuja al doble y se reduce: las orillas quedan limpias. */
const DOBLE = 2
/** Las cantidades con que se fotografía el dinero; en la pantalla va la más cercana. */
export const FONDOS = [250, 500, 1000, 1500, 2000, 3000, 5000, 8000, 12000] as const

type Recuadro = readonly [number, number, number, number]
export type Foto = { nombre: string; lienzo: HTMLCanvasElement; caja: Recuadro }
export type Letras = Readonly<Record<string, Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>>>>
type Papel = 'ver' | 'hueco' | 'fantasma' | 'nada'

/** Tapa lo que tiene detrás sin dibujarse; y tira sombra sin verse. */
const HUECO = new T.MeshBasicMaterial({ blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.ZeroFactor, side: T.DoubleSide })
const FANTASMA = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

/** De un gris medio, para que la luz más fuerte no se queme: la pantalla lo deshace al teñirla (maqueta/tinte.ts). */
const cajon = (id: string, mas: Partial<Cajon> = {}): Cajon => ({ id, nombre: '', color: GRIS, llave: ' ', ...mas })
const papelitoVacio = ['', ''] as const

export function fotografo(noche: boolean) {
  const [W, H] = LIENZO
  const dibujo = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  dibujo.setSize(W * DOBLE, H * DOBLE, false)
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06).texture
  const centro = new T.Vector3(...DE_FRENTE.centro)
  const ojo = new T.PerspectiveCamera(17, W / H, 1, 120)
  ojo.position.set(...DE_FRENTE.desde).multiplyScalar(Math.max(1, DE_FRENTE.cabe / ojo.aspect)).add(centro)
  ojo.lookAt(centro)
  ojo.updateMatrixWorld()

  const arma = (e: Escena, fondo = 0) => {
    const m = armarMostrador(e, noche)
    m.taller.escena.environment = estudio
    m.taller.escena.environmentIntensity = noche ? 0.2 : 0.75
    const { cajas, pantalla } = poses(e)
    for (const [id, mueble] of m.muebles) {
      coloca(mueble, cajas.get(id)!)
      mueble.dinero(fondo)
    }
    m.pantalla.position.y = pantalla
    m.taller.escena.updateMatrixWorld(true)
    return m
  }
  /** Dibuja sólo lo que toca y lo recorta. */
  const toma = (nombre: string, m: Mostrador, papel: (o: T.Mesh) => Papel): Foto => {
    const suyos: [T.Mesh, T.Material | T.Material[]][] = []
    m.taller.escena.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      suyos.push([o, o.material])
      const p = papel(o)
      o.visible = p !== 'nada'
      if (p === 'hueco') o.material = HUECO
      if (p === 'fantasma') o.material = FANTASMA
    })
    dibujo.render(m.taller.escena, ojo)
    for (const [o, traje] of suyos) {
      o.material = traje
      o.visible = true
    }
    const lienzo = document.createElement('canvas')
    lienzo.width = W
    lienzo.height = H
    const c = lienzo.getContext('2d', { willReadFrequently: true })!
    c.imageSmoothingQuality = 'high'
    c.drawImage(dibujo.domElement, 0, 0, W, H)
    return { nombre, lienzo, caja: cajaDe(c) }
  }

  const fotos: Foto[] = []
  const letras: Record<string, Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>>> = {}
  const dueno = (o: T.Object3D) => {
    for (let x: T.Object3D | null = o; x; x = x.parent) if (x.userData.id) return String(x.userData.id)
    return null
  }
  const capa = (o: T.Object3D) => String(o.userData.capa ?? '')
  const enPantalla = (m: Mostrador, o: T.Object3D) => {
    for (let x: T.Object3D | null = o; x; x = x.parent) if (x === m.pantalla) return true
    return false
  }
  /** Una caja en sus dos capas, sin su llave, y dónde van sus letras. */
  const caja = (nombre: string, m: Mostrador, id: string) => {
    const de = (cual: 'traje' | 'detalle') => (o: T.Mesh): Papel =>
      dueno(o) !== id ? (enPantalla(m, o) ? 'fantasma' : 'nada') : capa(o) === cual ? 'ver' : capa(o) === 'traje' || capa(o) === 'detalle' ? 'hueco' : 'nada'
    // La luz tal cual, sin revelar: se revela ya con su color.
    dibujo.toneMapping = T.NoToneMapping
    fotos.push(toma(`${nombre}-traje`, m, de('traje')))
    dibujo.toneMapping = T.NeutralToneMapping
    fotos.push(toma(`${nombre}-detalle`, m, de('detalle')))
    fotos.push(toma(`${nombre}-llave`, m, (o) => (dueno(o) === id && capa(o) === 'llave' ? 'ver' : 'nada')))
    const g = m.muebles.get(id)!.g
    const suyas: Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>> = {}
    g.traverse((o) => {
      if (o.name !== 'rotulo' && o.name !== 'ficha' && o.name !== 'rollo') return
      const puntas: T.Vector3[] = o.userData.fecha ?? esquinasDe(o as T.Mesh)
      suyas[o.name === 'rollo' ? 'fecha' : o.name] = recuadro(puntas.map((p) => p.clone().applyMatrix4(o.matrixWorld).project(ojo)))
    })
    letras[nombre] = suyas
  }
  const recuadro = (puntos: readonly T.Vector3[]): Recuadro => {
    const xs = puntos.map((p) => ((p.x + 1) / 2) * W)
    const ys = puntos.map((p) => ((1 - p.y) / 2) * H)
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return [x, y, Math.max(...xs) - x, Math.max(...ys) - y]
  }

  // Las apiladas, en cada altura.
  const pila = ['p3', 'p2', 'p1', 'p0'].map((id) => cajon(id))
  const conPila = arma({ aqui: null, pila })
  for (const c of pila) caja(c.id, conPila, c.id)
  // La de este aparato: cerrada, abierta con su dinero, y la que no cierra.
  const aqui = cajon('aqui')
  const cerrada = arma({ aqui, pila: [] })
  caja('cerrada', cerrada, 'aqui')
  const abierta = arma({ aqui, fondo: 1, pila: [] })
  caja('abierta', abierta, 'aqui')
  for (const f of FONDOS) {
    abierta.muebles.get('aqui')!.dinero(f)
    fotos.push(toma(`dinero-${f}`, abierta, (o) => (dueno(o) !== 'aqui' ? 'nada' : capa(o) === 'dinero' ? 'ver' : capa(o) === 'llave' ? 'nada' : 'hueco')))
  }
  abierta.muebles.get('aqui')!.dinero(0)
  const ayer = arma({ aqui: { ...aqui, ayer: papelitoVacio }, pila: [] })
  caja('ayer', ayer, 'aqui')
  fotos.push(toma('rollo', ayer, (o) => (dueno(o) !== 'aqui' ? 'nada' : capa(o) === 'rollo' ? 'ver' : capa(o) === 'llave' ? 'nada' : 'hueco')))
  // Su pantalla, viva y apagada.
  fotos.push(toma('viva', cerrada, (o) => (enPantalla(cerrada, o) ? 'ver' : 'nada')))
  fotos.push(toma('apagada', ayer, (o) => (enPantalla(ayer, o) ? 'ver' : 'nada')))

  // La cubierta sola, y lo que cada cosa le quita de luz: se guarda como negro transparente.
  const cubierta = (m: Mostrador) => (o: T.Mesh): Papel => (dueno(o) || enPantalla(m, o) ? 'fantasma' : 'ver')
  const vacio = arma({ aqui: null, pila: [] })
  const mesa = toma('mesa', vacio, (o) => (enPantalla(vacio, o) || o.renderOrder ? 'nada' : 'ver'))
  fotos.push(mesa)
  const sola = toma('', vacio, cubierta(vacio))
  fotos.push(sombra('sombra-sin', mesa, sola))
  for (const [n, m] of [['cerrada', cerrada], ['abierta', abierta], ['ayer', ayer]] as const) fotos.push(sombra(`sombra-${n}`, mesa, toma('', m, cubierta(m))))
  for (let n = 1; n <= 4; n++) {
    const m = arma({ aqui: null, pila: pila.slice(-n) })
    // Sin la pantalla: su sombra ya va con la de este aparato.
    m.pantalla.visible = false
    const cual = m.taller.escena.children.filter((o) => o.renderOrder)
    fotos.push(sombra(`sombra-${n}`, mesa, toma('', m, (o) => (enPantalla(m, o) || o === cual[0] ? 'nada' : cubierta(m)(o)))))
    m.taller.desmontar()
  }
  return { fotos, letras: letras as Letras }
}

function esquinasDe(o: T.Mesh) {
  o.geometry.computeBoundingBox()
  const { min, max } = o.geometry.boundingBox!
  return [new T.Vector3(min.x, min.y, max.z), new T.Vector3(max.x, min.y, max.z), new T.Vector3(min.x, max.y, max.z), new T.Vector3(max.x, max.y, max.z)]
}

function cajaDe(c: CanvasRenderingContext2D): Recuadro {
  const { width: w, height: h } = c.canvas
  const { data } = c.getImageData(0, 0, w, h)
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3]! > 2) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  return x1 < x0 ? [0, 0, 0, 0] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]
}

/** Lo que se oscureció la cubierta, como negro transparente. */
function sombra(nombre: string, sin: Foto, con: Foto): Foto {
  const [W, H] = LIENZO
  const a = sin.lienzo.getContext('2d')!.getImageData(0, 0, W, H).data
  const lienzo = document.createElement('canvas')
  lienzo.width = W
  lienzo.height = H
  const c = lienzo.getContext('2d', { willReadFrequently: true })!
  const b = con.lienzo.getContext('2d')!.getImageData(0, 0, W, H)
  const luz = (d: Uint8ClampedArray, i: number) => d[i]! + d[i + 1]! + d[i + 2]!
  for (let i = 0; i < a.length; i += 4) {
    const antes = luz(a, i)
    const falta = a[i + 3]! > 250 && antes > 0 ? Math.max(0, 1 - luz(b.data, i) / antes) : 0
    b.data[i] = b.data[i + 1] = b.data[i + 2] = 0
    b.data[i + 3] = falta < 0.012 ? 0 : Math.round(falta * 255)
  }
  c.putImageData(b, 0, 0)
  return { nombre, lienzo, caja: cajaDe(c) }
}

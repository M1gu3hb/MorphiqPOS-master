import * as T from 'three'

import type { TonoMaqueta } from '~/tokens'

import { Taller } from './taller'
import { contorno } from './telefono'

// LOS APARATOS (P13 y P14): la terminal, la tableta y el teléfono del restaurante sobre su mostrador, con la impresora y el
// cajón que cada uno tiene conectado. Las pantallas van vacías o pintadas; en «Apariencia» encima se pone la pantalla de verdad.

export type Tipo = 'terminal' | 'tableta' | 'telefono'
/** Un aparato y dónde está parado. */
export type Puesto3D = {
  id: string
  tipo: Tipo
  x: number
  z: number
  giro: number
  impresora?: boolean
  cajon?: boolean
  /** Lo que se pinta en su pantalla. Sin esto se queda negra. */
  pinta?: (c: CanvasRenderingContext2D, ancho: number, alto: number) => void
}
export type VestidoAparatos = { noche: boolean; tono: TonoMaqueta; lista: readonly Puesto3D[] }

/** Cada pantalla: lo que mide en la escena y los puntos que trae por dentro. */
export const PANTALLAS: Record<Tipo, { ancho: number; alto: number; px: readonly [number, number] }> = {
  terminal: { ancho: 8.8, alto: 5.5, px: [1180, 738] },
  tableta: { ancho: 5.5, alto: 4.125, px: [1024, 768] },
  telefono: { ancho: 2.36, alto: (2.36 * 844) / 390, px: [390, 844] },
}
const ORILLA: Record<Tipo, number> = { terminal: 0.2, tableta: 0.24, telefono: 0.1 }
const RADIO: Record<Tipo, number> = { terminal: 0.34, tableta: 0.36, telefono: 0.4 }
const RECARGA: Record<Tipo, number> = { terminal: -0.2, tableta: -0.24, telefono: -0.2 }
/** Lo que sale el cajón y lo que sube el papel. */
export const SALE = { cajon: 2.5, papel: 1.75 }
const CAJON = { ancho: 7.4, alto: 1.42, fondo: 5.2 }
/** Dónde va la impresora, a la derecha de su aparato. */
const IMPRESORA: Record<Tipo, readonly [number, number]> = { terminal: [6.35, 0.3], tableta: [4.75, 0.2], telefono: [3.1, 0] }

/** El aparato: canto de color, vidrio negro y su pantalla. `y`: dónde se apoya. */
function cuerpo(t: Taller, p: Puesto3D, tono: TonoMaqueta, y: number) {
  const { ancho, alto, px } = PANTALLAS[p.tipo]
  const [w, h] = [ancho + ORILLA[p.tipo] * 2, alto + ORILLA[p.tipo] * 2]
  const canto = t.material(tono.letrero, { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.5 })
  t.dentro(0, y, 0, (g) => {
    g.rotation.x = RECARGA[p.tipo]
    const cy = h / 2
    t.placa(contorno(w - 0.1, h - 0.1, RADIO[p.tipo]), 0.24, 0.05, canto, 0, cy, -0.29)
    const vidrio = new T.Mesh(new T.ShapeGeometry(contorno(w - 0.08, h - 0.08, RADIO[p.tipo]), 24), t.material('#08080c', { roughness: 0.34, clearcoat: 0.5 }))
    vidrio.position.set(0, cy, 0.012)
    vidrio.receiveShadow = true
    g.add(vidrio)
    const pantalla = new T.Object3D()
    pantalla.name = `pantalla:${p.id}`
    pantalla.position.set(0, cy, 0.02)
    g.add(pantalla)
    if (!p.pinta) return
    const k = p.tipo === 'telefono' ? 1.6 : 1
    const tela = t.tela(px[0] * k, px[1] * k, (c, a, b) => p.pinta!(c, a, b), `pantalla:${p.id}`)
    const cara = new T.Mesh(new T.ShapeGeometry(contorno(ancho, alto, RADIO[p.tipo] - 0.06), 24), new T.MeshBasicMaterial({ map: tela, toneMapped: false }))
    // La forma va de -ancho/2 a ancho/2: su dibujo, de 0 a 1.
    const uv = cara.geometry.attributes.uv!
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / ancho + 0.5, uv.getY(i) / alto + 0.5)
    cara.position.set(0, cy, 0.02)
    g.add(cara)
  })
}

function pie(t: Taller, p: Puesto3D, tono: TonoMaqueta, y: number) {
  const madera = t.material(tono.silla, { roughness: 0.5, clearcoat: 0.25 })
  if (p.tipo === 'terminal') {
    t.caja(3.6, 0.22, 2.6, 0.1, t.material(tono.letrero, { roughness: 0.5, clearcoat: 0.2 }), 0, y + 0.11, -0.7)
    t.caja(1.7, 3.1, 0.5, 0.2, t.material(tono.letrero, { roughness: 0.5, clearcoat: 0.2 }), 0, y + 1.6, -1.25).rotation.x = RECARGA.terminal
    return
  }
  const w = p.tipo === 'tableta' ? 3.6 : 1.9
  t.caja(w, 0.3, 1.8, 0.13, madera, 0, y + 0.15, -0.35)
  t.caja(w, 0.52, 0.26, 0.12, madera, 0, y + 0.26, 0.22)
  t.caja(w * 0.5, p.tipo === 'tableta' ? 2.7 : 2.3, 0.22, 0.1, madera, 0, y + 1.4, -0.85).rotation.x = RECARGA[p.tipo]
}

function cajon(t: Taller, p: Puesto3D, tono: TonoMaqueta) {
  const { ancho, alto, fondo } = CAJON
  const traje = t.material(tono.zoclo, { roughness: 0.5, clearcoat: 0.25 })
  const adentro = t.material('#2a2530', { roughness: 0.9, clearcoat: 0 })
  t.caja(ancho, 0.2, fondo, 0.09, traje, 0, alto - 0.1, -0.6)
  t.caja(ancho, 0.16, fondo, 0.07, traje, 0, 0.08, -0.6)
  for (const l of [-1, 1]) t.caja(0.18, alto, fondo, 0.08, traje, (l * (ancho - 0.18)) / 2, alto / 2, -0.6)
  t.caja(ancho - 0.2, alto - 0.2, 0.12, 0.05, adentro, 0, alto / 2, -3.1)
  t.dentro(0, 0, 0, (g) => {
    g.name = `cajon:${p.id}`
    const w = ancho - 0.44
    t.caja(w, alto - 0.4, 0.2, 0.09, traje, 0, alto / 2, 1.98)
    t.caja(1.5, 0.12, 0.16, 0.06, t.material('#e2ab49', { roughness: 0.4, clearcoat: 0.5 }), 0, alto / 2 + 0.1, 2.13)
    t.caja(w, 0.1, 4.3, 0.04, adentro, 0, 0.26, -0.2)
    for (const l of [-1, 1]) t.caja(0.1, 0.7, 4.3, 0.04, adentro, (l * (w - 0.1)) / 2, 0.6, -0.2)
    // Los billetes en su lugar, por color.
    const colores = ['#8fb7e8', '#f0a6bd', '#e8c26a', '#93c7a0', '#c4a3dd']
    colores.forEach((color, i) => {
      const x = (i - 2) * 1.32
      t.caja(1.12, 0.3, 2.3, 0.05, t.material(color, { roughness: 0.8, clearcoat: 0 }), x, 0.46, 0.5)
      for (let k = 0; k < 3; k++) t.tubo(0.24, 0.24, 0.07, i % 2 ? '#d5d9e0' : '#e2ab49', x + (k - 1) * 0.2, 0.37 + k * 0.07, -1.5, 24)
    })
  })
}

function impresora(t: Taller, p: Puesto3D, tono: TonoMaqueta) {
  const [x, z] = IMPRESORA[p.tipo]
  const claro = t.material('#fffaf2', { roughness: 0.55, clearcoat: 0.25 })
  t.dentro(x, 0, z, (g) => {
    g.name = `impresora:${p.id}`
    t.dentro(0, 0, 0, (papel) => {
      papel.name = `papel:${p.id}`
      const tela = t.tela(300, 380, (c, w, h) => {
        c.fillStyle = '#ffffff'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#17131f'
        c.textAlign = 'center'
        c.font = "500 40px 'Geist', sans-serif"
        c.fillText('Prueba', w / 2, 70)
        for (const [i, a] of [180, 210, 150, 196].entries()) c.fillRect((w - a) / 2, 112 + i * 34, a, 9)
        c.fillRect(60, 268, w - 120, 3)
      })
      const hoja = t.pon(new T.BoxGeometry(1.5, 1.9, 0.03), [...Array(4).fill(t.material('#ffffff')), t.material('#ffffff', { map: tela, roughness: 0.9, clearcoat: 0 }), t.material('#ffffff')], 0, 1.05, 0.1)
      hoja.castShadow = false
    })
    // El cuerpo va hueco arriba: por la ranura sale el papel.
    t.caja(2.3, 1.9, 1.5, 0.2, claro, 0, 0.95, 1)
    t.caja(2.3, 1.98, 1.4, 0.2, t.material(tono.letrero, { roughness: 0.5, clearcoat: 0.25 }), 0, 0.99, -0.68)
    for (const l of [-1, 1]) t.caja(0.36, 1.9, 0.6, 0.06, claro, l * 0.97, 0.95, 0.12)
    t.caja(0.5, 0.12, 0.1, 0.05, t.material(tono.silla), 0.62, 1.42, 1.74)
  })
}

/** El cable que los une: por él viaja la prueba. */
function cable(t: Taller, p: Puesto3D) {
  const [x, z] = IMPRESORA[p.tipo]
  const via = new T.CatmullRomCurve3([new T.Vector3(p.tipo === 'terminal' ? 3.9 : 1.6, 0.07, 1.2), new T.Vector3(x * 0.72, 0.07, 3), new T.Vector3(x - 0.5, 0.07, 3.1), new T.Vector3(x - 0.1, 0.1, z + 1.8)])
  const hilo = new T.Mesh(new T.TubeGeometry(via, 40, 0.055, 10), t.material('#4a4650', { roughness: 0.7 }))
  hilo.castShadow = hilo.receiveShadow = true
  const cuenta = new T.Mesh(new T.SphereGeometry(0.15, 20, 14), t.luz('#ff9d3c', 1.15))
  cuenta.name = `cuenta:${p.id}`
  cuenta.visible = false
  cuenta.userData.via = via
  t.grupos.get(p.id)!.add(hilo, cuenta)
}

export function armarAparatos({ noche, tono, lista }: VestidoAparatos) {
  const t = new Taller(noche)
  t.caja(240, 0.6, 18, 0.28, '#fffaf2', 0, -0.3, 1.6)
  for (const p of lista) {
    t.objeto(p.id, p.x, 0, p.z, (g) => {
      g.rotation.y = p.giro
      const y = p.cajon ? CAJON.alto : 0
      if (p.cajon) cajon(t, p, tono)
      pie(t, p, tono, y)
      cuerpo(t, p, tono, y + (p.tipo === 'terminal' ? 0.5 : 0.36))
      if (p.impresora) impresora(t, p, tono)
    })
    if (p.impresora) cable(t, p)
    const sombra = (dx: number, dz: number, a: number, f: number, k: number) => {
      const o = t.sombra(p.x + dx * Math.cos(p.giro) + dz * Math.sin(p.giro), 0.012, p.z - dx * Math.sin(p.giro) + dz * Math.cos(p.giro), a, f, k)
      o.name = `sombra:${p.id}`
    }
    sombra(0, -0.4, p.cajon ? 10 : PANTALLAS[p.tipo].ancho + 1.4, p.cajon ? 7.4 : 4, 0.4)
    if (p.impresora) sombra(...IMPRESORA[p.tipo], 3.7, 4.4, 0.4)
  }
  const sol = new T.DirectionalLight(noche ? '#8ea2ff' : '#fff4e6', noche ? 0.5 : 2.1)
  sol.name = 'sol'
  sol.position.set(-7, 13, 11)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 6
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 12, bottom: -10, near: 1, far: 42 })
  t.escena.add(sol, sol.target)
  if (noche) {
    const lampara = new T.PointLight('#ffc98c', 90, 26, 1.7)
    lampara.name = 'lampara'
    lampara.position.set(-5, 10, 5.5)
    t.escena.add(lampara)
  }
  return t
}


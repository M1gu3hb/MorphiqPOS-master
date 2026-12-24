import * as T from 'three'

import type { EnLaBascula } from './bascula-pintada'
import { ETIQUETA } from './bascula-pintada'
import type { Taller } from './taller'

// LO QUE SE PONE EN LA BÁSCULA (P09): caja, costal, garrafa, cubeta, paquete y el papel de pie. Todo se apoya en el cero, de
// frente y centrado, con su etiqueta adelante.

const MADERA = '#d9a868'
const ANCHO_ETIQUETA = 1.9
const ALTO_ETIQUETA = (ANCHO_ETIQUETA * ETIQUETA.alto) / ETIQUETA.ancho
export type Cosa = Readonly<{ g: T.Group; etiqueta: T.CanvasTexture; /** De menos a más: cuáles se ven dice qué tan lleno está. */ dentro: readonly T.Object3D[] }>

/** La etiqueta; `radio`: la curva de lo que la lleva. */
function etiqueta(t: Taller, y: number, z: number, radio = 0, ancho = ANCHO_ETIQUETA) {
  const forma = new T.PlaneGeometry(ancho, (ancho * ALTO_ETIQUETA) / ANCHO_ETIQUETA, radio ? 24 : 1, 1)
  if (radio) {
    const p = forma.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / radio
      p.setXYZ(i, Math.sin(a) * radio, p.getY(i), (Math.cos(a) - 1) * radio)
    }
    forma.computeVertexNormals()
  }
  const tela = t.tela(ETIQUETA.ancho, ETIQUETA.alto, () => {})
  t.pon(forma, t.material('#ffffff', { map: tela, roughness: 0.7, clearcoat: 0.1 }), 0, y, z).castShadow = false
  return tela
}
/** Siempre los mismos lugares: no baila al volver a armarse. */
const azar = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}

function caja(t: Taller, { color, dentro: que }: EnLaBascula) {
  const [w, h, d] = [3.1, 1.5, 2]
  const tabla = t.material(MADERA, { roughness: 0.8, clearcoat: 0 })
  t.caja(w - 0.16, 0.1, d - 0.16, 0.03, tabla, 0, 0.06, 0)
  for (const y of [0.3, 0.82, 1.3]) {
    for (const z of [-1, 1]) t.caja(w, 0.4, 0.09, 0.03, tabla, 0, y, (z * d) / 2)
    for (const x of [-1, 1]) t.caja(0.09, 0.4, d, 0.03, tabla, (x * w) / 2, y, 0)
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) t.caja(0.2, h + 0.06, 0.2, 0.04, tabla, x * (w / 2 - 0.12), h / 2 + 0.02, z * (d / 2 - 0.12))
  // Que no se vea hueca entre tablas.
  t.caja(w - 0.12, h - 0.35, d - 0.12, 0.03, t.material('#6d4526', { roughness: 1, clearcoat: 0 }), 0, h / 2 - 0.1, 0)
  const suyo = t.material(color, { roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 })
  const dentro: T.Object3D[] = []
  if (que === 'botellas') {
    const tapa = t.material('#f7f3ff', { roughness: 0.4 })
    for (let i = 0; i < 15; i++) dentro.push(t.dentro(-1.16 + (i % 5) * 0.58, 1.1, -0.58 + Math.floor(i / 5) * 0.58, () => { t.tubo(0.21, 0.23, 0.9, suyo, 0, 0.1, 0, 24); t.tubo(0.09, 0.2, 0.3, suyo, 0, 0.7, 0, 24); t.tubo(0.11, 0.11, 0.12, tapa, 0, 0.9, 0, 24) }))
    return { etiqueta: etiqueta(t, 0.8, d / 2 + 0.06), dentro }
  }
  const verde = t.material('#5d8f3a', { roughness: 0.7 })
  const bola = (x: number, y: number, z: number, i: number) => dentro.push(t.dentro(x, y, z, (g) => { t.bola(0.34, suyo, 0, 0, 0).scale.y = 0.88; if (color === '#e5482d') t.pon(new T.ConeGeometry(0.1, 0.07, 5), verde, 0, 0.31, 0); g.rotation.set(azar(i) - 0.5, azar(i + 9) * 3, azar(i + 5) - 0.5) }))
  for (let i = 0; i < 12; i++) bola(-1.08 + (i % 4) * 0.72 + (azar(i) - 0.5) * 0.12, 1.32, -0.6 + Math.floor(i / 4) * 0.6, i)
  for (let i = 0; i < 6; i++) bola(-0.74 + (i % 3) * 0.74, 1.82 + azar(i) * 0.06, -0.3 + Math.floor(i / 3) * 0.62, i + 20)
  for (let i = 0; i < 2; i++) bola(-0.36 + i * 0.7, 2.28, 0.02, i + 40)
  return { etiqueta: etiqueta(t, 0.8, d / 2 + 0.06), dentro }
}
function costal(t: Taller, { color }: EnLaBascula) {
  const manta = t.material('#efe3cb', { roughness: 0.95, clearcoat: 0 })
  t.dentro(0, 0, 0, (g) => {
    g.scale.z = 0.72
    t.torno([[0, 0.02], [1.15, 0.02], [1.42, 0.3], [1.5, 0.95], [1.4, 1.75], [1.05, 2.3], [0.4, 2.5], [0.34, 2.6], [0.62, 2.95], [0.52, 2.98], [0, 2.66]], manta, 0, 0, 0)
    t.pon(new T.TorusGeometry(0.39, 0.06, 12, 40), color, 0, 2.55, 0).rotation.x = Math.PI / 2
  })
  return { etiqueta: etiqueta(t, 1.15, 1.09, 1.9), dentro: [] }
}
function garrafa(t: Taller, { color }: EnLaBascula) {
  const plastico = t.material(color, { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.1 })
  t.torno([[0, 0.02], [1.02, 0.02], [1.14, 0.12], [1.14, 1.9], [1.02, 2.2], [0.42, 2.62], [0.36, 2.7], [0.36, 2.86], [0, 2.86]], plastico, 0, 0, 0)
  t.tubo(0.42, 0.42, 0.28, t.material('#17131f', { roughness: 0.45 }), 0, 2.98, 0)
  t.pon(new T.TorusGeometry(0.36, 0.1, 14, 40, Math.PI), plastico, 0.78, 2.32, 0).rotation.z = -0.62
  return { etiqueta: etiqueta(t, 1.02, 1.16, 1.16), dentro: [] }
}
function cubeta(t: Taller, { color }: EnLaBascula) {
  t.torno([[0, 0.02], [1.02, 0.02], [1.08, 0.08], [1.24, 1.95], [0, 1.95]], t.material('#f6f3ee', { roughness: 0.4, clearcoat: 0.4 }), 0, 0, 0)
  t.torno([[0, 0.02], [1.32, 0], [1.34, 0.16], [1.24, 0.22], [0, 0.22]], t.material(color === '#fbf5e9' ? '#4f63d8' : color, { roughness: 0.4, clearcoat: 0.4 }), 0, 1.92, 0)
  const asa = t.pon(new T.TorusGeometry(1.27, 0.035, 10, 60, Math.PI), t.material('#cfd3da', { metalness: 0.7, roughness: 0.3 }), 0, 1.72, 0)
  asa.rotation.x = 1.02
  return { etiqueta: etiqueta(t, 1.02, 1.18, 1.18), dentro: [] }
}
function paquete(t: Taller, { color }: EnLaBascula) {
  const suyo = t.material(color, { roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.24 })
  for (const [y, giro] of [[0.36, 0.02], [1.06, -0.03]] as const) t.caja(2.7, 0.7, 1.8, 0.26, suyo, 0, y, 0).rotation.y = giro
  // Las dos juntas, con su cinta.
  t.caja(0.34, 1.46, 1.88, 0.05, t.material('#f7f3ff', { roughness: 0.5 }), -1.02, 0.71, 0)
  return { etiqueta: etiqueta(t, 0.74, 0.97), dentro: [] }
}
/** Lo que no se pesa va en un papel, en su taquito. */
function nota(t: Taller) {
  t.caja(1.5, 0.34, 0.6, 0.09, t.material(MADERA, { roughness: 0.6 }), 0, 0.18, 0)
  const suya = { t: undefined as T.CanvasTexture | undefined }
  t.dentro(0, 0.26, 0, (g) => {
    g.rotation.x = -0.12
    t.caja(3, 1.76, 0.05, 0.02, t.material('#fffdf8', { roughness: 0.8 }), 0, 0.96, 0)
    suya.t = etiqueta(t, 0.96, 0.03, 0, 2.96)
  })
  return { etiqueta: suya.t!, dentro: [] }
}

const ARMA = { caja, costal, garrafa, cubeta, paquete, nota } as const
export function armarCosa(t: Taller, es: EnLaBascula): Cosa {
  let suya: Omit<Cosa, 'g'> | undefined
  const g = t.dentro(0, 0, 0, () => {
    suya = ARMA[es.cosa](t, es)
  })
  return { g, ...suya! }
}

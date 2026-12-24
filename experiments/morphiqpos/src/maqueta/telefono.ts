import * as T from 'three'

import type { TonoMaqueta } from '~/tokens'
import { GIRO, Taller } from './taller'

// PORTAL QR (P08): la mesita de la portada, de cerca. El teléfono de un cliente recargado en su base y, junto, el acrílico
// con el código de su mesa. La pantalla va vacía: encima se pone el portal de verdad (ui/telefono-portal.tsx).

export type VestidoTelefono = { noche: boolean; tono: TonoMaqueta; negocio: string; mesa: string; /** Los cuadros del código, por renglón. */ codigo: readonly (readonly boolean[])[] }

/** La pantalla del teléfono, en unidades de la escena. Guarda la proporción de 390 × 844. */
export const PANTALLA = { ancho: 3.62, alto: (3.62 * 844) / 390, radio: 0.5 }
const CUERPO = { ancho: 3.92, alto: PANTALLA.alto + 0.3, fondo: 0.34, radio: 0.64 }
/** Dónde está parado y qué tanto se recarga. */
export const POSE = { x: 0, y: 0.34, z: 0, giro: 0.3, recarga: -0.17 }
const TINTA = '#15141d'
const LETRA = "'Geist', 'Segoe UI', sans-serif"

export function contorno(ancho: number, alto: number, r: number) {
  const [x, y] = [ancho / 2, alto / 2]
  const s = new T.Shape()
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.absarc(x - r, -y + r, r, -GIRO, 0, false)
  s.lineTo(x, y - r)
  s.absarc(x - r, y - r, r, 0, GIRO, false)
  s.lineTo(-x + r, y)
  s.absarc(-x + r, y - r, r, GIRO, Math.PI, false)
  s.lineTo(-x, -y + r)
  s.absarc(-x + r, -y + r, r, Math.PI, GIRO * 3, false)
  return s
}

function telefono(t: Taller, { tono }: VestidoTelefono) {
  t.objeto('telefono', POSE.x, POSE.y, POSE.z, (g) => {
    g.rotation.set(POSE.recarga, POSE.giro, 0, 'YXZ')
    const cy = CUERPO.alto / 2
    const canto = t.material(tono.letrero, { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.5 })
    t.placa(contorno(CUERPO.ancho - 0.12, CUERPO.alto - 0.12, CUERPO.radio), CUERPO.fondo - 0.12, 0.06, canto, 0, cy, -CUERPO.fondo + 0.06)
    // El vidrio de enfrente: negro mate, apenas adentro del canto.
    const vidrio = new T.Mesh(new T.ShapeGeometry(contorno(CUERPO.ancho - 0.1, CUERPO.alto - 0.1, CUERPO.radio), 24), t.material('#08080c', { roughness: 0.34, clearcoat: 0.5 }))
    vidrio.position.set(0, cy, 0.004)
    vidrio.receiveShadow = true
    g.add(vidrio)
    const pantalla = new T.Object3D()
    pantalla.name = 'pantalla'
    pantalla.position.set(0, cy, 0.01)
    g.add(pantalla)
    // Los botones del costado.
    t.caja(0.07, 0.62, 0.13, 0.03, canto, -CUERPO.ancho / 2 - 0.01, cy + 1.9, -CUERPO.fondo / 2)
    t.caja(0.07, 0.62, 0.13, 0.03, canto, -CUERPO.ancho / 2 - 0.01, cy + 1.15, -CUERPO.fondo / 2)
  })
}

function base(t: Taller, { tono }: VestidoTelefono) {
  t.dentro(POSE.x, 0, POSE.z, (g) => {
    g.rotation.y = POSE.giro
    const madera = t.material(tono.silla, { roughness: 0.5, clearcoat: 0.25 })
    t.caja(2.7, 0.36, 1.9, 0.14, madera, 0, 0.18, -0.35)
    t.caja(2.7, 0.62, 0.3, 0.13, madera, 0, 0.31, 0.24)
    t.caja(1.3, 3.1, 0.24, 0.12, madera, 0, 1.6, -1.02).rotation.x = POSE.recarga
  })
}

export function pintaAcrilico({ codigo, mesa, negocio }: Pick<VestidoTelefono, 'codigo' | 'mesa' | 'negocio'>) {
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, w, h)
    const n = codigo.length
    const lado = Math.floor((w - 150) / n)
    const x0 = Math.round((w - lado * n) / 2)
    c.fillStyle = TINTA
    codigo.forEach((r, j) => r.forEach((si, i) => si && c.fillRect(x0 + i * lado, 176 + j * lado, lado, lado)))
    c.textAlign = 'center'
    c.font = `500 52px ${LETRA}`
    c.fillText(negocio, w / 2, 112, w - 150)
    c.font = `300 172px ${LETRA}`
    c.letterSpacing = '-8px'
    c.fillText(`Mesa ${mesa}`, w / 2, h - 96, w - 120)
    c.letterSpacing = '0px'
  }
}

function acrilico(t: Taller, v: VestidoTelefono) {
  t.objeto('codigo', -4.05, 0, 1.15, (g) => {
    g.rotation.y = 0.34
    const claro = new T.MeshPhysicalMaterial({ color: '#eaf4ff', transparent: true, opacity: 0.42, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.3 })
    t.dentro(0, 0.3, 0, (p) => {
      p.rotation.x = -0.15
      t.caja(2.5, 3.5, 0.2, 0.09, claro, 0, 1.75, 0)
      const cara = t.tela(820, 1160, pintaAcrilico(v), 'codigo')
      t.lamina(2.28, 3.225, t.material('#ffffff', { map: cara, roughness: 0.62, clearcoat: 0.2 }), 0, 1.75, 0.104).receiveShadow = false
    })
    t.caja(2.74, 0.34, 1.16, 0.12, t.material(v.tono.letrero, { roughness: 0.42, clearcoat: 0.35 }), 0, 0.17, 0)
  })
}

/** La salsa y dos limones: es la mesa de un restaurante, no un escritorio. */
function salsa(t: Taller) {
  const piedra = t.material('#4a4650', { roughness: 0.92, clearcoat: 0 })
  t.objeto('salsa', -2.2, 0, 2.75, (o) => {
    o.scale.setScalar(0.82)
    t.torno([[0, 0.2], [0.5, 0.2], [0.86, 0.46], [0.96, 0.8], [0.9, 0.84], [0.8, 0.78], [0.7, 0.62], [0, 0.6]], piedra, 0, 0, 0)
    for (const a of [0.4, 2.5, 4.6]) t.tubo(0.15, 0.1, 0.3, piedra, Math.cos(a) * 0.48, 0.13, Math.sin(a) * 0.48, 20)
    t.tubo(0.78, 0.78, 0.02, t.material('#c63a22', { roughness: 0.35, clearcoat: 0.6 }), 0, 0.71, 0, 40)
    for (const [x, z] of [[-0.28, 0.1], [0.2, 0.3], [0.3, -0.18], [-0.05, -0.32], [-0.45, -0.2]] as const) t.bola(0.045, '#f3d9a0', x, 0.725, z).scale.y = 0.4
  })
  const cascara = t.material('#7fae2e', { roughness: 0.55 })
  const pulpa = t.material('#dcea9a', { roughness: 0.5, clearcoat: 0.3 })
  for (const [k, x, z, g] of [[1, -0.95, 3.25, 0.5], [2, -0.25, 2.95, -0.7]] as const)
    t.objeto(`limon-${k}`, x, 0.02, z, (o) => {
      o.rotation.set(-0.5, g, 0)
      const media = t.pon(new T.SphereGeometry(0.42, 28, 16, 0, Math.PI * 2, 0, GIRO), cascara, 0, 0.36, 0)
      media.rotation.x = Math.PI
      t.tubo(0.415, 0.415, 0.02, pulpa, 0, 0.36, 0, 32)
      for (let i = 0; i < 4; i++) t.caja(0.76, 0.012, 0.022, 0.005, '#f4f8d8', 0, 0.373, 0).rotation.y = (i * Math.PI) / 4
    })
}

export function armarTelefono(v: VestidoTelefono) {
  const t = new Taller(v.noche)
  // La mesa: la misma tabla crema de «Cajas», con su canto redondo.
  t.caja(30, 0.6, 14, 0.28, '#fffaf2', -0.4, -0.3, 2.7)
  base(t, v)
  telefono(t, v)
  acrilico(t, v)
  salsa(t)
  t.sombra(0, 0.012, -0.2, 4.6, 3.2, 0.42)
  // Las de la mesa puesta se van con ella.
  for (const [x, z, a, f, k] of [[-4.05, 1.2, 3.8, 2.3, 0.42], [-2.2, 2.8, 2.2, 1.9, 0.4], [-0.9, 3.3, 1.2, 1, 0.3], [-0.2, 2.95, 1.2, 1, 0.3]] as const) t.sombra(x, 0.012, z, a, f, k).name = 'sombra-puesta'

  const sol = new T.DirectionalLight(v.noche ? '#8ea2ff' : '#fff4e6', v.noche ? 0.5 : 2.1)
  sol.position.set(-6, 11, 9)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 6
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -10, right: 10, top: 11, bottom: -8, near: 1, far: 34 })
  t.escena.add(sol)
  if (v.noche) {
    // De noche alumbran la lámpara de la mesa y la propia pantalla.
    const lampara = new T.PointLight('#ffc98c', 60, 20, 1.7)
    lampara.position.set(-3.4, 8.4, 4.4)
    t.escena.add(lampara)
  }
  return t
}

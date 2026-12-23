import * as T from 'three'

import type { Categoria } from '~/data/menu'
import { GIRO, type Taller } from '~/maqueta/taller'

// UN PLATILLO POR PARTE DE LA CARTA, hecho con formas. Se reconoce de lejos: es lo que brinca de un carril a otro.

const HUESO = '#fffaf0'
const cada = <X>(lista: readonly X[], haz: (x: X, i: number) => void) => lista.forEach(haz)
const brilla = (t: Taller, color: string) => t.material(color, { roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.3 })

const plato = (t: Taller, radio: number, color = HUESO) =>
  t.torno([[0, 0], [radio * 0.55, 0], [radio * 0.62, 0.02], [radio * 0.94, 0.1], [radio, 0.14], [radio * 0.95, 0.15], [radio * 0.6, 0.07], [0, 0.06]], t.material(color, { side: T.DoubleSide, roughness: 0.4, clearcoat: 0.5 }), 0, 0, 0)

function guacamole(t: Taller) {
  const piedra = t.material('#4b4a52', { roughness: 0.95, clearcoat: 0, side: T.DoubleSide })
  cada([0, 1, 2], (i) => t.tubo(0.08, 0.05, 0.2, piedra, Math.cos(i * 2.1 + 0.5) * 0.3, 0.09, Math.sin(i * 2.1 + 0.5) * 0.3))
  t.torno([[0, 0.12], [0.34, 0.14], [0.52, 0.34], [0.58, 0.56], [0.5, 0.56], [0.4, 0.34], [0, 0.3]], piedra, 0, 0, 0)
  const verde = t.material('#8db63c', { roughness: 0.7 })
  t.pon(new T.SphereGeometry(0.49, 32, 14, 0, 7, 0, 1.4), verde, 0, 0.42, 0).scale.y = 0.46
  cada([[-0.12, 0.62, 0.2, '#e4472f'], [0.16, 0.63, 0.12, '#ffffff'], [0.02, 0.66, -0.02, '#e4472f'], [-0.2, 0.6, 0.02, '#ffffff']] as const, ([x, y, z, c]) => t.bola(0.045, c, x, y, z))
  cada([[0.3, 0.3], [0.12, -0.05], [0.46, -0.4]] as const, ([x, giro], i) => {
    const forma = new T.Shape([new T.Vector2(-0.2, 0), new T.Vector2(0.2, 0), new T.Vector2(0, 0.42)])
    const o = t.placa(forma, 0.03, 0.02, t.material('#f3b545', { roughness: 0.8 }), x, 0.5, -0.12 - i * 0.07)
    o.rotation.set(-0.18, 0, giro - 0.3)
  })
}

function arrachera(t: Taller) {
  plato(t, 0.66, '#2f2d38')
  const carne = t.pon(new T.SphereGeometry(0.4, 40, 20), brilla(t, '#8a4326'), -0.08, 0.17, 0.02)
  carne.scale.set(1.12, 0.36, 0.82)
  cada([-0.32, -0.14, 0.04, 0.2], (x) => {
    const raya = t.caja(0.055, 0.03, 0.52 - Math.abs(x + 0.06) * 0.6, 0.012, '#3b1a10', x, 0.302 - Math.abs(x + 0.08) * 0.12, 0.02)
    raya.rotation.y = 0.5
  })
  cada([[0.42, 0.18], [0.36, 0.33]] as const, ([x, z], i) => t.pon(new T.SphereGeometry(0.13, 20, 14), brilla(t, i ? '#f4f1e4' : '#7fae3f'), x, 0.2, z))
  cada([-0.12, 0.02], (z) => (t.pon(new T.CapsuleGeometry(0.045, 0.26, 6, 14), brilla(t, '#3f8f3c'), 0.44, 0.19, z - 0.1).rotation.z = GIRO))
}

function aguachile(t: Taller) {
  t.torno([[0, 0], [0.34, 0.01], [0.56, 0.16], [0.66, 0.3], [0.6, 0.3], [0.5, 0.17], [0, 0.1]], t.material('#3d7ee6', { side: T.DoubleSide, roughness: 0.35, clearcoat: 0.7 }), 0, 0, 0)
  t.tubo(0.56, 0.5, 0.04, brilla(t, '#5f8a35'), 0, 0.22, 0)
  cada([[-0.22, 0.12, 0.2], [0.2, 0.16, -0.5], [0.0, -0.16, 1.4]] as const, ([x, z, giro]) => {
    const camaron = t.pon(new T.TorusGeometry(0.15, 0.065, 14, 28, 4.1), brilla(t, '#ff8a5c'), x, 0.3, z)
    camaron.rotation.set(-1.1, 0, giro)
  })
  cada([[-0.05, 0.24], [0.34, -0.1], [-0.34, -0.12]] as const, ([x, z], i) => {
    const aro = t.pon(new T.TorusGeometry(0.1, 0.022, 10, 26), t.material(i ? '#b65aa0' : '#dff0c4'), x, 0.27, z)
    aro.rotation.x = 1.4
  })
}

function tacos(t: Taller) {
  plato(t, 0.74)
  const tortilla = t.material('#f0b94a', { roughness: 0.85, side: T.DoubleSide })
  const media = (radio: number) => {
    const forma = new T.Shape()
    forma.absarc(0, 0, radio, 0, Math.PI, false)
    forma.closePath()
    return forma
  }
  // Doblados y de lado, con el relleno asomado por arriba.
  cada([[-0.36, -0.1], [0.03, 0.06], [0.42, 0.2]] as const, ([x, z]) => {
    t.dentro(x, 0.1, z, (g) => {
      g.rotation.set(-0.16, 0.5, 0)
      t.placa(media(0.33), 0.02, 0.012, tortilla, 0, 0.03, -0.1)
      t.placa(media(0.3), 0.02, 0.012, tortilla, 0, 0, 0.09)
      for (let i = 0; i < 9; i++) {
        const a = 0.28 + (i / 8) * (Math.PI - 0.56)
        const color = ['#7a3a1e', '#6fae3a', '#8a4326', '#fff3df', '#e4472f'][i % 5]!
        t.bola(i % 2 ? 0.062 : 0.082, t.material(color, { roughness: 0.55 }), Math.cos(a) * 0.27, Math.sin(a) * 0.29 + 0.02, 0.01)
      }
    })
  })
}

function flan(t: Taller) {
  plato(t, 0.6, '#ffd9e4')
  t.torno([[0, 0], [0.38, 0], [0.4, 0.03], [0.31, 0.34], [0.27, 0.38], [0, 0.38]], brilla(t, '#f6c768'), 0, 0.07, 0)
  t.torno([[0, 0.1], [0.24, 0.1], [0.29, 0.07], [0.335, -0.03], [0.32, -0.05], [0, -0.05]], t.material('#8f4313', { roughness: 0.3, clearcoat: 0.8, side: T.DoubleSide }), 0, 0.4, 0)
  t.tubo(0.5, 0.52, 0.02, brilla(t, '#a8541b'), 0, 0.085, 0)
  t.torno([[0, 0.2], [0.03, 0.15], [0.09, 0.09], [0.12, 0.03], [0.1, 0], [0, 0]], HUESO, 0, 0.49, 0)
  t.bola(0.06, brilla(t, '#d4263d'), 0, 0.7, 0)
}

function jamaica(t: Taller) {
  cada([[-0.23, 0], [0.24, 0.16]] as const, ([x, z]) => {
    t.dentro(x, 0, z, () => {
      t.tubo(0.2, 0.17, 0.74, t.material('#d41f4b', { roughness: 0.2, clearcoat: 0.9 }), 0, 0.4, 0)
      t.pon(new T.CylinderGeometry(0.235, 0.2, 0.98, 40, 1, true), t.material('#ffffff', { transparent: true, opacity: 0.28, roughness: 0.08, clearcoat: 1, side: T.DoubleSide }), 0, 0.5, 0).castShadow = false
      cada([[-0.06, 0.05, 0.3], [0.08, -0.04, 0.9]] as const, ([a, b, giro]) => (t.caja(0.14, 0.14, 0.14, 0.03, t.material('#eaf6ff', { roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.72 }), a, 0.79, b).rotation.y = giro))
      const popote = t.tubo(0.022, 0.022, 0.86, '#fffaf0', 0.09, 0.86, 0)
      popote.rotation.z = -0.24
      t.bola(0.07, '#6fae3a', -0.1, 0.89, 0.07)
    })
  })
}

export const PLATOS: Readonly<Record<Categoria, (t: Taller) => void>> = { entradas: guacamole, brasa: arrachera, mar: aguachile, tacos, postres: flan, bebidas: jamaica }

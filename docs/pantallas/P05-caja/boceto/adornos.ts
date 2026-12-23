import * as T from 'three'

import { BILLETES, CREMA, LETRA, pintaRotulo, TINTA } from '~/maqueta/cajones-pintado'
import type { Taller } from '~/maqueta/taller'

// P05 · Lo que se suma al mostrador en «Retiros» y en «Corte»: el fajo con su candado y los dos tarros de la propina.

const LATON = '#e2ab49'
const ACERO = '#d5d9e0'
const CIEN = BILLETES[2]

/** El candado del PIN: cuatro puntos en su carátula. */
function candado(t: Taller, x: number, y: number, z: number, k: number, giro: number) {
  return t.dentro(x, y, z, (g) => {
    g.scale.setScalar(k)
    g.rotation.y = giro
    const laton = t.material(LATON, { metalness: 0.45, roughness: 0.34, clearcoat: 0.3 })
    const acero = t.material(ACERO, { metalness: 0.7, roughness: 0.28 })
    t.caja(1.36, 1.06, 0.5, 0.16, laton, 0, 0.53, 0)
    const arco = new T.CatmullRomCurve3([[-0.42, 0.9], [-0.42, 1.36], [-0.3, 1.66], [0, 1.78], [0.3, 1.66], [0.42, 1.36], [0.42, 0.9]].map(([a, b]) => new T.Vector3(a, b, 0)))
    t.pon(new T.TubeGeometry(arco, 48, 0.115, 16), acero)
    t.caja(1.06, 0.4, 0.05, 0.05, TINTA, 0, 0.53, 0.245)
    for (let i = 0; i < 4; i++) t.pon(new T.SphereGeometry(0.066, 20, 14), new T.MeshBasicMaterial({ color: CREMA, toneMapped: false }), (i - 1.5) * 0.23, 0.53, 0.262).castShadow = false
  })
}

function caraDeCien(t: Taller) {
  return t.tela(460, 220, (c, w, h) => {
    c.fillStyle = CIEN.color
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ffffff66'
    c.lineWidth = 7
    c.strokeRect(14, 14, w - 28, h - 28)
    c.fillStyle = '#ffffff40'
    c.beginPath()
    c.ellipse(w * 0.3, h / 2, 74, 62, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffffee'
    c.font = `600 92px ${LETRA}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(CIEN.valor, w * 0.73, h * 0.53)
  })
}

const MAX_FAJO = 30
/** Desde cuánto pide PIN: ese dinero, en billetes de cien, con el candado encima. Siempre: el candado va en el cajón. */
export function retiro(t: Taller, monto: number) {
  const n = Math.max(1, Math.min(MAX_FAJO, Math.round(monto / 100)))
  const [ancho, grueso, hondo] = [2.5, 0.062, 1.24]
  const canto = t.material(CIEN.color, { roughness: 0.85, clearcoat: 0 })
  const cara = t.material('#ffffff', { map: caraDeCien(t), roughness: 0.85, clearcoat: 0 })
  t.sombra(2.5, 0.006, 1.15, 4, 2.5, 0.5)
  t.dentro(2.5, 0, 1.05, (g) => {
    g.rotation.y = -0.12
    for (let j = 0; j < n; j++) {
      const b = t.pon(new T.BoxGeometry(ancho, grueso * 0.9, hondo), [canto, canto, cara, canto, canto, canto], ((j * 7) % 5) * 0.014 - 0.03, grueso * (j + 0.5), ((j * 3) % 4) * 0.012)
      b.rotation.y = ((j * 11) % 7) * 0.007 - 0.02
    }
    candado(t, -0.52, n * grueso, -0.02, 0.96, -0.1)
  })
}
export const candadoDelCajon = (t: Taller) => candado(t, 0.98, -0.62, 0.36, 0.62, 0)

/** De la propina, cuánto va a cocina y cuánto a piso: las mismas monedas, repartidas en dos tarros. */
export function tarros(t: Taller, cocina: number, deFrente = false) {
  const MONEDAS = 120
  const deCocina = Math.round((MONEDAS * cocina) / 100)
  tarro(t, 1.78, -0.5, 'Cocina', deCocina, deFrente)
  tarro(t, 4.02, -0.95, 'Piso', MONEDAS - deCocina, deFrente)
}

const RADIO = 0.98
const ALTO_TARRO = 2.75
function tarro(t: Taller, x: number, z: number, nombre: string, monedas: number, deFrente: boolean) {
  t.sombra(x, 0.005, z + 0.05, 3.2, 3, 0.45)
  t.dentro(x, 0, z, (g) => {
    const oro = t.material('#eab94f', { metalness: 0.62, roughness: 0.32 })
    const plata = t.material('#d3d7de', { metalness: 0.68, roughness: 0.32 })
    const forma = new T.CylinderGeometry(0.27, 0.27, 0.075, 36)
    const punto = new T.Object3D()
    const CAPA = 8
    const deOro = Array.from({ length: monedas }, (_, i) => i).filter((i) => (i * 5) % 7 < 5)
    const dePlata = Array.from({ length: monedas }, (_, i) => i).filter((i) => (i * 5) % 7 >= 5)
    for (const [cuales, traje] of [[deOro, oro], [dePlata, plata]] as const) {
      const m = new T.InstancedMesh(forma, traje, Math.max(1, cuales.length))
      m.count = cuales.length
      cuales.forEach((i, k) => {
        const capa = Math.floor(i / CAPA)
        const en = i % CAPA
        const a = (en / (CAPA - 1)) * Math.PI * 2 + capa * 0.55
        const r = en === CAPA - 1 ? 0 : 0.6
        punto.position.set(Math.cos(a) * r, 0.13 + capa * 0.13 + (en % 3) * 0.02, Math.sin(a) * r)
        punto.rotation.set((((i * 13) % 9) - 4) * 0.055, 0, (((i * 17) % 9) - 4) * 0.055)
        punto.updateMatrix()
        m.setMatrixAt(k, punto.matrix)
      })
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      g.add(m)
    }
    const vidrio = t.material('#ffffff', { transparent: true, opacity: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: T.DoubleSide })
    const pared = t.torno([[RADIO - 0.08, 0.02], [RADIO, 0.1], [RADIO, ALTO_TARRO - 0.5], [RADIO - 0.1, ALTO_TARRO - 0.24], [RADIO - 0.1, ALTO_TARRO]], vidrio, 0, 0, 0)
    pared.castShadow = false
    pared.renderOrder = 3
    const boca = t.pon(new T.TorusGeometry(RADIO - 0.09, 0.055, 12, 60), t.material('#ffffff', { transparent: true, opacity: 0.75, roughness: 0.1, clearcoat: 1 }), 0, ALTO_TARRO, 0)
    boca.rotation.x = Math.PI / 2
    boca.castShadow = false
    // La etiqueta, curva como el tarro.
    const ancho = 0.86
    const letrero = t.tela(760, 260, (c, w, h) => {
      c.fillStyle = CREMA
      c.fillRect(0, 0, w, h)
      pintaRotulo(c, nombre, [0, 0, w, h])
    })
    const e = t.pon(new T.CylinderGeometry(RADIO + 0.015, RADIO + 0.015, 0.6, 40, 1, true, -ancho - (deFrente ? 0 : 0.32), ancho * 2), t.material('#ffffff', { map: letrero, roughness: 0.7, clearcoat: 0 }), 0, 1.72, 0)
    e.castShadow = false
    e.renderOrder = 4
  })
}

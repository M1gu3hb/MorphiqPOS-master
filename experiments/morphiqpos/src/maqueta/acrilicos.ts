import * as T from 'three'

import type { TonoMaqueta } from '~/tokens'

import { Taller } from './taller'

// CÓDIGOS DE LAS MESAS (P28): todos los acrílicos del negocio, formados en su repisa sobre la misma tabla crema. El de la
// mesa elegida pasa al frente. El que está vacío todavía no se imprime (al frente, su código se ve pálido); el de pie naranja se imprimió con otro nombre.

export type Pinta = (c: CanvasRenderingContext2D, w: number, h: number) => void
export type Acrilico = { n: number; /** Sin papel adentro. */ vacio: boolean; /** Su papel dice otra cosa. */ viejo: boolean; pinta: Pinta }
export type VestidoAcrilicos = { noche: boolean; tono: TonoMaqueta; acrilicos: readonly Acrilico[] }

export const CARA = { ancho: 1.5, alto: 2.115 }
export const TELA = [480, 677] as const
const REPISA = { ancho: 8.4, z: -2.3, mueble: 2 }
export type Lugar = { x: number; y: number; z: number; talla: number }
/** La repisa crece con las mesas: más por tabla y más chicas, siempre del mismo ancho. De arriba abajo, como se lee. */
export function repisaPara(total: number) {
  const columnas = Math.max(6, Math.ceil(Math.sqrt(total * 2.6)))
  const filas = Math.max(1, Math.ceil(total / columnas))
  const talla = Math.min(0.62, REPISA.ancho / (columnas * 1.86))
  const alto = (CARA.alto + 0.46) * talla + 0.12
  const lugar = (i: number): Lugar => {
    const fila = Math.floor((i * filas) / total)
    const primero = Math.ceil((fila * total) / filas)
    const en = Math.ceil(((fila + 1) * total) / filas) - primero
    return { x: ((i - primero) - (en - 1) / 2) * (REPISA.ancho / columnas), y: REPISA.mueble + 0.07 + (filas - 1 - fila) * alto, z: REPISA.z + 0.08, talla }
  }
  return { filas, alto, talla, lugar }
}
export const AL_FRENTE: Lugar = { x: 0, y: 0, z: 3, talla: 2 }
export const TAPA_X = CARA.ancho + 0.14

/** Por dónde se parte: pedazos que juntos hacen la cara completa. */
const PEDAZOS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [0.44, 0], [0.42, 0.48], [0, 0.6]],
  [[0.44, 0], [1, 0], [1, 0.42], [0.42, 0.48]],
  [[1, 0.42], [1, 1], [0.7, 0.69], [0.42, 0.48]],
  [[1, 1], [0.62, 1], [0.7, 0.69]],
  [[0.62, 1], [0, 1], [0, 0.6], [0.42, 0.48], [0.7, 0.69]],
]

export function armarAcrilicos(v: VestidoAcrilicos) {
  const t = new Taller(v.noche)
  t.caja(46, 0.6, 30, 0.28, '#fffaf2', 0, -0.3, 6.4)
  const repisa = repisaPara(v.acrilicos.length)
  const w = REPISA.ancho + 0.5
  // El mueble, con sus dos puertas, y arriba las tablas.
  t.caja(w, REPISA.mueble, 1.7, 0.16, v.tono.zoclo, 0, REPISA.mueble / 2, REPISA.z)
  for (const lado of [-1, 1]) {
    t.caja(w / 2 - 0.22, REPISA.mueble - 0.36, 0.08, 0.04, v.tono.cocina, (lado * w) / 4 - lado * 0.02, REPISA.mueble / 2, REPISA.z + 0.86)
    t.bola(0.09, v.tono.silla, lado * 0.28, REPISA.mueble / 2 + 0.1, REPISA.z + 0.97)
  }
  const poste = t.material(v.tono.letrero, { roughness: 0.42, clearcoat: 0.35 })
  for (let f = 1; f < repisa.filas; f++) t.caja(w - 0.1, 0.12, 1.1, 0.05, '#fffaf2', 0, REPISA.mueble + f * repisa.alto, REPISA.z)
  const alto = (repisa.filas - 1) * repisa.alto + 0.1
  if (repisa.filas > 1) for (const lado of [-1, 1]) for (const z of [-0.5, 0.5]) t.caja(0.12, alto, 0.12, 0.05, poste, (lado * (w - 0.1)) / 2, REPISA.mueble + alto / 2, REPISA.z + z)
  t.sombra(0, 0.012, REPISA.z + 0.3, w + 1.6, 3.4, 0.42)
  const claro = new T.MeshPhysicalMaterial({ color: '#eaf4ff', transparent: true, opacity: 0.42, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.3 })
  const pie = t.material(v.tono.letrero, { roughness: 0.42, clearcoat: 0.35 })
  const pieViejo = t.material(v.tono.silla, { roughness: 0.42, clearcoat: 0.35 })
  v.acrilicos.forEach((a, i) => {
    const casa = repisa.lugar(i)
    t.objeto(`m${a.n}`, casa.x, casa.y, casa.z, (g) => {
      const cuerpo = t.dentro(0, 0.17, 0, (p) => {
        p.rotation.x = -0.13
        t.caja(TAPA_X, CARA.alto + 0.14, 0.12, 0.05, claro, 0, CARA.alto / 2 + 0.05, 0).castShadow = false
        const cara = t.material('#ffffff', { map: t.tela(TELA[0], TELA[1], a.pinta, `m${a.n}`), roughness: 1, clearcoat: 0, specularIntensity: 0, transparent: true })
        const papel = t.lamina(CARA.ancho, CARA.alto, cara, 0, CARA.alto / 2 + 0.05, 0.063)
        papel.receiveShadow = false
        papel.name = 'papel'
        papel.visible = !a.vacio
      })
      cuerpo.name = 'cuerpo'
      const base = t.caja(TAPA_X + 0.12, 0.2, 0.66, 0.08, a.viejo ? pieViejo : pie, 0, 0.1, 0)
      base.name = 'base'
      g.add(t.sombra(0, 0.012, 0.05, 2.5, 1.5, 0.4))
    })
    const g = t.grupos.get(`m${a.n}`)!
    g.userData.casa = casa
    g.scale.setScalar(casa.talla)
  })

  // Los pedazos esperan guardados: salen cuando se cambia un código.
  t.objeto('pedazos', 0, 0, 0, (g) => {
    g.visible = false
    const cara = t.material('#ffffff', { roughness: 0.62, side: T.DoubleSide })
    cara.name = 'cara'
    for (const p of PEDAZOS) {
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length
      const cy = p.reduce((s, q) => s + q[1], 0) / p.length
      const forma = new T.Shape(p.map(([x, y]) => new T.Vector2((x - cx) * CARA.ancho, (y - cy) * CARA.alto)))
      const geo = new T.ExtrudeGeometry(forma, { depth: 0.1, bevelEnabled: false })
      const uv = geo.attributes.uv!
      const pos = geo.attributes.position!
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / CARA.ancho + cx, pos.getY(k) / CARA.alto + cy)
      const o = t.pon(geo, [cara, claro], (cx - 0.5) * CARA.ancho, cy * CARA.alto + 0.22, 0)
      o.userData.de = o.position.clone()
    }
  })

  const sol = new T.DirectionalLight(v.noche ? '#8ea2ff' : '#fff4e6', v.noche ? 0.5 : 2.1)
  sol.position.set(-7, 12, 10)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -17, right: 17, top: 11, bottom: -9, near: 1, far: 40 })
  t.escena.add(sol)
  if (v.noche) {
    const lampara = new T.PointLight('#ffc98c', 90, 26, 1.7)
    lampara.position.set(-3, 8, 7)
    t.escena.add(lampara)
  }
  return t
}

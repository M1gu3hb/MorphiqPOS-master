import * as T from 'three'

import type { Categoria } from '~/data/menu'
import { GIRO, Taller } from '~/maqueta/taller'

import { LAS_CATEGORIAS } from '~/data/estaciones'
import { EN_LA_REGLA } from '~/pase/muestra'
import { COMANDA, pintaFrente } from './comanda'
import { FRENTE, HOJA, PASE } from './medidas'
import { PLATOS } from './platos'

// EL PASE: la barra de acero donde sale la comida, con su riel de comandas y su luz. Cada estación es un carril de
// color que cae por el frente con su nombre; su comanda cuelga arriba y sus platillos esperan encima.

export type Carril = {
  g: T.Group
  /** Lo que se estira: la tira de color. */
  tira: T.Group
  frente: T.CanvasTexture
  color: T.MeshPhysicalMaterial
  viste: (nombre: string, color: string, ancho: number) => void
}
export type Hoja = { g: T.Group; tela: T.CanvasTexture; dobla: (edad: number) => void }
export type Pase = {
  taller: Taller
  carril: (id: string) => Carril
  hoja: (id: string) => Hoja
  platillos: ReadonlyMap<Categoria, { g: T.Group; sombra: T.Mesh }>
  /** El humito de cada platillo de la regla. */
  humos: ReadonlyMap<string, T.Mesh>
  bocina: { g: T.Group; ondas: readonly T.Mesh[] }
  quita: (o: T.Object3D) => void
}

function estructura(t: Taller) {
  const acero = t.material('#e4e6ec', { metalness: 0.32, roughness: 0.36, clearcoat: 0.35 })
  const claro = t.material('#f6f3ee', { roughness: 0.5, clearcoat: 0.3 })
  const { ancho, fondo, alto } = PASE
  // La barra y su frente de azulejo.
  t.caja(ancho, 0.3, fondo, 0.13, acero, 0, -0.15, 0)
  t.caja(ancho - 0.5, 0.82, fondo - 0.5, 0.1, claro, 0, -0.66, 0)
  const junta = t.material('#d9d4cc', { roughness: 0.9, clearcoat: 0 })
  for (let x = -ancho / 2 + 0.85; x < ancho / 2 - 0.5; x += 0.6) t.caja(0.02, 0.66, 0.02, 0.005, junta, x, -0.68, fondo / 2 - 0.25)
  t.caja(ancho - 0.7, 0.02, 0.02, 0.005, junta, 0, -0.7, fondo / 2 - 0.25)
  // Los postes, la repisa de arriba con su luz y el riel.
  for (const x of [-1, 1]) {
    t.tubo(0.085, 0.085, alto, acero, (x * (ancho - 0.5)) / 2, alto / 2, -0.62)
    t.tubo(0.17, 0.19, 0.07, acero, (x * (ancho - 0.5)) / 2, 0.03, -0.62)
  }
  t.caja(ancho, 0.17, 1.5, 0.08, acero, 0, alto, -0.72)
  t.caja(ancho - 0.9, 0.05, 0.16, 0.02, t.luz('#ffe2ae', t.noche ? 1.7 : 1.15), 0, alto - 0.11, -0.95).castShadow = false
  const riel = t.material('#c3c8d3', { metalness: 0.65, roughness: 0.28, clearcoat: 0.4 })
  t.caja(ancho - 0.36, 0.24, 0.14, 0.06, riel, 0, PASE.riel, -0.2)
  t.tubo(0.055, 0.055, ancho - 0.36, t.material('#f2f4f8', { metalness: 0.6, roughness: 0.25 }), 0, PASE.riel - 0.1, -0.12).rotation.z = GIRO
}

function hacerCarril(t: Taller): Carril {
  const lienzo = document.createElement('canvas')
  lienzo.width = 768
  lienzo.height = 192
  const frente = new T.CanvasTexture(lienzo)
  frente.colorSpace = T.SRGBColorSpace
  frente.anisotropy = 8
  const color = t.material('#ffffff', { roughness: 0.78, clearcoat: 0.05, specularIntensity: 0.4 })
  const cara = t.material('#ffffff', { map: frente, roughness: 0.92, clearcoat: 0, specularIntensity: 0.15, transparent: true, emissive: '#ffffff', emissiveMap: frente, emissiveIntensity: t.noche ? 0.62 : 0 }) // de noche el nombre no se apaga
  let tira!: T.Group
  let escrito = ''
  const g = t.dentro(0, 0, 0, () => {
    tira = t.dentro(0, 0, 0, () => {})
  })
  const viste = (nombre: string, tono: string, ancho: number) => {
    const suyo = `${nombre} ${tono} ${ancho.toFixed(3)}`
    if (suyo === escrito) return
    escrito = suyo
    // Con toda la luz encima se aclara: así queda igual que su muestra.
    color.color.set(tono).multiplyScalar(t.noche ? 1 : 0.76)
    for (const o of [...tira.children]) {
      tira.remove(o)
      if (o instanceof T.Mesh) o.geometry.dispose()
    }
    const w = ancho - 0.22
    const nuevas = t.dentro(0, 0, 0, () => {
      const fondo = PASE.fondo
      t.caja(w, 0.07, fondo - 0.34, 0.03, color, 0, 0.03, 0.14).castShadow = false
      // Cae por el frente, con su orilla redonda.
      t.tubo(0.09, 0.09, w, color, 0, -0.025, fondo / 2 + 0.005, 28).rotation.z = GIRO
      t.caja(w, FRENTE + 0.1, 0.07, 0.03, color, 0, -FRENTE / 2 - 0.02, fondo / 2 + 0.06)
      lienzo.width = Math.round(((w - 0.08) / FRENTE) * 192)
      frente.dispose()
      pintaFrente(lienzo.getContext('2d')!, lienzo.width, lienzo.height, nombre, tono)
      frente.needsUpdate = true
      t.lamina(w - 0.08, FRENTE - 0.06, cara, 0, -FRENTE / 2 - 0.03, fondo / 2 + 0.098)
    })
    nuevas.removeFromParent()
    tira.add(...nuevas.children)
  }
  return { g, tira, frente, color, viste }
}

function hacerHoja(t: Taller): Hoja {
  const lienzo = document.createElement('canvas')
  lienzo.width = COMANDA.ancho
  lienzo.height = COMANDA.alto
  const tela = new T.CanvasTexture(lienzo)
  tela.colorSpace = T.SRGBColorSpace
  tela.anisotropy = 8
  const forma = new T.PlaneGeometry(HOJA.ancho, HOJA.alto, 8, 30)
  const p = forma.attributes.position!
  const quieta = Float32Array.from(p.array)
  const dobla = (edad: number) => {
    // Vieja, se enrosca por abajo y por las orillas.
    const fuerza = 0.1 + Math.max(0, edad - 0.3) * 0.22
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [quieta[i * 3]!, quieta[i * 3 + 1]!]
      const baja = 0.5 - y / HOJA.alto
      const lado = Math.abs(x / HOJA.ancho) * 2
      p.setZ(i, Math.pow(Math.max(0, baja - 0.35), 2) * fuerza * 4.4 + lado * lado * baja * Math.max(0, edad - 0.6) * 0.12)
      p.setY(i, y + Math.pow(Math.max(0, baja - 0.5), 2) * Math.max(0, edad - 0.6) * 0.34)
    }
    p.needsUpdate = true
    forma.computeVertexNormals()
  }
  dobla(0)
  const g = t.dentro(0, PASE.riel - 0.06, 0, () => {
    const o = t.pon(forma, t.material('#d3d3d3', { map: tela, roughness: 0.95, clearcoat: 0, specularIntensity: 0.12, alphaTest: 0.5, side: T.DoubleSide }), 0, -HOJA.alto / 2, 0)
    o.castShadow = true
  })
  return { g, tela, dobla }
}

/** Tres hilos de vapor que se pierden hacia arriba. */
function humo(t: Taller) {
  const tela = t.tela(256, 300, (c, w, h) => {
    c.lineCap = 'round'
    for (const [x, k] of [[0.26, 0.8], [0.5, 1], [0.74, 0.86]] as const) {
      for (let i = 0; i < 44; i++) {
        const s = i / 44
        const y = h * (0.97 - s * 0.92 * k)
        c.fillStyle = `rgba(255,255,255,${0.5 * Math.sin(Math.PI * Math.min(1, s * 1.05))})`
        c.beginPath()
        c.arc(w * x + Math.sin(s * 6.4 + x * 5) * 15, y, 9 + s * 7, 0, 7)
        c.fill()
      }
    }
  })
  const o = t.lamina(1, 1.18, new T.MeshBasicMaterial({ map: tela, transparent: true, depthWrite: false, toneMapped: false }), 0, 0, 0)
  o.renderOrder = 4
  o.receiveShadow = false
  return o
}

function hacerBocina(t: Taller) {
  const ondas: T.Mesh[] = []
  const g = t.dentro(0, PASE.alto + 0.08, -0.55, () => {
    t.caja(1.5, 1.5, 0.95, 0.3, t.material('#23203a', { roughness: 0.42, clearcoat: 0.5 }), 0, 0.76, 0)
    t.tubo(0.56, 0.56, 0.06, t.material('#ff7a45', { roughness: 0.4, clearcoat: 0.5 }), 0, 0.76, 0.47).rotation.x = GIRO
    t.tubo(0.46, 0.46, 0.08, t.material('#33304c', { roughness: 0.8 }), 0, 0.76, 0.48).rotation.x = GIRO
    t.pon(new T.SphereGeometry(0.2, 28, 16), t.material('#ff7a45', { roughness: 0.35, clearcoat: 0.6 }), 0, 0.76, 0.48).scale.z = 0.5
    for (const [i, r] of [1.05, 1.4, 1.75].entries()) {
      const o = t.pon(new T.TorusGeometry(r, 0.05, 10, 60, 1.25), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95 - i * 0.24, toneMapped: false }), 0, 0.76, 0.3)
      o.rotation.z = Math.PI - 0.62
      o.castShadow = o.receiveShadow = false
      ondas.push(o)
    }
  })
  return { g, ondas }
}

function alumbra(t: Taller) {
  const sol = new T.DirectionalLight(t.noche ? '#9aa4ff' : '#fff4e6', t.noche ? 0.7 : 1.75)
  sol.position.set(-7, 11, 13)
  sol.castShadow = !t.noche
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 7, bottom: -6, near: 1, far: 36 })
  t.escena.add(sol)
  // La luz caliente del pase, la que mantiene la comida.
  for (const x of [-4.2, 0, 4.2]) {
    const l = new T.PointLight('#ffc98a', t.noche ? 24 : 3, 9, 1.7)
    l.position.set(x, t.noche ? 3 : 1.7, 2.2)
    t.escena.add(l)
  }
}

export function armarPase(noche: boolean): Pase {
  const t = new Taller(noche)
  estructura(t)
  const carriles = new Map<string, Carril>()
  const hojas = new Map<string, Hoja>()
  const platillos = new Map<Categoria, { g: T.Group; sombra: T.Mesh }>()
  for (const c of LAS_CATEGORIAS) {
    const g = t.dentro(0, 0.07, 0, () => PLATOS[c](t))
    platillos.set(c, { g, sombra: t.sombra(0, 0.075, 0, 1.75, 1.2, 0.5) })
  }
  const humos = new Map(EN_LA_REGLA.map((r) => [r.id as string, humo(t)]))
  const bocina = hacerBocina(t)
  alumbra(t)
  const saca = <X>(mapa: Map<string, X>, id: string, hace: () => X) => {
    const ya = mapa.get(id)
    if (ya) return ya
    const nuevo = hace()
    mapa.set(id, nuevo)
    return nuevo
  }
  return {
    taller: t,
    carril: (id) => saca(carriles, id, () => hacerCarril(t)),
    hoja: (id) => saca(hojas, id, () => hacerHoja(t)),
    platillos,
    humos,
    bocina,
    quita: (o) => o.removeFromParent(),
  }
}

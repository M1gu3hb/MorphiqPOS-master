import * as T from 'three'

import { billete, gafete, moneda, pintaGafete, precio, tarjeta, telefono } from './cuenta-cosas'
import { DENOMINACIONES, LUGARES, lugarDeMoneda, type Gafete, type Lugar, type Redonda } from './cuenta-lugares'
import { PAPEL } from './cuenta-papel'
import { Taller } from './taller'

// LA MESA CON LA CUENTA (P03): una mesa redonda y, de pie, la tablita con su pinza donde se lleva la cuenta. Al pie cae lo
// que cambió (maqueta/cuenta-cosas.ts). Medidas y lugares, en maqueta/cuenta-lugares.ts.

const LATON = '#e2ab49'
const PLATA = '#d5d9e0'
const TABLILLA = '#ec5f2a'
const TACO = '#bf4b20'
const TABLA = { ancho: 4.3, grueso: 0.26, x: -0.35, recarga: -0.17 } as const
const ANCHO_HOJA = 3.62
/** Alto de la tablita; en teléfono, más baja. */
const ALTA = 5.62
const BAJA = 4.26

export type EnLaMesa = Readonly<{ g: T.Group; sombra: T.Mesh; en: Lugar }>
export type Mesa = Readonly<{
  taller: Taller
  /** El lienzo del papel: se pinta y se avisa. */
  papel: T.CanvasTexture
  /** Cada cosa del pie, con su sombra. */
  piezas: ReadonlyMap<string, EnLaMesa>
  gafete: (de: Gafete) => void
}>

export function alumbra(t: Taller) {
  const sol = new T.DirectionalLight(t.noche ? '#9aa4ff' : '#fff4e6', t.noche ? 0.7 : 1.9)
  sol.position.set(-6, 10, 12)
  // De noche alumbran las lámparas: la del sol dejaría una orilla dura en la mesa.
  sol.castShadow = !t.noche
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 })
  t.escena.add(sol)
  if (!t.noche) return
  for (const [x, y, z, fuerza] of [[-1, 6.4, 6, 78], [4.2, 4.6, 4, 24]] as const) {
    const l = new T.PointLight('#ffcf9a', fuerza, 18, 1.8)
    l.position.set(x, y, z)
    t.escena.add(l)
  }
}

/** Redonda, con el canto boleado. */
export function mesaRedonda(t: Taller, { x, z, r }: Redonda) {
  const canto = [[-0.34, -0.42], [-0.16, -0.38], [-0.04, -0.3], [0, -0.21], [-0.04, -0.12], [-0.16, -0.04], [-0.34, 0]] as const
  const perfil = [new T.Vector2(0, -0.42), ...canto.map(([a, y]) => new T.Vector2(r + a, y)), new T.Vector2(0, 0)]
  t.pon(new T.LatheGeometry(perfil, 160), t.material('#f6ecdd', { side: T.DoubleSide }), x, 0, z)
}

/** El papel cuelga de la pinza; abajo se despega un poquito. */
function hoja(t: Taller, arriba: number) {
  const alto = (ANCHO_HOJA * PAPEL.alto) / PAPEL.ancho
  const forma = new T.PlaneGeometry(ANCHO_HOJA, alto, 1, 40)
  const p = forma.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const baja = 0.5 - p.getY(i) / alto
    p.setZ(i, 0.04 + Math.pow(Math.max(0, baja - 0.2), 2) * 0.95)
  }
  forma.computeVertexNormals()
  const tela = t.tela(PAPEL.ancho, PAPEL.alto, () => {})
  t.pon(forma, t.material('#ffffff', { map: tela, roughness: 0.92, clearcoat: 0, alphaTest: 0.5, side: T.DoubleSide }), 0, arriba - alto / 2, TABLA.grueso / 2).name = 'papel'
  return tela
}

function pinza(t: Taller, arriba: number) {
  t.dentro(0, 0, 0, (g) => {
    g.name = 'pinza'
    const laton = t.material(LATON, { metalness: 0.5, roughness: 0.32, clearcoat: 0.3 })
    t.caja(1.9, 0.42, 0.24, 0.1, laton, 0, arriba - 0.12, TABLA.grueso / 2 + 0.12)
    t.caja(1.3, 0.2, 0.34, 0.09, laton, 0, arriba + 0.1, TABLA.grueso / 2 + 0.16)
    t.pon(new T.TorusGeometry(0.2, 0.055, 14, 40), t.material(PLATA, { metalness: 0.7, roughness: 0.28 }), 0, arriba + 0.34, TABLA.grueso / 2 + 0.08).rotation.x = 0.2
  })
}

/** De pie, recargada en su taco. Contesta el lienzo de su papel. */
function tablita(t: Taller, alta: number): T.CanvasTexture {
  let papel: T.CanvasTexture | undefined
  t.dentro(TABLA.x, 0, 0, () => {
    t.caja(3.1, 0.5, 1.5, 0.16, t.material(TACO, { roughness: 0.5, clearcoat: 0.25 }), 0, 0.25, 0.1)
    t.dentro(0, 0.2, 0, (g) => {
      g.rotation.x = TABLA.recarga
      t.caja(TABLA.ancho, alta, TABLA.grueso, 0.13, t.material(TABLILLA, { roughness: 0.72, clearcoat: 0.1, specularIntensity: 0.4 }), 0, alta / 2, 0)
      papel = hoja(t, alta - 0.28)
      pinza(t, alta - 0.28)
    })
  })
  return papel!
}

/** Todo lo que puede caer al pie, ya en su lugar. Lo que no toca, quien la usa lo esconde. */
function cosas(t: Taller) {
  const piezas = new Map<string, EnLaMesa>()
  const pon = (id: string, en: Lugar, giro: number, [ancho, fondo]: readonly [number, number], arma: (t: Taller) => void) => {
    const g = t.dentro(en.x, en.y, en.z, (x) => {
      x.rotation.y = giro
      arma(t)
    })
    g.name = id
    piezas.set(id, { g, sombra: t.sombra(en.x, 0.008, en.z + 0.05, ancho, fondo, 0.5), en })
  }
  pon('precio', LUGARES.precio, -0.26, [2.9, 1.7], precio)
  pon('gafete', LUGARES.gafete, -0.26, [2.9, 1.7], gafete)
  pon('transferencia', LUGARES.transferencia, -0.24, [2.4, 1.8], telefono)
  pon('tarjeta', LUGARES.tarjeta, -0.34, [2.9, 1.9], tarjeta)
  pon('efectivo', LUGARES.efectivo, 0.1, [3.1, 1.6], billete)
  for (const d of DENOMINACIONES) for (let i = 0; i < d.caben; i++) pon(`moneda-${d.valor}-${i}`, lugarDeMoneda(0, 1), -0.14, [1.5, 0.9], () => moneda(t, d))
  return piezas
}

export function armarMesa(noche: boolean, mesa: Redonda): Mesa {
  const t = new Taller(noche)
  const chica = mesa.r < 5
  mesaRedonda(t, mesa)
  t.sombra(TABLA.x + (chica ? 0.3 : 0.1), 0.006, 0.15, chica ? 4.9 : 6.6, chica ? 2.8 : 3.4, 0.5)
  const papel = tablita(t, mesa.baja ? BAJA : ALTA)
  const piezas = cosas(t)
  alumbra(t)
  return { taller: t, papel, piezas, gafete: (de) => t.repinta('gafete', pintaGafete(de)) }
}

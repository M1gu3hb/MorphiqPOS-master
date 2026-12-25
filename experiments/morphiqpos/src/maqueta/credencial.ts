import * as T from 'three'

import { CREDENCIAL } from './credencial-pintada'
import { Taller } from './taller'

// LA CREDENCIAL (P10): una tarjeta de plástico con su ranura, el broche de metal y la cinta de donde cuelga. Todo cuelga de un
// punto muy arriba, fuera de la vista: así se mece entera. Su cara y su vuelta son telas (maqueta/credencial-pintada.ts).

const ANCHO = 2.2
const ALTO = (ANCHO * CREDENCIAL.alto) / CREDENCIAL.ancho
const GRUESO = 0.06
const ESQUINA = 0.17
const RANURA = { ancho: 0.52, alto: 0.12, baja: 0.17 } as const
/** De la tarjeta a donde cuelga. */
export const LARGO_CINTA = 7
const PLATA = '#d5d9e0'

export type Credencial = Readonly<{
  taller: Taller
  /** Lo que se mece. */
  colgada: T.Group
  /** Lo que se voltea. */
  tarjeta: T.Group
  frente: T.CanvasTexture
  vuelta: T.CanvasTexture
  /** La cinta es del color del puesto. */
  cinta: T.MeshPhysicalMaterial
}>

function redondo(s: T.Path, x: number, y: number, w: number, h: number, r: number) {
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}
/** El contorno, con la ranura por donde pasa el broche. */
function contorno() {
  const s = redondo(new T.Shape(), -ANCHO / 2, -ALTO, ANCHO, ALTO, ESQUINA) as T.Shape
  s.holes.push(redondo(new T.Path(), -RANURA.ancho / 2, -RANURA.baja - RANURA.alto, RANURA.ancho, RANURA.alto, RANURA.alto / 2 - 0.001))
  return s
}
/** Una cara con su dibujo, del mismo contorno. */
function cara(t: Taller, tela: T.Texture, atras: boolean) {
  const forma = new T.ShapeGeometry(contorno(), 16)
  const [p, uv] = [forma.getAttribute('position'), forma.getAttribute('uv')]
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / ANCHO + 0.5, p.getY(i) / ALTO + 1)
  const o = t.pon(forma, t.material('#e4e4e4', { map: tela, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, specularIntensity: 0.3 }), 0, 0, (GRUESO / 2 + 0.013) * (atras ? -1 : 1))
  if (atras) o.rotation.y = Math.PI
  o.castShadow = o.receiveShadow = false
}

function broche(t: Taller, cinta: T.Material) {
  const plata = t.material(PLATA, { metalness: 0.72, roughness: 0.26, clearcoat: 0.3 })
  // La lengüeta pasa por la ranura.
  t.caja(0.4, 0.5, 0.17, 0.05, t.material('#f4f1ea', { roughness: 0.3, clearcoat: 0.5 }), 0, 0.02, 0)
  t.caja(0.46, 0.2, 0.25, 0.07, plata, 0, 0.27, 0)
  t.pon(new T.TorusGeometry(0.17, 0.042, 14, 40), plata, 0, 0.5, 0)
  t.caja(0.46, 0.3, 0.13, 0.05, plata, 0, 0.78, 0)
  // Las dos tiras se abren hacia arriba.
  for (const lado of [-1, 1]) {
    const tira = t.caja(0.34, LARGO_CINTA, 0.035, 0.012, cinta, lado * 0.42, 0.86 + LARGO_CINTA / 2, -0.03 * lado)
    tira.rotation.z = -lado * 0.105
    tira.rotation.y = lado * 0.22
  }
}

function alumbra(t: Taller) {
  const sol = new T.DirectionalLight(t.noche ? '#c9ceff' : '#fff4e6', t.noche ? 1.1 : 1.9)
  sol.position.set(-5, 6, 12)
  sol.castShadow = true
  sol.shadow.mapSize.set(1024, 1024)
  sol.shadow.radius = 9
  sol.shadow.blurSamples = 16
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 })
  t.escena.add(sol)
  // La pared de atrás no se ve: sólo recibe la sombra.
  const pared = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ color: '#0d1140', opacity: t.noche ? 0.42 : 0.2 }))
  pared.position.z = -1.5
  pared.receiveShadow = true
  t.escena.add(pared)
}

export function armarCredencial(noche: boolean, color: string): Credencial {
  const t = new Taller(noche)
  const cinta = t.material(color, { roughness: 0.8, clearcoat: 0 })
  const [frente, vuelta] = [0, 1].map(() => t.tela(CREDENCIAL.ancho, CREDENCIAL.alto, () => {}))
  let tarjeta: T.Group | undefined
  // El cero es la orilla de arriba de la tarjeta.
  const colgada = t.dentro(0, LARGO_CINTA, 0, () => {
    t.dentro(0, -LARGO_CINTA, 0, () => {
      broche(t, cinta)
      tarjeta = t.dentro(0, 0, 0, () => {
        t.placa(contorno(), GRUESO - 0.02, 0.012, t.material('#fdfbf7', { roughness: 0.4, clearcoat: 0.4 }), 0, 0, -(GRUESO - 0.02) / 2)
        cara(t, frente, false)
        cara(t, vuelta, true)
      })
    })
  })
  alumbra(t)
  return { taller: t, colgada, tarjeta: tarjeta!, frente, vuelta, cinta }
}
/** El centro de la tarjeta, para mirarla. */
export const CENTRO = -ALTO / 2

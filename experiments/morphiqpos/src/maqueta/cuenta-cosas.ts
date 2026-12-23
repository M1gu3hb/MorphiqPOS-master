import * as T from 'three'

import { pesos, PRECIO } from '~/data/cuenta-de-cien'

import { DENOMINACIONES, GAFETES, type Gafete } from './cuenta-lugares'
import { GIRO, type Taller } from './taller'

// LO QUE CAE AL PIE DE LA CUENTA (P03): las monedas de la propina, el precio de la carta, el gafete del puesto y con qué se
// paga. Cada cosa se arma parada en el cero; dónde va lo dice maqueta/cuenta.ts.

const TINTA = '#17131f'
const CREMA = '#fbf3e6'
const LETRA = 'Geist, sans-serif'
type Pinta = (c: CanvasRenderingContext2D, w: number, h: number) => void

/** Lo que lleva letras o dibujo: mate y sin brillo, para que su color no se lave con la luz. */
const pintada = (t: Taller, map: T.Texture, mas: T.MeshPhysicalMaterialParameters = {}) => t.material('#d9d9d9', { map, roughness: 0.95, clearcoat: 0, specularIntensity: 0.15, ...mas })

export function moneda(t: Taller, { valor, radio, oro }: (typeof DENOMINACIONES)[number]) {
  const cara = t.tela(256, 256, (c, w) => {
    const [aro, centro] = oro ? ['#d8921f', '#e6e9f0'] : ['#c9cfdb', '#e0a033']
    c.fillStyle = aro
    c.fillRect(0, 0, w, w)
    c.fillStyle = centro
    c.beginPath()
    c.arc(w / 2, w / 2, w * 0.34, 0, 7)
    c.fill()
    c.strokeStyle = '#00000022'
    c.lineWidth = 5
    c.stroke()
    c.fillStyle = '#2c210c'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `600 ${valor < 100 ? 78 : valor === 1000 ? 86 : 100}px ${LETRA}`
    c.fillText(valor < 100 ? `${valor}¢` : pesos(valor), w / 2, w * 0.535)
  })
  const canto = t.material(oro ? '#d9a23c' : '#c3c8d1', { metalness: 0.6, roughness: 0.34 })
  t.dentro(0, radio, 0, (g) => {
    g.rotation.x = -0.3
    const o = t.pon(new T.CylinderGeometry(radio, radio, 0.12, 56), [canto, pintada(t, cara), canto])
    // Su cara mira al frente y se lee derecha.
    o.rotation.x = GIRO
    o.geometry.rotateY(GIRO)
  })
}

/** Una tarjetita que se para sola: su cara, pintada. */
function parada(t: Taller, ancho: number, alto: number, color: string, pinta: Pinta, nombre?: string) {
  const tela = t.tela(Math.round(ancho * 360), Math.round(alto * 360), pinta, nombre)
  t.dentro(0, 0, 0, (g) => {
    g.rotation.x = -0.24
    t.caja(ancho, alto, 0.07, 0.034, color, 0, alto / 2, 0)
    t.lamina(ancho - 0.03, alto - 0.03, pintada(t, tela, { transparent: true }), 0, alto / 2, 0.038).receiveShadow = false
  })
}

export const precio = (t: Taller) =>
  parada(t, 2.1, 1.5, '#1c2a63', (c, w, h) => {
    c.fillStyle = CREMA
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    c.font = `500 ${h * 0.13}px ${LETRA}`
    c.fillText('En la carta', w / 2, h * 0.27)
    c.font = `300 ${h * 0.5}px ${LETRA}`
    c.fillText(pesos(PRECIO), w / 2, h * 0.79)
  })

/** En blanco: se pinta al saber de quién es. */
export const gafete = (t: Taller) => parada(t, 2.1, 1.42, '#ffffff', () => {}, 'gafete')
export const pintaGafete =
  (de: Gafete): Pinta =>
  (c, w, h) => {
    c.fillStyle = GAFETES[de]
    c.beginPath()
    c.roundRect(0, 0, w, h * 0.3, [36, 36, 0, 0])
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.roundRect(w * 0.4, h * 0.1, w * 0.2, h * 0.09, 20)
    c.fill()
    c.fillStyle = TINTA
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `500 ${h * 0.27}px ${LETRA}`
    c.fillText(de, w / 2, h * 0.64)
  }

export function tarjeta(t: Taller) {
  const cara = t.tela(860, 540, (c, w, h) => {
    const d = c.createLinearGradient(0, 0, w, h)
    d.addColorStop(0, '#2a55f0')
    d.addColorStop(1, '#1230b4')
    c.fillStyle = d
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#e9c26a'
    c.beginPath()
    c.roundRect(70, 170, 128, 100, 20)
    c.fill()
    c.fillStyle = '#ffffffcc'
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.fillRect(70 + i * 178 + j * 34, 350, 20, 20)
    c.fillStyle = '#ffffff55'
    c.beginPath()
    c.arc(w - 150, 120, 56, 0, 7)
    c.arc(w - 90, 120, 56, 0, 7)
    c.fill()
  })
  t.dentro(0, 0, 0, (g) => {
    g.rotation.x = -0.34
    t.caja(1.84, 1.16, 0.06, 0.03, '#2447c9', 0, 0.58, 0)
    t.lamina(1.8, 1.12, pintada(t, cara), 0, 0.58, 0.034)
  })
}

export function billete(t: Taller) {
  const cara = t.tela(920, 440, (c, w, h) => {
    c.fillStyle = '#a81f3f'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ffffff66'
    c.lineWidth = 12
    c.strokeRect(26, 26, w - 52, h - 52)
    c.fillStyle = '#ffffff40'
    c.beginPath()
    c.ellipse(w * 0.3, h / 2, 148, 124, 0, 0, 7)
    c.fill()
    c.fillStyle = '#ffffffee'
    c.font = `600 180px ${LETRA}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('100', w * 0.72, h * 0.53)
  })
  // Un poco curvo, como quien lo acaba de sacar de la bolsa.
  const ancho = 2.2
  const forma = new T.PlaneGeometry(ancho, 1.06, 24, 1)
  const p = forma.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / ancho + 0.5) * Math.PI) * 0.16)
  forma.computeVertexNormals()
  t.dentro(0, 0, 0, (g) => {
    g.rotation.x = -0.5
    t.pon(forma, pintada(t, cara, { side: T.DoubleSide }), 0, 0.53, 0)
  })
}

export function telefono(t: Taller) {
  const cara = t.tela(420, 860, (c, w, h) => {
    const d = c.createLinearGradient(0, 0, w, h)
    d.addColorStop(0, '#f7f4ff')
    d.addColorStop(0.55, '#b9a4ff')
    d.addColorStop(1, '#7c4dff')
    c.fillStyle = d
    c.fillRect(0, 0, w, h)
    c.fillStyle = TINTA
    c.textAlign = 'center'
    c.font = `500 58px ${LETRA}`
    c.fillText('SPEI', w / 2, 200)
    c.font = `300 150px ${LETRA}`
    c.fillText(pesos(PRECIO), w / 2, 440)
    c.beginPath()
    c.roundRect(60, h - 190, w - 120, 104, 52)
    c.fill()
  })
  t.dentro(0, 0, 0, (g) => {
    g.rotation.x = -0.24
    t.caja(1.36, 2.7, 0.16, 0.078, TINTA, 0, 1.35, 0)
    t.lamina(1.24, 2.56, new T.MeshBasicMaterial({ map: cara, toneMapped: false }), 0, 1.35, 0.083)
  })
}

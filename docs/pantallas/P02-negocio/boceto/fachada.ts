import * as T from 'three'

import type { Vestido } from '~/maqueta/escena'
import { insumos, letrero, salon } from '~/maqueta/objetos'
import { encaja, GIRO, Taller } from '~/maqueta/taller'

// LA FACHADA (boceto de P02). El mismo restaurante de la portada, visto desde la calle: el mismo letrero, las mismas
// sillas y los mismos colores de la paleta. Lo que se escribe en la pantalla se lee aquí: el nombre y el logo en el
// letrero, el número en la placa de la entrada y la dirección en el canto de la banqueta.

const MURO = '#f7efe3'
const LETRA = 'Geist, sans-serif'
const TINTA = '#1b1a22'

export type VestidoFachada = Vestido & {
  /** Las luces prendidas aunque la pantalla esté en claro: al mover la hora en que cambia el día. */
  prendida?: boolean
  /** Sin letras: para la versión ligera, que las pone encima. */
  enBlanco?: boolean
}

/** «Orizaba 118» → calle y número, para la placa. */
export function calleYNumero(direccion: string) {
  const m = /^(.*?)[\s,]+(?:n[úu]m\.?\s*|#\s*)?(\d+[\w-]*)\b/.exec(direccion.trim())
  return m ? { calle: m[1]!, numero: m[2]! } : { calle: direccion.split(',')[0]!.trim(), numero: '' }
}

/** Parte el nombre en dos renglones parejos. */
export function enDos(nombre: string) {
  const palabras = nombre.split(' ')
  let corte = 1
  let peor = Infinity
  for (let i = 1; i < palabras.length; i++) {
    const largo = Math.max(palabras.slice(0, i).join(' ').length, palabras.slice(i).join(' ').length)
    if (largo < peor) [peor, corte] = [largo, i]
  }
  return [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')]
}

/**
 * Lo pintado del letrero. Igual que el de la portada mientras el nombre quepa bien; un nombre larguísimo se parte en dos
 * renglones en vez de quedar chiquito, y un logo muy ancho va arriba del nombre, de lado a lado.
 */
function cara(t: Taller, { noche, prendida, tono, nombre, logo, soloLogo, enBlanco }: VestidoFachada) {
  return t.tela(1400, 300, (c, w, h) => {
    c.fillStyle = tono.letrero
    c.fillRect(0, 0, w, h)
    if (enBlanco) return
    if (soloLogo && logo) return encaja(c, logo, 60, 14, w - 120, h - 28)
    c.fillStyle = noche || prendida ? '#ffe2b0' : '#fff6e6'
    c.textBaseline = 'middle'
    const ancho = (s: string, talla: number) => {
      c.font = `500 ${talla}px ${LETRA}`
      return c.measureText(s).width
    }
    const cabeEn = (s: string, talla: number, cabe: number) => Math.min(talla, (talla * cabe) / Math.max(1, ancho(s, talla)))
    const forma = logo ? logo.width / logo.height : 0
    if (logo && forma > 3) {
      encaja(c, logo, 90, 34, w - 180, 112)
      const talla = cabeEn(nombre, 104, w - 180)
      c.fillText(nombre, (w - ancho(nombre, talla)) / 2, 218)
      return
    }
    const alto = logo ? 200 : 0
    const lado = alto * Math.min(3, Math.max(1, forma))
    const aire = logo ? 34 : 0
    const cabe = w - 120 - lado - aire
    let renglones = [nombre]
    let talla = cabeEn(nombre, 158, cabe)
    if (talla < 84 && nombre.includes(' ')) {
      renglones = enDos(nombre)
      talla = Math.min(...renglones.map((r) => cabeEn(r, 104, cabe)))
    }
    const largo = Math.max(...renglones.map((r) => ancho(r, talla)))
    const x = (w - largo - lado - aire) / 2
    if (logo) encaja(c, logo, x, 50, lado, alto)
    renglones.forEach((r, i) => c.fillText(r, x + lado + aire, h / 2 + 8 + (i - (renglones.length - 1) / 2) * talla * 1.16))
  })
}

function banqueta(t: Taller, { noche, direccion, enBlanco }: VestidoFachada) {
  t.caja(11, 0.5, 6.4, 0.24, '#fffaf2', 0, -0.25, 0.35)
  const losas = t.tela(1100, 320, (c, w, h) => {
    c.fillStyle = '#e9dcc8'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = 'rgba(120,92,62,.26)'
    c.lineWidth = 3
    for (let i = 1; i < 9; i++) c.strokeRect((i * w) / 9, -4, 0.01, h + 8)
    c.strokeRect(-4, h * 0.52, w + 8, 0.01)
  })
  t.lamina(10.5, 3.1, t.material('#ffffff', { map: losas, roughness: 0.7 }), 0, 0.004, 1.75).rotation.x = -GIRO
  if (!direccion || enBlanco) return
  const canto = t.tela(2000, 120, (c, w, h) => {
    c.fillStyle = noche ? '#ffe8cf' : '#5a4a3c'
    c.font = `500 84px ${LETRA}`
    c.textBaseline = 'middle'
    c.fillText(direccion, 4, h / 2 + 4, w - 8)
  })
  t.lamina(6, 0.36, new T.MeshBasicMaterial({ map: canto, transparent: true, toneMapped: false }), -2.05, -0.25, 3.562).receiveShadow = false
}

const redondo = (x0: number, y0: number, x1: number, y1: number, r: number, p: T.Path) => {
  p.moveTo(x0, y0)
  p.lineTo(x1, y0)
  p.lineTo(x1, y1 - r)
  p.quadraticCurveTo(x1, y1, x1 - r, y1)
  p.lineTo(x0 + r, y1)
  p.quadraticCurveTo(x0, y1, x0, y1 - r)
  p.closePath()
  return p
}

/** De dónde a dónde: el aparador y la puerta. */
const VIDRIO = { x0: -4.05, x1: 0.15, y0: 0.86, y1: 2.8 }
const PUERTA = { x0: 2.2, x1: 3.8, y1: 2.72 }

function local(t: Taller, { tono, noche, prendida }: VestidoFachada) {
  const luz = noche || !!prendida
  // La puerta entra por abajo del contorno; el aparador es un hueco.
  const frente = new T.Shape([new T.Vector2(-4.7, 0), new T.Vector2(PUERTA.x0, 0), new T.Vector2(PUERTA.x0, PUERTA.y1), new T.Vector2(PUERTA.x1, PUERTA.y1), new T.Vector2(PUERTA.x1, 0), new T.Vector2(4.7, 0), new T.Vector2(4.7, 3.93)])
  frente.quadraticCurveTo(4.7, 4.15, 4.48, 4.15)
  frente.lineTo(-4.48, 4.15)
  frente.quadraticCurveTo(-4.7, 4.15, -4.7, 3.93)
  frente.holes.push(redondo(VIDRIO.x0, VIDRIO.y0, VIDRIO.x1, VIDRIO.y1, 0.14, new T.Path()))
  t.placa(frente, 0.2, 0.04, MURO, 0, 0, -0.24)
  // Los costados, el fondo y la azotea.
  t.caja(0.26, 4.1, 2.4, 0.06, MURO, -4.6, 2.05, -1.4)
  t.caja(0.26, 4.1, 2.4, 0.06, MURO, 4.6, 2.05, -1.4)
  t.caja(9.4, 4.1, 0.24, 0.06, MURO, 0, 2.05, -2.62)
  t.caja(9.2, 0.16, 2.4, 0.04, '#e6d6bf', 0, 3.72, -1.4)
  const adentro = luz ? new T.MeshBasicMaterial({ color: new T.Color('#e79a52'), toneMapped: false }) : t.material(tono.cocina, { roughness: 0.9 })
  t.lamina(9.1, 3.7, adentro, 0, 1.85, -2.46)
  t.lamina(9.1, 2.3, t.material('#d9c3a4'), 0, 0.02, -1.35).rotation.x = -GIRO

  // Lo de adentro que se alcanza a ver: la repisa de la portada y tres lámparas.
  insumos(t)
  const repisa = t.grupos.get('insumos')
  if (repisa) {
    repisa.position.set(-2.1, 1.08, -2.2)
    repisa.scale.setScalar(0.95)
  }
  const pantalla = t.material(tono.silla, { roughness: 0.35, clearcoat: 0.6, side: T.DoubleSide })
  for (const x of [-3.3, -1.95, -0.6]) {
    t.tubo(0.02, 0.02, 1.4, TINTA, x, 2.8, -0.8)
    t.torno([[0.05, 0.3], [0.1, 0.28], [0.32, 0.02], [0.33, 0], [0.29, 0]], pantalla, x, 1.86, -0.8)
    t.bola(0.13, t.luz('#ffd9a0', luz ? 1.7 : 1.1), x, 1.9, -0.8)
  }
  t.caja(9, 0.75, 0.08, 0.02, t.material(tono.zoclo, { roughness: 0.5 }), 0, 0.38, -2.4)

  // El zoclo de color, con el hueco de la puerta.
  const zoclo = t.material(tono.zoclo, { roughness: 0.4, clearcoat: 0.4 })
  t.caja(6.86, 0.74, 0.12, 0.04, zoclo, -1.28, 0.38, 0.02)
  t.caja(0.9, 0.74, 0.12, 0.04, zoclo, 4.3, 0.38, 0.02)
  t.caja(0.12, 0.74, 2.5, 0.04, zoclo, -4.74, 0.38, -1.42)

  // El aparador: marco, un parteluz y el cristal.
  const marco = t.material(tono.letrero, { roughness: 0.4, clearcoat: 0.5 })
  const ancho = VIDRIO.x1 - VIDRIO.x0
  const cx = (VIDRIO.x0 + VIDRIO.x1) / 2
  t.caja(ancho + 0.3, 0.14, 0.34, 0.05, '#fffaf2', cx, VIDRIO.y0 - 0.03, 0.06)
  t.caja(0.08, VIDRIO.y1 - VIDRIO.y0, 0.1, 0.02, marco, VIDRIO.x0 + ancho / 3, 1.84, -0.12)
  t.caja(0.08, VIDRIO.y1 - VIDRIO.y0, 0.1, 0.02, marco, VIDRIO.x0 + (ancho * 2) / 3, 1.84, -0.12)
  const cristal = new T.MeshPhysicalMaterial({ color: '#dff0f4', transparent: true, opacity: luz ? 0.1 : 0.2, roughness: 0.05, clearcoat: 1 })
  t.lamina(ancho, VIDRIO.y1 - VIDRIO.y0, cristal, cx, (VIDRIO.y0 + VIDRIO.y1) / 2, -0.1)

  // La puerta: su hoja, su vidrio y su jaladera de latón.
  const px = (PUERTA.x0 + PUERTA.x1) / 2
  const hoja = redondo(-0.76, 0.03, 0.76, 2.68, 0.1, new T.Shape()) as T.Shape
  hoja.holes.push(redondo(-0.5, 0.95, 0.5, 2.44, 0.1, new T.Path()))
  t.placa(hoja, 0.08, 0.02, zoclo, px, 0, -0.2)
  t.lamina(1, 1.5, cristal, px, 1.7, -0.14)
  t.caja(0.06, 0.62, 0.06, 0.03, t.material('#e9b14a', { metalness: 0.65, roughness: 0.24, clearcoat: 0.6 }), px - 0.62, 1.3, 0)
  t.caja(1.8, 0.1, 0.7, 0.04, '#fffaf2', px, 0.05, 0.3)

  // El toldo: gajos de dos colores con su faldón en ondas.
  const crema = t.material('#fffaf2', { roughness: 0.75, side: T.DoubleSide })
  const color = t.material(tono.silla, { roughness: 0.65, side: T.DoubleSide })
  const gajos = 11
  const g = (ancho + 0.5) / gajos
  t.dentro(cx, 3.08, 0.06, () => {
    for (let i = 0; i < gajos; i++) {
      const x = -((gajos - 1) * g) / 2 + i * g
      const m = i % 2 ? crema : color
      const lona = t.caja(g, 0.04, 1.06, 0.01, m, x, -0.25, 0.46)
      lona.rotation.x = 0.5
      const onda = new T.Shape([new T.Vector2(-g / 2, 0), new T.Vector2(-g / 2, -0.06)])
      onda.absarc(0, -0.06, g / 2, Math.PI, 0, false)
      onda.lineTo(g / 2, 0)
      t.placa(onda, 0.02, 0.005, m, x, -0.48, 0.91)
    }
  })
}

/** La placa esmaltada con la calle y el número. */
function placa(t: Taller, { direccion, enBlanco }: VestidoFachada) {
  const { calle, numero } = calleYNumero(direccion)
  t.dentro(1.32, 1.98, 0.05, () => {
    t.caja(1.34, 0.98, 0.08, 0.04, '#fffdf8', 0, 0, 0)
    const cara = t.tela(536, 392, (c, w, h) => {
      c.fillStyle = '#fffdf8'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#1f3fae'
      c.beginPath()
      c.roundRect(14, 14, w - 28, h - 28, 26)
      c.fill()
      if (enBlanco) return
      c.fillStyle = '#ffffff'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const escribe = (texto: string, peso: number, talla: number, y: number) => {
        c.font = `${peso} ${talla}px ${LETRA}`
        const cabe = Math.min(talla, (talla * (w - 80)) / Math.max(1, c.measureText(texto).width))
        c.font = `${peso} ${cabe}px ${LETRA}`
        c.fillText(texto, w / 2, y)
      }
      if (numero) {
        escribe(calle, 500, 78, h * 0.27)
        escribe(numero, 600, 190, h * 0.65)
      } else escribe(calle, 500, 110, h / 2)
    })
    t.lamina(1.26, 0.9, t.material('#ffffff', { map: cara, roughness: 0.22, clearcoat: 0.9 }), 0, 0, 0.045)
  })
}

function maceta(t: Taller, x: number, z: number, k: number) {
  t.dentro(x, 0, z, (g) => {
    g.scale.setScalar(k)
    t.torno([[0, 0], [0.26, 0], [0.34, 0.5], [0.37, 0.52], [0.37, 0.6], [0.31, 0.6], [0.3, 0.52], [0, 0.52]], '#d8693c', 0, 0, 0)
    const verde = t.material('#3f8a4c', { roughness: 0.55, clearcoat: 0.25 })
    const claro = t.material('#63ab54', { roughness: 0.55, clearcoat: 0.25 })
    // Pencas de agave: una corona abierta y otra de pie.
    for (let i = 0; i < 15; i++) {
      const alta = i > 8
      const a = (i / (alta ? 6 : 9)) * Math.PI * 2 + (alta ? 0.4 : 0)
      const hoja = t.pon(new T.ConeGeometry(0.085, alta ? 0.98 : 0.86, 10), i % 2 ? verde : claro, 0, 0.55, 0)
      hoja.geometry.translate(0, alta ? 0.49 : 0.43, 0)
      hoja.scale.z = 0.5
      hoja.rotation.set(0, -a, alta ? -0.28 : -0.86, 'YXZ')
    }
  })
}

function alumbra(t: Taller, prendida: boolean) {
  const sol = new T.DirectionalLight(t.noche ? '#8ea2ff' : prendida ? '#b9a8e8' : '#fff4e6', t.noche ? 0.55 : prendida ? 0.8 : 2.1)
  sol.position.set(-6, 11, 9)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 12
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 32 })
  t.escena.add(sol)
  if (!t.noche && !prendida) return
  for (const [x, y, z, fuerza, color] of [[-1.8, 2.2, -0.9, 14, '#ffb469'], [-1.8, 2, 1.7, 14, '#ffc98c'], [2.95, 2.3, 1.2, 9, '#ffc98c'], [0, 6.2, 1.8, 16, '#ffd9a0']] as const) {
    const l = new T.PointLight(color, fuerza, 9, 1.8)
    l.position.set(x, y, z)
    t.escena.add(l)
  }
}

export function armarFachada(v: VestidoFachada) {
  const prendida = v.noche || !!v.prendida
  const t = new Taller(v.noche)
  banqueta(t, v)
  local(t, v)
  placa(t, v)
  // El letrero de la portada, tal cual, en su lugar de la calle.
  letrero(t, { ...v, noche: prendida })
  const g = t.grupos.get('negocio')
  if (g) {
    g.position.set(0, 2.82, 0.3)
    g.scale.setScalar(1.66)
    // Aquí va atornillado al muro: sin sus dos patas.
    g.children[0]!.visible = g.children[1]!.visible = false
    // De frente y tan grande, el reflejo del estudio lo aclara: se le baja para que el fondo siga siendo su color.
    for (const i of [2, 3]) {
      const m = (g.children[i] as T.Mesh).material
      if (m instanceof T.MeshPhysicalMaterial) Object.assign(m, { envMapIntensity: 0.25, clearcoat: 0.08, roughness: 0.6 })
      if (i === 3) (m as T.MeshPhysicalMaterial).map = cara(t, v)
    }
  }
  // Una mesa en la banqueta y otra adentro.
  for (const [x, z, k] of [[-2, -1.35, 0.7], [-2.55, 1.95, 0.66]] as const) {
    salon(t, v)
    const m = t.grupos.get('salon')
    m?.position.set(x, 0.02, z)
    m?.scale.setScalar(k)
  }
  maceta(t, 1.42, 0.7, 0.95)
  maceta(t, 4.5, 0.7, 0.95)
  for (const s of [[-2.55, 0.012, 1.95, 2.6, 2.3, 0.36], [1.42, 0.012, 0.73, 1.15, 1.05, 0.5], [4.5, 0.012, 0.73, 1.15, 1.05, 0.5], [0, 0.01, 0.2, 10.4, 1, 0.34]] as const) t.sombra(...s)
  alumbra(t, !!v.prendida)
  return t
}

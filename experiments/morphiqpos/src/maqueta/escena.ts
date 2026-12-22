import * as T from 'three'

import type { TonoMaqueta } from '~/tokens'

import { avisos, aparatos, apariencia, caja, cocina, datos, insumos, letrero, mostrador, personas, portal, salon, ticket, ventas } from './objetos'
import { GIRO, Taller } from './taller'

// EL RESTAURANTE EN MINIATURA (P01, aprobado el 22-12-2026). El local y sus trece objetos: uno por sección de la
// configuración. Se viste con lo del negocio: su logo, su nombre, su dirección y los colores de su paleta.

export type Vestido = {
  noche: boolean
  tono: TonoMaqueta
  nombre: string
  direccion: string
  /** Cuántas mesas dice la tablet. */
  mesas: number
  /** El logo que va en el letrero; sin `soloLogo` lleva el nombre a un lado. */
  logo: HTMLImageElement | null
  soloLogo: boolean
  /** El de una tinta, para el papel. */
  tinta: HTMLImageElement | null
}

const MURO = '#f7efe3'
const LETRA = 'Geist, sans-serif'

function local(t: Taller, { noche, tono, direccion }: Vestido) {
  const piso = t.tela(1024, 720, (c, w, h) => {
    const [n, m] = [14, 10]
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        c.fillStyle = (i + j) % 2 ? '#efe2cf' : '#dcc7ab'
        c.fillRect((i * w) / n, (j * h) / m, w / n + 1, h / m + 1)
      }
  })
  t.caja(11.2, 0.5, 8, 0.24, '#fffaf2', 0, -0.27, 0)
  t.lamina(10.5, 7.3, t.material('#ffffff', { map: piso, roughness: 0.5, clearcoat: 0.25 }), 0, -0.012, 0.02).rotation.x = -GIRO

  if (direccion) {
    const placa = t.tela(1400, 110, (c, w, h) => {
      c.fillStyle = noche ? '#ffe8cf' : '#5a4a3c'
      c.font = `500 74px ${LETRA}`
      c.textBaseline = 'middle'
      c.fillText(direccion, 0, h / 2 + 4, w)
    })
    t.lamina(4.6, 0.361, new T.MeshBasicMaterial({ map: placa, transparent: true, toneMapped: false }), -2.75, -0.265, 4.012).receiveShadow = false
  }

  // El muro del fondo, con el hueco del pase.
  const fondo = new T.Shape([new T.Vector2(-5.4, 0), new T.Vector2(5.4, 0), new T.Vector2(5.4, 3.3)])
  fondo.quadraticCurveTo(5.4, 3.5, 5.2, 3.5)
  fondo.lineTo(-5.4, 3.5)
  const hueco = new T.Path([new T.Vector2(-3.9, 1.35), new T.Vector2(-0.7, 1.35), new T.Vector2(-0.7, 2.45)])
  hueco.quadraticCurveTo(-0.7, 2.7, -0.95, 2.7)
  hueco.lineTo(-3.65, 2.7)
  hueco.quadraticCurveTo(-3.9, 2.7, -3.9, 2.45)
  fondo.holes.push(hueco)
  t.placa(fondo, 0.22, 0.04, MURO, 0, 0, -3.86)
  // El de la izquierda baja en curva para que se vea adentro.
  const lado = new T.Shape([new T.Vector2(-3.6, 0), new T.Vector2(3.3, 0), new T.Vector2(3.3, 1.4)])
  lado.quadraticCurveTo(3.3, 1.6, 3.05, 1.65)
  lado.bezierCurveTo(1.4, 1.95, 0.6, 3.5, -0.9, 3.5)
  lado.lineTo(-3.6, 3.5)
  t.placa(lado, 0.22, 0.04, MURO, -5.4, 0, 0).rotation.y = -GIRO
  const zoclo = t.material(tono.zoclo, { roughness: 0.4, clearcoat: 0.4 })
  t.caja(10.6, 1, 0.07, 0.03, zoclo, 0.02, 0.5, -3.58)
  t.caja(6.7, 1, 0.07, 0.03, zoclo, -5.33, 0.5, -0.2).rotation.y = GIRO
}

/** Dónde se asienta cada cosa: [x, y, z, ancho, fondo, fuerza]. */
const CONTACTOS: readonly (readonly [number, number, number, number, number, number])[] = [
  [-2.35, 0.004, 0.6, 3.6, 3.5, 0.3], [-2.35, 0.006, 0.55, 1.5, 1.4, 0.4], [0.7, 0.004, 2.3, 2.1, 1.8, 0.36], [3.85, 0.004, 2.15, 2, 1.7, 0.5],
  [-4.35, 0.004, 2.55, 1.5, 1.45, 0.5], [-3.35, 0.004, 2.8, 1.1, 0.7, 0.34], [2.6, 0.004, 0.3, 5.9, 1.5, 0.42], [2.6, 0.003, -0.4, 5.8, 3, 0.4],
  [0, 0.003, -3.4, 10.4, 1.1, 0.4], [-5, 0.003, -0.2, 1.1, 7, 0.36], [0.62, 1.17, -0.3, 0.95, 0.9, 0.42], [1.42, 1.17, -0.28, 0.75, 1.05, 0.42],
  [2.36, 1.17, -0.45, 1.05, 0.8, 0.42], [3.72, 1.17, -0.42, 1.35, 1.15, 0.42],
]

/** Las lámparas de noche: [x, y, z, fuerza, color]. */
const LAMPARAS: readonly (readonly [number, number, number, number, string])[] = [
  [-2.3, 2.3, -2.6, 16, '#ffb469'], [-2.3, 3.4, 0.8, 26, '#ffcf96'], [2.8, 3.2, 0.3, 26, '#ffcf96'], [0.8, 3, 3, 12, '#ffcf96'],
]

function alumbra(t: Taller) {
  const sol = new T.DirectionalLight(t.noche ? '#8ea2ff' : '#fff4e6', t.noche ? 0.55 : 2.1)
  sol.position.set(-5, 11, 8)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 12
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 })
  t.escena.add(sol)
  if (!t.noche) return
  for (const [x, y, z, fuerza, color] of LAMPARAS) {
    const l = new T.PointLight(color, fuerza, 9, 1.8)
    l.position.set(x, y, z)
    t.escena.add(l)
  }
}

export function armar(v: Vestido) {
  const t = new Taller(v.noche)
  local(t, v)
  letrero(t, v)
  cocina(t, v)
  insumos(t)
  mostrador(t)
  avisos(t)
  ventas(t)
  aparatos(t, v)
  ticket(t, v)
  caja(t)
  personas(t, v)
  salon(t, v)
  portal(t)
  datos(t)
  apariencia(t, v)
  for (const c of CONTACTOS) t.sombra(...c)
  alumbra(t)
  return t
}

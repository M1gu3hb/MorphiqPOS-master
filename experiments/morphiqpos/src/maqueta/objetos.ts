import * as T from 'three'

import type { Vestido } from './escena'
import { encaja, GIRO, type Taller } from './taller'

// LOS TRECE OBJETOS de la maqueta: uno por sección de la configuración. El `id` es el de `site/configuracion.ts`.

const TINTA = '#17131f'
const HUESO = '#fffdf8'
const NARANJA = '#f2743a'
const LETRA = 'Geist, sans-serif'
const cada = <X>(lista: readonly X[], haz: (x: X, i: number) => void) => lista.forEach(haz)

/** El negocio: el letrero con su logo y su nombre. */
export function letrero(t: Taller, { noche, tono, nombre, logo, soloLogo }: Vestido) {
  t.objeto('negocio', 1.9, 3.62, -3.72, () => {
    const cara = t.tela(1400, 300, (c, w, h) => {
      c.fillStyle = tono.letrero
      c.fillRect(0, 0, w, h)
      if (soloLogo && logo) return encaja(c, logo, 60, 14, w - 120, h - 28)
      const lado = logo ? 200 : 0
      const aire = logo ? 34 : 0
      c.fillStyle = noche ? '#ffe2b0' : '#fff6e6'
      c.textBaseline = 'middle'
      c.font = `500 158px ${LETRA}`
      // Un nombre largo se achica hasta caber; nunca se corta.
      const cabe = w - 120 - lado - aire
      const talla = Math.min(158, (158 * cabe) / Math.max(1, c.measureText(nombre).width))
      c.font = `500 ${talla}px ${LETRA}`
      const x = (w - c.measureText(nombre).width - lado - aire) / 2
      if (logo) encaja(c, logo, x, 50, lado, lado)
      c.fillText(nombre, x + lado + aire, h / 2 + 8)
    })
    cada([-2, 2], (x) => t.tubo(0.05, 0.05, 0.5, TINTA, x, 0.1, 0))
    t.caja(5.4, 1.2, 0.26, 0.12, tono.letrero, 0, 0.86, 0)
    t.lamina(5.05, 1.08, noche ? new T.MeshBasicMaterial({ map: cara, toneMapped: false }) : t.material('#ffffff', { map: cara, roughness: 0.4 }), 0, 0.86, 0.14)
    const foco = noche ? t.luz('#ffe0a8', 1) : t.material('#ffcf7d', { roughness: 0.2, clearcoat: 0.8, emissive: '#ff9d2e', emissiveIntensity: 0.35 })
    for (let i = 0; i < 12; i++) t.bola(0.075, foco, -2.5 + (i * 5) / 11, 1.52, 0)
  })
}

/** Cocina: el pase con sus platos, las lámparas y las comandas; adentro, la estufa y la olla. */
export function cocina(t: Taller, { noche, tono }: Vestido) {
  t.lamina(5.4, 1.8, noche ? t.luz('#ffb469', 1.05) : t.material(tono.cocina, { roughness: 0.9 }), -2.3, 2, -4.5)
  t.caja(3.9, 0.1, 0.6, 0.03, '#a94e2b', -2.3, 1.2, -4.2)
  t.objeto('cocina', -2.3, 1.36, -3.55, () => {
    t.caja(1.5, 0.75, 0.5, 0.08, '#d9d6de', -0.6, 0.24, -0.7)
    t.caja(1.1, 0.4, 0.04, 0.05, '#2a2932', -0.6, 0.19, -0.44)
    t.tubo(0.24, 0.22, 0.34, '#d9d6de', 0.75, 0.06, -0.6)
    t.tubo(0.25, 0.25, 0.04, '#b9b5c4', 0.75, 0.24, -0.6)
    t.caja(3.7, 0.12, 0.9, 0.05, '#e9e6ea', 0, 0, 0.1)
    cada([[-1.05, '#e8553a'], [0, '#7fa650'], [1.05, '#f0b23e']] as const, ([x, color]) => {
      t.torno([[0.18, 0], [0.2, 0.02], [0.34, 0.06], [0.36, 0.09]], HUESO, x, 0.07, 0.18)
      t.pon(new T.SphereGeometry(0.17, 24, 12, 0, 7, 0, 1.6), color, x, 0.13, 0.18).scale.y = 0.7
    })
    const pantalla = t.material(tono.silla, { roughness: 0.35, clearcoat: 0.6, side: T.DoubleSide })
    cada([-0.95, 0.95], (x) => {
      t.tubo(0.018, 0.018, 0.4, TINTA, x, 1.36, 0.2)
      t.caja(0.04, 0.04, 0.36, 0.015, TINTA, x, 1.56, 0.04)
      t.torno([[0.05, 0.3], [0.1, 0.28], [0.3, 0.02], [0.31, 0], [0.27, 0]], pantalla, x, 0.88, 0.2)
      t.bola(0.12, t.luz('#ffd9a0', noche ? 1.8 : 1.1), x, 0.92, 0.2)
    })
    t.caja(1.5, 0.05, 0.05, 0.02, '#8f8c99', 0, 1.05, 0.34)
    cada([[-0.45, 0.42], [0, 0.55], [0.42, 0.36]] as const, ([x, alto]) => t.caja(0.27, alto, 0.015, 0.005, '#fffefa', x, 1.03 - alto / 2, 0.37))
  })
}

/** Catálogo e insumos: la repisa con frascos y la báscula. */
export function insumos(t: Taller) {
  t.objeto('insumos', 2.75, 1.95, -3.35, () => {
    t.caja(3.9, 0.1, 0.62, 0.04, '#a8754c', 0, 0, 0)
    cada([-1.6, 1.6], (x) => t.caja(0.08, 0.3, 0.4, 0.03, TINTA, x, -0.18, -0.05))
    cada([['#e3a13a', -1.6], ['#7a4a2c', -1.12], ['#d9d2c0', -0.64]] as const, ([color, x]) => {
      t.tubo(0.19, 0.19, 0.46, t.material(color, { roughness: 0.25, clearcoat: 0.9 }), x, 0.29, 0)
      t.tubo(0.2, 0.2, 0.09, HUESO, x, 0.57, 0)
    })
    t.caja(0.8, 0.34, 0.46, 0.1, '#5f8fd6', 0.35, 0.24, 0)
    t.tubo(0.16, 0.16, 0.03, HUESO, 0.35, 0.25, 0.23).rotation.x = GIRO
    t.caja(0.016, 0.13, 0.01, 0.002, '#e8553a', 0.35, 0.29, 0.25)
    t.tubo(0.06, 0.06, 0.1, '#8f8c99', 0.35, 0.45, 0)
    t.torno([[0, 0], [0.3, 0.02], [0.42, 0.1], [0.43, 0.12]], t.material('#d7d5dc', { metalness: 0.5, roughness: 0.3, side: T.DoubleSide }), 0.35, 0.49, 0)
    cada([[0.24, 0.04, '#e8553a'], [0.46, -0.03, '#e8553a'], [0.36, 0.14, '#7fa650']] as const, ([x, z, color]) => t.bola(0.12, t.material(color, { roughness: 0.3, clearcoat: 0.7 }), x, 0.65, z))
    t.caja(0.5, 0.42, 0.4, 0.05, '#cfa877', 1.3, 0.26, 0)
  })
}

export function mostrador(t: Taller) {
  t.caja(4.7, 1.02, 1.1, 0.08, '#b67a4d', 2.6, 0.52, -0.5)
  for (let i = 0; i < 17; i++) t.caja(0.17, 0.86, 0.05, 0.02, '#c98d5e', 0.49 + i * 0.264, 0.5, 0.06)
  t.caja(4.95, 0.13, 1.3, 0.05, '#fffaf2', 2.6, 1.1, -0.5)
}

/** Avisos y sonido: la campana. */
export function avisos(t: Taller) {
  t.objeto('avisos', 0.62, 1.17, -0.3, () => {
    const laton = t.material('#e9b14a', { metalness: 0.65, roughness: 0.24, clearcoat: 0.6 })
    t.tubo(0.3, 0.33, 0.08, TINTA, 0, 0.04, 0)
    t.torno([[0.3, 0], [0.29, 0.1], [0.22, 0.22], [0.1, 0.29], [0, 0.3]], laton, 0, 0.09, 0)
    t.tubo(0.03, 0.03, 0.1, laton, 0, 0.42, 0)
    t.bola(0.055, laton, 0, 0.48, 0)
  })
}

/** Ventas y cobro: la terminal con su cuenta. */
export function ventas(t: Taller) {
  t.objeto('cobro', 1.42, 1.17, -0.28, (g) => {
    g.rotation.y = 0.18
    t.caja(0.46, 0.13, 0.8, 0.06, '#f5f2f7', 0, 0.16, 0).rotation.x = 0.28
    t.caja(0.36, 0.02, 0.26, 0.01, t.luz('#2f5bff', 1), 0, 0.285, -0.18).rotation.x = 0.28
    for (let i = 0; i < 9; i++) {
      const fila = Math.floor(i / 3)
      t.caja(0.09, 0.03, 0.07, 0.012, i === 8 ? '#2fae6b' : '#b9b5c4', -0.12 + (i % 3) * 0.12, 0.205 - fila * 0.033, 0.06 + fila * 0.11).rotation.x = 0.28
    }
    t.caja(0.3, 0.02, 0.5, 0.008, '#fffefa', 0, 0.4, -0.52).rotation.x = 1.15
  })
}

/** Aparatos: la tablet. */
export function aparatos(t: Taller, { mesas }: Vestido) {
  t.objeto('aparatos', 2.36, 1.17, -0.42, (g) => {
    g.rotation.y = 0.12
    const cara = t.tela(640, 440, (c, w, h) => {
      const d = c.createLinearGradient(0, 0, w, h)
      d.addColorStop(0, '#f4f6ff')
      d.addColorStop(0.55, '#8fb0ff')
      d.addColorStop(1, '#2f5bff')
      c.fillStyle = d
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ffffffdd'
      for (let i = 0; i < 6; i++) c.fillRect(210 + (i % 3) * 138, 90 + Math.floor(i / 3) * 158, 118, 134)
      c.fillStyle = TINTA
      c.font = `300 104px ${LETRA}`
      c.fillText(String(mesas), 36, 132)
      c.fillStyle = '#ffffff'
      c.fillRect(36, 330, 130, 58)
    })
    t.dentro(0, 0.5, 0, (p) => {
      p.rotation.x = -0.3
      t.caja(1.02, 0.74, 0.07, 0.05, TINTA, 0, 0, 0)
      t.lamina(0.93, 0.65, new T.MeshBasicMaterial({ map: cara, toneMapped: false }), 0, 0, 0.04)
    })
    t.caja(0.5, 0.5, 0.05, 0.02, '#cfccd8', 0, 0.24, -0.16).rotation.x = 0.35
    t.caja(0.6, 0.05, 0.5, 0.02, '#cfccd8', 0, 0.025, -0.05)
  })
}

/** Ticket y folios: la impresora con su papel. */
export function ticket(t: Taller, { tinta }: Vestido) {
  t.objeto('ticket', 3.72, 1.17, -0.42, (g) => {
    g.rotation.y = 0.1
    t.caja(0.95, 0.56, 0.8, 0.13, '#34333b', 0, 0.31, 0)
    t.caja(0.8, 0.08, 0.44, 0.035, '#46454f', 0, 0.61, 0.02)
    t.caja(0.62, 0.22, 0.05, 0.02, '#141318', 0, 0.26, 0.39)
    t.tubo(0.085, 0.085, 0.52, '#fdfcf8', 0, 0.26, 0.385).rotation.z = GIRO
    cada([-0.27, 0.27], (x) => (t.tubo(0.08, 0.08, 0.03, NARANJA, x, 0.26, 0.39).rotation.z = GIRO))
    const cara = t.tela(300, 460, (c, w, h) => {
      c.fillStyle = '#fffefa'
      c.fillRect(0, 0, w, h)
      if (tinta) encaja(c, tinta, 60, 10, w - 120, 112)
      c.fillStyle = TINTA
      cada([[130, 150], [156, 110]] as const, ([y, a]) => c.fillRect(w / 2 - a / 2, y, a, 9))
      for (let i = 0; i < 5; i++) {
        c.fillRect(36, 206 + i * 32, 120, 9)
        c.fillRect(216, 206 + i * 32, 48, 9)
      }
      c.fillRect(36, 386, 100, 18)
      c.fillRect(186, 386, 78, 18)
    })
    const papel = t.material('#fffefa')
    t.pon(new T.BoxGeometry(0.54, 0.82, 0.012), [papel, papel, papel, papel, t.material('#ffffff', { map: cara, roughness: 0.9 }), papel], 0, 1.03, 0.05).rotation.x = -0.1
    t.bola(0.022, t.luz('#8df0a8', 1.2), -0.38, 0.47, 0.4)
  })
}

/** Caja: el cajón abierto con sus billetes. */
export function caja(t: Taller) {
  t.objeto('cajas', 2.95, 0.6, 0.3, () => {
    t.caja(1.62, 0.44, 0.1, 0.03, '#2a2932', 0, 0.02, 0.72)
    t.caja(1.5, 0.05, 0.9, 0.02, '#3a3944', 0, -0.13, 0.25)
    cada([-0.75, 0.75], (x) => t.caja(0.05, 0.28, 0.9, 0.02, '#3a3944', x, -0.02, 0.25))
    cada(['#6fb58a', '#e58a7a', '#8aa9e6', '#e3b85c'], (color, i) => {
      for (let j = 0; j < 3; j++) t.caja(0.29, 0.035, 0.6, 0.008, color, -0.54 + i * 0.36, -0.06 + j * 0.045, 0.3 + (j % 2) * 0.015)
    })
    t.tubo(0.05, 0.05, 0.03, '#e9b14a', 0, 0.04, 0.785).rotation.x = GIRO
  })
}

/** Personas y permisos: los mandiles con su gafete. */
export function personas(t: Taller, { tono }: Vestido) {
  const corte = new T.Shape([new T.Vector2(-0.14, 0.2), new T.Vector2(0.14, 0.2)])
  corte.quadraticCurveTo(0.17, -0.12, 0.35, -0.2)
  corte.lineTo(0.36, -0.95)
  corte.quadraticCurveTo(0.36, -1.05, 0.26, -1.05)
  corte.lineTo(-0.26, -1.05)
  corte.quadraticCurveTo(-0.36, -1.05, -0.36, -0.95)
  corte.lineTo(-0.35, -0.2)
  corte.quadraticCurveTo(-0.17, -0.12, -0.14, 0.2)
  t.objeto('personas', -5.2, 2.35, -1.4, () => {
    t.caja(0.06, 0.09, 2.7, 0.03, '#a8754c', 0.02, 0.34, 0)
    cada(tono.mandiles, (color, i) => {
      const z = (i - 1) * 0.9
      const tela = t.material(color, { roughness: 0.9, clearcoat: 0 })
      t.placa(corte, 0.05, 0.015, tela, 0.06, 0, z).rotation.y = GIRO
      t.tubo(0.045, 0.045, 0.12, TINTA, 0.08, 0.34, z, 20).rotation.z = GIRO
      t.caja(0.03, 0.16, 0.24, 0.02, '#fffefa', 0.15, -0.06, z)
      t.pon(new T.TorusGeometry(0.13, 0.016, 10, 32, Math.PI), tela, 0.09, 0.2, z).rotation.y = GIRO
    })
  })
}

/** Salón: la mesa puesta con sus cuatro sillas. */
export function salon(t: Taller, { tono }: Vestido) {
  const madera = t.material('#a9683d', { roughness: 0.42, clearcoat: 0.4 })
  const silla = (x: number, z: number, giro: number) =>
    t.dentro(x, 0, z, (g) => {
      g.rotation.y = giro
      t.caja(0.56, 0.09, 0.54, 0.05, tono.silla, 0, 0.52, 0)
      t.caja(0.56, 0.56, 0.08, 0.05, tono.silla, 0, 0.92, -0.25).rotation.x = -0.1
      for (const i of [-0.22, 0.22]) for (const j of [-0.2, 0.2]) t.tubo(0.028, 0.02, 0.5, TINTA, i, 0.25, j, 14)
    })
  t.objeto('salon', -2.35, 0, 0.55, () => {
    t.tubo(0.98, 0.98, 0.1, madera, 0, 0.86, 0, 64)
    t.tubo(0.09, 0.09, 0.8, TINTA, 0, 0.43, 0)
    t.tubo(0.46, 0.5, 0.06, TINTA, 0, 0.03, 0)
    silla(-1.25, -0.25, GIRO - 0.1)
    silla(0.1, -1.3, 0)
    silla(1.28, 0.1, -GIRO - 0.05)
    silla(-0.35, 1.32, Math.PI)
    const loza = t.material(HUESO, { side: T.DoubleSide, clearcoat: 0.6 })
    cada([[-0.5, -0.1], [0.12, -0.52], [0.52, 0.12], [-0.15, 0.54]] as const, ([x, z]) => t.torno([[0, 0.012], [0.15, 0.014], [0.24, 0.05], [0.25, 0.05], [0.16, 0]], loza, x, 0.915, z))
    t.tubo(0.07, 0.055, 0.2, t.material('#f0b23e', { roughness: 0.15, clearcoat: 1 }), 0.02, 1.01, 0)
  })
}

/** Lo que parece un código QR: ojos en las esquinas y puntos siempre iguales. No se lee: es de adorno. */
function codigo(c: CanvasRenderingContext2D, x0: number, y0: number, u: number) {
  const n = 21
  let azar = 7
  const siguiente = () => (azar = (azar * 16807) % 2147483647) / 2147483647
  const cuadro = (i: number, j: number, lado: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x0 + i * u, y0 + j * u, lado * u, lado * u)
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const ojo = (i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12)
      if (!ojo && siguiente() > 0.5) cuadro(i, j, 1, TINTA)
    }
  cada([[0, 0], [14, 0], [0, 14]] as const, ([i, j]) => {
    cuadro(i, j, 7, TINTA)
    cuadro(i + 1, j + 1, 5, '#ffffff')
    cuadro(i + 2, j + 2, 3, TINTA)
  })
}

/** Portal QR: la mesita con su código. */
export function portal(t: Taller) {
  t.objeto('portal', 0.7, 0, 2.3, (g) => {
    g.rotation.y = 0.12
    t.caja(1.3, 0.1, 1.1, 0.05, t.material('#a9683d', { roughness: 0.42, clearcoat: 0.4 }), 0, 0.86, 0)
    t.tubo(0.08, 0.08, 0.8, TINTA, 0, 0.43, 0)
    t.caja(0.75, 0.06, 0.65, 0.03, TINTA, 0, 0.03, 0)
    const cara = t.tela(520, 720, (c, w, h) => {
      c.fillStyle = '#ffffff'
      c.fillRect(0, 0, w, h)
      codigo(c, (w - 21 * 18) / 2, 74, 18)
      c.fillStyle = TINTA
      c.font = `500 74px ${LETRA}`
      c.textAlign = 'center'
      c.fillText('Mesa 5', w / 2, 590)
    })
    t.dentro(0, 1.4, 0, (p) => {
      p.rotation.x = -0.12
      t.caja(0.74, 1, 0.05, 0.03, t.material('#ffffff', { roughness: 0.15, clearcoat: 1 }), 0, 0, 0)
      t.lamina(0.68, 0.94, t.material('#ffffff', { map: cara, roughness: 0.5 }), 0, 0, 0.03)
    })
    t.caja(0.8, 0.07, 0.34, 0.03, TINTA, 0, 0.94, 0.02)
  })
}

/** Datos: la caja de archivo. */
export function datos(t: Taller) {
  t.objeto('datos', 3.85, 0, 2.15, (g) => {
    g.rotation.y = -0.2
    t.caja(1.25, 0.72, 0.95, 0.05, '#cfa877', 0, 0.37, 0)
    t.caja(1.34, 0.2, 1.04, 0.05, '#dcb98c', 0, 0.78, 0)
    t.caja(0.42, 0.13, 0.03, 0.02, '#8a653f', 0, 0.5, 0.475)
    t.caja(0.56, 0.2, 0.02, 0.01, '#fffefa', 0, 0.26, 0.485)
  })
}

/** Apariencia: el bote de pintura y su rodillo, del color del negocio. */
export function apariencia(t: Taller, { tono }: Vestido) {
  t.objeto('apariencia', -4.35, 0, 2.55, () => {
    const pintura = t.material(tono.pintura, { roughness: 0.18, clearcoat: 1 })
    t.tubo(0.46, 0.44, 0.78, t.material('#e4e2ea', { metalness: 0.35, roughness: 0.35 }), 0, 0.39, 0)
    t.tubo(0.4, 0.4, 0.04, pintura, 0, 0.77, 0)
    t.pon(new T.TorusGeometry(0.44, 0.035, 14, 56), '#cfccd8', 0, 0.78, 0).rotation.x = GIRO
    t.tubo(0.468, 0.452, 0.36, tono.pintura, 0, 0.36, 0)
    cada([[0.5, 0.3], [0.95, 0.44], [1.4, 0.22]] as const, ([a, alto]) => t.caja(0.12, alto, 0.05, 0.05, pintura, Math.sin(a) * 0.46, 0.78 - alto / 2, Math.cos(a) * 0.46))
    t.dentro(1, 0.13, 0.25, (r) => {
      r.rotation.y = 0.5
      const felpa = `#${new T.Color(tono.pintura).lerp(new T.Color('#ffffff'), 0.3).getHexString()}`
      t.tubo(0.12, 0.12, 0.6, t.material(felpa, { roughness: 0.95, clearcoat: 0 }), 0, 0, 0).rotation.z = GIRO
      t.caja(0.04, 0.04, 0.4, 0.015, '#8f8c99', 0.36, 0, 0.18)
      t.caja(0.34, 0.04, 0.04, 0.015, '#8f8c99', 0.2, 0, 0.38)
      t.tubo(0.045, 0.055, 0.5, NARANJA, 0.02, 0, 0.62).rotation.x = GIRO
    })
  })
}

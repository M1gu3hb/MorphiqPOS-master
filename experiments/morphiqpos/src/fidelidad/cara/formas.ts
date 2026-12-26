import type { SelloId } from './estilos'
import { ALTO, type Sitio } from './sitios'

// LA FORMA DE CADA SELLO, en un cuadro de 100. Son trazos con puntos absolutos: el mismo sirve para pintarlo, para perforar el
// material de verdad (una máscara) y para la imagen de las carteras.

const n = (v: number) => Math.round(v * 100) / 100
/** Una curva cerrada que pasa parejo por los puntos. */
function suave(ps: readonly (readonly [number, number])[], tension = 0.5): string {
  const en = (i: number) => ps[(i + ps.length) % ps.length]
  const k = tension / 3
  return `M${n(ps[0][0])} ${n(ps[0][1])}${ps
    .map((p, i) => {
      const [a, b, c] = [en(i - 1), en(i + 1), en(i + 2)]
      return `C${n(p[0] + (b[0] - a[0]) * k)} ${n(p[1] + (b[1] - a[1]) * k)} ${n(b[0] - (c[0] - p[0]) * k)} ${n(b[1] - (c[1] - p[1]) * k)} ${n(b[0])} ${n(b[1])}`
    })
    .join('')}Z`
}
const polar = (cuantos: number, radio: (i: number) => number, gira = -90) =>
  Array.from({ length: cuantos }, (_, i) => {
    const a = ((i / cuantos) * 360 + gira) * (Math.PI / 180)
    return [50 + Math.cos(a) * radio(i), 50 + Math.sin(a) * radio(i)] as const
  })

/** Seis pétalos redondos: la orilla de seis círculos encimados. */
const petalo = (vuelta: number) => {
  const a = ((((vuelta * 6 + 0.5) % 1) - 0.5) / 6) * 2 * Math.PI
  return 27 * Math.cos(a) + Math.sqrt(21 ** 2 - (27 * Math.sin(a)) ** 2)
}

export const FORMA: Record<SelloId, string> = {
  circulo: suave(polar(8, () => 48), 0.5625),
  flor: suave(polar(72, (i) => petalo(i / 72)), 0.5),
  sol: suave(polar(48, (i) => 42 + 7 * Math.cos((i / 48) * Math.PI * 24)), 0.42),
  estrella: suave(polar(10, (i) => (i % 2 ? 26 : 51)), 0.22),
  corazon: 'M50 92C40 84 5 62 4 35C3 17 17 8 29 9C39 10 46 16 50 24C54 16 61 10 71 9C83 8 97 17 96 35C95 62 60 84 50 92Z',
  gota: 'M50 3C54 14 85 42 85 64C85 84 69 97 50 97C31 97 15 84 15 64C15 42 46 14 50 3Z',
  hoja: 'M8 92C4 48 26 10 94 6C96 72 62 98 22 84C36 62 52 46 70 32C46 44 26 62 8 92Z',
  flama: 'M52 3C58 22 86 38 86 66C86 86 70 97 50 97C30 97 14 85 14 65C14 50 24 42 29 30C33 38 36 42 41 45C47 33 46 16 52 3Z',
  taza: 'M12 26C12 23 14 21 17 21L73 21C76 21 78 23 78 26L78 31C90 30 98 38 97 49C96 62 86 69 74 68C70 80 60 86 45 86C24 86 12 72 12 50ZM78 41L78 50C78 53 77 56 77 58C83 58 87 54 87 48C87 43 83 41 78 41Z',
}
/** Lo de en medio, que se queda del color del material. No se perfora: se caería. */
export const CENTRO: Partial<Record<SelloId, string>> = { flor: suave(polar(8, () => 9), 0.5625) }
/** El mismo trazo, puesto en su lugar de la tarjeta. */
export const enSitio = (d: string, { x, y, r }: Sitio, gira = 0) => {
  const [c, s] = [Math.cos((gira * Math.PI) / 180), Math.sin((gira * Math.PI) / 180)]
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a: string, b: string) => {
    const [px, py] = [((Number(a) - 50) / 50) * r, ((Number(b) - 50) / 50) * r]
    return `${n(x + px * c - py * s)} ${n(y + px * s + py * c)}`
  })
}

/** Lo que se le quita al material, como máscara. `muescas`: las del boleto. */
export function mascara(hoyos: readonly string[], { muescas = false, espejo = false } = {}): string {
  const huecos = [...hoyos, ...(muescas ? MUESCAS : [])]
  if (!huecos.length) return 'none'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${n(ALTO)}" preserveAspectRatio="none"><path fill-rule="evenodd" ${espejo ? 'transform="matrix(-1 0 0 1 100 0)" ' : ''}d="M-1 -1H101V${n(ALTO + 1)}H-1Z${huecos.join('')}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
/** Dónde se corta el boleto. */
export const CORTE = 73
const PUNTOS = 11
const MUESCAS = [
  ...[0, ALTO].map((y) => enSitio(FORMA.circulo, { x: CORTE, y, r: 3.1 })),
  ...Array.from({ length: PUNTOS }, (_, i) => enSitio(FORMA.circulo, { x: CORTE, y: 6.6 + (i * (ALTO - 13.2)) / (PUNTOS - 1), r: 0.55 })),
]

/** Un número «al azar» que siempre es el mismo para el mismo sello: a mano nadie sella derecho. */
export const azar = (i: number, sal = 0) => {
  const v = Math.sin((i + 1) * 127.1 + sal * 311.7) * 43758.5453
  return v - Math.floor(v)
}

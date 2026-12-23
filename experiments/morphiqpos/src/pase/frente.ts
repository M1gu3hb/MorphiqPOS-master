import medidas from './sitios.json'

// La vista de frente de la versión ligera: la misma cuenta que hace la cámara, sin 3D. `scripts/imagenes-cocina.mjs` fotografía con ella
// el pase y los platillos, y escribe `sitios.json`.

export const LIENZO = { ancho: 2780, alto: 1140 } as const
export const MIRA = { fov: 17, y: 1.6, alto: 5.75, sube: 0.155 } as const
const TAN = Math.tan((MIRA.fov / 2) * (Math.PI / 180))
export const LEJOS = MIRA.alto / 2 / TAN
const n = Math.hypot(MIRA.sube, 1)
const [DY, DZ] = [MIRA.sube / n, 1 / n]

/** Dónde cae un punto en el lienzo, y cuántos pixeles mide ahí una unidad. */
export function cae(x: number, y: number, z: number): { x: number; y: number; k: number } {
  const [py, pz] = [y - MIRA.y - DY * LEJOS, z - DZ * LEJOS]
  const fondo = -(py * DY + pz * DZ)
  const k = LIENZO.alto / 2 / (fondo * TAN)
  return { x: LIENZO.ancho / 2 + x * k, y: LIENZO.alto / 2 - (py * DZ - pz * DY) * k, k }
}

/** Cada pieza: dónde va, y el punto donde pisa. */
export type Sitio = { en: readonly [number, number, number, number]; pisa: readonly [number, number]; k: number }
export const SITIOS = medidas as unknown as Record<string, Sitio>

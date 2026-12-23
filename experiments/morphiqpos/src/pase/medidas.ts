import { COMANDA } from './comanda'

// Las medidas del pase y dónde va cada cosa. Sin 3D: también las usa la versión ligera.

export const PASE = { ancho: 12.6, fondo: 3.1, riel: 3.92, alto: 4.24 } as const
/** Lo que queda libre para los carriles. */
const LIBRE = PASE.ancho - 0.5
export const FRENTE = 0.74
/** Con pocas estaciones, carriles anchos: ahí cabe todo en fila. */
export const anchoDe = (cuantas: number) => Math.min(cuantas === 1 ? 8.6 : cuantas === 2 ? 5.8 : 4, LIBRE / Math.max(1, cuantas))
export const lugarDe = (i: number, cuantas: number) => (i - (cuantas - 1) / 2) * anchoDe(cuantas)
export const HOJA = { ancho: 2.4, alto: (2.4 * COMANDA.alto) / COMANDA.ancho, z: -0.34 } as const
/** Con muchos renglones se achica un poco, para no tapar los platillos. */
export const escalaDeHoja = (cuantas: number, renglones = 1) => Math.min(renglones > 4 ? 0.88 : 1, (anchoDe(cuantas) * 0.9) / HOJA.ancho)
/** Del minuto a su lugar en el riel. */
export const enElRiel = (minuto: number, regla: number) => (minuto / regla - 0.5) * (PASE.ancho - 1.3)

/** Dónde se para cada platillo de un carril: en fila; si no caben, en dos. */
export function lugarDelPlatillo(i: number, cuantos: number, ancho: number): { x: number; z: number; k: number } {
  if (cuantos === 1) return { x: 0, z: 0.68, k: 1 }
  const enFila = ancho / cuantos >= 1
  const porFila = enFila ? cuantos : Math.ceil(cuantos / 2)
  const alFrente = i < porFila
  const [n, j] = alFrente ? [porFila, i] : [cuantos - porFila, i - porFila]
  const k = Math.min(0.96, (ancho * 0.95) / (porFila * 1.45))
  return { x: (j - (n - 1) / 2) * 1.44 * k, z: enFila ? 0.7 : alFrente ? 0.98 : 0.1, k }
}

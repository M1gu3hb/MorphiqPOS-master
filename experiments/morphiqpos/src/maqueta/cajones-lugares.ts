import type { Escena } from './cajones-pintado'

// Dónde va cada caja en el mostrador y desde dónde se ve: lo mismo para el vivo y el de la versión ligera. Sin three.js.

export const ALTO = 0.94
/** Cuánto se levanta la que se tocó, cuánto las que tiene arriba y cuánto se adelanta. */
export const ASOMA = { suya: 0.26, encima: 0.52, frente: 0.42 } as const
/** Hasta cuatro caben a su tamaño; con más, la pila se hace chica entera. */
export const EN_LA_PILA = 4
export const apiladas = (cuantas: number) => Math.min(1, EN_LA_PILA / Math.max(1, cuantas))

export type Vista = { centro: readonly [number, number, number]; desde: readonly [number, number, number]; cabe: number }
export const VISTA: Vista = { centro: [0.6, 1.1, 0.55], desde: [-8.6, 13.6, 26], cabe: 1.05 }
/** De frente y desde arriba: la de la versión ligera, donde los rótulos quedan derechos. */
export const DE_FRENTE: Vista = { centro: [0.7, 1.25, 0.55], desde: [0, 17.6, 30.6], cabe: 1.05 }

export const AQUI = { x: -1.55, y: 0, z: 0.35, k: 1.22, giro: 0 } as const
export const PILA = { x: 2.75, z: -1.55, k: 0.94 } as const
/** En «Retiros», el fajo de billetes con su candado; en «Corte», los dos tarros de la propina. */
export const FAJO = { x: 2.5, y: 0, z: 1.05, k: 1 } as const
export const TARROS = { Cocina: { x: 1.78, y: 0, z: -0.5, k: 1 }, Piso: { x: 4.02, y: 0, z: -0.95, k: 1 } } as const
/** Lo que sube el fajo con cada billete, y lo que se corre cada uno: así se ve que son varios. */
export const GRUESO = 0.062
export const corrido = (j: number) => ({ x: ((j * 7) % 5) * 0.014 - 0.03, z: ((j * 3) % 4) * 0.012 })
/** Lo que se asoma el cajón de la que se quedó abierta: su papel no lo deja cerrar. */
const A_MEDIAS = 0.3
export type Pose = { x: number; y: number; z: number; k: number; giro: number; sale: number }

/** Cómo va cada caja con lo que hay que enseñar, y a qué altura queda la pantalla. */
export function poses({ aqui, fondo, pila, asoma }: Escena): { cajas: ReadonlyMap<string, Pose>; pantalla: number } {
  const cajas = new Map<string, Pose>()
  if (aqui) cajas.set(aqui.id, { ...AQUI, sale: aqui.ayer ? A_MEDIAS : fondo === undefined ? 0 : 1 })
  const k = PILA.k * apiladas(pila.length)
  const tocada = pila.findIndex((c) => c.id === asoma)
  pila.forEach((c, i) => {
    const suya = i === tocada
    const alza = suya ? ASOMA.suya : i < tocada ? ASOMA.encima : 0
    cajas.set(c.id, { x: PILA.x, y: (pila.length - 1 - i) * (ALTO + 0.03) * k + alza, z: PILA.z + (suya ? ASOMA.frente : 0), k, giro: [-0.03, 0.035, -0.015][i % 3]!, sale: 0 })
  })
  return { cajas, pantalla: aqui ? ALTO * AQUI.k : 0 }
}

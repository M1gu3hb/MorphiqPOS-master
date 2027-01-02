import type { DemostracionEnPantalla, LadoDeDemostracion } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

// EN CUÁL DE LOS DOS NEGOCIOS DE LA DEMOSTRACIÓN ESTÁ ESTE APARATO, con el motor encendido: `viva`, donde las ventas entran solas, o `mano`,
// donde sólo cuenta lo que hace la gente. Lo dice la sesión (datos/lugar.ts). Nulo: no es de demostración, y nada de esto se ofrece.

type Demostracion = Readonly<{
  lado: LadoDeDemostracion | null
  /** Lo último que dijo de cómo va. Nulo: todavía no contesta. */
  como: DemostracionEnPantalla | null
  /** Se está pasando al otro negocio: mientras, no se le pregunta nada al servidor. */
  cambiando: boolean
}>

let actual: Demostracion = { lado: null, como: null, cambiando: false }
const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}

export const demostracion = () => actual
export const useDemostracion = () => useSyncExternalStore(suscribir, demostracion, demostracion)
export function ponerDemostracion(cambio: Partial<Demostracion>) {
  const nueva = { ...actual, ...cambio }
  if (JSON.stringify(nueva) === JSON.stringify(actual)) return
  actual = nueva
  oyentes.forEach((o) => o())
}

/** Lo guardado en el aparato puede venir de otra versión. */
export const esUnLado = (x: unknown): x is LadoDeDemostracion => x === 'viva' || x === 'mano'
/** Esa sesión es de la pareja del negocio que se estaba viendo. */
export const esDelOtroLado = (suyo: LadoDeDemostracion | null | undefined) => esUnLado(suyo) && actual.lado !== null && suyo !== actual.lado

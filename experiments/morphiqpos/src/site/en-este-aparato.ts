import { useSyncExternalStore } from 'react'

import { entornoReal, leeJson } from '~/portal/datos/almacen'

// LO QUE LA DEMOSTRACIÓN GUARDA DE LA CONFIGURACIÓN. Lee y escucha igual que las mesas del portal (portal/datos/almacen.ts);
// lo que cambia es que aquí no hace falta candado: lo cambia una persona y hay que contestarle ahí mismo si se guardó. Cada
// cambio se pone encima de lo que hay en el disco, no de lo que se veía: si en otra ventana tocaron otra cosa, no se pierde.

export type Guardado<T> = {
  usa: () => T
  /** Lo de ahora, sin suscribirse. */
  lee: () => T
  /** `false`: se ve aquí, pero este aparato no lo dejó guardar. */
  guarda: (cambio: (hay: T) => T) => boolean
}

export function enEsteAparato<T>(clave: string, entiende: (crudo: unknown) => T): Guardado<T> {
  let ahora: T | null = null
  let deja: (() => void) | null = null
  const oyen = new Set<() => void>()
  const lee = () => entiende(leeJson(localStorage, clave))
  const foto = () => (ahora ??= lee())
  const avisa = () => oyen.forEach((f) => f())
  const suscribe = (f: () => void) => {
    deja ??= entornoReal().oye((c) => {
      if (c !== clave && c !== null) return
      ahora = null
      avisa()
    })
    oyen.add(f)
    return () => {
      oyen.delete(f)
      if (oyen.size) return
      deja?.()
      deja = ahora = null
    }
  }
  return {
    usa: () => useSyncExternalStore(suscribe, foto, foto),
    lee,
    guarda(cambio) {
      let bien = true
      let queda: T
      try {
        queda = cambio(lee())
        localStorage.setItem(clave, JSON.stringify(queda))
      } catch {
        queda = cambio(foto())
        bien = false
      }
      ahora = queda
      avisa()
      return bien
    },
  }
}

import { useSyncExternalStore } from 'react'

import type { RutaId } from './routes'

// Qué guías de primera vez ya se vieron en este aparato (una por pantalla), y la que se pidió volver a ver desde
// el panel. Se guarda en `localStorage`: la guía sale una vez, no cada turno.

const CLAVE = 'morphiqpos-guias'

function leer(): ReadonlySet<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

type Estado = { vistas: ReadonlySet<string>; pedida: RutaId | null }
let estado: Estado = { vistas: leer(), pedida: null }
const oyentes = new Set<() => void>()
const poner = (e: Estado) => {
  estado = e
  oyentes.forEach((o) => o())
}
const guardar = (vistas: ReadonlySet<string>) => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...vistas]))
  } catch {
    // Sin almacenamiento, vale mientras dure la pestaña.
  }
}

export const useGuias = () =>
  useSyncExternalStore(
    (o) => {
      oyentes.add(o)
      return () => oyentes.delete(o)
    },
    () => estado,
    () => estado,
  )

/** La guía de esta pantalla ya se vio (se terminó, se saltó o se dejó la pantalla con ella abierta). */
export function guiaVista(ruta: RutaId) {
  const vistas = new Set(estado.vistas).add(ruta)
  guardar(vistas)
  poner({ vistas, pedida: estado.pedida === ruta ? null : estado.pedida })
}

/** Volver a ver la guía de una pantalla, ya (panel → Ayuda). */
export const verGuia = (ruta: RutaId) => poner({ ...estado, pedida: ruta })

/** Todas las guías vuelven a salir la próxima vez que se entre a cada pantalla. */
export function reponerGuias() {
  guardar(new Set())
  poner({ vistas: new Set(), pedida: null })
}

import { useEffect, useSyncExternalStore } from 'react'

import { useFondoMedida } from '~/fondo/fondo'

// El costo medido de las opciones caras. Al cambiar una se anota los cuadros por segundo de ese momento y,
// ~3 s después (alcanza al menos una medida nueva del medidor, que se actualiza cada ~2 s), los de ahora.
// Se queda a la vista junto a la opción hasta el próximo cambio de esa misma opción.

export type Medido = { antes: number | null; despues: number | null | 'midiendo' }

const ESPERA = 3200
let fpsActual: number | null = null
let resultados: Readonly<Record<string, Medido>> = {}
const oyentes = new Set<() => void>()
const temporizadores = new Map<string, ReturnType<typeof setTimeout>>()
const poner = (r: Record<string, Medido>) => {
  resultados = r
  oyentes.forEach((o) => o())
}

/** Anota «antes» ahora y «después» en ~3 s. Se llama justo antes de aplicar el cambio. */
export function medirCambio(clave: string) {
  const antes = fpsActual
  clearTimeout(temporizadores.get(clave))
  poner({ ...resultados, [clave]: { antes, despues: 'midiendo' } })
  temporizadores.set(
    clave,
    setTimeout(() => {
      temporizadores.delete(clave)
      // Pestaña oculta: no se midió nada de verdad.
      const despues = document.visibilityState === 'visible' ? fpsActual : null
      poner({ ...resultados, [clave]: { antes, despues } })
    }, ESPERA),
  )
}

/** Monta una sola vez (cabecera): mantiene al día los cuadros por segundo aunque el panel esté cerrado. */
export function MedidorCosto() {
  const { fps } = useFondoMedida()
  useEffect(() => {
    fpsActual = fps
  }, [fps])
  return null
}

export function useMedido(clave: string): Medido | undefined {
  return useSyncExternalStore(
    (cb) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    () => resultados[clave],
    () => undefined,
  )
}

import { useMemo, useSyncExternalStore } from 'react'

import { equipo } from '~/data/personal'
import { usePersona } from '~/site/persona'
import { pedirAutorizacion } from '~/ui/autorizar'

import { almacen } from './datos/almacen'
import { puertaDelNegocio, type DelNegocio } from './datos/puerta'
import type { Quien } from './datos/tipos'

// La tarjeta de cliente frecuente en las pantallas del punto de venta: lo guardado y la puerta de quien entró.

export const useFrecuentes = () => useSyncExternalStore(almacen().oye, almacen().foto)
export function usePuertaDelNegocio(): DelNegocio {
  const yo = usePersona()
  const [id, rol] = [yo?.id ?? '', yo?.rol ?? 'cocina']
  const unica = equipo().filter((p) => p.rol === 'duena').length === 1
  return useMemo(() => puertaDelNegocio(almacen(), { id, rol }, unica), [id, rol, unica])
}
/** El PIN de gerencia, para lo que lo pide. Nulo: se arrepintió. */
export async function pideGerencia(asunto: { que: string; detalle?: string; motivo?: string }): Promise<Quien | null> {
  const firma = await pedirAutorizacion(asunto)
  const p = firma && equipo().find((x) => x.corto === firma.corto)
  return p ? { id: p.id, rol: p.rol } : null
}
export const nombreDe = (id: string) => (id === 'cliente' ? 'Con su ticket' : (equipo().find((p) => p.id === id)?.corto ?? 'Alguien'))

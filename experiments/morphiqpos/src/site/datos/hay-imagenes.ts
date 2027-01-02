import { useSyncExternalStore } from 'react'

// SI LAS IMÁGENES DEL NEGOCIO SE GUARDAN EN EL SERVIDOR. Lo dice él, con lo demás del negocio (datos/lugar.ts). Mientras no, y siempre en la
// demostración, cada una se queda en el aparato que la puso.

let hay = false
const oyentes = new Set<() => void>()
export function alCambiarHayImagenes(f: () => void) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
export const hayImagenes = () => hay
export const useHayImagenes = () => useSyncExternalStore(alCambiarHayImagenes, hayImagenes, hayImagenes)
export function ponerHayImagenes(si: boolean) {
  if (si === hay) return
  hay = si
  oyentes.forEach((f) => f())
}

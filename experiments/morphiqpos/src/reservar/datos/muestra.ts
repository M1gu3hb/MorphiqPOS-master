import type { Entorno } from '~/portal/datos/almacen'

import { creaPuerta } from './aparato'
import type { Config } from './config'
import { siembra } from './siembra'

// LA VISTA PREVIA. Es la página de verdad contestada en memoria: se puede reservar en ella y no llega a ningún lado.

/** Lee del aparato (su mapa, su negocio), pero lo que se escribe se queda aquí. */
function enMemoria(t: Entorno): Entorno {
  const mio = new Map<string, string | null>()
  return {
    ...t,
    disco: {
      ...t.disco,
      getItem: (k: string) => (mio.has(k) ? (mio.get(k) ?? null) : k.startsWith('morphiqpos-reservas') || k.startsWith('morphiqpos-proveedor') ? null : t.disco.getItem(k)),
      setItem: (k: string, v: string) => void mio.set(k, v),
      removeItem: (k: string) => void mio.set(k, null),
    } as Entorno['disco'],
    candado: async (_, hacer) => hacer(),
  }
}
export type PuertaDeMuestra = ReturnType<typeof puertaDeMuestra>
export function puertaDeMuestra(entorno: Entorno, inicial: Config, ahora: () => number) {
  let c = inicial
  const oyen = new Set<() => void>()
  const p = creaPuerta({ entorno: { ...enMemoria(entorno), ahora }, siembra, pagina: '', config: () => ({ ...c, publicacion: { ...c.publicacion, estado: 'publicada' } }) })
  p.alCambiar(() => oyen.forEach((f) => f()))
  return {
    ...p,
    alCambiar(f: () => void) {
      oyen.add(f)
      return () => void oyen.delete(f)
    },
    /** Se cambió algo en la configuración: la página lo enseña al momento. */
    viste(nueva: Config) {
      c = nueva
      oyen.forEach((f) => f())
    },
  }
}

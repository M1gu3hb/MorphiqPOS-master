import type { Entorno } from '~/portal/datos/almacen'

import { creaPuerta } from './aparato'
import { ZONA_DE_MUESTRA, type Config } from './config'
import { paredDe } from './fechas'
import { CLAVE_DEL_PISO } from './plano'
import { siembra } from './siembra'
import type { Casa, Pedido, Puerta } from './tipos'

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
/** `vacia`: sin nadie de ejemplo, ni en el libro ni en las mesas. `sinCodigo`: el teléfono va escrito, como cuando no hay quien mande el código. */
export type ComoSeVe = Readonly<{ vacia?: boolean; sinCodigo?: boolean }>
/** Las mesas de un salón donde no hay nadie. */
const sinGente = (t: Entorno): Entorno => ({ ...t, disco: { ...t.disco, getItem: (k: string) => (k === CLAVE_DEL_PISO ? JSON.stringify({ dia: paredDe(t.ahora(), ZONA_DE_MUESTRA).dia, mesas: [] }) : t.disco.getItem(k)), setItem: (k: string, v: string) => t.disco.setItem(k, v), removeItem: (k: string) => t.disco.removeItem(k) } })

/** Se aparta sin pedir el código, igual que en la página: aquí se comprueba solo, con el del ejemplo. */
function sinPedirCodigo(p: Puerta, id: () => string): Pick<Puerta, 'casa' | 'escrito' | 'apartar'> {
  let telefono = ''
  let foto: Readonly<{ de: Casa; casa: Casa }> | null = null
  return {
    casa() {
      const de = p.casa()
      if (foto?.de !== de) foto = { de, casa: { ...de, comprueba: false } }
      return foto.casa
    },
    escrito: (t) => void (telefono = t),
    async apartar(x: Pedido) {
      if (!p.conocido()) {
        const e = await p.codigo({ telefono, reto: 'ejemplo.9999.', intento: id() })
        const r = e.ok ? await p.comprobar({ envio: e.envio, codigo: e.ejemplo ?? '' }) : e
        if (!r.ok) return r
      }
      return p.apartar(x)
    },
  }
}

export type PuertaDeMuestra = ReturnType<typeof puertaDeMuestra>
export function puertaDeMuestra(entorno: Entorno, inicial: Config, ahora: () => number, { vacia, sinCodigo }: ComoSeVe = {}) {
  let c = inicial
  const oyen = new Set<() => void>()
  const suyo = { ...enMemoria(entorno), ahora }
  const p = creaPuerta({ entorno: vacia ? sinGente(suyo) : suyo, ...(!vacia && { siembra }), pagina: '', config: () => ({ ...c, publicacion: { ...c.publicacion, estado: 'publicada' } }) })
  p.alCambiar(() => oyen.forEach((f) => f()))
  return {
    ...p,
    ...(sinCodigo && sinPedirCodigo(p, suyo.id)),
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

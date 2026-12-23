import { useSyncExternalStore } from 'react'

import { ajustesPapel, leerAjustesPapel, LARGO_MENSAJE, MAX_COPIAS, ponerAjustesPapel, type AjustesPapel, type PapelId, type RenglonPapel } from '~/data/papel'

// Los papeles del negocio, vivos: lo que se cambia en «Ticket y folios» se guarda en este equipo y vale en el siguiente
// papel que salga. Cuando llegue el motor, `poner` será un comando con permiso; quien lee no cambia.

const CLAVE = 'morphiqpos-papeles'

function leer(): AjustesPapel | null {
  try {
    const v = localStorage.getItem(CLAVE)
    return v ? leerAjustesPapel(JSON.parse(v)) : null
  } catch {
    return null
  }
}
const guardado = typeof localStorage === 'undefined' ? null : leer()
if (guardado) ponerAjustesPapel(guardado)

/** Se piden aquí y no en `data/papel.ts`: así, quien arma un papel siempre trae ya leído lo que el negocio guardó. */
export { ajustesPapel }

const oyentes = new Set<() => void>()
// Otra pestaña cambió los papeles: ésta los toma, para no guardar encima lo que tenía de antes.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    const otro = e.key === CLAVE ? leer() : null
    if (!otro) return
    ponerAjustesPapel(otro)
    oyentes.forEach((o) => o())
  })

function poner(cambio: Partial<AjustesPapel>) {
  const a = { ...ajustesPapel(), ...cambio }
  ponerAjustesPapel(a)
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...a, sabeDelCorreo: true }))
  } catch {
    // Sin almacenamiento el cambio vive mientras dure la página.
  }
  oyentes.forEach((o) => o())
}

export const useAjustesPapel = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, ajustesPapel)

/** Todas las listas de una vez: al estrenar el negocio y al deshacerlo. */
export const ponerFuera = (fuera: AjustesPapel['fuera']) => poner({ fuera })
const conFuera = (papel: PapelId, lista: readonly RenglonPapel[]) => poner({ fuera: { ...ajustesPapel().fuera, [papel]: lista } })
export const quitarRenglon = (papel: PapelId, r: RenglonPapel) => conFuera(papel, [...ajustesPapel().fuera[papel].filter((x) => x !== r), r])
export const ponerRenglon = (papel: PapelId, r: RenglonPapel) => conFuera(papel, ajustesPapel().fuera[papel].filter((x) => x !== r))
export const setCopias = (papel: PapelId, n: number) => poner({ copias: { ...ajustesPapel().copias, [papel]: Math.min(MAX_COPIAS, Math.max(1, Math.round(n))) } })
export const setMensaje = (t: string) => poner({ mensaje: t.slice(0, LARGO_MENSAJE) })
/** El papel con el que se abre «Ticket y folios», si lo pidió el buscador. Se toma una sola vez. */
let pedido: PapelId | null = null
export const pedirPapel = (p: PapelId | null) => {
  pedido = p
}
export function tomarPapel(): PapelId {
  const p = pedido ?? 'ticket'
  pedido = null
  return p
}
/** Adelanta el folio que sigue. Nunca lo regresa: dos tickets con el mismo número no se distinguen. */
export const adelantarFolio = (cual: 'folioDesde' | 'corteDesde', n: number) => {
  if (Number.isSafeInteger(n) && n > ajustesPapel()[cual]) poner({ [cual]: n })
}

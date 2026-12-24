import { useSyncExternalStore } from 'react'

import { MOTOR } from './datos/encendido'
import { alCambiarEstaciones, cocinaGuardada, guardarEstaciones } from './estaciones'
import { prefs } from './prefs'

// Qué estación es ESTE aparato y cómo ve sus comandas. Vive en él: la tableta de la brasa abre siempre en Brasa, con su orden.
// Quien llega con el código de una estación (…/cocina?estacion=brasa) queda en ella.

export const TODO = 'todo'
export type Modo = 'comanda' | 'platillo'
export type Orden = 'viejas' | 'nuevas' | 'mesa'
/** `salidas`: si enseña las que ya salieron. */
export type Mia = Readonly<{ id: string; modo: Modo; orden: Orden; salidas: boolean }>
const CLAVE = 'morphiqpos-mi-estacion'
const PARAMETRO = 'estacion'

function guardar(m: Mia) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(m))
  } catch {
    // Sin dónde guardar, vale mientras esté abierto.
  }
}
function leer(): Mia {
  let g: Partial<Mia> | null = null
  try {
    g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<Mia> | null
  } catch {
    // Lo guardado no se entiende: como nuevo.
  }
  const guardada: Mia = { id: typeof g?.id === 'string' ? g.id : TODO, modo: g?.modo === 'platillo' ? 'platillo' : 'comanda', orden: g?.orden === 'nuevas' || g?.orden === 'mesa' ? g.orden : 'viejas', salidas: g?.salidas !== false }
  const llega = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(PARAMETRO)
  if (!llega) return guardada
  const nueva = { ...guardada, id: llega }
  guardar(nueva)
  // El código sale de la vista por estación. Sin el motor, los ajustes no viajan de un aparato a otro: aquí también se prende.
  if (!MOTOR && !cocinaGuardada().porEstacion) guardarEstaciones({ ...cocinaGuardada(), porEstacion: true })
  history.replaceState(history.state, '', location.pathname)
  return nueva
}
let mia = leer()
const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  const sin = alCambiarEstaciones(o)
  return () => {
    oyentes.delete(o)
    sin()
  }
}

/** La de este aparato; si ya no existe, todo. */
export const miEstacion = () => (cocinaGuardada().estaciones.some((e) => e.id === mia.id) ? mia.id : TODO)
/** ¿Esa estación se ve en papeles, con su pase? Sólo si así se dejó en Configuración → Cocina. La versión ligera, siempre en tarjetas. */
export const enPapeles = (id = miEstacion()) => cocinaGuardada().porEstacion && id !== TODO && prefs().version !== 'ligera' && !MOTOR
export function ponerMia(que: Partial<Mia>) {
  mia = { ...mia, ...que }
  guardar(mia)
  oyentes.forEach((o) => o())
}
export const useMia = () => useSyncExternalStore(suscribir, () => mia)

/** La dirección que abre esa estación en otro aparato: la que va en su código. */
export const direccionDe = (id: string) => `${location.origin}/morphiqpos/cocina?${PARAMETRO}=${encodeURIComponent(id)}`

import { personaActual, usePersona } from '../persona'
import { prefs, setPersonal, type Personal } from '../prefs'

// «Caja y gerencia» es sólo de la dueña: desde ahí se sube el tope del descuento y se repone la caja de ejemplo. Lo demás del
// panel (colores, versión ligera, sonido) es de todos.

const SUYA = 'caja'
const SUYOS = ['cajaAlEmpezar', 'topeDescuento', 'dividir'] as const satisfies readonly (keyof Personal)[]

/** Las secciones que ve quien está. */
export function useLasQueVe<S extends { id: string }>(secciones: readonly S[]): readonly S[] {
  const esDuena = usePersona()?.rol === 'duena'
  return secciones.filter((s) => esDuena || s.id !== SUYA)
}

/** Pegar una configuración o restablecerla cambia todo menos lo de esa sección, si no está la dueña. */
export function cuidandoLaCaja<T>(hacer: () => T): T {
  const antes = prefs()
  const r = hacer()
  if (personaActual()?.rol !== 'duena') for (const k of SUYOS) if (prefs()[k] !== antes[k]) setPersonal(k, antes[k])
  return r
}

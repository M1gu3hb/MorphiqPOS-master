import { useMemo, useSyncExternalStore } from 'react'

import { claveDeCuenta, leeCuenta, type Entorno } from '../datos/almacen'
import { CLAVE_CODIGOS, cuentaDelCodigo, leeCodigos } from '../datos/codigos'
import type { Propina } from '../datos/tipos'

// LA PROPINA QUE ELIGIÓ LA MESA, para Cobrar. Llega en cuanto la eligen en el teléfono, también si la caja ya tenía abierta la cuenta.

/** Como la escribe la caja: en pesos o en por ciento. `null`: no han elegido. */
export function propinaDelPortal(n: number, t: Pick<Entorno, 'disco'> = { disco: localStorage }): Propina | null {
  const visita = cuentaDelCodigo(leeCodigos(t), n)
  const p = (visita ? leeCuenta(t, visita) : null)?.cuenta?.propina
  return !p ? null : p.modo === 'monto' ? { modo: 'monto', valor: p.valor / 100 } : p
}

const oyen = new Set<() => void>()
/** Esta ventana acomodó las cuentas: a ella misma nadie le avisa de lo que guarda. */
export const avisaPropinas = () => oyen.forEach((f) => f())
export function oyePropinas(f: () => void): () => void {
  const o = (e: StorageEvent) => {
    if (e.key === null || e.key === CLAVE_CODIGOS || e.key.startsWith(claveDeCuenta(''))) f()
  }
  oyen.add(f)
  window.addEventListener('storage', o)
  return () => {
    oyen.delete(f)
    window.removeEventListener('storage', o)
  }
}

export function usePropinaDelPortal(n: number): Propina | null {
  const lee = () => JSON.stringify(propinaDelPortal(n))
  const x = useSyncExternalStore(oyePropinas, lee, lee)
  return useMemo(() => JSON.parse(x) as Propina | null, [x])
}

import { platillo, type Linea } from '~/data/menu'
import { manda } from '~/portal/pos/comanda'

import { agregarRenglon } from './datos/ordenes-vivas'
import { cambiarCantidad, enviarACocina, lineasDe, marcarDespues, sesion, type Propina, type Sesion } from './sesion'

// Lo que Cobrar hace distinto con el motor, antes de recibir el dinero.

/** «Mandarlo y cobrar»: sale todo junto a cocina, también lo que iba después. Lo que se acabó no se cobra: se quita. */
export function mandarParaCobrar(n: number, ids: readonly string[]) {
  const suyas = lineasDe(sesion(), n).filter((l) => ids.includes(l.id) && !l.enviada)
  const van = suyas.filter((l) => !platillo(l.platillo).agotado)
  suyas.filter((l) => !van.includes(l)).forEach((l) => cambiarCantidad(n, l.id, 0))
  van.filter((l) => l.despues).forEach((l) => marcarDespues(n, l.id, false))
  enviarACocina(n)
}
/** «Quitarlo y cobrar». */
export const quitarParaCobrar = (n: number, ids: readonly string[]) => ids.forEach((id) => cambiarCantidad(n, id, 0))

/** «Agregar» sin salir de Cobrar: sale a cocina sólo eso, cada cosa en su renglón. Lo que ya esperaba se queda como estaba. */
export function agregarParaCobrar(n: number, piden: readonly Omit<Linea, 'id' | 'enviada'>[]) {
  const habia = new Set(lineasDe(sesion(), n).map((l) => l.id))
  piden.forEach((x) => agregarRenglon(n, x, true))
  manda(
    n,
    lineasDe(sesion(), n)
      .filter((l) => !habia.has(l.id))
      .map((l) => l.id),
  )
}

/** La propina que la mesa eligió en su teléfono: llega con su cuenta. */
export function propinaElegida(s: Sesion, n: number): Propina | null {
  const p = s.cuentas?.[n]?.de.propinaElegida
  return p ? { modo: p.modo, valor: p.modo === 'monto' ? p.valor / 100 : p.valor } : null
}

import { platillo } from '~/data/menu'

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

/** La propina que la mesa eligió en su teléfono: llega con su cuenta. */
export function propinaElegida(s: Sesion, n: number): Propina | null {
  const p = s.cuentas?.[n]?.de.propinaElegida
  return p ? { modo: p.modo, valor: p.modo === 'monto' ? p.valor / 100 : p.valor } : null
}

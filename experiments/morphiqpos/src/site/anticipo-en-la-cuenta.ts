import { poner } from './datos/estado'
import { consumoDe, hayDinero, ponerAnticipo, sesion } from './sesion'

// EL ÚNICO PUERTO entre una reserva pagada en línea y la cuenta de su mesa. Entra como «Anticipo», que no es efectivo, una sola vez por
// folio. Contesta `false` si no quedó: quien la sienta lo ve dicho y no se pierde el dinero.

export type AnticipoDeReserva = { /** Centavos enteros. */ monto: number; folio: string; cliente: string }
/** A una cuenta que ya se está cobrando no entra. */
export const dejaAnticipo = (mesa: number, anticipo: AnticipoDeReserva): boolean => !hayDinero(sesion(), mesa) && ponerAnticipo(mesa, anticipo)

/** No eran ellos: sale de esa cuenta y vuelve a contar cuando se siente su reserva. `false`: ahí ya no está, o ya se está cobrando. */
export function quitarAnticipo(mesa: number, folio: string): boolean {
  const s = sesion()
  if (s.anticipos?.[mesa]?.folio !== folio || hayDinero(s, mesa)) return false
  const { [mesa]: _, ...anticipos } = s.anticipos
  const queda = { ...s, anticipos }
  poner({ ...queda, mesas: s.mesas.map((m) => (m.n === mesa ? { ...m, consumo: consumoDe(queda, mesa) } : m)) })
  return true
}
/** Ese folio ya se puso en alguna cuenta: está ahí, o ya se cerró con él. */
export const yaEntro = (folio: string): boolean => {
  const { anticipos = {}, anticiposCerrados = [] } = sesion()
  return Object.values(anticipos).some((a) => a.folio === folio) || anticiposCerrados.some((a) => a.folio === folio)
}

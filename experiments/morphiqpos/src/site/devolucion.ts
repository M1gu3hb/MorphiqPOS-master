import { consumoDeVenta, type Venta } from '~/data/tickets'

import { cuentaDevuelta } from './frecuentes-cobro'
import { deshacerDevolucion, devolverVenta, sesion } from './sesion'

// Devolver dinero de una venta y, con lo que quedó, avisarle a la tarjeta de cliente frecuente: nadie se queda con la visita o los puntos
// de algo que se le devolvió. Deshacerlo también se le avisa.

const enCentavos = (x: number) => Math.round(x * 100)
function avisa(v: Venta) {
  const devuelto = (sesion().devoluciones ?? []).filter((d) => d.folio === v.folio).reduce((t, d) => t + enCentavos(d.consumo), 0)
  cuentaDevuelta(v.folio, Math.max(0, enCentavos(consumoDeVenta(v)) - devuelto))
}
export function devolver(d: Parameters<typeof devolverVenta>[0], v: Venta) {
  const id = devolverVenta(d, v)
  if (id !== null) avisa(v)
  return id
}
export function deshacer(id: string, v: Venta) {
  const ya = deshacerDevolucion(id)
  if (ya) avisa(v)
  return ya
}

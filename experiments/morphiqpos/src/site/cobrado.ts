import { Alert02Icon, Tick02Icon } from '@hugeicons/core-free-icons'

import { mxn } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import type { terminarCobro, Toma } from './cobro'
import { laMesa, LaMesa } from './nombres'

/** Cómo quedó la cuenta, haya cobrado la muestra o el servidor. */
type Quedo = Omit<ReturnType<typeof terminarCobro>, 'pase'>

/** Lo que ya no es como era cuando se tocó «Cobrar». */
export function avisarSiCambio({ mesa, falta, deMas, abierta }: Quedo) {
  const titulo = falta > 0 ? `Faltan ${mxn(falta)} en ${laMesa(mesa)}` : deMas > 0 ? `Pagaron ${mxn(deMas)} de más en ${laMesa(mesa)}` : abierta ? `Entró un pedido en ${laMesa(mesa)}` : null
  if (titulo) avisar({ titulo, detalle: 'La cuenta cambió mientras se cobraba.', tono: 'alerta', icono: Alert02Icon })
}
/** Se cobró sin que nadie estuviera en la pantalla. */
export function avisarCobrado({ aPagar, ultima }: Toma['cobro'], r: Quedo) {
  avisar({ titulo: `Se cobraron ${mxn(aPagar)} en ${laMesa(r.mesa)}`, icono: Tick02Icon })
  if (ultima) avisarSiCambio(r)
  if (r.sobra > 0) avisar({ titulo: `Sobraron ${mxn(r.sobra)} del anticipo`, detalle: `${LaMesa(r.mesa)}. No se regresan solos: lo resuelve gerencia.`, tono: 'alerta', icono: Alert02Icon })
}

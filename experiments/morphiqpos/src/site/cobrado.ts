import { Alert02Icon, LoyaltyCardIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import type { CuentaEnPantalla, TarjetaAlCobrar } from '@morphiqpos/contracts'

import { miles, mxn } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import type { terminarCobro, Toma } from './cobro'
import { laMesa, LaMesa } from './nombres'

/** Cómo quedó la cuenta, haya cobrado la muestra o el servidor. */
type Quedo = Omit<ReturnType<typeof terminarCobro>, 'pase'> & Readonly<{ /** Sólo con el motor: lo que pasó con la tarjeta de su cliente. */ tarjeta?: TarjetaAlCobrar }>

/**
 * Lo que se puede cancelar de lo que se acaba de cobrar: lo de la caja, que el anticipo lo resuelve gerencia. La que quedó en $0 también se
 * puede: no hay nada que devolver, y si usó un premio, vuelve a su tarjeta.
 */
export function porCancelar({ id, pagos, renglones }: Pick<CuentaEnPantalla, 'id' | 'pagos' | 'renglones'>) {
  const vivos = pagos.filter((p) => !p.devuelto)
  const suyos = vivos.filter((p) => p.metodo !== 'anticipo')
  const centavos = suyos.reduce((t, p) => t + p.montoCentavos + p.propinaCentavos, 0)
  return centavos || !vivos.length ? { id, centavos, pagos: suyos, renglones } : undefined
}
/** Lo que ya no es como era cuando se tocó «Cobrar». */
export function avisarSiCambio({ mesa, falta, deMas, abierta }: Quedo) {
  const titulo = falta > 0 ? `Faltan ${mxn(falta)} en ${laMesa(mesa)}` : deMas > 0 ? `Pagaron ${mxn(deMas)} de más en ${laMesa(mesa)}` : abierta ? `Entró un pedido en ${laMesa(mesa)}` : null
  if (titulo) avisar({ titulo, detalle: 'La cuenta cambió mientras se cobraba.', tono: 'alerta', icono: Alert02Icon })
}
/** Lo que esa cuenta le dejó en su tarjeta de cliente frecuente. Si no sumó por una regla, se ve en «Su tarjeta»; si falló, se dice, para que alguien la sume. */
export function avisarDeSuTarjeta({ tarjeta }: Quedo, nombre = 'Su cliente') {
  if (!tarjeta) return
  if ('no' in tarjeta) {
    if (tarjeta.no === 'no-se-pudo') avisar({ titulo: 'La cuenta no se sumó en su tarjeta', detalle: 'El cobro sí quedó. Súmala desde Tarjetas.', tono: 'alerta', icono: Alert02Icon })
    return
  }
  const { cuanto, gano, avance } = tarjeta
  const que = `${miles(cuanto)} ${avance.como === 'visitas' ? (cuanto === 1 ? 'visita' : 'visitas') : cuanto === 1 ? 'punto' : 'puntos'}`
  avisar({ titulo: gano.length ? `${nombre} ganó ${gano.map((x) => x.nombre).join(' y ')}` : `${nombre}: ${que} más en su tarjeta`, detalle: gano.length ? 'Se queda en su tarjeta, para cuando quiera.' : undefined, icono: LoyaltyCardIcon })
}
/** Se cobró sin que nadie estuviera en la pantalla. */
export function avisarCobrado({ aPagar, ultima }: Toma['cobro'], r: Quedo) {
  avisar({ titulo: `Se cobraron ${mxn(aPagar)} en ${laMesa(r.mesa)}`, icono: Tick02Icon })
  if (ultima) avisarSiCambio(r)
  avisarDeSuTarjeta(r)
  if (r.sobra > 0) avisar({ titulo: `Sobraron ${mxn(r.sobra)} del anticipo`, detalle: `${LaMesa(r.mesa)}. No se regresan solos: lo resuelve gerencia.`, tono: 'alerta', icono: Alert02Icon })
}

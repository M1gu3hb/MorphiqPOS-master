import { esDeLlevar } from '~/data/llevar'

import { traerCajas } from './cajas-vivas'
import { estado } from './estado'
import { traerPedidos } from './llevar-vivos'
import { traerMesas } from './mesas-vivas'
import { releer } from './ordenes-vivas'
import { siSeVeUna } from './tickets-vivos'

/**
 * Se cobró, se regresó o se canceló algo: la cuenta, la mesa, la caja y la venta que se está viendo se vuelven a pedir. Nadie lo espera: la
 * pantalla ya tiene lo que contestó el servidor. Si no se pudo, lo repite el vigía, que es quien lo dice.
 */
export function alMoverseElDinero() {
  const nada = () => undefined
  void releer({ sinAviso: true }).catch(nada)
  void traerMesas().catch(nada)
  void traerCajas().catch(nada)
  void siSeVeUna().catch(nada)
  if (Object.keys(estado.cuentas ?? {}).some((n) => esDeLlevar(Number(n)))) void traerPedidos().catch(nada)
}

import { almacen } from './datos/almacen'
import { puertaDelNegocio } from './datos/puerta'
import { cuentaDeCobro, type Cobro } from './cuenta-de-cobro'

// Se baja sólo si la tarjeta está encendida (site/frecuentes.ts). Cobrar nunca espera por esto ni se detiene si falla.

const caja = () => puertaDelNegocio(almacen(), { id: 'sistema', rol: 'caja' })
export const anota = (c: Cobro) => caja().anota(cuentaDeCobro(c))
/** `queda`: lo que de verdad consumió, en centavos. */
export const devuelve = (folio: string, queda = 0) => caja().devolver({ cuenta: folio, queda })

import type { PagoEnPantalla } from '@morphiqpos/contracts'

import { juntas, valeEn, type Billetes, type Piezas } from '~/data/billetes'
import { cuadra, DENOMINACIONES } from '~/data/caja'

import { ventaGuardada } from '../venta-guardada'
import { enCentavos } from './traducir'

// CON QUÉ BILLETES SE PAGÓ Y SE REGRESÓ, COMO LO PIDE EL MOTOR. Se suman aquí antes de mandarlos: él rechaza lo que no suma, y un cobro
// no se detiene por esto. Lo que no suma se dice en la pantalla y va sin billetes. Con el ajuste apagado no viaja nada.

type Pieza = Readonly<{ denominacionCentavos: number; piezas: number }>
/** Lo que entró al cajón y lo que salió. */
export type EnElCajon = Readonly<{ entran: readonly Pieza[]; salen: readonly Pieza[] }>

const lista = (p: Piezas): readonly Pieza[] => DENOMINACIONES.flatMap(({ valor }) => (p[valor] ? [{ denominacionCentavos: enCentavos(valor), piezas: p[valor] }] : []))
/** `neto`: lo que se queda en el cajón. Si no es eso lo que suman, o no hay ninguno, nada. */
function siSuman({ entra, sale }: Billetes, neto: number): EnElCajon | undefined {
  const van = { entran: lista(entra), salen: lista(sale) }
  const hay = van.entran.length + van.salen.length > 0
  return ventaGuardada().anotarBilletes && hay && cuadra((enCentavos(valeEn(entra)) - enCentavos(valeEn(sale)) - neto) / 100) ? van : undefined
}

/** Los de un cobro: lo que dieron es lo recibido, y lo que se quedó es lo cobrado. */
export const loQueEntro = (b: Billetes | undefined, { pagaCentavos, recibidoCentavos }: { pagaCentavos: number; recibidoCentavos: number }) =>
  b && cuadra((enCentavos(valeEn(b.entra)) - recibidoCentavos) / 100) ? siSuman(b, pagaCentavos) : undefined
/** Unos por otros: entra lo mismo que sale. */
export const losCambiados = (b: Billetes) => siSuman(b, 0)
/** Los que se regresan: del cajón sale esa cantidad. */
export const loQueSeRegresa = (b: Billetes | undefined, centavos: number) => (b && centavos > 0 ? siSuman(b, -centavos) : undefined)

/** Con qué se pagó cada cobro que se anotó en esta página. El servidor no lo contesta, y en el aparato no se guarda. */
const deCadaPago = new Map<string, Billetes>()
export const recordarBilletes = (pagoId: string, b: Billetes) => void deCadaPago.set(pagoId, b)

const enEfectivo = (pagos: readonly PagoEnPantalla[]) => pagos.filter((p) => p.metodo === 'efectivo' && !p.devuelto)
export const efectivoDe = (pagos: readonly PagoEnPantalla[]) => enEfectivo(pagos).reduce((t, p) => t + p.montoCentavos + p.propinaCentavos, 0)
/** Lo contrario de como se cobraron: salen los que dieron y vuelve el cambio. Si de alguno no se sabe, nada. */
export function deRegreso(pagos: readonly PagoEnPantalla[]): Billetes | undefined {
  const suyos = enEfectivo(pagos).map((p) => deCadaPago.get(p.id))
  const son = suyos.filter((b) => b !== undefined)
  return son.length && son.length === suyos.length ? { entra: juntas(son.map((b) => b.sale)), sale: juntas(son.map((b) => b.entra)) } : undefined
}

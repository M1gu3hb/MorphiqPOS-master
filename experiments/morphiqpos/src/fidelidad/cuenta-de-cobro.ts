import { importeDe, platillo, type Linea } from '~/data/menu'

import type { Cuenta } from './datos/tipos'

// DE UNA CUENTA COBRADA A LO QUE CUENTA PARA LA TARJETA: en centavos enteros, sin propina, con sus descuentos y por sección de la carta.

export type Cobro = Readonly<{
  folio: string
  mesa: string
  cuando: number
  llevar: boolean
  /** En pesos, como los lleva la pantalla: antes del descuento, el descuento y lo que se cobró. Con el IVA aparte, lo cobrado puede ser más. */
  bruto: number
  descuento: number
  consumo: number
  lineas: readonly Linea[]
  pase: string
}>
const centavos = (pesos: number) => Math.max(0, Math.round(pesos * 100))

export function cuentaDeCobro({ bruto, descuento, consumo, lineas, ...resto }: Cobro): Cuenta {
  let por: Cuenta['por'] = {}
  for (const l of lineas) {
    const importe = centavos(importeDe(l))
    const { categoria } = platillo(l.platillo)
    if (importe) por = { ...por, [categoria]: (por[categoria] ?? 0) + importe }
  }
  return { ...resto, consumo: centavos(consumo), rebaja: Math.min(centavos(bruto), centavos(descuento)), por }
}

import type { AjustesDeVenta, FormaDePago } from '~/site/ventas'

// LA CUENTA DE $100 de «Ventas y cobro» (P03): con ella se ve lo que se decide, renglón por renglón, como saldría en papel.
// Es de muestra: el platillo y quien cobra son inventados. Todo en centavos enteros.

export type Parte = 'propina' | 'descuento' | 'cobro' | 'iva'
/** Los puestos a los que aquí se les pone tope. Gerencia da el PIN. */
export type Puesto = 'mesero' | 'cajero'
type Reglas = Pick<AjustesDeVenta, 'iva' | 'propina' | 'descuentos' | 'formasDePago' | 'cobran'>

export const PRECIO = 100_00
export const PLATILLO = 'Enchiladas suizas'
export const FORMAS: Readonly<Record<FormaDePago, string>> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }
export const LAS_FORMAS = Object.keys(FORMAS) as FormaDePago[]

export const importe = (centavos: number) => (centavos / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** «$116», y sus centavos sólo si tiene. */
export const pesos = (centavos: number) => `$${importe(centavos).replace(/\.00$/, '')}`
/** 1600 es «16». */
export const enPorciento = (puntosBase: number) => String(puntosBase / 100)

export type Cuenta = Readonly<{ descuento: number; subtotal: number; iva: number; propina: number; total: number }>
/** Lo que se cobra. Cada parte suma sólo lo suyo: en «Descuento» no hay propina, ni al revés. */
export function cuentaDe({ iva: regla, propina, descuentos }: Reglas, parte: Parte, puesto: Puesto = 'mesero'): Cuenta {
  const tope = descuentos.topes[puesto]
  const descuento = parte === 'descuento' && descuentos.activos ? Math.min(Math.round((PRECIO * tope.puntosBase) / 10_000), tope.centavos ?? PRECIO) : 0
  const base = PRECIO - descuento
  const subtotal = regla.incluido ? Math.round((base * 10_000) / (10_000 + regla.puntosBase)) : base
  const iva = regla.incluido ? base - subtotal : Math.round((base * regla.puntosBase) / 10_000)
  const suPropina = parte === 'propina' && propina.activa ? Math.round(((subtotal + iva) * (propina.puesta ?? 0)) / 100) : 0
  return { descuento, subtotal, iva, propina: suPropina, total: subtotal + iva + suPropina }
}

/** Un renglón del papel. `marca`: el que cambia con lo que se está tocando. */
export type Renglon = Readonly<{ id: string; izq: string; der?: string; marca?: boolean; grande?: boolean }>

/** Lo que dice el papel, de arriba abajo. Lo que vale cero no se imprime. */
export function renglonesDe(a: Reglas, parte: Parte, puesto: Puesto): Renglon[] {
  const c = cuentaDe(a, parte, puesto)
  const tope = a.descuentos.topes[puesto].puntosBase
  // Si lo detuvo el máximo en dinero, ya no es ese por ciento.
  const entero = c.descuento === Math.round((PRECIO * tope) / 10_000)
  const forma = a.formasDePago.includes('tarjeta') ? 'tarjeta' : a.formasDePago[0]
  return [
    ...(c.descuento > 0 ? [{ id: 'descuento', izq: entero ? `Descuento ${enPorciento(tope)} %` : 'Descuento', der: `−${importe(c.descuento)}`, marca: true }] : []),
    ...(a.iva.puntosBase > 0
      ? [
          { id: 'subtotal', izq: 'Subtotal', der: importe(c.subtotal) },
          { id: 'iva', izq: `IVA ${enPorciento(a.iva.puntosBase)} %`, der: importe(c.iva), marca: parte === 'iva' },
        ]
      : []),
    ...(c.propina > 0 ? [{ id: 'propina', izq: `Propina ${a.propina.puesta} %`, der: importe(c.propina), marca: true }] : []),
    { id: 'total', izq: 'Total', der: `$${importe(c.total)}`, grande: true },
    ...(parte === 'cobro' && forma
      ? [
          { id: 'pago', izq: 'Pago', der: FORMAS[forma] },
          { id: 'cobro', izq: 'Cobró', der: a.cobran === 'piso' ? 'Itzel, mesera' : 'Rocío, caja', marca: true },
        ]
      : []),
  ]
}

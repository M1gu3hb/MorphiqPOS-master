import type { FormaDePago, PuestoConTope } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import type { Iva } from '~/data/iva'
import { gerenteDelPin } from '~/data/personal'
import * as como from '~/data/ventas'
import type { AjustesDeVenta, Cambio, EligePropina, No } from '~/data/ventas'

import { MOTOR } from './datos/encendido'
import { bolsaPagada } from './datos/estado'
import type { ModoDividir } from './prefs'
import { alCambiarSesion, consumoDe, exigir, sesion } from './sesion'
import { alCambiarVenta, guardarVenta, seGuardo, tomarVentaGuardada, ventaGuardada } from './venta-guardada'

// VENTAS Y COBRO, EN VIVO (P03). Cada acción cambia, guarda y contesta si se pudo o por qué no. Las cuentas están en
// data/ventas.ts. El IVA y quién cobra viajan con el PIN de administración, que ni se guarda ni se anota. Se deshace el último
// cambio, uno solo.

export { VENTA_DE_FABRICA } from '~/data/ventas'
export type { Iva } from '~/data/iva'
export type { AjustesDeVenta, EligePropina } from '~/data/ventas'
export type { FormaDePago, PuestoConTope, TopeDeDescuento } from '@morphiqpos/contracts'

export type VentasVivas = AjustesDeVenta &
  Readonly<{
    /** Las que hoy tienen algo sin cobrar. Nulo: no se sabe. */
    cuentasAbiertas: number | null
    puedeDeshacer: boolean
    /** Lo último movió el IVA o quién cobra: regresarlo también pide el PIN. */
    deshacerPidePin: boolean
    /** `false`: el cambio se ve, pero este aparato no lo pudo guardar. */
    guardado: boolean
  }>
export type Hecho = Readonly<{ ok: true }> | No
/** `autorizo`: el nombre corto de quien puso el PIN. */
export type ConPin = Promise<Readonly<{ ok: true; autorizo: string }> | No>
/** `sigue`: es el mismo gesto, el deslizador que no se ha soltado. Deshacer regresa a como estaba al empezarlo. */
type Gesto = { sigue?: boolean }

const BIEN = { ok: true } as const
const no = (porque: string): No => ({ ok: false, porque })

// ─── Leer ───────────────────────────────────────────────────────────────────

let ultimo: { que: string; conPin: boolean; antes: AjustesDeVenta; luego: AjustesDeVenta } | null = null
/** Lo que se puede deshacer: si otra ventana lo cambió después, ya no. */
const porDeshacer = () => (ultimo?.luego === ventaGuardada() ? ultimo : null)

const abiertas = () => sesion().mesas.filter((m) => !bolsaPagada(sesion(), m.n) && (consumoDe(sesion(), m.n) > 0 || !!sesion().anticipos?.[m.n])).length

let foto: { de: unknown[]; son: VentasVivas } | undefined
/** Nulo: todavía no llegan. En la demostración no pasa. */
export function ventasVivas(): VentasVivas | null {
  // Con el motor, las trae el servidor: mientras no estén conectadas, no se enseñan unas inventadas.
  if (MOTOR) return null
  const de = [ventaGuardada(), sesion(), ultimo, seGuardo()]
  if (!foto || foto.de.some((x, i) => x !== de[i])) {
    const paso = porDeshacer()
    foto = { de, son: { ...ventaGuardada(), cuentasAbiertas: abiertas(), puedeDeshacer: paso !== null, deshacerPidePin: paso?.conPin ?? false, guardado: seGuardo() } }
  }
  return foto.son
}
function suscribir(o: () => void) {
  const [a, b] = [alCambiarVenta(o), alCambiarSesion(o)]
  return () => {
    a()
    b()
  }
}
export const useVentas = () => useSyncExternalStore(suscribir, ventasVivas)

// ─── Cambiar ────────────────────────────────────────────────────────────────

/** `que`: qué se toca. Con `sigue`, lo mismo dos veces es un solo cambio. */
function hacer(que: string, cambia: (v: AjustesDeVenta) => Cambio, { sigue, conPin = false }: Gesto & { conPin?: boolean } = {}): Hecho {
  exigir('ponerDescuento')
  tomarVentaGuardada()
  const ahora = ventaGuardada()
  const r = cambia(ahora)
  if (!r.ok) return r
  if (como.mismaVenta(ahora, r.queda)) return BIEN
  const previo = porDeshacer()
  const antes = sigue && previo?.que === que ? previo.antes : ahora
  ultimo = como.mismaVenta(antes, r.queda) ? null : { que, conPin, antes, luego: r.queda }
  guardarVenta(r.queda)
  return BIEN
}
/** Con un no, nada cambia. En la demostración, el PIN es el de la dueña. */
async function conElPin(pin: string, cambia: () => Hecho): ConPin {
  const quien = gerenteDelPin(pin)
  if (!quien) return no('Ese PIN no es de administración')
  const h = cambia()
  return h.ok ? { ok: true, autorizo: quien.corto } : h
}

/** Nula: ninguna. */
export const ponerPropina = (porciento: number | null) => hacer('puesta', (v) => como.conPuesta(v, porciento))
export const ponerSugerida = (cual: number, porciento: number) => hacer('sugeridas', (v) => como.conSugerida(v, cual, porciento))
export const ponerQuienElige = (elige: EligePropina) => hacer('elige', (v) => como.conQuienElige(v, elige))
export const encenderPropina = () => hacer('propina', como.conPropinaActiva)
/** Sólo para las cuentas que se abran desde ahora. */
export const ponerIva = (iva: Iva, pin: string) => conElPin(pin, () => hacer('iva', (v) => como.conOtroIva(v, iva), { conPin: true }))
export const ponerTope = (puesto: Extract<PuestoConTope, 'mesero' | 'cajero'>, puntosBase: number, g?: Gesto) => hacer(`tope ${puesto}`, (v) => como.conTope(v, puesto, puntosBase), g)
export const encenderDescuentos = () => hacer('descuentos', como.conDescuentos)
export const ponerQuienCobra = (cobran: AjustesDeVenta['cobran'], pin: string) => conElPin(pin, () => hacer('cobran', (v) => como.conQuienCobra(v, cobran), { conPin: true }))
export const ponerForma = (forma: FormaDePago, si: boolean) => hacer('formas', (v) => como.conForma(v, forma, si))
export const ponerBilletes = (anota: boolean) => hacer('billetes', (v) => como.conBilletes(v, anota))
export const ponerAlDividir = (alDividir: ModoDividir) => hacer('dividir', (v) => como.conAlDividir(v, alDividir))

function regresar(): Hecho {
  exigir('ponerDescuento')
  tomarVentaGuardada()
  const paso = porDeshacer()
  if (!paso) return no('No hay nada que deshacer.')
  ultimo = null
  guardarVenta(paso.antes)
  return BIEN
}
/** El último cambio, uno solo. */
export const deshacerVentas = (): Hecho => (porDeshacer()?.conPin ? no('Para regresarlo hace falta el PIN de administración.') : regresar())
/** El mismo, cuando movió el IVA o quién cobra. */
export const deshacerVentasConPin = (pin: string) => conElPin(pin, regresar)

export function reintentarGuardarVentas(): Hecho {
  exigir('ponerDescuento')
  return guardarVenta(ventaGuardada()) ? BIEN : no('Este aparato no dejó guardarlo. Libera espacio e inténtalo otra vez.')
}

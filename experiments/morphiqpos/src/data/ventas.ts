import type { AjustesDeVenta as DelServidor, FormaDePago, MotivosDeLaVenta, PuestoConTope, TopeDeDescuento } from '@morphiqpos/contracts'
import type { ModoDividir } from '~/site/prefs'

import { SIN_IVA, type Iva } from './iva'
import type { Rol } from './personal'

// VENTAS Y COBRO (P03, aprobada el 23-12-2026): el IVA, la propina, hasta cuánto descuenta cada puesto, con qué se paga y quién
// cobra. Son del negocio, no del aparato. Aquí, puras cuentas: cada cambio recibe cómo están y contesta cómo quedan, o por qué
// no se puede. El dinero va en centavos enteros; el IVA y los topes, en puntos base (1600 es 16 %).

/** Dónde las guarda este aparato. */
export const CLAVE_DE_VENTAS = 'morphiqpos-ventas'

/** Quién elige la propina al cobrar. `cliente`: la caja y el cliente. `todos`: también el mesero. */
export type EligePropina = 'cliente' | 'caja' | 'todos'
/** Las cuentas abiertas no se guardan: las cuenta la pantalla (site/ventas.ts). */
export type AjustesDeVenta = Omit<DelServidor, 'propina' | 'motivos' | 'cuentasAbiertas'> &
  Readonly<{
    /** Con cuál empieza al dividir una cuenta. */
    alDividir: ModoDividir
    /** Al cobrar en efectivo se puede anotar con qué billetes pagaron y qué se dio de cambio. */
    anotarBilletes: boolean
    /** La terminal va aparte: con tarjeta, quien cobra dice si pasó. Apagado, se anota de un toque. Sólo con el motor. */
    cobroConTerminal: boolean
    /** `puesta`: la que ya sale puesta, una de `sugeridas`. Nula: ninguna, pero se sigue ofreciendo. */
    propina: DelServidor['propina'] & Readonly<{ puesta: number | null; elige: EligePropina }>
    /** Los que se ofrecen al cancelar, descontar e invitar. Sólo con el motor: la demostración los tiene en site/catalogo.ts. */
    motivos?: MotivosDeLaVenta
  }>

const sinMaximo = (puntosBase: number): TopeDeDescuento => ({ puntosBase, centavos: null })
export const VENTA_DE_FABRICA: AjustesDeVenta = {
  iva: SIN_IVA,
  formasDePago: ['efectivo', 'tarjeta', 'transferencia'],
  cobran: 'piso',
  dividir: true,
  alDividir: 'iguales',
  anotarBilletes: false,
  cobroConTerminal: false,
  propina: { activa: true, sugeridas: [10, 15, 20], puesta: 10, elige: 'cliente' },
  descuentos: { activos: true, topes: { mesero: sinMaximo(1000), cajero: sinMaximo(1000), gerente: sinMaximo(100_00), administrador: sinMaximo(100_00) } },
}
const FORMAS: Readonly<Record<FormaDePago, string>> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }
const LAS_FORMAS = Object.keys(FORMAS) as FormaDePago[]
const TASAS: readonly number[] = [0, 800, 1600]
const TODO = 100_00
const MAX_SUGERIDAS = 6

/** El tope de quien está cobrando. Nadie ha entrado (la vitrina): el de la caja. */
export const topeDe = (v: AjustesDeVenta, rol?: Rol) => v.descuentos.topes[rol === 'duena' ? 'administrador' : rol === 'mesero' ? 'mesero' : 'cajero']
/** `pct`: qué parte de la cuenta es. `monto`: cuánto, en pesos. */
export const pasaDelTope = ({ puntosBase, centavos }: TopeDeDescuento, pct: number, monto: number) => pct * 100 > puntosBase + 1e-6 || (centavos !== null && Math.round(monto * 100) > centavos)

export const mismaVenta = (a: AjustesDeVenta, b: AjustesDeVenta) => JSON.stringify(a) === JSON.stringify(b)

// ─── Leer lo guardado ───────────────────────────────────────────────────────

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const entero = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
const una = <T extends string>(v: unknown, cuales: readonly T[], si: T): T => cuales.find((x) => x === v) ?? si
const siNo = (v: unknown, si: boolean) => (typeof v === 'boolean' ? v : si)
const esPropina = (v: unknown): v is number => entero(v, 1, 100)
const ordenadas = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b)

const leerIva = (v: unknown, si: Iva): Iva => {
  const { puntosBase, incluido } = objeto(v)
  // Sin IVA no hay nada que sumar aparte.
  return typeof puntosBase === 'number' && TASAS.includes(puntosBase) ? { puntosBase, incluido: puntosBase === 0 || incluido !== false } : si
}
function leerTope(v: unknown, si: TopeDeDescuento): TopeDeDescuento {
  const { puntosBase, centavos } = objeto(v)
  return { puntosBase: entero(puntosBase, 0, TODO) ? puntosBase : si.puntosBase, centavos: entero(centavos, 0, Number.MAX_SAFE_INTEGER) ? centavos : null }
}

const leerMotivos = (v: unknown): { motivos?: MotivosDeLaVenta } => {
  if (v === undefined) return {}
  const g = objeto(v)
  const suyos = (x: unknown) => (Array.isArray(x) && x.length ? x.filter((m): m is string => typeof m === 'string') : null)
  return { motivos: { cancelar: suyos(g.cancelar), descuento: suyos(g.descuento), cortesia: suyos(g.cortesia) } }
}

/** Lo que estaba guardado. Cada parte que no se entiende se queda como en `si`. */
export function leerVentas(guardado: unknown, si: AjustesDeVenta = VENTA_DE_FABRICA): AjustesDeVenta {
  const g = objeto(guardado)
  const [p, d] = [objeto(g.propina), objeto(g.descuentos)]
  const formas = LAS_FORMAS.filter((f) => Array.isArray(g.formasDePago) && g.formasDePago.includes(f))
  const suyas = Array.isArray(p.sugeridas) ? ordenadas(p.sugeridas.filter(esPropina)).slice(0, MAX_SUGERIDAS) : []
  const sugeridas = suyas.length ? suyas : si.propina.sugeridas
  const puesta = p.puesta === undefined ? si.propina.puesta : (p.puesta as number | null)
  const topes = Object.fromEntries((Object.keys(si.descuentos.topes) as PuestoConTope[]).map((q) => [q, leerTope(objeto(d.topes)[q], si.descuentos.topes[q])])) as Record<PuestoConTope, TopeDeDescuento>
  return {
    iva: leerIva(g.iva, si.iva),
    formasDePago: formas.length ? formas : si.formasDePago,
    cobran: una(g.cobran, ['piso', 'caja'], si.cobran),
    dividir: siNo(g.dividir, si.dividir),
    alDividir: una(g.alDividir, ['iguales', 'platillos'], si.alDividir),
    anotarBilletes: siNo(g.anotarBilletes, si.anotarBilletes),
    cobroConTerminal: siNo(g.cobroConTerminal, si.cobroConTerminal),
    // Una puesta que ya no se ofrece: ninguna.
    propina: { activa: siNo(p.activa, si.propina.activa), sugeridas, puesta: puesta !== null && sugeridas.includes(puesta) ? puesta : null, elige: una(p.elige, ['cliente', 'caja', 'todos'], si.propina.elige) },
    descuentos: { activos: siNo(d.activos, si.descuentos.activos), topes },
    ...leerMotivos(g.motivos),
  }
}

// ─── Cambiar ────────────────────────────────────────────────────────────────

export type No = Readonly<{ ok: false; porque: string }>
export type Cambio = Readonly<{ ok: true; queda: AjustesDeVenta }> | No
const si = (queda: AjustesDeVenta): Cambio => ({ ok: true, queda })
const no = (porque: string): No => ({ ok: false, porque })
const conPropina = (v: AjustesDeVenta, p: Partial<AjustesDeVenta['propina']>) => si({ ...v, propina: { ...v.propina, ...p } })

export const conPuesta = (v: AjustesDeVenta, puesta: number | null) => (puesta === null || v.propina.sugeridas.includes(puesta) ? conPropina(v, { puesta }) : no(`${puesta} % no está entre las que se ofrecen.`))
/** Cambia una de las que se ofrecen y las acomoda de menor a mayor. Si era la puesta, la nueva queda puesta. */
export function conSugerida(v: AjustesDeVenta, cual: number, porciento: number): Cambio {
  const { sugeridas, puesta } = v.propina
  const era = sugeridas[cual]
  if (era === undefined || !esPropina(porciento)) return no('Escribe de 1 a 100.')
  if (sugeridas.some((s, i) => s === porciento && i !== cual)) return no(`${porciento} % ya se ofrece.`)
  return conPropina(v, { sugeridas: ordenadas(sugeridas.map((s, i) => (i === cual ? porciento : s))), puesta: puesta === era ? porciento : puesta })
}
export const conQuienElige = (v: AjustesDeVenta, elige: EligePropina) => conPropina(v, { elige })
export const conPropinaActiva = (v: AjustesDeVenta) => conPropina(v, { activa: true })
export const conOtroIva = (v: AjustesDeVenta, iva: Iva) => (TASAS.includes(iva.puntosBase) ? si({ ...v, iva: leerIva(iva, v.iva) }) : no('El IVA es de 16 %, de 8 % o ninguno.'))
/** Sólo el porcentaje. El máximo en dinero se queda como estaba. */
export function conTope(v: AjustesDeVenta, puesto: PuestoConTope, puntosBase: number): Cambio {
  if (!entero(puntosBase, 0, TODO)) return no('El tope va de 0 a 100 %.')
  const { topes } = v.descuentos
  return si({ ...v, descuentos: { ...v.descuentos, topes: { ...topes, [puesto]: { ...topes[puesto], puntosBase } } } })
}
export const conDescuentos = (v: AjustesDeVenta) => si({ ...v, descuentos: { ...v.descuentos, activos: true } })
export const conQuienCobra = (v: AjustesDeVenta, cobran: AjustesDeVenta['cobran']) => si({ ...v, cobran })
export function conForma(v: AjustesDeVenta, forma: FormaDePago, prendida: boolean): Cambio {
  const formasDePago = LAS_FORMAS.filter((f) => (f === forma ? prendida : v.formasDePago.includes(f)))
  return formasDePago.length ? si({ ...v, formasDePago }) : no(`${FORMAS[forma]} es la única que queda.`)
}
export const conBilletes = (v: AjustesDeVenta, anotarBilletes: boolean) => si({ ...v, anotarBilletes })
export const conTerminal = (v: AjustesDeVenta, cobroConTerminal: boolean) => si({ ...v, cobroConTerminal })
export const conAlDividir = (v: AjustesDeVenta, alDividir: ModoDividir) => si({ ...v, alDividir })

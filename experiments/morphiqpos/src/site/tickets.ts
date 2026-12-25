import { useMemo, useSyncExternalStore } from 'react'

import { porMetodo, type Metodo } from '~/data/caja'
import { consumoPorForma, devueltoEn, type Regresado } from '~/data/cierre'
import { consumoDeVenta, estadoDe, leerEjemplo, minutoDe, propinaDeVenta, type Venta } from '~/data/tickets'
import { AYER, HOY } from '~/data/tickets-ejemplo'
import { cuentaDe as cuentaDeBolsa, esDeLlevar, lineasDeCuenta } from '~/data/llevar'
import { platillo, valorDe } from '~/data/menu'
import { enServicio } from '~/data/restaurante'

import { MOTOR } from './datos/encendido'
import { cajaDeVenta, mesaConFolio, partesPagadas, type Pago, type Sesion } from './datos/estado'
import { cuentaCobrada } from './datos/memoria'
import { atender, pedidoDe, pedidosConSuCuenta } from './llevar'
import { navegar } from './router'
import { alCambiarSesion, centavos, cifrasDelTurno, cuentaDe, elegirMesa, pagosDelTurno, sesion } from './sesion'

// Las ventas que se pueden encontrar: las abiertas, lo cobrado en este aparato y, en la demostración, los tickets de hoy y de
// ayer. Con el motor las trae `ventas` (firma P15): mientras no esté, la pantalla lo dice y no enseña las de muestra.

/** El último folio que ya trae el ejemplo (data/caja.ts, TICKETS_EJEMPLO). */
const ULTIMO = 4180
let muestra: { hoy: readonly Venta[]; ayer: readonly Venta[] } | undefined
const deMuestra = () => {
  if (muestra) return muestra
  if (MOTOR) return (muestra = { hoy: [], ayer: [] })
  const hoy = leerEjemplo(HOY, 'hoy', ULTIMO)
  return (muestra = { hoy, ayer: leerEjemplo(AYER, 'ayer', ULTIMO - hoy.filter((v) => v.folio).length) })
}

/** Lo de un folio en este turno: sus pagos y, si se corrigió o se canceló, cómo quedó. */
function conLoDeHoy(v: Venta, pagos: readonly Pago[], s: Sesion): Venta {
  const suyos = pagos.filter((p) => p.folio === v.folio)
  const vivos = suyos.filter((p) => !p.cancelado)
  const devoluciones = [...v.devoluciones, ...(s.devoluciones ?? []).filter((d) => d.folio === v.folio)]
  if (suyos.length && !vivos.length) return { ...v, estado: 'devuelta', motivo: suyos[0]!.cancelado!.motivo }
  if (!vivos.length && devoluciones.length === v.devoluciones.length) return v
  const con = { ...v, devoluciones, ...(vivos.length && { pagos: vivos.map(({ metodo, total, propina }) => ({ metodo, total, propina })) }) }
  return { ...con, estado: v.estado === 'cancelada' ? 'cancelada' : estadoDe(con), motivo: devoluciones.at(-1)?.motivo }
}

/** Lo cobrado en este aparato que no venía en la muestra. */
function cobradasAqui(s: Sesion): Venta[] {
  const folios = [...new Set(s.pagos.filter((p) => !p.ejemplo && p.cuenta && mesaConFolio(s, p.folio) === undefined).map((p) => p.folio))]
  return folios.map((folio) => {
    const suyos = s.pagos.filter((p) => p.folio === folio)
    const p = suyos.at(-1)!
    const { renglones, descuento, iva, mesero, cobro, anticipo } = p.cuenta!
    const base: Venta = { id: folio, folio, dia: 'hoy', hora: p.hora, mesa: p.mesa, lugar: p.lugar, mesero, cobro, cliente: p.cliente ?? pedidoDe(p.mesa)?.nombre, renglones, descuento, iva, ...(anticipo && { anticipo }), pagos: [], devoluciones: [], estado: 'cobrada' }
    return conLoDeHoy(base, suyos, s)
  })
}

const enPartes = (s: Sesion, n: number) => partesPagadas(s, n).map(({ metodo, total, propina }) => ({ metodo, total, propina }))
/** Lo que está por cobrar: las mesas con cuenta (de dos unidas, la que la lleva) y las bolsas que pagan al recoger, aunque nadie las haya abierto. */
function abiertas(s: Sesion): Venta[] {
  const una = (n: number) => ({ id: `mesa-${n}`, folio: '', dia: 'hoy' as const, hora: '', mesa: n, devoluciones: [], estado: 'abierta' as const, pagos: enPartes(s, n) })
  const mesas = s.mesas.filter((m) => !esDeLlevar(m.n) && enServicio(m.estado) && cuentaDe(s, m.n) > 0).map((m): Venta => ({ ...cuentaCobrada(m.n), ...una(m.n), lugar: m.nombre }))
  const bolsas = pedidosConSuCuenta(s).flatMap((p): Venta[] => {
    if (p.pagado || !p.lineas.length) return []
    const n = cuentaDeBolsa(p)
    const suya = s.mesas.some((m) => m.n === n) ? cuentaCobrada(n) : { renglones: lineasDeCuenta(p).map((l) => ({ id: l.id, platillo: l.platillo, nombre: platillo(l.platillo).nombre, cant: l.cantidad, total: valorDe(l) })) }
    return [{ ...suya, ...una(n), lugar: `Bolsa ${p.numero}`, cliente: p.nombre || undefined }]
  })
  return [...mesas, ...bolsas]
}
/** Abre su cuenta en Cobrar, sea mesa o bolsa. */
export function cobrarla(v: Venta, desde?: Element | null) {
  const bolsa = esDeLlevar(v.mesa) ? pedidoDe(v.mesa) : undefined
  if (bolsa) atender(bolsa)
  else elegirMesa(v.mesa)
  navegar('cobrar', desde)
}

/** Todas, de la más nueva a la más vieja; las abiertas primero. */
export function ventasDe(s: Sesion): Venta[] {
  const { hoy, ayer } = deMuestra()
  // Las del turno de la muestra se cuentan por folio: lo que cambió de ellas vive en la sesión.
  const deHoy = [...hoy.map((v) => conLoDeHoy(v, s.pagos, s)), ...cobradasAqui(s)].sort((a, b) => minutoDe(b.hora) - minutoDe(a.hora) || (a.folio < b.folio ? 1 : -1))
  return [...abiertas(s), ...deHoy, ...ayer.map((v) => conLoDeHoy(v, s.pagos, s)).reverse()]
}

export function useVentas() {
  const s = useSyncExternalStore(alCambiarSesion, sesion)
  return useMemo(() => ventasDe(s), [s.pagos, s.devoluciones, s.mesas, s.comandas, s.descuentos, s.cobros, s.anticipos])
}

const deUnPago = (v: Venta) => v.estado === 'cobrada' && v.pagos.length === 1
/** Su turno ya hizo el corte: lo que dice ese papel ya no se mueve desde la venta. */
export const turnoCerrado = (v: Venta, s: Sesion) => deUnPago(v) && !cajaDeVenta(s, v)
/** El pago de una venta como lo guarda la sesión, para corregirlo. Sólo si es de un solo pago y el turno en que se cobró sigue abierto. */
export function pagoDe(v: Venta, s: Sesion): Pago | null {
  const turno = deUnPago(v) ? cajaDeVenta(s, v)?.turno : undefined
  // Si el anticipo pagó la cuenta completa, no hay pago que corregir.
  if (!turno || (v.anticipo && !v.pagos[0]!.total && !v.pagos[0]!.propina)) return null
  return s.pagos.find((p) => p.folio === v.folio && !p.cancelado) ?? { folio: v.folio, hora: v.hora, mesa: v.mesa, metodo: v.pagos[0]!.metodo, total: consumoDeVenta(v), propina: propinaDeVenta(v), ejemplo: true, turno: turno.folio }
}

/** Lo que se cobró en el turno de esta caja. En la demostración, el de hoy y el de ayer ya traen sus tickets. */
export function ventasDelTurno(s: Sesion, vs: readonly Venta[]) {
  const turno = s.turno ?? s.turnoPrevio
  const suyos = new Set(pagosDelTurno(s).map((p) => p.folio))
  return vs.filter((v) => v.estado !== 'abierta' && (v.dia === turno?.ejemplo || suyos.has(v.folio)))
}

/**
 * La venta y las propinas del turno de esta caja, ya sin lo que se devolvió en él aunque fuera de otro, como las suma el servidor
 * (packages/domain/src/caja/corte.ts). El cajón va aparte: ahí entra todo lo cobrado y lo devuelto sale como movimiento.
 */
export function ventaDelTurno(s: Sesion, todas: readonly Venta[]): Readonly<{ venta: number; propina: number; porMetodo: Record<Metodo, number>; devuelto: readonly Regresado[] }> {
  const bruto = cifrasDelTurno(s)
  const suyas = ventasDelTurno(s, todas)
  const devuelto = devueltoEn((s.turno ?? s.turnoPrevio)?.folio, suyas, todas)
  // Lo que ya venía devuelto en la muestra ya está restado en sus cifras.
  const deAqui = devuelto.filter(({ d }) => d.turno !== undefined)
  const regreso = consumoPorForma(deAqui)
  const neta = porMetodo((m) => centavos(bruto.venta[m] - regreso[m]))
  const suma = (xs: readonly number[]) => centavos(xs.reduce((t, x) => t + x, 0))
  return { venta: suma(Object.values(neta)), propina: suma([...Object.values(bruto.propinas), ...deAqui.map(({ d }) => -d.propina)]), porMetodo: neta, devuelto }
}

/** A dónde llega Ventas cuando se abre desde otra pantalla: una venta, o las de una clase. Se usa una vez. */
type Llega = { venta?: string; filtro?: 'abiertas' }
let llega: Llega = {}
export const tomarLlegada = (): Llega => {
  const l = llega
  llega = {}
  return l
}
export function verVenta(venta: string, desde?: Element | null) {
  llega = { venta }
  navegar('ventas', desde)
}
export function verVentas(filtro?: Llega['filtro'], desde?: Element | null) {
  llega = { filtro }
  navegar('ventas', desde)
}

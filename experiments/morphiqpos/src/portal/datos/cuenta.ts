import { cartaDelMenu } from './carta'
import type { Foto, Linea, LineaVista, Platillo, Propina } from './tipos'

// El dinero del portal, siempre en centavos enteros. Se vuelve pesos sólo aquí, al enseñarlo o al leer lo que escriben.

const cerrado = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
const exacto = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
export const pesos = (centavos: number) => (centavos % 100 ? exacto : cerrado).format(centavos / 100)

/** «120» o «$1,200.50», a centavos. Lo que no sea una cantidad clara es `null`. */
export function leePesos(t: string): number | null {
  const m = /^\$?\s*(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,2}))?$/.exec(t.trim())
  return m && Number(m[1].replaceAll(',', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
}

export const suma = (l: readonly Linea[]) => l.reduce((s, x) => s + x.precio * x.cantidad, 0)
export const piezas = (l: readonly Linea[]) => l.reduce((s, x) => s + x.cantidad, 0)
export const propinaDe = (p: Propina | null, consumo: number) => (!p ? 0 : p.modo === 'monto' ? p.valor : Math.round((consumo * p.valor) / 100))

/** Lo que están juntando y sí puede salir. */
export const porPedir = <T extends Pick<LineaVista, 'ronda' | 'acabo' | 'cambio'>>(l: readonly T[]) => l.filter((x) => !x.ronda && !x.acabo && !x.cambio)

export type Renglon = { nombre: string; cantidad: number; importe: number }
/** La cuenta como va en el papel: lo que el punto de venta ya tiene, y nada más. Lo mismo, junto. Con una parte pagada, falta lo que diga la caja. */
export function cuentaDe(e: Pick<Foto, 'rondas' | 'delMesero' | 'rebaja' | 'ivaAparte' | 'pagado' | 'dejan'> & { lineas: readonly (Linea & Partial<Pick<LineaVista, 'nombre' | 'aparte'>>)[]; mesa: { abierta: boolean } }, yo: string | null, propina: Propina | null, carta: readonly Platillo[] = cartaDelMenu()) {
  const recibidas = new Set(e.mesa.abierta ? e.rondas.filter((r) => r.llego).map((r) => r.id) : [])
  const pedidas = e.lineas.filter((l) => l.ronda && recibidas.has(l.ronda) && !l.aparte)
  const juntos = new Map<string, Renglon>()
  for (const x of [...pedidas.map((l) => ({ nombre: carta.find((p) => p.id === l.platillo)?.nombre ?? l.nombre ?? l.platillo, cantidad: l.cantidad, importe: l.precio * l.cantidad })), ...e.delMesero]) {
    const va = juntos.get(x.nombre)
    juntos.set(x.nombre, va ? { ...va, cantidad: va.cantidad + x.cantidad, importe: va.importe + x.importe } : x)
  }
  const renglones = [...juntos.values()]
  const base = Math.max(0, renglones.reduce((s, r) => s + r.importe, 0) - e.rebaja)
  const iva = Math.round((base * e.ivaAparte) / 10_000)
  const consumo = base + iva
  const pagado = Math.min(e.pagado, consumo)
  const falta = consumo - pagado
  const deja = e.dejan ?? propinaDe(propina, consumo)
  return { renglones, rebaja: e.rebaja, iva, consumo, pagado, falta, propina: deja, total: falta + deja, mio: suma(pedidas.filter((l) => l.de === yo)) }
}

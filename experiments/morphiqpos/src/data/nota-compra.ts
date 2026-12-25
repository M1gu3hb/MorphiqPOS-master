import { comprar, enPalabras, insumoDe, porComprar, proveedorDe, valorDe, veces, type Almacen, type InsumoDelAlmacen, type Nota, type Pago, type Subida } from './almacen'

// LA NOTA QUE SE ESTÁ LLENANDO (P21). Empieza casi hecha: lo que falta de ese proveedor, a lo que costó la última vez. Aquí,
// puras cuentas; guardarla es de site/almacen.ts.

export type RenglonDeBorrador = { readonly insumo: string; readonly trae: string; readonly cuantas: number; /** Centavos por todo el renglón. */ readonly importe: number; /** El último importe que se escribió y para cuántas era: de ahí sale el de otra cantidad, sin irse de a centavo. */ readonly base: { readonly cuantas: number; readonly importe: number } }
export type ComoSePago = 'efectivo' | 'transferencia' | 'credito'
export type Borrador = { readonly proveedor: string | null; readonly renglones: readonly RenglonDeBorrador[]; readonly folio: string; readonly pago: ComoSePago }

export const vieneDeA = (i: InsumoDelAlmacen) => i.presentacion?.trae ?? (i.unidad === 'pieza' ? '1' : '1000')
export const comoViene = (i: InsumoDelAlmacen, cuantas: number) => {
  const uno = i.presentacion?.nombre.toLowerCase() ?? (i.unidad === 'pieza' ? 'pieza' : i.unidad === 'g' ? 'kg' : 'L')
  return cuantas === 1 || uno === 'kg' || uno === 'L' ? uno : /[aeiou]$/.test(uno) ? `${uno}s` : /z$/.test(uno) ? `${uno.slice(0, -1)}ces` : /ón$/.test(uno) ? `${uno.slice(0, -2)}ones` : `${uno}es`
}
/** Lo que costaría a precio de la última vez. Cero si nunca se ha comprado: hay que escribirlo. */
const aLoDeSiempre = (i: InsumoDelAlmacen, trae: string, cuantas: number) => Number(valorDe(i.costo, veces(trae, String(cuantas))) ?? 0)

const renglon = (insumo: string, trae: string, cuantas: number, importe: number): RenglonDeBorrador => ({ insumo, trae, cuantas, importe, base: { cuantas, importe } })

export function empezarNota(a: Almacen, proveedor: string | null, hoy: number): Borrador {
  const falta = porComprar(a, hoy).find((n) => n.proveedor === proveedor)?.renglones ?? []
  return { proveedor, folio: '', pago: (proveedorDe(a, proveedor)?.credito ?? 0) > 0 ? 'credito' : 'efectivo', renglones: falta.map((r) => renglon(r.insumo, r.trae, r.cuantas, r.total ?? 0)) }
}
/**
 * Lo que se escribió, en presentaciones: «2 cajas» son dos cajas; «500 g» de lo que viene en bolsas de un kilo es un renglón
 * suelto de 500 g, no quinientas bolsas.
 */
export function cuantoTrajo(i: InsumoDelAlmacen, { cantidad, unidad }: { readonly cantidad: string | null; readonly unidad: string | null }): { readonly trae: string; readonly cuantas: number } {
  const viene = vieneDeA(i)
  if (cantidad === null || Number(cantidad) <= 0 || (unidad !== null && unidad !== i.unidad && unidad !== 'pieza')) return { trae: viene, cuantas: 1 }
  // Sin decir de qué, o «piezas» de lo que se mide por peso, son bolsas, cajas o como venga.
  const total = unidad === i.unidad ? cantidad : veces(viene, cantidad)
  const cuantas = Number(total) / Number(viene)
  return Number.isInteger(cuantas) ? { trae: viene, cuantas } : { trae: total, cuantas: 1 }
}
/** «2 cajas», «500 g». */
export const loQueTrajo = (i: InsumoDelAlmacen, r: { readonly trae: string; readonly cuantas: number }) => (r.trae === vieneDeA(i) ? comoViene(i, r.cuantas) : enPalabras(r.trae, i.unidad))
export function agregarA(b: Borrador, i: InsumoDelAlmacen, cuantas = 1, trae = vieneDeA(i)): Borrador {
  if (b.renglones.some((r) => r.insumo === i.id)) return b
  return { ...b, renglones: [...b.renglones, renglon(i.id, trae, cuantas, aLoDeSiempre(i, trae, cuantas))] }
}
/** Al cambiar cuántas, el importe se va con ellas: el precio de cada una es el mismo. */
export const conCuantas = (b: Borrador, insumo: string, cuantas: number): Borrador => ({
  ...b,
  renglones: b.renglones.flatMap((r) => (r.insumo !== insumo ? [r] : cuantas <= 0 ? [] : [{ ...r, cuantas, importe: Math.round((r.base.importe * cuantas) / r.base.cuantas) }])),
})
export const conImporte = (b: Borrador, insumo: string, importe: number): Borrador => ({ ...b, renglones: b.renglones.map((r) => (r.insumo === insumo ? renglon(r.insumo, r.trae, r.cuantas, importe) : r)) })
export const totalDe = (b: Borrador) => b.renglones.reduce((s, r) => s + r.importe, 0)
/** Lo que le falta para poder guardarse. `null`: nada. */
export function leFalta(a: Almacen, b: Borrador): string | null {
  if (!b.renglones.length) return 'Escribe qué trajo'
  const sin = b.renglones.find((r) => r.importe <= 0)
  return sin ? `Falta cuánto costó ${insumoDe(a, sin.insumo)?.nombre.toLowerCase()}` : null
}
export function aNota(b: Borrador): Omit<Nota, 'cuando' | 'quien'> {
  const pagos: readonly Pago[] = b.pago === 'credito' ? [] : [{ forma: b.pago, centavos: totalDe(b) }]
  return { proveedor: b.proveedor, renglones: b.renglones.map((r) => ({ insumo: r.insumo, trae: r.trae, cuantas: String(r.cuantas), total: r.importe })), pagos, ...(b.folio.trim() && { folio: b.folio.trim() }) }
}
/** Lo que va a subir y a qué platillos les pega, antes de guardarla. */
export const loQueSube = (a: Almacen, b: Borrador, hoy: number): readonly Subida[] => {
  const listos = b.renglones.filter((r) => r.importe > 0)
  return listos.length ? comprar(a, { ...aNota({ ...b, renglones: listos, pago: 'credito' }), cuando: hoy, quien: '' }).subieron : []
}

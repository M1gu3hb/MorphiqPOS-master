import { METODOS, MOTIVOS_DESCUENTO, type Metodo } from './caja'
import { conIva, SIN_IVA, type Iva } from './iva'
import { bolsaDe, esDeLlevar } from './llevar'
import { platillo, type Extra } from './menu'
import { deMuestra } from './menus'
import { MESEROS } from './restaurante'

// Una venta y lo que se le puede corregir. Reglas puras: qué queda por devolver y cuánto vale, por dónde sale el dinero y cómo
// se encuentra una. El dinero se reparte en centavos enteros: lo devuelto y lo que queda siempre suman lo que se cobró.

/** `parte`: se regresó algo y lo demás sigue cobrado. `cancelada`: nunca se cobró. */
export type EstadoDeVenta = 'abierta' | 'cobrada' | 'parte' | 'devuelta' | 'cancelada'
export type RenglonDeVenta = {
  id: string
  platillo: string
  nombre: string
  cant: number
  total: number
  /** Con el motor: lo que suma a la cuenta, ya con su parte del descuento. */
  importe?: number
  /** Lo que le cambió el precio: va en el papel. */
  extras?: readonly Extra[]
  /** Lo demás que leyó cocina, con su nota. No va en el papel del cliente: sólo se lee en Ventas. */
  cocina?: string
}
export type PagoDeVenta = { metodo: Metodo; total: number; propina: number }
/** Lo que se regresó de una venta, de una vez. */
export type Devolucion = {
  id: string
  folio: string
  hora: string
  /** Cuántas piezas de cada renglón. */
  piezas: Readonly<Record<string, number>>
  consumo: number
  propina: number
  por: readonly { metodo: Metodo; monto: number }[]
  /** De qué caja salió el efectivo. */
  caja?: string
  motivo: string
  quien: string
  autorizo: string
  /** Lo de tarjeta o transferencia ya se regresó en la terminal o en el banco. */
  hecha?: boolean
  /** El turno en que se devolvió: lo resta su corte, aunque la venta sea de otro. Vacío: no había caja. Lo de la muestra no lo trae. */
  turno?: string
  /** El día en que se devolvió. Lo de la muestra no lo trae: fue el de su venta. */
  dia?: 'hoy' | 'ayer'
  /** Con qué se le había entregado ya la propina al equipo («antes»: su turno ya cerró). Entonces la pone el negocio: a nadie se le descuenta. */
  propinaDada?: readonly string[]
  /** De qué venta fue esa propina: si se deshace la entrega se busca otra, y si su turno ya cerró la devolución no se deshace. */
  deVenta?: Readonly<{ folio: string; dia?: 'hoy' | 'ayer'; hora?: string; mesero?: string }>
}
export type Venta = {
  id: string
  /** Vacío mientras no se cobra. */
  folio: string
  dia: 'hoy' | 'ayer'
  /** Con el motor, si no fue ni hoy ni ayer: «2026-12-20». */
  fecha?: string
  hora: string
  mesa: number
  lugar?: string
  mesero?: string
  cobro?: string
  cliente?: string
  renglones: readonly RenglonDeVenta[]
  descuento?: { nombre: string; monto: number }
  /** El IVA con que se cobró, si el negocio lo tenía encendido. */
  iva?: Iva
  /** Lo que ya había pagado al reservar y se usó en esta cuenta. No entró a ninguna caja. */
  anticipo?: number
  /** Lo cobrado. En una abierta, las partes que ya pagaron. */
  pagos: readonly PagoDeVenta[]
  devoluciones: readonly Devolucion[]
  estado: EstadoDeVenta
  /** Por qué se canceló o se devolvió completa. */
  motivo?: string
  /** Con el motor, lo que el servidor ya sumó: lo consumido, su IVA y con qué se pagó. Aquí no se vuelve a sumar. */
  consumo?: number
  impuestos?: number
  formas?: readonly string[]
  /** Con el motor: cuánto fue no se dice en la lista mientras a quien la ve le falte contar a ciegas su caja. */
  sinMonto?: boolean
}

/** El día de trabajo sigue pasada la medianoche: la una de la mañana va después de las once de la noche. */
const AMANECE = 5
/** Los minutos de una hora desde la medianoche con la que empezó el día. */
export const minutoDe = (hora: string) => {
  const h = Number(hora.slice(0, 2))
  return (h < AMANECE ? h + 24 : h) * 60 + Number(hora.slice(3, 5))
}

const c = (pesos: number) => Math.round(pesos * 100)
const suma = <T>(xs: readonly T[], de: (x: T) => number) => xs.reduce((t, x) => t + de(x), 0)
export const brutoDeVenta = (v: Venta) => suma(v.renglones, (r) => c(r.total)) / 100
/** Lo que se pagó por lo consumido, sin la propina. */
export const consumoDeVenta = (v: Venta) => v.consumo ?? conIva((c(brutoDeVenta(v)) - c(v.descuento?.monto ?? 0)) / 100, v.iva ?? SIN_IVA)
export const propinaDeVenta = (v: Venta) => suma(v.pagos, (p) => c(p.propina)) / 100
/** Lo que falta por cobrar de las abiertas. */
export const quedanPorCobrar = (vs: readonly Venta[]) => suma(vs, (v) => Math.max(0, c(consumoDeVenta(v)) - c(v.anticipo ?? 0) - suma(v.pagos, (p) => c(p.total)))) / 100
export const totalDeVenta = (v: Venta) => (c(consumoDeVenta(v)) + c(propinaDeVenta(v))) / 100
export const devueltoDe = (v: Venta) => suma(v.devoluciones, (d) => c(d.consumo) + c(d.propina)) / 100
/**
 * Lo del día, como lo cuenta el corte: lo que se devuelve se resta el día en que se devuelve, aunque la venta sea de otro, y la
 * propina va aparte. De una cuenta a medias cuentan las partes que ya pagaron; de un ticket cancelado, nada.
 */
export function ventaDelDia(ventas: readonly Venta[], dia: Venta['dia']) {
  const pagos = ventas.flatMap((v) => (v.dia === dia && v.estado !== 'cancelada' && (v.estado !== 'devuelta' || v.devoluciones.length) ? v.pagos : []))
  const regresado = ventas.flatMap((v) => v.devoluciones.flatMap((d) => ((d.dia ?? v.dia) === dia ? [{ ...d, deOtro: v.dia !== dia }] : [])))
  return {
    venta: (suma(pagos, (p) => c(p.total)) - suma(regresado, (d) => c(d.consumo))) / 100,
    propina: (suma(pagos, (p) => c(p.propina)) - suma(regresado, (d) => c(d.propina))) / 100,
    /** De lo que se restó, lo que era de otro día. */
    deOtroDia: suma(regresado, (d) => (d.deOtro ? c(d.consumo) : 0)) / 100,
  }
}
export const metodosDe = (v: Venta) => [...new Set(v.pagos.map((p) => p.metodo))]
/** Cómo se pagó, en palabras. El cobro en ceros que cierra una cuenta ya cubierta por su anticipo no es una forma de pago. */
export const formasDe = (v: Venta) => v.formas ?? (v.anticipo ? ['Anticipo', ...new Set(v.pagos.filter((p) => p.total + p.propina > 0).map((p) => METODOS[p.metodo].nombre))] : metodosDe(v).map((m) => METODOS[m].nombre))

/** Lo que vale cada renglón ya con su parte del descuento, en centavos: el último carga con lo que falte para que sume exacto. */
function netos(v: Venta) {
  const pesa = (r: RenglonDeVenta) => c(r.importe ?? r.total)
  const bruto = suma(v.renglones, pesa)
  const neto = c(consumoDeVenta(v))
  let antes = 0
  return new Map(
    v.renglones.map((r) => {
      const desde = bruto ? Math.round((antes * neto) / bruto) : 0
      antes += pesa(r)
      return [r.id, (bruto ? Math.round((antes * neto) / bruto) : 0) - desde] as const
    }),
  )
}
const devueltas = (v: Venta, renglon: string) => suma(v.devoluciones, (d) => d.piezas[renglon] ?? 0)
/** Cuántas piezas de un renglón siguen cobradas. */
export const quedanDe = (v: Venta, r: RenglonDeVenta) => Math.round((r.cant - devueltas(v, r.id)) * 1e4) / 1e4

/** Cuánto se regresa por estas piezas. Pieza por pieza suma lo mismo que todas juntas. */
export function valeDevolver(v: Venta, piezas: Readonly<Record<string, number>>) {
  const neto = netos(v)
  return (
    suma(v.renglones, (r) => {
      const ya = devueltas(v, r.id)
      const hasta = (n: number) => Math.round(((neto.get(r.id) ?? 0) * n) / r.cant)
      return hasta(ya + Math.min(piezas[r.id] ?? 0, r.cant - ya)) - hasta(ya)
    }) / 100
  )
}
export const propinaQueQueda = (v: Venta) => (c(propinaDeVenta(v)) - suma(v.devoluciones, (d) => c(d.propina))) / 100
/** Todo lo que se puede regresar todavía. */
export const todoLoQueQueda = (v: Venta) => Object.fromEntries(v.renglones.map((r) => [r.id, quedanDe(v, r)] as const).filter(([, n]) => n > 0))

/** Por dónde sale: por donde entró y nunca más de lo que entró por ahí. Con varias formas de pago, primero el efectivo. Lo que pagó su anticipo no entró aquí: si con lo demás no alcanza, esa parte la resuelve gerencia. */
export function porDondeSale(v: Venta, monto: number): { metodo: Metodo; monto: number }[] {
  let falta = c(monto)
  const sale: { metodo: Metodo; monto: number }[] = []
  for (const metodo of ['efectivo', 'tarjeta', 'transferencia'] as const) {
    const entro = suma(v.pagos.filter((p) => p.metodo === metodo), (p) => c(p.total) + c(p.propina))
    const salio = suma(v.devoluciones.flatMap((d) => d.por).filter((p) => p.metodo === metodo), (p) => c(p.monto))
    const toca = Math.min(falta, entro - salio)
    if (toca > 0) sale.push({ metodo, monto: toca / 100 })
    falta -= Math.max(0, toca)
  }
  return sale
}

export const estadoDe = (v: Omit<Venta, 'estado'>): 'cobrada' | 'parte' | 'devuelta' =>
  !v.devoluciones.length ? 'cobrada' : v.renglones.every((r) => quedanDe(v as Venta, r) === 0) ? 'devuelta' : 'parte'

// ─── Encontrarla ────────────────────────────────────────────────────────────

export type Coincide = 'folio' | 'mesa' | 'monto' | 'persona' | 'platillo' | 'forma'
export type Hallada = { venta: Venta; por: readonly Coincide[] }
const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** El número con que se le dice: el de la mesa o el de la bolsa. */
const numeroDe = (v: Venta) => (esDeLlevar(v.mesa) ? bolsaDe(v.mesa) : v.mesa)
const IMPORTA: Record<Coincide, number> = { folio: 0, mesa: 1, monto: 2, persona: 3, platillo: 4, forma: 5 }

/** En qué coincide un pedazo de lo que se buscó, o nada. Un número suelto puede ser un folio, una mesa o un monto. */
function coincide(v: Venta, t: string): Coincide | null {
  const numero = t.replace(/[$,]/g, '')
  if (/^(mp-?)?\d+(\.\d+)?$/.test(numero)) {
    const n = numero.replace(/^mp-?/, '')
    if (v.folio && n.length >= 3 && v.folio.endsWith(n)) return 'folio'
    if (n.length < 3 && numeroDe(v) === Number(n)) return 'mesa'
    const montos = [totalDeVenta(v), consumoDeVenta(v), devueltoDe(v)]
    return montos.some((m) => m > 0 && (n.includes('.') ? c(m) === c(Number(n)) : Math.floor(m) === Number(n))) ? 'monto' : null
  }
  if (t.length < 2) return null
  const empieza = (texto?: string) => Boolean(texto) && llano(texto!).split(/\s+/).some((p) => p.startsWith(t))
  if (empieza(v.mesero) || empieza(v.cliente)) return 'persona'
  if (empieza(v.lugar)) return 'mesa'
  if (v.renglones.some((r) => empieza(r.nombre))) return 'platillo'
  return formasDe(v).some((f) => llano(f).startsWith(t)) ? 'forma' : null
}

/** Lo que se buscó, en pedazos: sin la mesa, el día ni las palabras que no dicen nada. */
export const piezasDe = (texto: string): string[] =>
  llano(texto).replace(/\bmesa(\s+\d+)?|\bbolsa\s+\d+/, ' ').replace(/\b(hoy|ayer)\b/g, ' ').split(/\s+/).filter((t) => t && !['de', 'con', 'en', 'y', 'la', 'el'].includes(t))

const tocaPalabra = (palabra: string, piezas: readonly string[]) => piezas.some((t) => t.length > 1 && !/^\d/.test(t) && llano(palabra).startsWith(t))

/** Un texto partido para subrayar sólo las palabras que coinciden con lo que se buscó. */
export const enPedazos = (texto: string, piezas: readonly string[]): { texto: string; marca: boolean }[] =>
  texto.split(/(\s+)/).map((p) => ({ texto: p, marca: tocaPalabra(p, piezas) }))

/** El platillo que se lee en el renglón: el que se buscó y, si no se buscó ninguno, el más caro. */
export function platilloQueSeVe(v: Venta, piezas: readonly string[]): { nombre?: string; mas: number } {
  const tocan = (r: RenglonDeVenta) => enPedazos(r.nombre, piezas).filter((p) => p.marca).length
  const [primero, ...otros] = [...v.renglones].sort((a, b) => tocan(b) - tocan(a) || b.total - a.total)
  return { nombre: primero?.nombre, mas: otros.reduce((t, r) => t + r.cant, 0) }
}

/** Las que coinciden con todo lo escrito: primero por folio, luego por mesa y por monto; entre iguales, la más nueva. */
export function buscarVentas(ventas: readonly Venta[], texto: string): Hallada[] {
  // «mesa 7» es una sola cosa: la mesa, no un folio que termina en 7. «ayer» y «hoy» son el día.
  const mesa = /\b(mesa|bolsa)\s+(\d+)/.exec(llano(texto))
  const dia = /\b(hoy|ayer)\b/.exec(llano(texto))?.[1]
  const pedazos = piezasDe(texto)
  const halladas = ventas.flatMap((venta): Hallada[] => {
    if (mesa && (numeroDe(venta) !== Number(mesa[2]) || esDeLlevar(venta.mesa) !== (mesa[1] === 'bolsa'))) return []
    if (dia && venta.dia !== dia) return []
    const por = pedazos.map((t) => coincide(venta, t))
    if (por.some((p) => p === null)) return []
    return [{ venta, por: [...(mesa ? (['mesa'] as const) : []), ...(por as Coincide[])] }]
  })
  const peso = (h: Hallada) => Math.min(9, ...h.por.map((p) => IMPORTA[p]))
  return halladas.map((h, i) => ({ h, i })).sort((a, b) => peso(a.h) - peso(b.h) || a.i - b.i).map(({ h }) => h)
}

// ─── El ejemplo ─────────────────────────────────────────────────────────────

const METODO: Record<string, Metodo> = { e: 'efectivo', t: 'tarjeta', r: 'transferencia' }
const dos = (n: number) => String(n).padStart(2, '0')

/** Los renglones de data/tickets-ejemplo.ts, con su folio: el último es `ultimo` y los demás van hacia atrás. */
export function leerEjemplo(texto: string, dia: Venta['dia'], ultimo: number): Venta[] {
  const filas = texto.trim().split('\n').map((l) => l.split('|'))
  let folio = ultimo - filas.filter((f) => !f[7]?.startsWith('c:')).length
  return filas.map(([min, mesa, mesero, metodo, desc, propina, platos, paso], i) => {
    const renglones = platos!.split(',').map((p, j): RenglonDeVenta => {
      const [deFabrica, veces] = p.includes('*') ? [p.split('*')[1]!, Number(p.split('*')[0])] : [p, 1]
      const cual = deMuestra(deFabrica)
      const { nombre, precio } = platillo(cual)
      return { id: `${j}`, platillo: cual, nombre, cant: veces, total: precio * veces }
    })
    const [clase, a, b] = (paso ?? '').split(':')
    const sinCobrar = clase === 'c'
    const bruto = suma(renglones, (r) => r.total)
    const monto = desc!.startsWith('$') ? Number(desc!.slice(1)) : (bruto * Number(desc || 0)) / 100
    const suyo = sinCobrar ? '' : `MP-${++folio}`
    const hora = `${dos(Math.floor(Number(min) / 60))}:${dos(Number(min) % 60)}`
    const base = {
      id: suyo || `${dia}-${i}`,
      folio: suyo,
      dia,
      hora,
      mesa: Number(mesa),
      mesero: MESEROS[Number(mesero)]?.corto,
      ...(!sinCobrar && { cobro: 'Miguel' }),
      renglones,
      ...(monto && { descuento: { nombre: desc!.startsWith('$') ? MOTIVOS_DESCUENTO[i % 5]! : `${desc} % · ${MOTIVOS_DESCUENTO[i % 5]}`, monto } }),
      pagos: sinCobrar ? [] : [{ metodo: METODO[metodo!]!, total: bruto - monto, propina: Number(propina || 0) }],
    }
    const nada: Venta = { ...base, devoluciones: [], estado: sinCobrar ? 'cancelada' : 'cobrada', ...(sinCobrar && { motivo: a }) }
    if (clase !== 'd' && clase !== 'p') return nada
    const piezas = clase === 'd' ? todoLoQueQueda(nada) : Object.fromEntries(renglones.filter((r) => r.platillo === deMuestra(a!)).map((r) => [r.id, 1]))
    const consumo = valeDevolver(nada, piezas)
    const motivo = (clase === 'd' ? a : b)!
    const una: Devolucion = { id: `${suyo}-d`, folio: suyo, hora: `${hora.slice(0, 3)}${dos(Math.min(59, (Number(min) % 60) + 6))}`, piezas, consumo, propina: 0, por: porDondeSale(nada, consumo), caja: 'Caja 1', motivo, quien: 'Miguel', autorizo: 'Maydana', hecha: true }
    return { ...base, devoluciones: [una], estado: clase === 'd' ? 'devuelta' : 'parte', motivo }
  })
}

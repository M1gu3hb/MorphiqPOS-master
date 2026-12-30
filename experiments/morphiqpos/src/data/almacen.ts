import {
  alcanzaPara, costoDe, costoTrasComprar, cuantasComprar, diasQueAlcanza, gastaDe, gastaPreparacion, losQueUsan, margenPb, nivelDe, sumaDe, valorDe, veces,
  type Cantidad, type CostoExacto, type Insumo, type Nivel, type Preparacion, type Renglon, type Ritmo,
} from '@morphiqpos/domain/inventario'

import type { PorAcabarse } from './insumos'
import { platillo } from './menu'

export * from '@morphiqpos/domain/inventario'

// El almacén de un negocio: qué hay, de quién viene, cuánto cuesta y todo lo que se movió. Aquí no hay pantalla ni disco:
// entra un almacén, sale otro. Cada cosa que se hace es una operación con sus movimientos, y así todo se deshace igual.
// Las cuentas (gramos, costos, recetas) son de @morphiqpos/domain/inventario, las mismas que usa el motor.

export type Envase = 'frasco' | 'botella' | 'huacal' | 'charola' | 'rejilla'
/** «refri», «secos», «barra». Con el motor, el id del lugar que le puso el negocio. */
export type LugarId = string
export type LugarDeGuardar = { readonly id: LugarId; readonly nombre: string }
/** En el orden en que se camina al contar. */
export const LUGARES: readonly LugarDeGuardar[] = [
  { id: 'refri', nombre: 'Refrigerador' },
  { id: 'secos', nombre: 'Secos' },
  { id: 'barra', nombre: 'Barra' },
]
/** Con el motor, los del negocio; si no los ha puesto, uno solo. */
export const dondeSeGuarda = (a: Almacen) => a.servidor?.lugares ?? LUGARES

/** Cómo viene cuando se compra: «Caja» de 12 000 ml. */
export type Presentacion = { readonly nombre: string; readonly trae: Cantidad }

export type InsumoDelAlmacen = Insumo & {
  readonly presentacion: Presentacion | null
  readonly proveedor: string | null
  readonly lugar: LugarId
  readonly envase: Envase
  /** Del que se ve lo que trae el envase. */
  readonly color: string
  /** Lo más que ha habido: hasta ahí se llena el envase. */
  readonly lleno: Cantidad
  readonly contado: number | null
}

export type Proveedor = {
  readonly id: string
  readonly nombre: string
  readonly telefono: string | null
  readonly contacto: string | null
  /** 0 domingo … 6 sábado. */
  readonly pasa: readonly number[]
  /** Días de crédito. Cero: se paga al recibir. */
  readonly credito: number
}

export type TipoDeOperacion = 'venta' | 'cancelacion' | 'devolucion' | 'compra' | 'gasto' | 'conteo' | 'merma' | 'consumo' | 'entrada' | 'pago'
export type Movimiento = { readonly insumo: string; readonly cantidad: Cantidad; readonly valor: number | null }
/** Centavos. `caja`: de cuál salió el efectivo. */
export type Pago = { readonly forma: 'efectivo' | 'transferencia' | 'tarjeta' | 'de_su_bolsa'; readonly centavos: number; readonly caja?: string }
/** La caja y el folio de su turno. */
export type Turno = { readonly caja: string; readonly folio: string }
export type Operacion = {
  readonly id: string
  readonly tipo: TipoDeOperacion
  readonly cuando: number
  readonly quien: string
  /** «Mesa 5», «Se quemó», «Renta». */
  readonly dice: string
  readonly movimientos: readonly Movimiento[]
  readonly proveedor?: string
  /** Centavos: lo que se pagó, o lo que costó lo que se tiró. */
  readonly total?: number
  /** El que se tiró completo. */
  readonly platillo?: string
  /** El gasto de siempre que se pagó, y lo que decía antes. */
  readonly fijo?: { readonly id: string; readonly ultimo: number | null }
  readonly pagos?: readonly Pago[]
  /** De un pago, el turno en que se hizo: mientras siga abierto se puede deshacer. */
  readonly turno?: Turno
  /** Lo que llegó en la nota, y lo que valía cada insumo antes y después: si se deshace, con esto se vuelve a sacar su costo. */
  readonly llego?: readonly Pick<RenglonDeNota, 'insumo' | 'trae' | 'cuantas' | 'total'>[]
  readonly costos?: Readonly<Record<string, { readonly antes: CostoExacto | null; readonly despues: CostoExacto | null }>>
  /** Lo que gastó una pieza de cada platillo que se mandó a cocina: cancelarla regresa exactamente esto. */
  readonly piezas?: Readonly<Record<string, readonly (readonly [insumo: string, cantidad: Cantidad])[]>>
  /** La operación que ésta contradice: cuenta en el instante de aquélla, no en el de cuando se escribió. */
  readonly de?: string
  /** Lo que se le abonó a cada documento. */
  readonly abonos?: readonly { readonly id: string; readonly centavos: number }[]
  readonly deshecha?: number
  /** Con el motor: ésta no se deshace desde el almacén (una venta, o lo que ya es lo que se deshizo). */
  readonly fija?: true
  /** Con el motor: lo que se quedó a deber de ella, en centavos. */
  readonly debe?: number
}

/** Nace de una compra o un gasto que no se pagó completo. Su id es el de esa operación. */
export type PorPagar = { readonly id: string; readonly proveedor: string | null; readonly dice: string; readonly total: number; readonly debe: number; readonly vence: number }
export type GastoFijo = { readonly id: string; readonly dice: string; readonly ultimo: number | null; readonly cada: { readonly semana: number } | { readonly mes: number } }

export type Almacen = {
  readonly insumos: readonly InsumoDelAlmacen[]
  readonly recetas: Readonly<Record<string, readonly Renglon[]>>
  readonly preparaciones: readonly Preparacion[]
  readonly proveedores: readonly Proveedor[]
  readonly operaciones: readonly Operacion[]
  readonly porPagar: readonly PorPagar[]
  readonly fijos: readonly GastoFijo[]
  /** Sólo con el motor. */
  readonly servidor?: DelServidor
}

/** Lo que ya contestó el motor: esas cuentas no se hacen otra vez aquí (site/datos/almacen-vivo.ts). */
export type DelServidor = {
  /** Qué ya llegó: «hay», «contar», «comprar», «pagar» o «receta x». Lo que falta no se enseña a medias. */
  readonly llego: ReadonlySet<string>
  /** Por qué no llega. */
  readonly porque?: string
  readonly de: Readonly<Record<string, { readonly nivel: Nivel; readonly gasto: Cantidad | null; readonly dias: number | null; readonly usan: readonly PlatilloQueLoUsa[] }>>
  readonly lugares: readonly LugarDeGuardar[]
  readonly vale: { readonly centavos: number; readonly sinCosto: number }
  readonly comprar: readonly NotaPorComprar[]
  /** El día del negocio, que después de medianoche sigue siendo el de anoche. Falta hasta que se pide lo que se debe. */
  readonly hoy?: number
  /** Lo de hoy y mañana, para Día. */
  readonly seAcaba: readonly PorAcabarse[]
  readonly historia: Readonly<Record<string, readonly PasoDeInsumo[]>>
  /** Cómo salió cada conteo de los de ahora. */
  readonly conteos: Readonly<Record<string, Diferencia>>
  /** Todo, también lo que vence después de lo que se enseña. */
  readonly debe: { readonly total: number; readonly a: Readonly<Record<string, number>> }
  /** Los gastos de siempre que tocan hoy. */
  readonly toca: ReadonlySet<string>
  /** Por qué se tira algo, con las palabras del negocio. */
  readonly motivos: readonly string[]
  /** Lo que se tiró hoy en cualquier aparato. */
  readonly tirado: readonly { readonly id: string; readonly tipo: 'merma' | 'consumo'; readonly que: string; readonly dice: string; readonly cuando: number; readonly quien: string }[]
}
export type PlatilloQueLoUsa = { readonly id: string; readonly nombre?: string; readonly alcanza: number }
export type PasoDeInsumo = { readonly operacion: Operacion; readonly cantidad: Cantidad; readonly valor: number | null; readonly quedo: Cantidad }

export type Firma = { readonly cuando: number; readonly quien: string; readonly dice: string }

const DIA = 864e5
export const insumoDe = (a: Almacen, id: string) => a.insumos.find((i) => i.id === id)
export const proveedorDe = (a: Almacen, id: string | null) => a.proveedores.find((p) => p.id === id)
const inicioDelDia = (t: number) => new Date(t).setHours(0, 0, 0, 0)
const mayor = (x: Cantidad, y: Cantidad) => (sumaDe(x, veces(y, '-1')).startsWith('-') ? y : x)
const siguiente = (a: Almacen, tipo: TipoDeOperacion) => `${tipo}-${a.operaciones.length + 1}`

/** Dónde cuenta cada operación: en su hora y en su orden. Lo que contradice a otra cuenta donde aquélla. */
type Lugar = readonly [cuando: number, orden: number]
const vaDespues = (x: Lugar, y: Lugar) => x[0] > y[0] || (x[0] === y[0] && x[1] > y[1])
function lugaresDe(operaciones: readonly Operacion[]): ReadonlyMap<string, Lugar> {
  const son = new Map<string, Lugar>()
  operaciones.forEach((o, n) => son.set(o.id, (o.de && son.get(o.de)) || [o.cuando, n]))
  return son
}
/** Lo que se ha movido de un insumo después de ese lugar. */
function movidoDespues(a: Almacen, insumo: string, lugar: Lugar): Cantidad {
  const lugares = lugaresDe(a.operaciones)
  return sumaDe('0', ...a.operaciones.filter((o) => vaDespues(lugares.get(o.id)!, lugar)).flatMap((o) => o.movimientos.filter((m) => m.insumo === insumo).map((m) => m.cantidad)))
}

/**
 * Mueve lo que hay y deja escrita la operación. Lo que no lleva cuenta no se mueve. Lo contado manda, igual que en el motor:
 * lo que cuenta antes de un conteo no cambia lo contado, y ese conteo se queda con la diferencia que de verdad hubo.
 */
function anotar(a: Almacen, o: Omit<Operacion, 'movimientos'> & { movimientos: readonly { insumo: string; cantidad: Cantidad }[] }): Almacen {
  const movimientos = o.movimientos.flatMap(({ insumo, cantidad }) => {
    const i = insumoDe(a, insumo)
    if (!i || i.existencia === null) return []
    const valor = valorDe(i.costo, cantidad)
    return [{ insumo, cantidad, valor: valor === null ? null : Number(valor) }]
  })
  const por = new Map<string, Cantidad>()
  for (const m of movimientos) por.set(m.insumo, sumaDe(por.get(m.insumo) ?? '0', m.cantidad))
  let operaciones: readonly Operacion[] = [...a.operaciones, { ...o, movimientos }]
  const lugares = lugaresDe(operaciones)
  const lugar = lugares.get(o.id)!
  const conteos = a.operaciones.filter((c) => c.tipo === 'conteo' && !c.deshecha && vaDespues(lugares.get(c.id)!, lugar)).sort((x, y) => (vaDespues(lugares.get(x.id)!, lugares.get(y.id)!) ? 1 : -1))
  for (const [insumo, cantidad] of por) {
    const conteo = conteos.find((c) => c.movimientos.some((m) => m.insumo === insumo))
    if (!conteo) continue
    por.set(insumo, '0')
    const costo = insumoDe(a, insumo)?.costo ?? null
    const absorbe = (m: Movimiento): Movimiento => {
      const suya = sumaDe(m.cantidad, veces(cantidad, '-1'))
      const valor = valorDe(costo, suya)
      return { insumo, cantidad: suya, valor: valor === null ? null : Number(valor) }
    }
    operaciones = operaciones.map((x) => (x.id === conteo.id ? { ...x, movimientos: x.movimientos.map((m) => (m.insumo === insumo ? absorbe(m) : m)) } : x))
  }
  return {
    ...a,
    insumos: a.insumos.map((i) => {
      const m = por.get(i.id)
      if (m === undefined || i.existencia === null) return i
      const existencia = sumaDe(i.existencia, m)
      return { ...i, existencia, lleno: mayor(i.lleno, existencia) }
    }),
    operaciones,
  }
}

// ─── Vender ─────────────────────────────────────────────────────────────────

type Gasto = readonly (readonly [insumo: string, cantidad: Cantidad])[]
function sumaGasto(lista: readonly { gasta: Gasto; veces: number }[]) {
  const suma = new Map<string, Cantidad>()
  for (const { gasta, veces: n } of lista) for (const [id, c] of gasta) suma.set(id, sumaDe(suma.get(id) ?? '0', veces(c, String(-n))))
  return [...suma].map(([insumo, cantidad]) => ({ insumo, cantidad }))
}

/** Baja lo que gastan sus recetas. Sin receta no mueve nada. Nunca se detiene por falta de insumo: queda en negativo y se avisa. */
export function vender(a: Almacen, platillos: readonly { platillo: string; veces: number }[], f: Firma, canal: 'aqui' | 'llevar' = 'aqui'): Almacen {
  const movimientos = sumaGasto(platillos.map((p) => ({ gasta: [...gastaDe(a, p.platillo, canal)], veces: p.veces })))
  return movimientos.length ? anotar(a, { id: siguiente(a, 'venta'), tipo: 'venta', ...f, movimientos }) : a
}

/** Un renglón de cocina que cambió: el platillo con sus extras, y cuántos van o vuelven. `porcion`: cuántos kilos o litros pesó una pieza de lo que se vende por peso. */
export type Cambio = { readonly pieza: string; readonly platillos: readonly string[]; readonly veces: number; readonly porcion?: Cantidad }
/**
 * Lo que sale a cocina por primera vez gasta su receta de ahora, y queda escrito cuánto gastó cada pieza. Lo que ya había
 * salido y vuelve a salir gasta lo mismo que la primera vez.
 */
export function mandar(a: Almacen, van: readonly Cambio[], f: Firma, canal: 'aqui' | 'llevar' = 'aqui'): Almacen {
  const nuevos = van.filter((x) => !salioDe(a, x.pieza)).map((x) => ({ ...x, gasta: gastaPieza(a, x, canal) }))
  const con = moverPiezas(a, van, 'venta', f)
  if (!nuevos.length) return con
  // Sin receta también se escribe: si después se le pone una, cancelarlo no regresa lo que nunca salió.
  return anotar(con, { id: siguiente(con, 'venta'), tipo: 'venta', ...f, piezas: Object.fromEntries(nuevos.map((x) => [x.pieza, x.gasta])), movimientos: sumaGasto(nuevos) })
}
/** Lo que se canceló sin cocinarse: vuelve lo que salió, diga lo que diga la receta ahora. */
export const regresar = (a: Almacen, vuelven: readonly Cambio[], f: Firma): Almacen => moverPiezas(a, vuelven.map((x) => ({ ...x, veces: -x.veces })), 'cancelacion', f)

/** Una medida gasta su propia receta («mezcal/doble») y, si no se le ha escrito, la del platillo. */
const recetaPara = (a: Almacen, id: string) => (a.recetas[id]?.length ? id : id.split('/')[0]!)
/** Lo que se lleva una pieza. La receta de lo que se vende por peso es la de un kilo o un litro: se gasta en proporción, pero la caja es una. */
function gastaPieza(a: Almacen, { platillos, porcion }: Cambio, canal: 'aqui' | 'llevar'): Gasto {
  return platillos.flatMap((p, k): Gasto => {
    const id = recetaPara(a, p)
    if (k > 0 || porcion === undefined) return [...gastaDe(a, id, canal)]
    const parte = (empaque: boolean) => [...gastaDe({ ...a, recetas: { [id]: (a.recetas[id] ?? []).filter((r) => (r.cuando === 'llevar') === empaque) } }, id, canal)]
    return [...parte(false).map(([insumo, c]) => [insumo, veces(c, porcion)] as const), ...parte(true)]
  })
}

const salioDe = (a: Almacen, pieza: string) => a.operaciones.find((o) => o.piezas && pieza in o.piezas)
/** Mueve otra vez lo de piezas que ya habían salido, junto a la operación con la que salieron. */
function moverPiezas(a: Almacen, piezas: readonly Cambio[], tipo: TipoDeOperacion, f: Firma): Almacen {
  const por = new Map<string, { gasta: Gasto; veces: number }[]>()
  for (const x of piezas) {
    const o = salioDe(a, x.pieza)
    if (o) por.set(o.id, [...(por.get(o.id) ?? []), { gasta: o.piezas![x.pieza], veces: x.veces }])
  }
  return [...por].reduce((con, [de, lista]) => {
    const movimientos = sumaGasto(lista)
    return movimientos.length ? anotar(con, { id: siguiente(con, tipo), tipo, ...f, de, movimientos }) : con
  }, a)
}

type Pieza = { readonly id: string; readonly platillo: string; readonly cantidad: number; readonly hecha: boolean; readonly opciones?: Readonly<Record<string, readonly string[] | undefined>>; readonly medida?: string; readonly porcion?: Cantidad }
/** `gastadas`: las que ya se cobraron del almacén. Son más que `cantidad` cuando se canceló algo ya cocinado. */
export type Vistas = ReadonlyMap<string, { readonly cantidad: number; readonly gastadas: number; readonly hecha: boolean }>
/** La receta de una opción con costo («extras/queso») o de una medida («mezcal/doble»): va junto a las de los platillos. */
export const recetaDeOpcion = (grupo: string, opcion: string) => `${grupo}/${opcion}`
const esOpcion = (id: string) => id.includes('/')

/**
 * Lo que hay que gastar y lo que vuelve, según lo que cocina tiene ahora y lo que ya se había visto. Lo que se cancela sin
 * cocinar vuelve; lo ya cocinado, no: se perdió, y si se recupera la cuenta no se gasta otra vez.
 */
export function gastoDeCocina(vistas: Vistas, piezas: readonly Pieza[]) {
  const van: Cambio[] = []
  const vuelven: Cambio[] = []
  const nuevas = new Map(vistas)
  for (const p of piezas) {
    const antes = vistas.get(p.id) ?? { cantidad: 0, gastadas: 0, hecha: false }
    const cambia = p.cantidad - antes.cantidad
    const mueve = cambia > 0 ? Math.max(0, p.cantidad - antes.gastadas) : antes.hecha ? 0 : cambia
    nuevas.set(p.id, { cantidad: p.cantidad, gastadas: antes.gastadas + mueve, hecha: p.hecha })
    if (mueve === 0) continue
    const con = Object.entries(p.opciones ?? {}).flatMap(([g, o]) => (g === 'extras' ? (o ?? []).map((x) => recetaDeOpcion(g, x)) : []))
    ;(mueve > 0 ? van : vuelven).push({ pieza: p.id, platillos: [p.medida ? recetaDeOpcion(p.platillo, p.medida) : p.platillo, ...con], veces: Math.abs(mueve), ...(p.porcion && { porcion: p.porcion }) })
  }
  return { van, vuelven, vistas: nuevas }
}

// ─── Comprar y gastar ───────────────────────────────────────────────────────

/** `total` en centavos, de todo el renglón. */
export type RenglonDeNota = { readonly insumo: string; readonly trae: Cantidad; readonly cuantas: Cantidad; readonly total: number }
export type Nota = { readonly proveedor: string | null; readonly cuando: number; readonly quien: string; readonly folio?: string; readonly renglones: readonly RenglonDeNota[]; readonly pagos: readonly Pago[]; readonly vence?: number }
/** Un insumo que subió de precio y los platillos a los que les pega, el peor primero. Márgenes en puntos base. */
export type Subida = { readonly insumo: string; readonly antes: CostoExacto; readonly ahora: CostoExacto; readonly platillos: readonly { readonly id: string; readonly nombre?: string; readonly margenAntes: number; readonly margenAhora: number }[] }

const pagado = (pagos: readonly Pago[]) => pagos.reduce((s, p) => s + p.centavos, 0)
function quedaADeber(a: Almacen, id: string, x: { proveedor: string | null; dice: string; total: number; pagos: readonly Pago[]; vence: number }): Almacen {
  const debe = x.total - pagado(x.pagos)
  if (debe < 0) throw new RangeError('Se pagó más de lo que dice la nota')
  return debe === 0 ? a : { ...a, porPagar: [...a.porPagar, { id, proveedor: x.proveedor, dice: x.dice, total: x.total, debe, vence: x.vence }] }
}
const SUBE_DESDE = 1.02
const margenDe = (a: Almacen, id: string) => margenPb(BigInt(Math.round((platillo(id)?.precio ?? 0) * 100)), costoDe(a, id))

export function comprar(a: Almacen, n: Nota): { almacen: Almacen; operacion: string; subieron: readonly Subida[] } {
  const id = siguiente(a, 'compra')
  const total = n.renglones.reduce((s, r) => s + r.total, 0)
  const costos: Record<string, { antes: CostoExacto | null; despues: CostoExacto | null }> = {}
  let con = a
  const movimientos = n.renglones.map((r) => {
    const llega = veces(r.trae, r.cuantas)
    con = {
      ...con,
      insumos: con.insumos.map((i) => {
        if (i.id !== r.insumo) return i
        const costo = costoTrasComprar(i, llega, BigInt(r.total))
        costos[i.id] = { antes: i.id in costos ? costos[i.id].antes : i.costo, despues: costo }
        return { ...i, costo }
      }),
    }
    return { insumo: r.insumo, cantidad: llega }
  })
  const p = proveedorDe(a, n.proveedor)
  const dice = [p?.nombre ?? 'Compra', n.folio && `nota ${n.folio}`].filter(Boolean).join(', ')
  con = anotar(con, { id, tipo: 'compra', cuando: n.cuando, quien: n.quien, dice, total, pagos: n.pagos, llego: n.renglones, costos, movimientos, ...(n.proveedor && { proveedor: n.proveedor }) })
  con = quedaADeber(con, id, { proveedor: n.proveedor, dice, total, pagos: n.pagos, vence: n.vence ?? inicioDelDia(n.cuando + (p?.credito ?? 0) * DIA) })
  const subieron = Object.entries(costos).flatMap(([insumo, { antes }]): Subida[] => {
    const ahora = insumoDe(con, insumo)?.costo ?? null
    if (antes === null || ahora === null || ahora < antes * SUBE_DESDE) return []
    const platillos = losQueUsan(con, insumo).filter((x) => !esOpcion(x)).flatMap((x) => {
      const [margenAntes, margenAhora] = [margenDe(a, x), margenDe(con, x)]
      return margenAntes === null || margenAhora === null || margenAhora >= margenAntes ? [] : [{ id: x, margenAntes, margenAhora }]
    })
    return [{ insumo, antes, ahora, platillos: platillos.sort((x, y) => y.margenAntes - y.margenAhora - (x.margenAntes - x.margenAhora)) }]
  })
  return { almacen: con, operacion: id, subieron }
}

export function gastar(a: Almacen, g: Firma & { total: number; pagos: readonly Pago[]; vence?: number; fijo?: string }): { almacen: Almacen; operacion: string } {
  const id = siguiente(a, 'gasto')
  const { cuando, quien, dice, total, pagos } = g
  const fijo = a.fijos.find((x) => x.id === g.fijo)
  const con = quedaADeber(anotar(a, { id, tipo: 'gasto', cuando, quien, dice, total, pagos, movimientos: [], ...(fijo && { fijo: { id: fijo.id, ultimo: fijo.ultimo } }) }), id, { proveedor: null, dice, total, pagos, vence: g.vence ?? inicioDelDia(cuando) })
  return { almacen: fijo ? { ...con, fijos: con.fijos.map((x) => (x === fijo ? { ...x, ultimo: total } : x)) } : con, operacion: id }
}
/** Cuándo toca otra vez un gasto de siempre: la fecha que sigue, o la de después si ésa ya se pagó. */
export function tocaPagar(a: Almacen, g: GastoFijo, hoy: number): number {
  const dia = new Date(inicioDelDia(hoy))
  if (a.servidor?.toca.has(g.id)) return dia.getTime()
  const enVuelta = (n: number) => {
    if ('semana' in g.cada) return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + ((g.cada.semana - dia.getDay() + 7) % 7) + 7 * n).getTime()
    const { mes } = g.cada
    // El 31 en febrero es el 28: toca el último día que haya, no uno del mes que sigue.
    const enMes = (m: number) => new Date(dia.getFullYear(), m, Math.min(mes, new Date(dia.getFullYear(), m + 1, 0).getDate()))
    return enMes(dia.getMonth() + (enMes(dia.getMonth()) < dia ? 1 : 0) + n).getTime()
  }
  const [sigue, otra] = [enVuelta(0), enVuelta(1)]
  // El motor ya dijo cuáles tocan hoy, también si se atrasaron: si éste no está, el de hoy ya se pagó.
  if (a.servidor) return sigue === dia.getTime() ? otra : sigue
  // Se paga unos días antes o el mismo día: si hay un pago más cerca de ésta que de la anterior, ésta ya quedó.
  const media = ('semana' in g.cada ? 3 : 15) * DIA
  return a.operaciones.some((o) => o.fijo?.id === g.id && !o.deshecha && o.cuando > sigue - media) ? otra : sigue
}

// ─── Contar, sacar y meter ──────────────────────────────────────────────────

/** Compara contra lo que había a esa hora: lo que se vendió mientras se contaba, o antes de que volviera el internet, no parece faltante. */
export function contar(a: Almacen, insumo: string, conto: Cantidad, f: Firma): { almacen: Almacen; operacion: string } & Diferencia {
  const i = insumoDe(a, insumo)
  const id = siguiente(a, 'conteo')
  const debia = sumaDe(i?.existencia ?? '0', veces(movidoDespues(a, insumo, [f.cuando, a.operaciones.length]), '-1'))
  const diferencia = sumaDe(conto, veces(debia, '-1'))
  const con = anotar(a, { id, tipo: 'conteo', ...f, movimientos: [{ insumo, cantidad: diferencia }] })
  return { almacen: { ...con, insumos: con.insumos.map((x) => (x.id === insumo ? { ...x, contado: Math.max(x.contado ?? 0, f.cuando) } : x)) }, operacion: id, ...loQueNoCuadro(con, insumo, id) }
}

export type Diferencia = { readonly primero: boolean; readonly diferencia: Cantidad; readonly valor: number | null }
/**
 * Lo que faltó o sobró en un conteo. El primero de un insumo, de los que siguen valiendo, dice lo que había: ni falta ni sobra.
 * Se pregunta cada vez y no se guarda: cambia si se deshace el primero o si llega después uno de antes. Igual que en el motor.
 */
export function loQueNoCuadro(a: Almacen, insumo: string, id: string): Diferencia {
  if (a.servidor) return a.servidor.conteos[id] ?? { primero: false, diferencia: '0', valor: 0 }
  const de = (o: Operacion | undefined) => o?.movimientos.find((m) => m.insumo === insumo)
  const suyo = de(a.operaciones.find((o) => o.id === id))
  const lugares = lugaresDe(a.operaciones)
  const primero = suyo !== undefined && !a.operaciones.some((o) => o.tipo === 'conteo' && !o.deshecha && de(o) && vaDespues(lugares.get(id)!, lugares.get(o.id)!))
  return primero || !suyo ? { primero, diferencia: '0', valor: 0 } : { primero, diferencia: suyo.cantidad, valor: suyo.valor }
}

export type Que = { readonly insumo: string } | { readonly platillo: string } | { readonly preparacion: string }

/** Merma o consumo: de un insumo, de un platillo entero o de una tanda. `valor`: lo que costó, en centavos. */
export function sacar(a: Almacen, que: Que, cantidad: Cantidad, tipo: 'merma' | 'consumo', f: Firma): { almacen: Almacen; operacion: string; valor: number | null } {
  const id = siguiente(a, tipo)
  const gasta: readonly (readonly [string, Cantidad])[] = 'insumo' in que ? [[que.insumo, '1']] : [...('platillo' in que ? gastaDe(a, que.platillo) : gastaPreparacion(a, que.preparacion))]
  const almacen = anotar(a, { id, tipo, ...f, movimientos: gasta.map(([insumo, c]) => ({ insumo, cantidad: veces(c, veces(cantidad, '-1')) })) })
  const una = 'platillo' in que ? costoDe(a, que.platillo) : null
  const valores = almacen.operaciones.at(-1)!.movimientos.map((m) => m.valor)
  const valor = una !== null ? Math.round(Number(una) * Number(cantidad)) : valores.includes(null) ? null : -valores.reduce<number>((s, v) => s + (v ?? 0), 0)
  const suyo = { ...(valor !== null && { total: valor }), ...('platillo' in que && { platillo: que.platillo }) }
  return { almacen: { ...almacen, operaciones: almacen.operaciones.map((o) => (o.id === id ? { ...o, ...suyo } : o)) }, operacion: id, valor }
}

/** Llegó sin nota: un regalo, lo que se trajo de otra sucursal. */
export function meter(a: Almacen, insumo: string, cantidad: Cantidad, f: Firma): { almacen: Almacen; operacion: string } {
  const id = siguiente(a, 'entrada')
  return { almacen: anotar(a, { id, tipo: 'entrada', ...f, movimientos: [{ insumo, cantidad }] }), operacion: id }
}

// ─── Pagar ──────────────────────────────────────────────────────────────────

/** Lo que falta pagar, lo que vence antes primero. */
export const debe = (a: Almacen) => a.porPagar.filter((d) => d.debe > 0).sort((x, y) => x.vence - y.vence)
export const totalQueSeDebe = (a: Almacen, proveedor?: string) => (a.servidor ? (proveedor ? (a.servidor.debe.a[proveedor] ?? 0) : a.servidor.debe.total) : debe(a).reduce((s, d) => s + (proveedor && d.proveedor !== proveedor ? 0 : d.debe), 0))

export function pagar(a: Almacen, abonos: readonly { id: string; centavos: number }[], pago: Pago, f: Firma & { readonly turno?: Turno }): { almacen: Almacen; operacion: string } {
  const id = siguiente(a, 'pago')
  for (const x of abonos) if (x.centavos <= 0 || x.centavos > (a.porPagar.find((d) => d.id === x.id)?.debe ?? 0)) throw new RangeError('Es más de lo que se debe')
  const con = anotar(a, { id, tipo: 'pago', ...f, total: pago.centavos, pagos: [pago], abonos, movimientos: [] })
  return { almacen: { ...con, porPagar: con.porPagar.map((d) => ({ ...d, debe: d.debe - (abonos.find((x) => x.id === d.id)?.centavos ?? 0) })) }, operacion: id }
}
/** Lo que se le ha pagado a un documento, lo último primero. */
export const pagosDe = (a: Almacen, id: string) => a.operaciones.filter((o) => o.tipo === 'pago' && !o.deshecha && o.abonos?.some((x) => x.id === id)).reverse()
export const moverVencimiento = (a: Almacen, id: string, vence: number): Almacen => ({ ...a, porPagar: a.porPagar.map((d) => (d.id === id ? { ...d, vence } : d)) })

// ─── Deshacer ───────────────────────────────────────────────────────────────

/** Por qué ya no se puede. `null`: sí se puede. */
export function noSeDeshace(a: Almacen, id: string): string | null {
  const o = a.operaciones.find((x) => x.id === id)
  // Con el motor lo de otros días no está en la lista: si no se puede, lo dice él.
  if (a.servidor) return o?.deshecha ? 'Ya se deshizo' : o?.fija ? 'Eso no se deshace desde aquí' : null
  if (!o || o.deshecha) return 'Ya se deshizo'
  if (o.de && a.operaciones.find((x) => x.id === o.de)?.deshecha) return 'Eso ya es lo que se deshizo. Vuelve a anotarlo'
  const d = a.porPagar.find((x) => x.id === id)
  return d && d.debe !== d.total - pagado(o.pagos ?? []) ? 'Ya se le abonó: primero deshaz el pago, en Por pagar' : null
}

/**
 * El costo de un insumo si esa compra nunca hubiera entrado: se vuelven a promediar las que llegaron después. Lo que alguien
 * escribió a mano desde entonces se queda. `a` ya la trae deshecha.
 */
function sinEsaCompra(a: Almacen, insumo: string, de: Operacion): Almacen {
  const hay = insumoDe(a, insumo)
  if (!hay) return a
  const lugares = lugaresDe(a.operaciones)
  let { antes: costo, despues: esperaba } = de.costos![insumo]
  const otros = new Map<string, { antes: CostoExacto | null; despues: CostoExacto | null }>()
  for (const o of a.operaciones.slice(a.operaciones.findIndex((x) => x.id === de.id) + 1)) {
    const suyo = o.deshecha ? undefined : o.costos?.[insumo]
    if (!suyo) continue
    if (suyo.antes !== esperaba) costo = suyo.antes
    const antes = costo
    const [cuando, orden] = lugares.get(o.id)!
    let existencia = hay.existencia === null ? null : sumaDe(hay.existencia, veces(movidoDespues(a, insumo, [cuando, orden - 0.5]), '-1'))
    for (const r of o.llego ?? []) {
      if (r.insumo !== insumo) continue
      const llega = veces(r.trae, r.cuantas)
      costo = costoTrasComprar({ existencia, costo }, llega, BigInt(r.total))
      existencia = existencia === null ? null : sumaDe(existencia, llega)
    }
    otros.set(o.id, { antes, despues: costo })
    esperaba = suyo.despues
  }
  return {
    ...a,
    insumos: a.insumos.map((i) => (i.id === insumo && i.costo === esperaba ? { ...i, costo } : i)),
    operaciones: a.operaciones.map((o) => (otros.has(o.id) ? { ...o, costos: { ...o.costos, [insumo]: otros.get(o.id)! } } : o)),
  }
}

/** Escribe el movimiento contrario, junto al original y en su mismo instante: si después se contó, lo contado se queda. */
export function deshacer(a: Almacen, id: string, cuando: number, quien: string): Almacen {
  const o = a.operaciones.find((x) => x.id === id)
  if (!o || noSeDeshace(a, id)) return a
  const deshecha = { ...a, operaciones: a.operaciones.map((x) => (x.id === id ? { ...x, deshecha: cuando } : x)) }
  const contrario = o.movimientos.map((m) => ({ insumo: m.insumo, cantidad: veces(m.cantidad, '-1') }))
  const movido = contrario.length ? anotar(deshecha, { id: siguiente(a, 'cancelacion'), tipo: 'cancelacion', cuando, quien, dice: o.dice, de: id, movimientos: contrario }) : deshecha
  const con = Object.keys(o.costos ?? {}).reduce((x, insumo) => sinEsaCompra(x, insumo, o), movido)
  return {
    ...con,
    // Lo de la última vez vuelve, si nadie lo ha pagado otra vez desde entonces.
    fijos: con.fijos.map((x) => (o.fijo?.id === x.id && x.ultimo === o.total ? { ...x, ultimo: o.fijo.ultimo } : x)),
    porPagar: con.porPagar.filter((d) => d.id !== id).map((d) => ({ ...d, debe: d.debe + (o.abonos?.find((x) => x.id === d.id)?.centavos ?? 0) })),
  }
}

// ─── Lo que se pregunta ─────────────────────────────────────────────────────

const DIAS_DE_GASTO = 14
const CADA_CUANDO_SIN_PROVEEDOR = 7

/** En cuántos días pasa: 0 es hoy. `desde` 1: la vez que sigue. */
export function pasaEn(p: Proveedor | undefined, hoy: number, desde = 0): number {
  if (!p?.pasa.length) return CADA_CUANDO_SIN_PROVEEDOR
  const dia = new Date(hoy).getDay()
  for (let n = desde; n < desde + 7; n++) if (p.pasa.includes((dia + n) % 7)) return n
  return CADA_CUANDO_SIN_PROVEEDOR
}

let gastos: { de: readonly Operacion[]; dia: number; son: ReadonlyMap<string, Cantidad> } | undefined
/** Lo que se va de cada insumo en un día normal: lo vendido en los últimos 14, sin contar hoy. */
function gastosAlDia(a: Almacen, hoy: number) {
  const dia = inicioDelDia(hoy)
  if (gastos?.de === a.operaciones && gastos.dia === dia) return gastos.son
  const desde = dia - DIAS_DE_GASTO * DIA
  const ventas = a.operaciones.filter((o) => o.tipo === 'venta' && !o.deshecha && o.cuando >= desde && o.cuando < dia)
  const dias = Math.max(1, new Set(ventas.map((o) => inicioDelDia(o.cuando))).size)
  const junta = new Map<string, Cantidad[]>()
  for (const m of ventas.flatMap((o) => o.movimientos)) junta.set(m.insumo, [...(junta.get(m.insumo) ?? []), m.cantidad])
  const son = new Map([...junta].map(([id, c]) => [id, String(Math.round((-Number(sumaDe(...c)) / dias) * 100) / 100)]))
  gastos = { de: a.operaciones, dia, son }
  return son
}
/** Su ritmo, contado hasta que se pueda volver a comprar después de hoy. */
export const ritmoDe = (a: Almacen, i: InsumoDelAlmacen, hoy: number): Ritmo => ({ gastoDiario: (a.servidor ? a.servidor.de[i.id]?.gasto : gastosAlDia(a, hoy).get(i.id)) ?? '0', diasParaComprar: pasaEn(proveedorDe(a, i.proveedor), hoy, 1) })
/** Para cuántos días hay. Nulo: no se sabe. */
export const diasDe = (a: Almacen, i: InsumoDelAlmacen, hoy: number) => (a.servidor ? (a.servidor.de[i.id]?.dias ?? null) : diasQueAlcanza(i, ritmoDe(a, i, hoy)))
/** Ya trajo hoy lo suyo: lo que falte tiene que durar hasta la otra vez. */
const yaVino = (a: Almacen, proveedor: string | null, hoy: number) => a.operaciones.some((o) => o.tipo === 'compra' && !o.deshecha && !!o.proveedor && o.proveedor === proveedor && inicioDelDia(o.cuando) === inicioDelDia(hoy))
/** Si llega o no a que pase su proveedor, contando hoy si todavía no viene. Es lo que avisa la repisa: lo demás se pide a tiempo, en su nota. */
export const nivelEn = (a: Almacen, i: InsumoDelAlmacen, hoy: number): Nivel =>
  a.servidor?.de[i.id]?.nivel ?? nivelDe(i, { ...ritmoDe(a, i, hoy), diasParaComprar: pasaEn(proveedorDe(a, i.proveedor), hoy, yaVino(a, i.proveedor, hoy) ? 1 : 0) })

/** Lo que vale todo, y cuántos no entran porque no tienen costo. Lo que está en negativo no resta. */
export function valorDelAlmacen(a: Almacen) {
  if (a.servidor) return a.servidor.vale
  const conCuenta = a.insumos.filter((i) => i.existencia !== null)
  return { centavos: conCuenta.reduce((s, i) => s + Math.max(0, Number(valorDe(i.costo, i.existencia ?? '0') ?? 0)), 0), sinCosto: conCuenta.filter((i) => i.costo === null).length }
}

export type RenglonPorComprar = { readonly insumo: string; readonly trae: Cantidad; readonly cuantas: number; readonly total: number | null; readonly nivel: Nivel }
export type NotaPorComprar = { readonly proveedor: string | null; readonly viene: number; readonly renglones: readonly RenglonPorComprar[]; readonly total: number }

/** Lo que falta, hecho nota por proveedor y en presentaciones enteras. El que pasa antes, primero. */
export function porComprar(a: Almacen, hoy: number): readonly NotaPorComprar[] {
  if (a.servidor) return a.servidor.comprar
  const notas = new Map<string | null, RenglonPorComprar[]>()
  for (const i of a.insumos) {
    const nivel = nivelDe(i, ritmoDe(a, i, hoy))
    if (nivel !== 'poco' && nivel !== 'nada') continue
    const p = proveedorDe(a, i.proveedor)
    const trae = i.presentacion?.trae ?? (i.unidad === 'pieza' ? '1' : '1000')
    const viene = pasaEn(p, hoy)
    // Hasta la vez que sigue después de que venga.
    // De lo que ya no hay, al menos una: si nadie lo pidió fue porque no había.
    const cuantas = Math.max(cuantasComprar(i, { ...ritmoDe(a, i, hoy), diasParaComprar: pasaEn(p, hoy, viene + 1) }, trae), nivel === 'nada' ? 1 : 0)
    if (cuantas === 0) continue
    const total = valorDe(i.costo, veces(trae, String(cuantas)))
    notas.set(i.proveedor, [...(notas.get(i.proveedor) ?? []), { insumo: i.id, trae, cuantas, total: total === null ? null : Number(total), nivel }])
  }
  return [...notas]
    .map(([proveedor, renglones]) => ({ proveedor, viene: pasaEn(proveedorDe(a, proveedor), hoy), renglones, total: renglones.reduce((s, r) => s + (r.total ?? 0), 0) }))
    .sort((x, y) => x.viene - y.viene || y.total - x.total)
}

/** Los platillos que lo usan, el que se queda sin salir primero, primero. */
export const alcanzanLosDe = (a: Almacen, insumo: string): readonly PlatilloQueLoUsa[] =>
  a.servidor?.de[insumo]?.usan ??
  losQueUsan(a, insumo).filter((id) => !esOpcion(id)).map((id) => ({ id, alcanza: alcanzaPara(a, id)?.platillos ?? 0 })).sort((x, y) => x.alcanza - y.alcanza)

/** Los movimientos de uno, del más nuevo al más viejo, con lo que quedó después de cada uno. */
export function historiaDe(a: Almacen, insumo: string): readonly PasoDeInsumo[] {
  if (a.servidor) return a.servidor.historia[insumo] ?? []
  let quedo = insumoDe(a, insumo)?.existencia ?? '0'
  const lugares = lugaresDe(a.operaciones)
  return a.operaciones
    .flatMap((o, n) => o.movimientos.filter((m) => m.insumo === insumo).map((m) => ({ o, m, n, lugar: lugares.get(o.id)! })))
    .sort((x, y) => y.lugar[0] - x.lugar[0] || y.lugar[1] - x.lugar[1] || y.n - x.n)
    .map(({ o, m }) => {
      const fila = { operacion: o, cantidad: m.cantidad, valor: m.valor, quedo }
      quedo = sumaDe(quedo, veces(m.cantidad, '-1'))
      return fila
    })
}

import type {
  CalendarioPorPagar, CambioDePrecio, ComprasYGastos, FichaDeProveedor, GastoFijo as GastoDeSiempre, InsumoEnInventario, InventarioEnPantalla, MovimientosDeInsumo, PorAtender, PorComprar, ProveedoresEnPantalla,
  RecetaEnPantalla, RegistrosEnPantalla,
} from '@morphiqpos/contracts'

import { enPalabras, POR_CUANTO, veces, type Almacen, type DelServidor, type Envase, type GastoFijo, type InsumoDelAlmacen, type NotaPorComprar, type Operacion, type Pago, type PasoDeInsumo, type PorPagar, type Preparacion, type Proveedor, type Renglon, type RenglonDeNota, type Subida, type TipoDeOperacion } from '~/data/almacen'
import { vieneDeA } from '~/data/nota-compra'

// EL ALMACÉN, DE IDA Y DE VUELTA: como lo manda el motor y cómo se le pide cada cosa. Nada de esto pide ni guarda nada (eso es
// almacen-vivo.ts y almacen-editado.ts). El dinero ya viene en centavos; las cantidades, en texto y en g, ml o piezas.

const DIA = 86_400_000

// ─── Los días ───────────────────────────────────────────────────────────────

/** «2026-12-26», la medianoche de aquí. El día es del negocio: no se corre por la hora del aparato. */
export const deDia = (d: string) => {
  const [a = 0, m = 1, dia = 1] = d.split('-').map(Number)
  return new Date(a, m - 1, dia).getTime()
}
export const aDia = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const enCuantos = (d: string, hoy: number) => Math.round((deDia(d) - new Date(hoy).setHours(0, 0, 0, 0)) / DIA)
/** El motor cuenta del 1, lunes, al 7, domingo; la pantalla, del 0, domingo, al 6. */
const alaPantalla = (n: number) => n % 7
const alMotor = (n: number) => (n === 0 ? 7 : n)

// ─── Lo que hay ─────────────────────────────────────────────────────────────

const ENVASE: Readonly<Record<InsumoDelAlmacen['unidad'], Envase>> = { g: 'frasco', ml: 'botella', pieza: 'rejilla' }
const COLORES = ['#8f2f2b', '#d49a4e', '#5d8a43', '#e6b84a', '#4b6b2f', '#cf3b2a', '#9a5a26', '#8d3a63', '#c79b62', '#3f7d3a', '#d9704f', '#5b6584'] as const
/** El motor no guarda de qué color es lo que trae: el mismo nombre da siempre el mismo. */
/** «Nota A-12» a media frase: sólo baja la primera letra, el folio se queda como se escribió. */
const aMedia = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
export const colorDe = (nombre: string) => COLORES[[...nombre.toLowerCase()].reduce((s, l) => (s * 31 + l.charCodeAt(0)) >>> 0, 7) % COLORES.length]!
/** Los que nadie ha acomodado. El motor todavía no tiene cómo crear lugares. */
export const SIN_LUGAR = { id: 'sin-lugar', nombre: 'En el almacén' } as const

export const insumoDelServidor = (i: InsumoEnInventario): InsumoDelAlmacen => ({
  id: i.id,
  nombre: i.nombre,
  unidad: i.unidad,
  existencia: i.existencia,
  costo: i.costo,
  minimo: i.minimo?.cantidad ?? null,
  presentacion: i.presentaciones[0] ? { nombre: i.presentaciones[0].nombre, trae: i.presentaciones[0].trae } : null,
  proveedor: i.proveedor?.id ?? null,
  lugar: i.lugar?.id ?? SIN_LUGAR.id,
  envase: ENVASE[i.unidad],
  color: colorDe(i.nombre),
  lleno: i.lleno,
  contado: i.contadoEn ? Date.parse(i.contadoEn) : null,
})

/** Sin día fijo cuenta como dentro de una semana, igual que en la demostración. */
const SIN_DIA = 7
function notasDe(notas: readonly PorComprar[], insumos: ReadonlyMap<string, InsumoDelAlmacen>, hoy: number): readonly NotaPorComprar[] {
  return notas.map((n) => ({
    proveedor: n.proveedor?.id ?? null,
    viene: n.proveedor?.vieneEl ? Math.max(0, enCuantos(n.proveedor.vieneEl, hoy)) : SIN_DIA,
    renglones: n.renglones.flatMap((r) => {
      const i = insumos.get(r.insumoId)
      if (!i) return []
      // Sin presentación viene en gramos, mililitros o piezas: se dice en kilos o litros enteros.
      const trae = r.presentacion?.trae ?? vieneDeA({ ...i, presentacion: null })
      const cuantas = r.presentacion ? Number(r.cuantas) : Math.ceil(Number(r.cuantas) / Number(trae))
      return cuantas > 0 ? [{ insumo: i.id, trae, cuantas, total: r.costoCentavos, nivel: r.porque.tipo === 'no_hay' ? ('nada' as const) : ('poco' as const) }] : []
    }),
    total: n.totalCentavos ?? n.renglones.reduce((s, r) => s + (r.costoCentavos ?? 0), 0),
  }))
}

type LoQueHay = Pick<Almacen, 'insumos'> & { readonly servidor: Pick<DelServidor, 'de' | 'lugares' | 'vale' | 'comprar'> }
export function traducirInventario(x: InventarioEnPantalla, hoy: number): LoQueHay {
  const insumos = x.insumos.map(insumoDelServidor)
  const lugares = new Map(x.insumos.flatMap((i) => (i.lugar ? [[i.lugar.id, i.lugar.nombre] as const] : [])))
  const hayLugares = lugares.size > 0
  return {
    insumos,
    servidor: {
      de: Object.fromEntries(x.insumos.map((i) => [i.id, { nivel: i.nivel, gasto: i.gastoDiario, dias: i.diasQueAlcanza, usan: i.loUsan.map((p) => ({ id: p.platilloId, nombre: p.nombre, alcanza: p.alcanzaPara })) }])),
      lugares: [...[...lugares].map(([id, nombre]) => ({ id, nombre })), ...(insumos.some((i) => i.lugar === SIN_LUGAR.id) || !hayLugares ? [{ id: SIN_LUGAR.id, nombre: hayLugares ? 'Sin lugar' : SIN_LUGAR.nombre }] : [])],
      vale: { centavos: x.valorCentavos, sinCosto: x.sinCosto },
      comprar: notasDe(x.porComprar, new Map(insumos.map((i) => [i.id, i])), hoy),
    },
  }
}

export const seAcabaDe = (x: PorAtender): DelServidor['seAcaba'] => x.insumos.map((i) => ({ id: i.insumoId, nombre: i.nombre, queda: enPalabras(i.queda, i.unidad as InsumoDelAlmacen['unidad']), alcanza: i.alcanza }))

// ─── Lo que le ha pasado a uno ──────────────────────────────────────────────

/** Lo que se deshace desde otro lado (una venta) o ya es lo que se deshizo, no lleva botón. */
const NO_ES_DE_AQUI: ReadonlySet<string> = new Set(['venta', 'cancelacion', 'devolucion', 'deshecho'])
/** Cómo salió cada conteo. El primero no se compara con nada: es lo que había. */
export const conteosDe = (x: MovimientosDeInsumo): DelServidor['conteos'] =>
  Object.fromEntries(x.movimientos.flatMap((m) => (m.tipo === 'conteo' && m.operacionId ? [[m.operacionId, { primero: Number(m.cantidad) === Number(m.quedo), diferencia: m.cantidad, valor: m.valorCentavos }]] : [])))
export const historiaDelServidor = (x: MovimientosDeInsumo): readonly PasoDeInsumo[] =>
  x.movimientos.map((m) => ({
    operacion: {
      id: m.operacionId ?? m.id,
      tipo: (m.tipo === 'deshecho' ? 'cancelacion' : m.tipo) as TipoDeOperacion,
      cuando: Date.parse(m.cuando),
      quien: m.quien?.nombre ?? '',
      dice: m.de.tipo === 'motivo' ? m.de.texto : '',
      movimientos: [],
      ...(m.deshecho && { deshecha: Date.parse(m.cuando) }),
      ...((m.operacionId === null || NO_ES_DE_AQUI.has(m.tipo)) && { fija: true as const }),
    },
    cantidad: m.cantidad,
    valor: m.valorCentavos,
    quedo: m.quedo,
  }))

// ─── Comprar y gastar ───────────────────────────────────────────────────────

/** De madrugada, una nota puede traer la fecha del calendario: es de hoy, no de mañana. */
const queDiaFue = (fecha: string, hoy: string) => deDia(fecha > hoy ? hoy : fecha)
export const papelesDe = (x: ComprasYGastos, hoy: string): readonly Operacion[] =>
  [...x.papeles].reverse().map((p) => ({
    id: p.operacionId ?? p.id,
    tipo: p.tipo,
    cuando: queDiaFue(p.fecha, hoy),
    quien: '',
    dice: p.tipo === 'compra' && p.detalle !== 'Sin folio' ? `${p.titulo}, ${aMedia(p.detalle)}` : p.titulo,
    movimientos: [],
    total: p.totalCentavos,
    debe: p.debeCentavos,
    ...(p.deshecho && { deshecha: queDiaFue(p.fecha, hoy) }),
    ...(p.operacionId === null && { fija: true as const }),
  }))
export const fijoDelServidor = (g: GastoDeSiempre): GastoFijo => ({ id: g.id, dice: g.concepto, ultimo: g.ultimoCentavos, cada: g.cada.tipo === 'semana' ? { semana: alaPantalla(g.cada.dia) } : { mes: g.cada.dia } })
export const cadaCuandoAlMotor = (cada: GastoFijo['cada']) => ('semana' in cada ? { tipo: 'semana' as const, dia: alMotor(cada.semana) } : { tipo: 'mes' as const, dia: cada.mes })

/** Un renglón de la nota. Lo que no viene como siempre viene suelto: en gramos, mililitros o piezas. */
export function renglonParaElMotor(r: RenglonDeNota, i: InsumoDelAlmacen, presentaciones: InsumoEnInventario['presentaciones'], nuevo: boolean) {
  const p = presentaciones.find((x) => Number(x.trae) === Number(r.trae))
  return {
    de: nuevo ? { nuevo: i.nombre, unidad: i.unidad } : { insumoId: i.id },
    presentacion: p ? { id: p.id, nombre: p.nombre, trae: p.trae } : null,
    cuantas: p ? r.cuantas : veces(r.trae, r.cuantas),
    totalCentavos: r.total,
  }
}
export const pagoParaElMotor = (p: Pago, cajaId: string | null) =>
  p.forma === 'efectivo' ? { forma: p.forma, cajaId, centavos: p.centavos } : { forma: p.forma, centavos: p.centavos, referencia: null }
/** Lo que cuesta un insumo, como se escribe: tantos centavos por el kilo, el litro o la pieza. */
export const costoParaElMotor = (i: Pick<InsumoDelAlmacen, 'unidad'>, costo: number) => {
  const por = POR_CUANTO[i.unidad].cantidad
  return { centavos: Math.round((costo * Number(por)) / 10_000), por }
}
/** Lo que subió, con los platillos a los que les pega. Lo que bajó no se avisa. */
export const subidasDe = (cambios: readonly CambioDePrecio[]): readonly Subida[] =>
  cambios
    .filter((c) => c.ahoraCentavos > c.antesCentavos)
    .map((c) => ({
      insumo: c.insumoId,
      antes: Math.round((c.antesCentavos * 10_000) / Number(c.por)),
      ahora: Math.round((c.ahoraCentavos * 10_000) / Number(c.por)),
      platillos: c.platillos.map((p) => ({ id: p.id, nombre: p.nombre, margenAntes: p.margenAntesPb, margenAhora: p.margenAhoraPb })),
    }))

// ─── Lo que se debe ─────────────────────────────────────────────────────────

export const documentosDe = (x: CalendarioPorPagar): readonly PorPagar[] =>
  x.documentos.map((d) => ({ id: d.id, proveedor: d.proveedor?.id ?? null, dice: d.proveedor ? `${d.proveedor.nombre}, ${aMedia(d.concepto)}` : d.concepto, total: d.totalCentavos, debe: d.debeCentavos, vence: deDia(d.vence) }))
export const proveedorDelServidor = (p: ProveedoresEnPantalla['proveedores'][number], f?: FichaDeProveedor): Proveedor => ({
  id: p.id,
  nombre: p.nombre,
  telefono: p.telefono,
  contacto: f?.contacto ?? null,
  pasa: p.vieneLos.map(alaPantalla).sort(),
  credito: f?.diasDeCredito ?? 0,
})
/** Por su ficha: con quién se habla y cuánto fía sólo están ahí. */
export const proveedorDeFicha = (f: FichaDeProveedor) => proveedorDelServidor(f, f)
export const proveedorParaElMotor = (p: Proveedor) => ({ nombre: p.nombre, telefono: p.telefono, contacto: p.contacto, vieneLos: p.pasa.map(alMotor).sort(), diasDeCredito: p.credito })

// ─── Recetas ────────────────────────────────────────────────────────────────

/** Una receta escrita para varias porciones se ve por porción. */
const deUna = (cantidad: string, porciones: number) => (porciones === 1 ? cantidad : String(Math.round((Number(cantidad) / porciones) * 10_000) / 10_000))
export const renglonesDe = (r: RecetaEnPantalla): readonly Renglon[] =>
  r.renglones.map((x) => ({
    de: x.de.tipo,
    id: x.de.tipo === 'insumo' ? x.de.insumo.id : x.de.preparacion.id,
    cantidad: r.de.tipo === 'platillo' ? deUna(x.cantidad, Number(r.rinde) || 1) : x.cantidad,
    mermaPb: x.mermaPb,
    cuando: x.cuando,
  }))
export const preparacionDe = (r: RecetaEnPantalla, unidad: Preparacion['unidad']): Preparacion => ({ id: r.de.id, nombre: r.de.nombre, unidad, rinde: r.rinde, renglones: renglonesDe(r) })
export const renglonDeRecetaParaElMotor = (r: Renglon, nuevo: InsumoDelAlmacen | undefined) => ({
  de: nuevo ? { tipo: 'nuevo' as const, nombre: nuevo.nombre, unidad: nuevo.unidad } : { tipo: r.de, id: r.id },
  cantidad: r.cantidad,
  mermaPb: r.mermaPb,
  cuando: r.cuando,
})

// ─── Lo que se tiró hoy ─────────────────────────────────────────────────────

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** De Registros: también lo que se anotó en otro aparato. Lo que ya se deshizo no sale. */
export const tiradoDe = (x: RegistrosEnPantalla): DelServidor['tirado'] =>
  x.hechos
    .filter((h) => (h.que === 'merma' || h.que === 'consumo') && !h.deshechoPor)
    .map((h) => ({ id: h.id, tipo: h.que as 'merma' | 'consumo', que: mayuscula(h.dice.replace(/^anotó que (?:se tiró|el equipo usó) /, '')), dice: h.motivo ?? (h.que === 'consumo' ? 'Lo comió el equipo' : 'Se tiró'), cuando: Date.parse(h.cuando), quien: h.quien?.nombre ?? '' }))

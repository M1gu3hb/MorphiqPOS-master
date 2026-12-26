import type { CartaEnPantalla, CuentaEnPantalla, GrupoEnPantalla, ParaLlevarEnPantalla, PedidoParaLlevar, PlatilloEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'

import type { Pedido } from '~/data/llevar'
import { cartaViva, CATEGORIAS, GRUPOS, opcionesConRetiradas, pesoEnTexto, type Categoria, type Grupo, type GrupoId, type Linea, type Opciones, type Platillo } from '~/data/menu'

import { montoDescuento, type Descuento } from './estado'
import { enCentavos, enPesos } from './traducir'

// LA CARTA, LAS CUENTAS Y LOS PEDIDOS PARA LLEVAR DEL MOTOR, COMO LOS CONOCE LA PANTALLA. Lo que cuesta cada cosa lo dice siempre el
// servidor: aquí sólo pasa de centavos a pesos. Nada de esto pide ni guarda nada (eso es carta-viva.ts y ordenes-vivas.ts).

const parecido = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// ─── La carta ───────────────────────────────────────────────────────────────

/** Las secciones que la pantalla ya conoce traen su color y su empaque: se reconocen por cómo se llaman. */
const CONOCIDAS: readonly (readonly [Categoria, RegExp])[] = [
  ['entradas', /^(entradas?|botanas?|antojitos|para (empezar|compartir))$/],
  ['brasa', /^(de la |a la |las )?(brasas?|parrilla|carnes?|cortes)$/],
  ['mar', /^(del )?(mar|mariscos|pescados?( y mariscos)?)$/],
  ['tacos', /^tacos\b/],
  ['postres', /^(postres?|dulces?)$/],
  ['bebidas', /^(bebidas?|barra|cocteles|cervezas|vinos)\b/],
]

export function seccionesDe(suyas: readonly { id: string; nombre: string }[]): readonly Categoria[] {
  const libres = new Map(CONOCIDAS)
  const porNombre = suyas.map(({ nombre }) => {
    const una = [...libres].find(([, suena]) => suena.test(parecido(nombre)))?.[0]
    if (una) libres.delete(una)
    return una
  })
  // Las demás toman un color que nadie esté usando (el de las bebidas no: es la que va en vaso) y, si se acaban, ninguno.
  libres.delete('bebidas')
  const sobran = [...libres.keys()]
  return porNombre.map((una, i) => una ?? sobran.shift() ?? (suyas[i].id as Categoria))
}

const seLeeDe = (nombre: string): Grupo['seLee'] => {
  const n = parecido(nombre)
  if (/^(sin|quitar)\b/.test(n)) return 'sin'
  if (/^(extras?|agrega|adicional)/.test(n)) return 'extras'
  return /^(nivel de )?(picante|picor)/.test(n) ? 'picante' : undefined
}

export function grupoDe(g: Pick<GrupoEnPantalla, 'nombre' | 'tipo' | 'obligatorio' | 'minimo' | 'maximo'> & { opciones: readonly { id: string; nombre: string; precioCentavos: number }[] }): Grupo {
  const seLee = seLeeDe(g.nombre)
  const opciones = g.opciones.map((o) => ({ id: o.id, nombre: o.nombre, ...(o.precioCentavos !== 0 && { precio: enPesos(o.precioCentavos) }) }))
  const comun = { nombre: g.nombre, opciones, ...(seLee && { seLee }) }
  const pide = Math.max(g.minimo ?? 0, g.obligatorio ? 1 : 0)
  const maximo = g.tipo === 'unica' ? 1 : (g.maximo ?? undefined)
  if (g.tipo === 'unica' && pide) return { ...comun, modo: 'una' }
  const minimo = Math.min(pide, maximo ?? Infinity)
  return { ...comun, modo: 'varias', ...(minimo > 0 && { minimo }), ...(maximo !== undefined && { maximo }), ...(maximo === 1 && !minimo && { opcional: true as const }) }
}

const platilloDe = (p: PlatilloEnPantalla, categoria: Categoria): Platillo => ({
  id: p.id,
  nombre: p.nombre,
  categoria,
  precio: enPesos(p.medidas[0]?.precioCentavos ?? p.precioCentavos),
  nota: p.descripcion ?? '',
  ...(p.grupos.length && { grupos: p.grupos.map((g) => g.id as GrupoId) }),
  // La primera vale lo que vale el platillo: no lleva precio aparte (data/menu.ts).
  ...(p.medidas.length && { medidas: p.medidas.map((m, i) => ({ id: m.id, nombre: m.nombre, ...(i > 0 && { precio: enPesos(m.precioCentavos) }) })) }),
  ...(p.vende.tipo === 'peso' && { peso: { unidad: p.vende.unidad, minimo: Number(p.vende.minimo), sugeridas: p.vende.sugeridas.map(Number) } }),
  ...(p.agotado && { agotado: true }),
})

export type CartaTraducida = Readonly<{ categorias: typeof CATEGORIAS; grupos: Readonly<Record<string, Grupo>>; platillos: readonly Platillo[] }>
export function traducirCarta({ categorias }: CartaEnPantalla): CartaTraducida {
  const ids = seccionesDe(categorias)
  return {
    categorias: categorias.map((c, i) => ({ id: ids[i], nombre: c.nombre })),
    grupos: Object.fromEntries(categorias.flatMap((c) => c.platillos.flatMap((p) => p.grupos.map((g) => [g.id, grupoDe(g)])))),
    platillos: categorias.flatMap((c, i) => c.platillos.map((p) => platilloDe(p, ids[i]))),
  }
}

// ─── Una cuenta ─────────────────────────────────────────────────────────────

/** Con qué platillo de la carta se dice. El que ya no existe se conoce por su renglón. */
export const suPlatillo = (r: RenglonEnPantalla) => r.productoId ?? `ya-no-${r.id}`
/** Uno que ya no está en la carta y sigue en una cuenta: se nombra y se cobra, y ya no se ofrece. */
export const fueraDeCarta = (r: RenglonEnPantalla, antes?: Platillo): Platillo => ({
  ...(antes ?? { id: suPlatillo(r), nombre: r.nombre, categoria: CATEGORIAS[0]?.id ?? 'entradas', precio: enPesos(r.precioCentavos), nota: '', ...(r.peso && { peso: { unidad: r.peso.unidad, minimo: 1, sugeridas: [] } }) }),
  baja: true,
})

export const sigueEnLaCuenta = (r: RenglonEnPantalla) => !r.cancelado && r.estado !== 'cancelado'

/** Lo que lee cocina, con las palabras con que se pidió: no cambia aunque luego cambie la carta. */
function comoSeLee(r: RenglonEnPantalla, laDeSiempre: string | undefined, enBolsa: boolean) {
  const partes = [
    ...(r.paraLlevar && !enBolsa ? ['para llevar'] : []),
    ...(r.medida && r.medida.id !== laDeSiempre ? [r.medida.nombre.toLowerCase()] : []),
    ...(r.peso ? [pesoEnTexto(r.peso.cuanto, r.peso.unidad)] : []),
    ...r.opciones.flatMap(({ grupo, opciones }) => {
      const como = seLeeDe(grupo)
      const antes = como ? { sin: 'sin ', extras: 'con ', picante: 'picante ' }[como] : ''
      return opciones.map((o) => `${antes}${o.nombre.toLowerCase()}`)
    }),
    ...(r.nota ? [`«${r.nota}»`] : []),
  ].join(' · ')
  return partes && partes[0].toUpperCase() + partes.slice(1)
}

/** Las que todavía se pueden elegir: una que se quitó de la carta ya no se ofrece ni se vuelve a mandar. */
const susOpciones = (r: RenglonEnPantalla): Opciones =>
  Object.fromEntries(
    r.opciones.flatMap(({ grupoId, opciones }) => {
      const g = grupoId as GrupoId
      const hay = GRUPOS[g] ? opciones.filter((o) => opcionesConRetiradas(g).some((x) => x.id === o.id)).map((o) => o.id) : []
      return hay.length ? [[g, hay]] : []
    }),
  )

export function lineaDe(r: RenglonEnPantalla, { id = r.id, ronda, enBolsa = false }: { id?: string; ronda?: string; enBolsa?: boolean } = {}): Linea {
  const platillo = suPlatillo(r)
  const laDeSiempre = cartaViva().find((p) => p.id === platillo)?.medidas?.[0]?.id
  const medida = r.medida?.id && r.medida.id !== laDeSiempre ? r.medida.id : undefined
  return {
    id,
    platillo,
    cantidad: r.cantidad,
    opciones: susOpciones(r),
    ...(r.nota && { nota: r.nota }),
    ...(medida && { medida }),
    ...(r.peso && { peso: r.peso.cuanto }),
    ...(r.paraLlevar && !enBolsa && { llevar: true as const }),
    enviada: r.enviado,
    ...(ronda && { ronda }),
    ...(r.vaDespues && !r.enviado && { despues: true }),
    ...(r.portal && { aparte: true as const }),
    ...(r.cortesia && { cortesia: { motivo: r.cortesia.motivo, autorizo: r.cortesia.autorizo } }),
    unitario: r.precioCentavos,
    dice: comoSeLee(r, laDeSiempre, enBolsa),
  }
}

/** El descuento de la cuenta. Si el servidor lo dejó en menos de lo que pedía, vale lo que él dice. */
export function descuentoDe({ descuento: d, subtotalCentavos, cortesiasCentavos }: CuentaEnPantalla): Descuento | undefined {
  if (!d) return undefined
  const comun = { motivo: d.motivo, ...(d.autorizo && { autorizo: d.autorizo }) }
  const pedido: Descuento = d.tipo === 'porcentaje' ? { tipo: 'pct', valor: d.valor / 100, ...comun } : { tipo: 'monto', valor: enPesos(d.valor), ...comun }
  const bruto = enPesos(subtotalCentavos - cortesiasCentavos)
  return enCentavos(montoDescuento(pedido, bruto)) === d.montoCentavos ? pedido : { tipo: 'monto', valor: enPesos(d.montoCentavos), ...comun }
}

export const ivaDeLaCuenta = ({ iva }: CuentaEnPantalla) => ({ puntosBase: iva.puntosBase ?? 0, incluido: iva.incluido })

// ─── Los pedidos para llevar ────────────────────────────────────────────────

const minutosDe = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))
const MINUTO = 60_000
const DIA = 24 * 60
/** Lo que se promete si nadie dijo hora: lo mismo que propone la pantalla al armar una bolsa. */
const SIN_HORA = 25

/** Qué minuto del día es para el negocio, según el servidor. Un pedido con hora prometida dice las dos: la del negocio y el instante. */
export function minutoDelNegocio({ ahora, pedidos }: ParaLlevarEnPantalla): number {
  const en = new Date(ahora)
  const una = pedidos.find((p) => p.prometida)?.prometida
  if (!una) return en.getHours() * 60 + en.getMinutes()
  const faltan = Math.floor(Date.parse(una.en) / MINUTO) - Math.floor(en.getTime() / MINUTO)
  return (((minutosDe(una.hora) - faltan) % DIA) + DIA) % DIA
}

const CON_QUE = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as const
function conQuePago(cuenta: CuentaEnPantalla): Pedido['pagado'] {
  const formas = new Set(cuenta.pagos.filter((p) => !p.devuelto).map((p) => p.metodo))
  const [una] = formas
  return formas.size === 1 && una in CON_QUE ? CON_QUE[una as keyof typeof CON_QUE] : 'Varias formas'
}

/** Lo suyo, sin sus platillos: ésos son los de su cuenta. `minuto`: qué hora es en el negocio. */
export function traducirPedido(p: PedidoParaLlevar, cuenta: CuentaEnPantalla, { ahora, minuto, vuelta }: { ahora: string; minuto: number; vuelta: number }): Omit<Pedido, 'lineas'> {
  const enMinuto = (iso: string) => minuto + Math.floor(Date.parse(iso) / MINUTO) - Math.floor(Date.parse(ahora) / MINUTO)
  const pagado = p.pago === 'falta' ? undefined : conQuePago(cuenta)
  return {
    id: p.cuentaId,
    numero: p.numero,
    ...(vuelta > 0 && { vuelta }),
    nombre: p.nombre ?? '',
    ...(p.telefono && { telefono: p.telefono }),
    para: p.prometida ? (p.deOtroDia ? minutosDe(p.prometida.hora) : enMinuto(p.prometida.en)) : enMinuto(p.abiertoEn) + SIN_HORA,
    ...(p.listoEn && { desde: enMinuto(p.listoEn) }),
    ...(pagado && { pagado, propina: enPesos(cuenta.pagos.reduce((t, x) => t + x.propinaCentavos, 0)) }),
    total: enPesos(pagado ? cuenta.totalCentavos : cuenta.faltaCentavos),
    ...(!pagado && cuenta.faltaCentavos < cuenta.totalCentavos && { parte: true }),
    ...(p.pago === 'devuelto' && { devuelto: true }),
    ...(p.deOtroDia && { deAyer: true }),
  }
}

import type { CartaEnPantalla, CuentaEnPantalla, ParaLlevarEnPantalla, PedidoParaLlevar, PlatilloEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'

import type { Pedido } from '~/data/llevar'
import { cartaViva, CATEGORIAS, extraDe, GRUPOS, opcionesConRetiradas, pesoEnTexto, type Categoria, type Extra, type Grupo, type GrupoId, type Linea, type Opciones, type Platillo } from '~/data/menu'
import { conSuPalabra, grupoDe as grupoConDinero, seccionesDe, seLeeDe, type GrupoDelMotor } from '~/data/secciones'

import { montoDescuento, type Descuento } from './estado'
import { enCentavos, enPesos } from './traducir'

// LA CARTA, LAS CUENTAS Y LOS PEDIDOS PARA LLEVAR DEL MOTOR, COMO LOS CONOCE LA PANTALLA. Lo que cuesta cada cosa lo dice siempre el
// servidor: aquí sólo pasa de centavos a pesos. Nada de esto pide ni guarda nada (eso es carta-viva.ts y ordenes-vivas.ts).

// ─── La carta ───────────────────────────────────────────────────────────────

export { seccionesDe }
export const grupoDe = (g: GrupoDelMotor): Grupo => grupoConDinero(g, enPesos)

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
  ...(p.foto && { foto: p.foto }),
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

const enUnRenglon = (partes: readonly string[]) => {
  const t = partes.join(' · ')
  return t && t[0].toUpperCase() + t.slice(1)
}
/** Cada opción con su palabra («sin cebolla», «con aguacate») y la nota. Lo dicen igual la comanda del mesero y la pantalla de Cocina. */
export const opcionesYNota = (opciones: RenglonEnPantalla['opciones'], nota: string | null) => [
  ...opciones.flatMap(({ grupo, opciones: suyas }) => suyas.map((o) => conSuPalabra(seLeeDe(grupo), o.nombre))),
  ...(nota ? [`«${nota}»`] : []),
]
/** «Término medio · sin cebolla · «bien caliente»». */
export const opcionesEnPalabras = (opciones: RenglonEnPantalla['opciones'], nota: string | null) => enUnRenglon(opcionesYNota(opciones, nota))

/** Las que le cambiaron el precio al platillo, con lo que costaban al pedirlas. */
export const extrasCobrados = (opciones: RenglonEnPantalla['opciones']): Extra[] =>
  opciones.flatMap(({ grupo, opciones: suyas }) => suyas.filter((o) => o.precioCentavos).map((o) => extraDe(seLeeDe(grupo), o.nombre, enPesos(o.precioCentavos))))
/** Lo demás que leyó cocina: lo que no cuesta y la nota. El papel del cliente no lo dice. */
export const soloDeCocina = (opciones: RenglonEnPantalla['opciones'], nota: string | null) =>
  opcionesYNota(opciones.map((g) => ({ ...g, opciones: g.opciones.filter((o) => !o.precioCentavos) })), nota).join(' · ')

/** Lo que lee cocina, con las palabras con que se pidió: no cambia aunque luego cambie la carta. */
function comoSeLee(r: RenglonEnPantalla, laDeSiempre: string | undefined, enBolsa: boolean) {
  const partes = [
    ...(r.paraLlevar && !enBolsa ? ['para llevar'] : []),
    ...(r.medida && r.medida.id !== laDeSiempre ? [r.medida.nombre.toLowerCase()] : []),
    ...(r.peso ? [pesoEnTexto(r.peso.cuanto, r.peso.unidad)] : []),
    ...opcionesYNota(r.opciones, r.nota),
  ]
  return enUnRenglon(partes)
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

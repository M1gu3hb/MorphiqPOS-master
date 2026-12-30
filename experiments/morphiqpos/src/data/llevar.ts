import { GRUPOS, opcionesDe, platillo, resumenDe, unitarioDe, valorDe, type Dibujo, type Linea, type Opciones } from './menu'
import { deMuestra, dibujoDe, opcionesDeMuestra } from './menus'
import { AHORA } from './restaurante'

// PARA LLEVAR. Un pedido es una bolsa con su etiqueta: a nombre de quién, para qué hora, qué lleva y si ya se pagó.
// Lo que está listo lo dice cocina (la misma comanda de siempre): aquí sólo se lee.

export type LineaLlevar = { /** Su línea en la cuenta, si ya se abrió. */ id?: string; platillo: string; cantidad: number; /** Lo que lee cocina: término, sin qué, y la nota. */ detalle?: string; nota?: string; /** Cocina la terminó: ya está en la bolsa. */ lista: boolean; /** Se eligió y nadie la ha mandado a cocina. */ sinMandar?: boolean; opciones?: Opciones; /** Lo que costaba una pieza al mandarse a cocina, en centavos. */ unitario?: number }
export type Pedido = {
  id: string
  /** El número del día: 1, 2, 3… Es lo que se grita si no hay nombre. */
  numero: number
  /** Hay otra con su número, de otro día: cuántas van antes. */
  vuelta?: number
  nombre: string
  telefono?: string
  /** La hora prometida, en minutos del día. */
  para: number
  lineas: readonly LineaLlevar[]
  /** Desde qué minuto espera cerrada. */
  desde?: number
  /** Se cobra al tomar el pedido, no al recoger. */
  pagaAhora?: boolean
  /** Con qué se pagó; sin esto, paga al recoger. */
  pagado?: 'Efectivo' | 'Tarjeta' | 'Transferencia' | 'Varias formas'
  /** Lo que dice su cuenta, con descuento e IVA si los hay. Sin esto, la suma de la carta. */
  total?: number
  /** La que dejó al pagar: si se cancela, también se devuelve. */
  propina?: number
  /** Ya pagó una parte de su cuenta: `total` es lo que le falta. */
  parte?: boolean
  /** Le están cobrando con tarjeta: va en camino, o la terminal no contestó y no se sabe si pasó. */
  tarjeta?: 'enCamino' | 'sinSaberse'
  /** El ticket con que se cobró aquí. */
  folio?: string
  /** Se canceló su cobro: la comida sigue aquí hasta que alguien la quite. */
  devuelto?: boolean
  /** Se cobró en dos cajas y se canceló sólo en una: lo que falta por devolver, y en cuál (`null`: ya entró en un corte). */
  porDevolver?: readonly { caja: string | null; monto: number }[]
  /** Se tomó otro día y nadie vino por él. Su hora es de ayer: va antes que las de hoy. */
  deAyer?: boolean
}

export let MINUTO_AHORA = AHORA.hora * 60 + AHORA.minuto
/** Sólo con el motor: la hora del negocio, que la dice el servidor. En la demostración no se mueve. */
export const ponerMinuto = (m: number) => {
  MINUTO_AHORA = m
}
const DIA = 24 * 60
export const horaDe = (m: number) => {
  const d = ((m % DIA) + DIA) % DIA
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`
}

/** Con lo que trae de siempre el platillo, más lo que se eligió. */
const completas = (l: Pick<LineaLlevar, 'platillo' | 'opciones'>): Opciones => ({ ...opcionesDe(platillo(l.platillo)), ...l.opciones })
const L = (deFabrica: string, cantidad: number, lista = false, nota?: string, elegidas?: Opciones): LineaLlevar => {
  const id = deMuestra(deFabrica)
  const suyas = opcionesDeMuestra(platillo(id), elegidas, GRUPOS)
  const opciones = completas({ platillo: id, opciones: suyas })
  return { platillo: id, cantidad, lista, opciones: suyas, nota, detalle: resumenDe({ platillo: id, opciones, nota }) || undefined, unitario: unitarioDe({ platillo: id, opciones }) }
}
const A = MINUTO_AHORA

const PEDIDOS_EJEMPLO: readonly Pedido[] = [
  { id: 'p9', numero: 9, nombre: 'Rodrigo', telefono: '5550100127', para: A - 5, desde: A - 7, pagado: 'Tarjeta', lineas: [L('taco-ribeye', 2, true), L('guacamole', 1, true)] },
  { id: 'p10', numero: 10, nombre: 'Óscar Peña', telefono: '5550100163', para: A - 3, lineas: [L('pollo', 1, true), L('sopa', 2, false)] },
  { id: 'p11', numero: 11, nombre: 'Doña Elvia', para: A + 6, pagado: 'Efectivo', lineas: [L('taco-lechon', 3, true), L('jamaica', 1, true), L('flan', 1, false)] },
  { id: 'p12', numero: 12, nombre: 'Renata Camarena', telefono: '5550100148', para: A + 15, lineas: [L('taco-camaron', 2, true, 'Sin cebolla'), L('sopa', 1, true), L('jamaica', 2, true), L('arrachera', 1)] },
  { id: 'p13', numero: 13, nombre: 'Familia Montes de Oca', telefono: '5550100191', para: A + 35, pagado: 'Transferencia', lineas: [L('arrachera', 2), L('pollo', 1), L('guacamole', 1), L('taco-hongos', 2), L('jamaica', 4)] },
  { id: 'p14', numero: 14, nombre: 'Nayeli', telefono: '5550100175', para: A + 50, lineas: [L('esquites', 2), L('taco-camaron', 1)] },
]

/** Una bolsa es una cuenta sin mesa. En la muestra usa un número que ninguna mesa puede tener. */
const CUENTA = 1000
/** Sólo con el motor: la 3 de hoy y la 3 que nadie recogió ayer son dos cuentas. */
const OTRA_VUELTA = 100_000
export const cuentaDe = (p: Pick<Pedido, 'numero' | 'vuelta'>) => CUENTA + p.numero + (p.vuelta ?? 0) * OTRA_VUELTA
export const esDeLlevar = (mesa: number) => mesa > CUENTA
/** El número de la bolsa de esa cuenta. */
export const bolsaDe = (mesa: number) => (mesa - CUENTA) % OTRA_VUELTA

export const idDeLinea = (p: Pick<Pedido, 'id'>, i: number) => `${p.id}-${i}`
/** Las líneas de su cuenta, ya mandadas a cocina: las mismas que se leen en Orden y en Cobrar. */
export const lineasDeCuenta = (p: Pedido): Linea[] =>
  p.lineas.map((l, i) => ({ id: idDeLinea(p, i), platillo: l.platillo, cantidad: l.cantidad, opciones: completas(l), nota: l.nota, enviada: true, unitario: l.unitario, ronda: `r${cuentaDe(p)}.1` }))

const sumaDe = (lineas: readonly LineaLlevar[]) => lineas.reduce((t, l) => t + valorDe({ ...l, opciones: completas(l) }), 0)
export const totalPedido = (p: Pedido) => p.total ?? sumaDe(p.lineas)
/** Lo que se le regresa si se cancela ya pagada. */
export const seDevuelve = (p: Pedido) => totalPedido(p) + (p.propina ?? 0)
export const faltanDe = (p: Pedido) => p.lineas.filter((l) => !l.lista).reduce((n, l) => n + l.cantidad, 0)
export const piezasDe = (p: Pedido) => p.lineas.reduce((n, l) => n + l.cantidad, 0)
/** El nombre no es obligatorio: sin él, se le dice por su número. */
export const comoSeLlama = (p: Pick<Pedido, 'nombre' | 'numero'>) => p.nombre || `Bolsa ${p.numero}`

/** Todavía no se elige nada, o quedó algo sin mandar a cocina. */
export const sinMandar = (p: Pedido) => !p.pagado && (p.lineas.length === 0 || p.lineas.some((l) => l.sinMandar))
export const valorHecho = (p: Pedido) => sumaDe(p.lineas.filter((l) => l.lista))
export const estaLista = (p: Pedido) => p.lineas.length > 0 && faltanDe(p) === 0

/** Cómo va contra su hora. Lista ya no corre: la bolsa está cerrada y sólo espera. */
export type Prisa = 'bien' | 'alerta' | 'mal'
const APURA = 10
export const prisaDe = (p: Pedido, ahora = MINUTO_AHORA): Prisa => (estaLista(p) ? 'bien' : p.para < ahora ? 'mal' : p.para - ahora <= APURA ? 'alerta' : 'bien')

/** Lista y ya pasó media hora de lo prometido: a lo mejor no viene. */
const OLVIDO = 30
export const seOlvido = (p: Pedido, ahora = MINUTO_AHORA) => estaLista(p) && !p.devuelto && (!!p.deAyer || ahora - Math.max(p.para, p.desde ?? p.para) >= OLVIDO)

/**
 * La que pasa al frente al abrir: la que más urge. Ya va tarde o ya espera a su dueño, la de hora más temprana; si no hay,
 * la que sigue. La que a lo mejor ya nadie recoge no tapa a las de ahora.
 */
export const laQueUrge = (ps: readonly Pedido[]) => ps.find((p) => !seOlvido(p) && !p.devuelto && (estaLista(p) || prisaDe(p) === 'mal')) ?? ps.find((p) => !seOlvido(p) && !p.devuelto) ?? ps[0]

export const cuantoFalta = (para: number, ahora = MINUTO_AHORA) => {
  const m = Math.abs(para - ahora)
  return m < 60 ? `${m}\u00a0min` : `${Math.floor(m / 60)}\u00a0h${m % 60 ? ` ${m % 60}\u00a0min` : ''}`
}

/** En qué se empaca cada sección: lo que se ve asomar de la bolsa. */
export type Empaque = 'vaso' | 'caja' | 'tazon' | 'rollo'
const EMPAQUE: Record<Dibujo, Empaque> = { entradas: 'tazon', brasa: 'caja', mar: 'caja', tacos: 'rollo', postres: 'tazon', bebidas: 'vaso' }
export const empaqueDe = (id: string) => EMPAQUE[dibujoDe(platillo(id).categoria)] ?? 'caja'

export const PEDIDOS = PEDIDOS_EJEMPLO

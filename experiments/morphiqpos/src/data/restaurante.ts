import { MOTOR } from '~/site/datos/encendido'

import { CATEGORIAS, platillo } from './menu'
import { deMuestra, MENU } from './menus'
import { negocio, partesDeDomicilio } from './negocio'

// Datos de ejemplo, pero creíbles, para MorphiqPOS (punto de venta de un restaurante mexicano).
// Todo cuadra: la venta por hora suma la venta del día, las propinas por mesero suman el total,
// el ticket promedio es venta entre tickets. El «ahora» es fijo: las 19:40 del día en que se abre.

/**
 * De qué restaurante es todo esto. Lo que la dueña cambia en «El negocio» se lee aquí al momento; lo demás es de muestra.
 * `qr` es a dónde lleva el código del ticket: se cambia por cliente (su carta, su Instagram, su encuesta).
 */
export const NEGOCIO = {
  get nombre() {
    return negocio().nombre
  },
  /** La zona de la dirección; si no la trae, el nombre: algo que diga dónde se está. */
  get sucursal() {
    return negocio().sucursal || partesDeDomicilio(negocio().domicilio).zona || negocio().nombre
  },
  get direccion() {
    return partesDeDomicilio(negocio().domicilio).calle
  },
  get telefono() {
    return negocio().telefono
  },
  get rfc() {
    return negocio().rfc
  },
  mesas: 22,
  qr: 'https://morphiq.com.mx',
} as const

/** La hora del corte: lo de antes ya pasó, lo de después es pronóstico. */
export const AHORA: Readonly<{ hora: number; minuto: number; texto: string }> = MOTOR ? relojDePared() : { hora: 19, minuto: 40, texto: '19:40' }

/** Con el motor encendido, la hora es la de verdad: la de este aparato, cada vez que se lee. */
function relojDePared() {
  const dos = (n: number) => String(n).padStart(2, '0')
  return {
    get hora() {
      return new Date().getHours()
    },
    get minuto() {
      return new Date().getMinutes()
    },
    get texto() {
      return `${dos(this.hora)}:${dos(this.minuto)}`
    },
  }
}

const ARRANQUE = Date.now()
/** Los minutos que lleva abierta la página: lo que avanza la hora del ejemplo (la de verdad avanza sola). */
const minutosAbierta = () => (MOTOR ? 0 : Math.floor((Date.now() - ARRANQUE) / 60_000))
/** La hora del turno para lo que pasa mientras la página está abierta: las 19:40 del ejemplo más lo que lleve abierta. */
export function horaDelTurno() {
  const min = AHORA.hora * 60 + AHORA.minuto + minutosAbierta()
  return `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}
/** La fecha y la hora del turno como van en un papel impreso: «21/12/2026 14:08». */
export function fechaDePapel() {
  const d = new Date(MOTOR ? Date.now() : ARRANQUE)
  // Con los minutos de más, `setHours` pasa solo de día si el turno llega a medianoche.
  d.setHours(AHORA.hora, AHORA.minuto + minutosAbierta())
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}`
}

export type Hora = { hora: number; venta: number; pronostico?: boolean; parcial?: boolean }

export type Dia = {
  id: 'hoy' | 'ayer'
  nombre: string
  venta: number
  /** Contra qué se compara y cuánto fue. */
  referencia: { texto: string; venta: number }
  tickets: number
  comensales: number
  ticketPromedioAntes: number
  propinas: number
  horas: readonly Hora[]
  cierreEstimado?: number
}

const HORAS_HOY: readonly Hora[] = [
  { hora: 9, venta: 1284 },
  { hora: 10, venta: 1862.5 },
  { hora: 11, venta: 2415 },
  { hora: 12, venta: 3104 },
  { hora: 13, venta: 5936.5 },
  { hora: 14, venta: 7842 },
  { hora: 15, venta: 6318 },
  { hora: 16, venta: 3527.5 },
  { hora: 17, venta: 2896 },
  { hora: 18, venta: 4612 },
  { hora: 19, venta: 7589, parcial: true },
  { hora: 20, venta: 8450, pronostico: true },
  { hora: 21, venta: 6900, pronostico: true },
  { hora: 22, venta: 3300, pronostico: true },
]

const HORAS_AYER: readonly Hora[] = [
  { hora: 9, venta: 1150 },
  { hora: 10, venta: 1720 },
  { hora: 11, venta: 2280 },
  { hora: 12, venta: 2960 },
  { hora: 13, venta: 5410 },
  { hora: 14, venta: 7120 },
  { hora: 15, venta: 5630 },
  { hora: 16, venta: 3240 },
  { hora: 17, venta: 2610 },
  { hora: 18, venta: 4020 },
  { hora: 19, venta: 8440 },
  { hora: 20, venta: 7930 },
  { hora: 21, venta: 6480 },
  { hora: 22, venta: 3150 },
]

const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const LETRAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const
/** El día de la semana de hace `atras` días (0 = hoy). */
const diaDeHace = (atras: number) => (((new Date().getDay() - atras) % 7) + 7) % 7

export const DIAS: Record<'hoy' | 'ayer', Dia> = {
  hoy: {
    id: 'hoy',
    nombre: 'Hoy',
    venta: 47386.5,
    referencia: { texto: 'ayer a esta hora', venta: 42158 },
    tickets: 142,
    comensales: 318,
    ticketPromedioAntes: 318.4,
    propinas: 5212.5,
    horas: HORAS_HOY,
    cierreEstimado: 67180,
  },
  ayer: {
    id: 'ayer',
    nombre: 'Ayer',
    venta: 62140,
    referencia: { texto: `el ${NOMBRES[diaDeHace(1)]} pasado`, venta: 57905 },
    tickets: 187,
    comensales: 421,
    ticketPromedioAntes: 325.1,
    propinas: 6711.1,
    horas: HORAS_AYER,
  },
}

/** Los últimos siete días, de hace seis a hoy (hoy va parcial). */
export const SEMANA = [51240, 38915, 41307, 44862, 58430, 62140, 47386.5].map((venta, i) => {
  const d = diaDeHace(6 - i)
  return { dia: LETRAS[d], nombre: NOMBRES[d], venta }
})

/**
 * Los once estados de una mesa, en el orden del servicio:
 * libre · reservada · sentada (sin pedir) · esperando (la comida) · comiendo · cuenta (la pidieron) ·
 * cobrar (la cuenta ya está en la mesa) · limpiar (pagada) · llamando (al mesero o se pasó el tiempo) ·
 * unida (a otra mesa) · fuera (de servicio).
 */
export type EstadoMesa = 'libre' | 'reservada' | 'sentada' | 'esperando' | 'comiendo' | 'cuenta' | 'cobrar' | 'limpiar' | 'llamando' | 'unida' | 'fuera'

/** Con gente en la mesa (también la que llama al mesero o está unida a otra). */
export const enServicio = (e: EstadoMesa) => e === 'sentada' || e === 'esperando' || e === 'comiendo' || e === 'cuenta' || e === 'cobrar' || e === 'llamando' || e === 'unida'
/** Ya pidieron la cuenta: se la llevan o ya está en la mesa. */
export const esperaCobro = (e: EstadoMesa) => e === 'cuenta' || e === 'cobrar'
/** Se puede sentar gente: está libre o con reserva. */
export const sePuedeSentar = (e: EstadoMesa) => e === 'libre' || e === 'reservada'

/** Las 22 mesas en el orden del salón. 14 con gente (3 ya pidieron la cuenta), 4 libres, 2 reservadas, 1 por limpiar y 1 fuera de servicio. */
export const MESAS: readonly { n: number; estado: EstadoMesa }[] = (
  [
    'unida', 'unida', 'cobrar', 'libre', 'esperando', 'sentada', 'reservada', 'comiendo', 'libre', 'esperando', 'cuenta',
    'comiendo', 'libre', 'llamando', 'comiendo', 'limpiar', 'reservada', 'esperando', 'cobrar', 'fuera', 'sentada', 'libre',
  ] as const
).map((estado, i) => ({ n: i + 1, estado }))

export const SALON = {
  ocupadas: MESAS.filter((m) => enServicio(m.estado)).length,
  cuenta: MESAS.filter((m) => esperaCobro(m.estado)).length,
  libres: MESAS.filter((m) => m.estado === 'libre').length,
  reservadas: MESAS.filter((m) => m.estado === 'reservada').length,
  /** Minutos promedio que dura una mesa hoy. */
  estancia: 58,
} as const

type LoMasVendido = Readonly<{ nombre: string; categoria: string; precio: number; vendidos: number }>
const DE_FABRICA: readonly LoMasVendido[] = [
  { nombre: 'Tacos de rib eye a la brasa', categoria: 'Brasa', precio: 225, vendidos: 38 },
  { nombre: 'Esquites con mayonesa de chicatana', categoria: 'Entradas', precio: 118, vendidos: 31 },
  { nombre: 'Tuétano asado con salsa macha', categoria: 'Brasa', precio: 245, vendidos: 27 },
  { nombre: 'Aguachile negro de camarón', categoria: 'Del mar', precio: 268, vendidos: 24 },
  { nombre: 'Pulpo zarandeado', categoria: 'Del mar', precio: 395, vendidos: 17 },
]
/** Con otra carta de muestra, los que toman su lugar: cuestan lo mismo y se vendieron igual. */
const LOS_MAS_VENDIDOS = ['taco-ribeye', 'esquites', 'tuetano', 'aguachile', 'pulpo']
export const PLATILLOS: readonly LoMasVendido[] = MENU
  ? LOS_MAS_VENDIDOS.map((id, i) => {
      const { nombre, categoria, precio } = platillo(deMuestra(id))
      return { nombre, categoria: CATEGORIAS.find((c) => c.id === categoria)!.nombre, precio, vendidos: DE_FABRICA[i]!.vendidos }
    })
  : DE_FABRICA

/** Quien atiende mesas. `nadie`: la mesa que todavía no tomó nadie; no es una persona que se pueda elegir. */
export type Mesero = Readonly<{ nombre: string; corto: string; iniciales: string; propina: number; mesas: number; venta: number; nadie?: true }>

/** Propinas del día por mesero: suman DIAS.hoy.propinas. */
const MESEROS_EJEMPLO: readonly Mesero[] = [
  { nombre: 'Itzel Ramírez', corto: 'Itzel', iniciales: 'IR', propina: 1486, mesas: 9, venta: 12870 },
  { nombre: 'Ramiro Cárdenas', corto: 'Ramiro', iniciales: 'RC', propina: 1204.5, mesas: 8, venta: 10950 },
  { nombre: 'Miguel Solís', corto: 'Miguel', iniciales: 'MS', propina: 1038, mesas: 7, venta: 9436.5 },
  { nombre: 'Emiliano Ortega', corto: 'Emiliano', iniciales: 'EO', propina: 842, mesas: 6, venta: 7980 },
  { nombre: 'Paola Méndez', corto: 'Paola', iniciales: 'PM', propina: 642, mesas: 5, venta: 6150 },
]
/** Los de ahora. Con el motor los ponen las mesas que llegan (site/datos/mesas-vivas.ts). */
export let MESEROS: readonly Mesero[] = MOTOR ? [] : MESEROS_EJEMPLO
export const ponerMeseros = (lista: readonly Mesero[]) => {
  MESEROS = lista
}

export const PAGOS = [
  { metodo: 'Tarjeta', parte: 0.62 },
  { metodo: 'Efectivo', parte: 0.27 },
  { metodo: 'Transferencia', parte: 0.11 },
] as const

/** Minutos y segundos promedio de la comanda a la mesa. */
export const COCINA = { minutos: 11, segundos: 40, meta: 14 } as const

// ─── Formato ────────────────────────────────────────────────────────────────

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
const pesosCerrados = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
const entero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 })
const porciento = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 1, minimumFractionDigits: 1 })

/** «$47,386.50» */
export const mxn = (n: number) => pesos.format(n)
/** «$47,387» */
export const mxn0 = (n: number) => pesosCerrados.format(n)
/** «$300», y con centavos sólo si los hay: «$300.50» */
export const enDinero = (n: number) => (Number.isInteger(n) ? mxn0(n) : mxn(n))
/** «47,386» */
export const miles = (n: number) => entero.format(n)
/** «12.4 %» a partir de 0.124 */
export const pct = (n: number) => porciento.format(n).replace(/\s?%/, '\u00a0%')
/** «14 h» */
export const hora = (h: number) => `${h}\u00a0h`

/** La fecha de hoy como la diría el dueño: «sábado 13 de diciembre». */
export function fechaLarga(d = new Date()) {
  return new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(d).replace(',', '')
}

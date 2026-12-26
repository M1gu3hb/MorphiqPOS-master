import type { Fase } from '~/site/idavuelta'

import { COMANDA_EJEMPLO, MESA_EJEMPLO, totalDe } from './menu'
import { AHORA, COCINA, MESAS, MESEROS, type EstadoMesa } from './restaurante'

// El plano de ejemplo de MorphiqPOS: 22 mesas en tres zonas. Los estados salen de MESAS (los mismos que cuenta el
// dashboard); aquí se les da lugar, forma, sillas y lo que pasa en cada una. Todo es de mentira.

/** El id de una sección. Las tres de siempre son `salon`, `terraza` y `barra`; las que se agregan en el mapa traen el suyo. */
export type Zona = string
export type Forma = 'redonda' | 'cuadrada' | 'larga' | 'banco'

export type Zonas = Readonly<Record<Zona, { nombre: string; /** Con su barra dibujada bajo los bancos. */ mueble?: boolean }>>
/**
 * Las zonas del plano de siempre; con el motor llevan el nombre de las del negocio y sólo están las que tiene. Las que
 * hay ahora, con lo que se le cambió al mapa, las da `zonas()` (site/sesion.ts).
 */
export let ZONAS: Zonas = {
  salon: { nombre: 'Salón' },
  terraza: { nombre: 'Terraza' },
  barra: { nombre: 'Barra', mueble: true },
}
export const ponerZonas = (z: Zonas) => {
  ZONAS = z
}

/** El plano mide 100 × 62 unidades; cada mesa da su centro y su tamaño en esas unidades. */
export const PLANO = { ancho: 100, alto: 62 } as const

export type Mesa = {
  n: number
  /** Cómo la conoce el mapa guardado, aunque cambie de número. */
  id?: string
  /** Cómo le dicen, en vez del número. */
  nombre?: string
  /** Sólo con el motor: el id de su cuenta abierta. En un grupo, sólo la principal. */
  cuenta?: string
  zona: Zona
  forma: Forma
  sillas: number
  x: number
  y: number
  w: number
  h: number
  /** Cuántas sillas en cada lado (arriba, derecha, abajo, izquierda). Sin esto, van como siempre. */
  lados?: readonly [number, number, number, number]
  estado: EstadoMesa
  /** Quien la atiende (índice en MESEROS). */
  mesero: number
  comensales: number
  /** Minutos desde que se sentaron. */
  minutos: number
  /** Lo consumido hasta ahora. */
  consumo: number
  /** Minutos desde que pidieron la cuenta. */
  cuentaHace?: number
  /** Minutos que llevan esperando la comida desde que salió la comanda (esperando). */
  espera?: number
  /** Lo que la mesa era antes de «llamando» o «unida»: a eso vuelve al atender o al separar. */
  antes?: EstadoMesa
  /** Llamando: por qué y desde hace cuánto. */
  llamada?: { motivo: 'mesero' | 'tiempo'; hace: number; /** Con el motor: la seña de lo que pidieron desde sus teléfonos. Si cambia, cambió el pedido (site/datos/pedido-del-motor.ts). */ pide?: string }
  /** Unida: la mesa que lleva la cuenta (y la que la lleva, a la primera que se le sumó). */
  unidaCon?: number
  /** Unida: todas las del grupo, primero la que lleva la cuenta (data/grupos.ts). */
  grupo?: readonly number[]
  /** Fuera de servicio: por qué. */
  motivo?: string
  /** Por limpiar: cuánto se cobró y hace cuántos minutos. */
  cobrado?: number
  pagoHace?: number
  /** `enLinea`: la que entró por la página de reservaciones (su `id` en el libro). */
  reserva?: { hora: string; nombre: string; personas: number; enLinea?: string }
  /**
   * El motor la manda sin lo que todavía no sabe (cuánto se cobró, desde cuándo esperan, pidieron la cuenta o falta
   * limpiarla): eso no se enseña, en vez de enseñarse en cero.
   */
  parcial?: true
  /** Lo que la mesa tiene en cocina ahora mismo (lo pone la sesión): la ronda que más le importa al mesero. */
  cocina?: CocinaDeMesa
}

/** La ida y vuelta con cocina, resumida para la mesa: en qué va, cuántas piezas lleva hechas y desde cuándo. */
export type CocinaDeMesa = { ronda: string; fase: Fase; hechas: number; total: number; desde: number }

type Lugar = [zona: Zona, forma: Forma, sillas: number, x: number, y: number]

/** Quién atiende cada mesa en el ejemplo (índice en MESEROS). Itzel, la mesera de prueba, lleva la 5, la 10 y la 15. */
export const meseroDe = (n: number) => (n * 3) % MESEROS.length

export const TAMANO: Record<Forma, (sillas: number) => [number, number]> = {
  redonda: (s) => (s <= 2 ? [9, 9] : [11, 11]),
  cuadrada: () => [11, 11],
  larga: (s) => (s >= 8 ? [20, 10.5] : [16, 10.5]),
  banco: () => [7, 7],
}

const LUGARES: Lugar[] = [
  ['salon', 'redonda', 4, 10, 10],
  ['salon', 'redonda', 4, 24, 10],
  ['salon', 'cuadrada', 4, 38, 10],
  ['salon', 'redonda', 2, 51, 10],
  ['salon', 'larga', 6, 13, 29],
  ['salon', 'cuadrada', 4, 31, 29],
  ['salon', 'larga', 8, 47, 29],
  ['salon', 'redonda', 4, 10, 49],
  ['salon', 'redonda', 2, 23.5, 49],
  ['salon', 'cuadrada', 4, 37, 49],
  ['salon', 'redonda', 4, 51, 49],
  ['terraza', 'redonda', 4, 71, 10],
  ['terraza', 'redonda', 4, 84.5, 10],
  ['terraza', 'redonda', 2, 95, 10],
  ['terraza', 'larga', 6, 73.5, 27],
  ['terraza', 'cuadrada', 4, 91, 27],
  ['terraza', 'redonda', 2, 70, 42],
  ['terraza', 'redonda', 4, 84, 42],
  ['barra', 'banco', 1, 68.5, 55],
  ['barra', 'banco', 1, 77.5, 55],
  ['barra', 'banco', 1, 86.5, 55],
  ['barra', 'banco', 1, 95.5, 55],
]

// Lo que pasa en cada mesa con gente: [comensales, minutos, consumo]. La del ejemplo de «Tomar orden»
// consume justo lo que suma su comanda (ver menu.ts). Las «sentadas» todavía no piden nada.
const VIVAS: Record<number, [number, number, number]> = {
  1: [4, 52, 3480],
  2: [4, 52, 0],
  3: [4, 74, 3286.5],
  [MESA_EJEMPLO]: [6, 38, totalDe(COMANDA_EJEMPLO)],
  6: [2, 4, 0],
  8: [4, 63, 2475],
  10: [4, 27, 1342],
  11: [3, 81, 2068],
  12: [4, 44, 1986],
  14: [2, 31, 874],
  15: [5, 22, 1520],
  18: [4, 12, 590],
  19: [1, 67, 742],
  21: [1, 3, 0],
}
const RESERVAS: Record<number, { hora: string; nombre: string; personas: number }> = {
  7: { hora: '20:30', nombre: 'Familia Robles', personas: 8 },
  17: { hora: '20:00', nombre: 'Daniela Ortiz', personas: 2 },
}
const CUENTA_HACE: Record<number, number> = { 3: 6, 11: 2, 19: 9 }
const ESPERA: Record<number, number> = { [MESA_EJEMPLO]: 9, 10: 15, 18: 5 }
/** Las que no son lo que se ve: 14 llama al mesero (comía) y 1 y 2 son un solo grupo. */
const ANTES: Record<number, EstadoMesa> = { 14: 'comiendo', 1: 'comiendo', 2: 'libre' }
const UNIDA_CON: Record<number, number> = { 1: 2, 2: 1 }
const MOTIVO: Record<number, string> = { 20: 'Taburete flojo, se atornilla mañana' }

export const SALON_INICIAL: readonly Mesa[] = LUGARES.map(([zona, forma, sillas, x, y], i) => {
  const n = i + 1
  const estado = MESAS[i].estado
  const [w, h] = TAMANO[forma](sillas)
  const viva = VIVAS[n]
  return {
    n,
    zona,
    forma,
    sillas,
    x,
    y,
    w,
    h,
    estado,
    mesero: meseroDe(n),
    comensales: viva?.[0] ?? 0,
    minutos: viva?.[1] ?? 0,
    consumo: viva?.[2] ?? 0,
    cuentaHace: CUENTA_HACE[n],
    espera: ESPERA[n],
    antes: ANTES[n],
    llamada: n === 14 ? { motivo: 'mesero', hace: 3 } : undefined,
    unidaCon: UNIDA_CON[n],
    motivo: MOTIVO[n],
    cobrado: n === 16 ? 1260 : undefined,
    pagoHace: n === 16 ? 4 : undefined,
    reserva: RESERVAS[n],
  }
})

/** «Se sentaron a las 18:58»: la hora fija del ejemplo menos los minutos que llevan. */
export function horaDeLlegada(minutos: number) {
  const t = AHORA.hora * 60 + AHORA.minuto - minutos
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** Cuándo del servicio ocurre cada estado: la leyenda los agrupa así. */
export type Momento = 'antes' | 'servicio' | 'cierre' | 'atencion' | 'otras'

export const MOMENTOS: readonly { id: Momento; nombre: string }[] = [
  { id: 'antes', nombre: 'Antes' },
  { id: 'servicio', nombre: 'En servicio' },
  { id: 'cierre', nombre: 'Cierre' },
  { id: 'atencion', nombre: 'Atención' },
  { id: 'otras', nombre: 'Otras' },
]

export const ESTADOS: Record<EstadoMesa, { nombre: string; plural: string; momento: Momento; significa: string; siguiente?: string }> = {
  libre: { nombre: 'Libre', plural: 'libres', momento: 'antes', significa: 'Nadie la usa y está lista para sentar gente.', siguiente: 'Abrir mesa' },
  reservada: { nombre: 'Reservada', plural: 'reservadas', momento: 'antes', significa: 'Alguien reservó: se guarda hasta su hora.', siguiente: 'Sentar ahora' },
  sentada: { nombre: 'Sin pedir', plural: 'sin pedir', momento: 'servicio', significa: 'Ya se sentaron y todavía no piden nada.', siguiente: 'Tomar orden' },
  esperando: { nombre: 'Esperando comida', plural: 'esperando comida', momento: 'servicio', significa: 'La comanda salió a cocina y falta que llegue a la mesa.', siguiente: 'Servir' },
  comiendo: { nombre: 'Comiendo', plural: 'comiendo', momento: 'servicio', significa: 'Ya tienen su comida en la mesa.', siguiente: 'Pedir la cuenta' },
  cuenta: { nombre: 'Pidieron la cuenta', plural: 'pidieron la cuenta', momento: 'cierre', significa: 'Pidieron la cuenta y aún no se las llevan.', siguiente: 'Llevar la cuenta' },
  cobrar: { nombre: 'Por cobrar', plural: 'por cobrar', momento: 'cierre', significa: 'La cuenta ya está en la mesa: falta cobrar.', siguiente: 'Cobrar' },
  limpiar: { nombre: 'Por limpiar', plural: 'por limpiar', momento: 'cierre', significa: 'Ya pagaron y se fueron: falta limpiarla.', siguiente: 'Mesa limpia' },
  llamando: { nombre: 'Llaman', plural: 'llaman', momento: 'atencion', significa: 'Piden al mesero o se pasó el tiempo de espera.', siguiente: 'Atender' },
  unida: { nombre: 'Unida', plural: 'unidas', momento: 'otras', significa: 'Está unida a otra mesa: comparten grupo y cuenta.', siguiente: 'Separar mesas' },
  fuera: { nombre: 'Fuera de servicio', plural: 'fuera de servicio', momento: 'otras', significa: 'No se puede usar hasta que la vuelvan a abrir.', siguiente: 'Volver a servicio' },
}

/** Los estados en el orden del servicio (el de la leyenda). */
export const ORDEN_ESTADOS = Object.keys(ESTADOS) as EstadoMesa[]

/** Cómo se ve la mesa: una que llama al mesero se ve como estaba, con su anillo doble encima. */
export const estadoVisual = (m: Pick<Mesa, 'estado' | 'antes'>): EstadoMesa => (m.estado === 'llamando' ? (m.antes ?? 'comiendo') : m.estado)
/** Lo que la mesa es debajo de «llamando» o «unida». */
export const subyacente = (m: Pick<Mesa, 'estado' | 'antes'>): EstadoMesa => (m.estado === 'llamando' || m.estado === 'unida' ? (m.antes ?? 'comiendo') : m.estado)

/** Minutos de espera de la comida que se consideran normales: pasando de ahí, la barra se vuelve alerta. */
export const META_ESPERA = COCINA.meta

/** Una mesa de ejemplo en el estado dado (para la leyenda y la librería de componentes). */
export function mesaDeMuestra(estado: EstadoMesa, n = 1): Mesa {
  const sentados = estado === 'libre' || estado === 'reservada' || estado === 'limpiar' || estado === 'fuera' ? 0 : 3
  return {
    n,
    zona: 'salon',
    forma: 'redonda',
    sillas: 4,
    x: 0,
    y: 0,
    w: 11,
    h: 11,
    estado,
    mesero: 0,
    comensales: sentados,
    minutos: estado === 'sentada' ? 4 : estado === 'esperando' ? 22 : 48,
    consumo: sentados && estado !== 'sentada' ? 1180 : 0,
    cuentaHace: estado === 'cuenta' ? 2 : estado === 'cobrar' ? 6 : undefined,
    espera: estado === 'esperando' ? 8 : undefined,
    antes: estado === 'llamando' ? 'comiendo' : undefined,
    llamada: estado === 'llamando' ? { motivo: 'mesero', hace: 2 } : undefined,
    unidaCon: estado === 'unida' ? 2 : undefined,
    motivo: estado === 'fuera' ? 'Mesa coja' : undefined,
    cobrado: estado === 'limpiar' ? 980 : undefined,
    pagoHace: estado === 'limpiar' ? 3 : undefined,
    reserva: estado === 'reservada' ? { hora: '20:30', nombre: 'Familia Robles', personas: 4 } : undefined,
  }
}

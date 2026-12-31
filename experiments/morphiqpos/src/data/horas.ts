// Las horas que se pueden apartar hoy: ni lo que ya pasó ni lo que cae fuera del horario que la dueña escribió en «El
// negocio». Todo en minutos desde la medianoche; lo de la madrugada de un turno que cruza va después de las 24:00.

const DIA = 24 * 60
/** De cuánto en cuánto se aparta. */
export const PASO_MIN = 5
/** Lo menos que falta para la primera hora que se propone: nadie aparta para dentro de dos minutos. */
const AIRE = 15

export type Turno = Readonly<{ abre: number; cierra: number }>
/** Con el motor, el horario llega ya leído: a qué horas abre hoy. Vacío: hoy no abre. Nulo: no lo ha puesto. */
export type Tramos = readonly Readonly<{ desde: number; hasta: number }>[] | null | undefined

const dos = (n: number) => String(n).padStart(2, '0')
export const enHora = (min: number) => `${dos(Math.floor(min / 60) % 24)}:${dos(min % 60)}`
/** Al revés: «20:30» → 1230. */
export const deHora = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))
/** Lo de la madrugada es de la noche que va acabando: «00:30» → 1470. */
export function minutoDeLaNoche(hora: string | number) {
  const min = typeof hora === 'string' ? deHora(hora) : hora
  return min < 5 * 60 ? min + DIA : min
}
/** Con cuánto tiempo cae en el mapa una reserva en línea: antes, la mesa todavía alcanza para alguien más. */
export const CAE_MINUTOS = 90

const HORA = String.raw`(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?\s*(?:hrs?\.?|h\.?)?`
const TRAMO = new RegExp(String.raw`${HORA}\s*(?:-|–|—|\ba\b|hasta)\s*(?:las?\s+)?${HORA}`, 'gi')

function minutos(h: string, m: string | undefined, mitad: string | undefined) {
  let hora = Number(h)
  if (mitad && hora <= 12) hora = (hora % 12) + (mitad.toLowerCase().startsWith('p') ? 12 : 0)
  const min = hora * 60 + Number(m ?? 0)
  return min <= DIA && Number(m ?? 0) < 60 ? min : null
}

/** El horario como lo escribió la dueña («13:00 a 23:00», «1 pm a 11 pm»). Si no se entiende, el día entero. */
export function turnoDe(horario: string): Turno {
  const tramos = [...horario.matchAll(TRAMO)].flatMap(([, h1, m1, x1, h2, m2, x2]) => {
    const abre = minutos(h1, m1, x1)
    const cierra = minutos(h2, m2, x2)
    return abre === null || cierra === null || abre === cierra ? [] : [{ abre, cierra: cierra <= abre ? cierra + DIA : cierra }]
  })
  if (!tramos.length) return { abre: 0, cierra: DIA }
  // Con varios (entre semana y domingo, o comida y cena), desde el que abre primero hasta el que cierra al último.
  return { abre: Math.min(...tramos.map((t) => t.abre)), cierra: Math.max(...tramos.map((t) => t.cierra)) }
}

/** Lo que se puede apartar: desde `desde` y antes de `hasta`. Si ya cerró, queda vacío. */
export type Ventana = Readonly<{ desde: number; hasta: number }>
export function ventanaDe(horario: string, ahora: { hora: number; minuto: number }): Ventana {
  const { abre, cierra } = turnoDe(horario)
  const reloj = ahora.hora * 60 + ahora.minuto
  // En la madrugada de un turno que cruza, todavía es la noche de ayer.
  const ya = reloj < abre && reloj < cierra - DIA ? reloj + DIA : reloj
  return { desde: Math.max(abre, Math.ceil((ya + 1) / PASO_MIN) * PASO_MIN), hasta: cierra }
}

/** El minuto de hoy que es esa hora de reloj, en el turno que toca. */
const enVentana = (v: Ventana, min: number) => (min < v.desde && min + DIA < v.hasta ? min + DIA : min)
export const sePuede = (v: Ventana, min: number) => {
  const t = enVentana(v, min)
  return t >= v.desde && t < v.hasta
}
export const hayHora = (v: Ventana) => v.desde < v.hasta
/** ¿Queda algún minuto de esa hora? */
export const quedaEnHora = (v: Ventana, hora: number) => Array.from({ length: 60 / PASO_MIN }, (_, i) => hora * 60 + i * PASO_MIN).some((m) => sePuede(v, m))

/** La que se propone al abrir: la siguiente media hora que dé tiempo; si no la hay, la última que quede. */
export function horaSensata(v: Ventana): number | null {
  if (!hayHora(v)) return null
  const media = Math.ceil((v.desde + AIRE - 1) / 30) * 30
  // (Al abrir el turno no hay que dar aire: la primera es la de abrir.)
  const primera = v.desde % 30 === 0 ? v.desde : media
  return (primera < v.hasta ? primera : v.hasta - PASO_MIN) % DIA
}

/** El minuto que se puede más cercano dentro de su hora: al cambiar de hora, el minuto se queda si cabe. */
export function mismaHora(v: Ventana, hora: number, minuto: number): number {
  const caben = Array.from({ length: 60 / PASO_MIN }, (_, i) => i * PASO_MIN).filter((m) => sePuede(v, hora * 60 + m))
  return caben.reduce((a, m) => (Math.abs(m - minuto) < Math.abs(a - minuto) ? m : a), caben[0] ?? minuto)
}

/** ¿Está abierto a esa hora del reloj? La de la madrugada es la de esta noche. Sin horario, siempre. */
export const horaDentro = (abre: Tramos, min: number) => !abre || abre.some(({ desde, hasta }) => [min, min + DIA].some((m) => desde <= m && m < hasta))
/** «A las 23:30 el negocio está cerrado. Hoy abre de 13:00 a 22:00.», con las palabras del servidor. */
export function aDeshoras(abre: Tramos, min: number) {
  if (!abre?.length) return 'Hoy el negocio no abre.'
  const cuales = new Intl.ListFormat('es-MX').format(abre.map(({ desde, hasta }) => `de ${enHora(desde)} a ${enHora(hasta)}`))
  return `A las ${enHora(min)} el negocio está cerrado. Hoy abre ${cuales}.`
}
/** La hora propuesta o, si a ésa está cerrado, la siguiente en que abre. */
export const horaAbierta = (abre: Tramos, min: number) => (horaDentro(abre, min) ? min : (abre?.find((t) => t.desde > min && t.desde < DIA)?.desde ?? min))

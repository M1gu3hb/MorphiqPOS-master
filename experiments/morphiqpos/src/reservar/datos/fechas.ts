import type { Dia, Min } from './tipos'

// EL DÍA Y LA HORA DEL NEGOCIO. Un día no acaba a las doce de la noche: acaba a la hora en que el negocio lo cambia. Por eso la
// hora son minutos que siguen contando (1470: las 00:30 de esa noche). Todo sale de la zona del negocio, nunca de la del teléfono.

const MINUTO = 60_000
const UN_DIA = 1440
/** A qué hora empieza un día nuevo, si el negocio no dice otra. */
export const CAMBIO_DE_DIA: Min = 5 * 60

const relojes = new Map<string, Intl.DateTimeFormat>()
/** Lo que marca la pared en ese instante, como si fuera hora de Londres. */
function pared(ms: number, zona: string): number {
  let r = relojes.get(zona)
  if (!r) relojes.set(zona, (r = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })))
  const p = Object.fromEntries(r.formatToParts(ms).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
}

const deTexto = (dia: Dia) => {
  const [a, m, d] = dia.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}
const aTexto = (ms: number): Dia => new Date(ms).toISOString().slice(0, 10)

/** ¿Es un día de verdad? «2026-02-30» no. */
export const esDia = (x: unknown): x is Dia => typeof x === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(deTexto(x)) && aTexto(deTexto(x)) === x
export const sumaDias = (dia: Dia, n: number): Dia => aTexto(deTexto(dia) + n * UN_DIA * MINUTO)
export const entreDias = (de: Dia, a: Dia) => Math.round((deTexto(a) - deTexto(de)) / (UN_DIA * MINUTO))
/** 0 es domingo. */
export const diaDeSemana = (dia: Dia) => new Date(deTexto(dia)).getUTCDay()

export type Pared = Readonly<{ dia: Dia; min: Min }>
/** El día de trabajo y la hora de un instante. */
export function paredDe(ms: number, zona: string, cambio: Min = CAMBIO_DE_DIA): Pared {
  const w = pared(ms, zona)
  const dia = aTexto(w)
  const min = Math.floor((w - deTexto(dia)) / MINUTO)
  return min < cambio ? { dia: sumaDias(dia, -1), min: min + UN_DIA } : { dia, min }
}
/** El instante en que la pared marca eso. La hora que se salta el horario de verano cae en la que sigue. */
export function instanteDe(dia: Dia, min: Min, zona: string): number {
  const quiere = deTexto(dia) + min * MINUTO
  const uno = quiere - (pared(quiere, zona) - quiere)
  const dos = quiere - (pared(uno, zona) - uno)
  return pared(dos, zona) === quiere ? dos : Math.max(uno, dos)
}

const dos = (n: number) => String(n).padStart(2, '0')
export const enHora = (min: Min) => `${dos(Math.floor(min / 60) % 24)}:${dos(min % 60)}`

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const
export const nombreDelDia = (dia: Dia) => DIAS[diaDeSemana(dia)]
export const nombreDelMes = (dia: Dia) => MESES[Number(dia.slice(5, 7)) - 1]
export const numeroDelDia = (dia: Dia) => Number(dia.slice(8))
/** «hoy», «mañana», «sábado 26»; con el mes, si ya es otro. */
export function diceDia(dia: Dia, hoy: Dia): string {
  const faltan = entreDias(hoy, dia)
  if (faltan === 0) return 'hoy'
  if (faltan === 1) return 'mañana'
  const corto = `${nombreDelDia(dia)} ${numeroDelDia(dia)}`
  return dia.slice(0, 7) === hoy.slice(0, 7) ? corto : `${corto} de ${nombreDelMes(dia)}`
}
/** «sábado 26 de diciembre». */
export const diaCompleto = (dia: Dia) => `${nombreDelDia(dia)} ${numeroDelDia(dia)} de ${nombreDelMes(dia)}`

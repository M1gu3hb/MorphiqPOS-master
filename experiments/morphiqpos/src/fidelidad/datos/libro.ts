import type { Centavos, Cuenta, Estado, Junta, Movimiento, Premio, Programa, Regla } from './tipos'

// EL LIBRO: de los movimientos sale todo. Nadie escribe un saldo; corregir es otro movimiento.

const DIA = 86_400_000
/** Lo menos que se avisa antes de que algo venza por un cambio de reglas. */
export const AVISA = 30 * DIA

export type Ganado = Readonly<{ id: string; premio: Premio; cuando: number }>
export type Foto = Readonly<{
  /** Puede quedar debiendo: canjeó y luego se canceló la cuenta. */
  saldo: number
  /** Premios ya ganados y sin canjear. */
  ganados: readonly Ganado[]
  /** Los de esta vuelta, canjeados o no: el mismo no se gana dos veces en una tarjeta. */
  deEstaVuelta: readonly string[]
  /** Cuántas veces ha venido. */
  visitas: number
  ultima: number | null
  vence: number | null
}>

export function masMeses(ms: number, meses: number) {
  const d = new Date(ms)
  const dia = d.getDate()
  d.setMonth(d.getMonth() + meses)
  // 31 de agosto y seis meses: el último de febrero, no el 3 de marzo.
  if (d.getDate() !== dia) d.setDate(0)
  return d.getTime()
}
export const anulados = (ms: readonly Movimiento[]) => new Set(ms.flatMap((m) => ((m.que === 'deshace' || m.que === 'regresa') && m.sobre && !m.consumo ? [m.sobre] : [])))
/** Lo que va después del último que cumple. Sin `findLastIndex`: hay tabletas que no lo traen. */
const despuesDe = (ms: readonly Movimiento[], que: Movimiento['que']) => ms.slice(ms.map((m) => m.que).lastIndexOf(que) + 1)
const VINO = ['visita', 'puntos', 'mano', 'canje']

export function foto({ programa, movimientos }: Pick<Estado, 'programa' | 'movimientos'>, tarjeta: string, ahora: number): Foto {
  const suyos = movimientos.filter((m) => m.tarjeta === tarjeta)
  const no = anulados(suyos)
  const vivos = despuesDe(suyos, 'caduca').filter((m) => !no.has(m.id))
  const canjeados = new Set(vivos.flatMap((m) => (m.que === 'canje' && m.sobre ? [m.sobre] : [])))
  const ultima = vivos.filter((m) => VINO.includes(m.que)).at(-1)?.cuando ?? null
  const vence = programa.caduca && ultima !== null ? Math.max(masMeses(ultima, programa.caduca), programa.caducaDesde ? programa.caducaDesde + AVISA : 0) : null
  const ya = vence !== null && ahora >= vence
  const visitas = suyos.filter((m) => (m.que === 'visita' || m.que === 'puntos') && !no.has(m.id)).length
  if (ya) return { saldo: 0, ganados: [], deEstaVuelta: [], visitas, ultima, vence }
  return {
    saldo: suma(suyos, programa.como),
    ganados: vivos.flatMap((m) => (m.que === 'gana' && !canjeados.has(m.id) ? [{ id: m.id, premio: m.premio!, cuando: m.cuando }] : [])),
    deEstaVuelta: despuesDe(vivos, 'llena').flatMap((m) => (m.que === 'gana' ? [m.premio!.id] : [])),
    visitas,
    ultima,
    vence,
  }
}
export const suma = (suyos: readonly Movimiento[], de: Junta) => suyos.reduce((s, m) => s + (m.de === de ? m.cuanto : 0), 0)

/** De una cuenta, los centavos que cuentan para la tarjeta. */
export function loQueCuenta(p: Pick<Programa, 'fuera' | 'conDescuento' | 'paraLlevar'>, c: Pick<Cuenta, 'consumo' | 'rebaja' | 'llevar' | 'por' | 'devuelto'>): Centavos {
  if ((c.llevar && !p.paraLlevar) || (c.rebaja > 0 && !p.conDescuento)) return 0
  const partes = Object.entries(c.por) as [Programa['fuera'][number], Centavos][]
  const todo = partes.reduce((s, [, v]) => s + v, 0)
  const entra = partes.reduce((s, [k, v]) => s + (p.fuera.includes(k) ? 0 : v), 0)
  const queda = Math.max(0, c.consumo - (c.devuelto ?? 0))
  // La rebaja y lo devuelto se reparten parejo entre lo que cuenta y lo que no.
  return todo ? Math.floor((queda * entra) / todo) : queda
}
export const porRegla = (r: Regla, centavos: Centavos) => ('porCada' in r ? Math.floor(centavos / r.porCada) * r.da : centavos > 0 && centavos >= r.minimo ? 1 : 0)
export function loQueSuma(p: Programa, c: Parameters<typeof loQueCuenta>[1]) {
  const consumo = loQueCuenta(p, c)
  const regla: Regla = p.como === 'puntos' ? { porCada: p.puntos.porCada, da: p.puntos.da } : { minimo: p.visitas.minimo }
  return { consumo, regla, cuanto: porRegla(regla, consumo) }
}
/** Cuánto falta para que esa cuenta sume algo. */
export const loQueFalta = (p: Programa, consumo: Centavos) => (p.como === 'puntos' ? p.puntos.porCada : Math.max(1, p.visitas.minimo)) - consumo

/** ¿En esta vuelta se canceló una visita que había llenado una tarjeta? Entonces lo que sobra se juntó de verdad. */
export const seCanceloUnaLlena = (suyos: readonly Movimiento[], de: Junta) =>
  suyos.slice(suyos.map((m) => m.que === 'caduca' || m.que === 'llena').lastIndexOf(true) + 1).some((m) => m.de === de && !!m.sobre && m.cuanto > 0)
/**
 * Lo que pasa al subir de `antes` a `antes + mas`: qué se gana y si se llena la tarjeta. A la siguiente pasa sólo lo de hoy que sobró,
 * como en el servidor: quien llevaba más, porque el negocio bajó el número de visitas, gana uno y empieza de nuevo.
 */
export function alSubir(p: Programa, f: Pick<Foto, 'saldo' | 'deEstaVuelta'>, mas: number, seCancelo = false) {
  if (p.como === 'puntos') return { gana: [] as readonly Premio[], llena: null }
  const { cuantas, premios } = p.visitas
  const llega = f.saldo + mas
  const final = premios.at(-1)!
  const gana = premios.filter((x) => (x === final ? llega >= cuantas : x.en > f.saldo && x.en <= llega && !f.deEstaVuelta.includes(x.id)))
  const pasa = Math.min(llega - cuantas, seCancelo ? Math.max(mas, cuantas - 1) : mas)
  return { gana, llena: llega >= cuantas ? llega - pasa : null }
}
/** El día de trabajo sigue pasada la medianoche: la una de la mañana todavía es la noche de ayer. */
const AMANECE = 5 * 3_600_000
const dia = (t: number) => new Date(t - AMANECE).toDateString()
export const mismoDia = (a: number, b: number) => dia(a) === dia(b)

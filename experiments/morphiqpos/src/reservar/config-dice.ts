import { ajustesDeFabrica, formaDe, MONTO_DE_FABRICA } from './datos/ajustes'
import { enHora, nombreDelMes, numeroDelDia } from './datos/fechas'
import { planoEnLinea, quePide } from './datos/reglas'
import type { Ajustes, Cuando, Dia, FormaDeTrabajar, Min, Monto, Plano, Regla, Tramo, Trato } from './datos/tipos'
import { pesos } from './textos'

// LO QUE LA CONFIGURACIÓN DICE Y HACE. Cada ajuste se lee como lo diría quien atiende, y cada cambio contesta unos ajustes nuevos.

// ─── El camino del cliente ──────────────────────────────────────────────────

export type PasoDelCamino = 'personas' | 'dia' | 'hora' | 'lugar' | 'quien' | 'contesta' | 'cobro' | 'listo'
export type EnElCamino = Readonly<{ id: PasoDelCamino; dice: string; esta: boolean }>
/** Un miércoles a la hora de cenar: lo que le toca a cualquiera. */
const CUALQUIERA = { dia: '2027-01-06' as Dia, min: 20 * 60 + 30, faltas: 0 }

/** Los pasos que hace quien reserva, siempre los ocho: `esta` dice cuáles le tocan. */
export function caminoDe(a: Ajustes, cita: { personas: number; dia?: Dia; min?: Min }): readonly EnElCamino[] {
  const p = quePide(a, { ...CUALQUIERA, ...cita })
  return [
    { id: 'personas', dice: 'Cuántos', esta: true },
    { id: 'dia', dice: 'Qué día', esta: true },
    { id: 'hora', dice: 'A qué hora', esta: true },
    { id: 'lugar', dice: a.elige === 'zona' ? 'En qué parte' : 'En qué mesa', esta: a.elige !== 'asignan' },
    { id: 'quien', dice: 'Quién es', esta: true },
    { id: 'contesta', dice: 'Tú contestas', esta: p.revisa },
    { id: 'cobro', dice: p.cobro === 'garantia' ? 'Deja su tarjeta' : `Paga ${pesos(p.total)}`, esta: p.cobro !== 'nada' },
    { id: 'listo', dice: 'Ya es suya', esta: true },
  ]
}

// ─── Las formas de trabajar ─────────────────────────────────────────────────

export const FORMAS: readonly Readonly<{ id: FormaDeTrabajar; nombre: string; dice: string }>[] = [
  { id: 'llegan', nombre: 'Llegan y ya', dice: 'Queda al momento.' },
  { id: 'confirmo', nombre: 'Yo las confirmo', dice: 'Tú contestas cada una.' },
  { id: 'anticipo', nombre: 'Con anticipo', dice: 'Se aparta pagando algo.' },
  { id: 'eligen', nombre: 'Eligen su mesa', dice: 'La escogen en tu mapa.' },
]
export const formaPuesta = (a: Ajustes) => FORMAS.find((f) => f.id === formaDe(a)) ?? null

// ─── Las reglas, como frases ────────────────────────────────────────────────

/** Como se empieza la semana aquí: lunes primero. */
export const SEMANA: readonly number[] = [1, 2, 3, 4, 5, 6, 0]
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const juntos = (x: readonly string[]) => (x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} y ${x.at(-1)}`)

export function diceCuando(c: Cuando): string {
  if (c.tipo === 'personas') return `De ${c.desde} personas en adelante`
  if (c.tipo === 'hora') return `De las ${enHora(c.desde)} en adelante`
  if (c.tipo === 'fecha') return `El ${numeroDelDia(c.dia)} de ${nombreDelMes(c.dia)}`
  return mayus(juntos(SEMANA.filter((d) => c.dias.includes(d)).map((d) => DIAS[d])))
}
export const diceMonto = (m: Monto) => `${pesos(m.centavos)}${m.por === 'persona' ? ' por persona' : ''}`
export function diceTratoCasa(t: Trato): string {
  const cobro = t.cobro === 'anticipo' ? `deja ${diceMonto(t.monto)}` : t.cobro === 'garantia' ? `deja su tarjeta por ${diceMonto(t.monto)}` : ''
  return [t.revisa && 'tú la contestas', cobro].filter(Boolean).join(' y ') || 'queda al momento'
}
/** Cambia qué se cobra sin perder el monto que ya tenía. */
export const conCobro = (t: Trato, cobro: Trato['cobro']): Trato => (cobro === 'nada' ? { revisa: t.revisa, cobro } : { revisa: t.revisa, cobro, monto: t.cobro === 'nada' ? MONTO_DE_FABRICA : t.monto })

const PARA_MUCHOS = 6
export function reglaNueva(a: Ajustes): Regla {
  const n = 1 + Math.max(0, ...a.reglas.map((r) => Number(r.id.replace(/\D/g, '')) || 0))
  return { id: `regla-${n}`, cuando: { tipo: 'personas', desde: PARA_MUCHOS }, trato: { revisa: false, cobro: 'anticipo', monto: MONTO_DE_FABRICA } }
}
/** La pone, o la cambia si ya estaba. */
export const conRegla = (a: Ajustes, r: Regla): Ajustes => ({ ...a, reglas: a.reglas.some((x) => x.id === r.id) ? a.reglas.map((x) => (x.id === r.id ? r : x)) : [...a.reglas, r] })
export const sinRegla = (a: Ajustes, id: string): Ajustes => ({ ...a, reglas: a.reglas.filter((r) => r.id !== id) })

// ─── El horario ─────────────────────────────────────────────────────────────

const conDia = (a: Ajustes, dia: number, tramos: readonly Tramo[]): Ajustes => ({ ...a, semana: a.semana.map((t, i) => (i === dia ? tramos : t)) })
/** El horario que más días comparten: con ése abre un día que estaba cerrado. */
function elDeSiempre(a: Ajustes): readonly Tramo[] {
  const cuenta = new Map<string, number>()
  for (const t of a.semana) if (t.length) cuenta.set(JSON.stringify(t), (cuenta.get(JSON.stringify(t)) ?? 0) + 1)
  const mas = [...cuenta].sort((x, y) => y[1] - x[1])[0]
  return mas ? (JSON.parse(mas[0]) as Tramo[]) : ajustesDeFabrica().semana[0]
}
export const abreDia = (a: Ajustes, dia: number, si: boolean) => conDia(a, dia, si ? elDeSiempre(a) : [])
/** Cambia a qué hora abre o cierra. Cerrar a la 1:00 es la noche de ese mismo día. */
export function ponTramo(a: Ajustes, dia: number, { desde, hasta }: Partial<Tramo>): Ajustes {
  const t = a.semana[dia]
  if (!t.length) return a
  const abre = desde ?? t[0].desde
  const cierra = hasta ?? t[t.length - 1].hasta
  return conDia(a, dia, [{ desde: abre, hasta: cierra <= abre ? cierra + 1440 : cierra > abre + 1440 ? cierra - 1440 : cierra }])
}
export const igualATodos = (a: Ajustes, dia: number): Ajustes => ({ ...a, semana: a.semana.map((t) => (t.length ? a.semana[dia] : t)) })

// ─── Los lugares ────────────────────────────────────────────────────────────

const sillas = (p: Plano) => p.mesas.reduce((s, m) => s + m.sillas, 0)
/** Cuántos lugares hay, cuántos se pueden dar en línea y cuántos quedan para quien llega. */
export function repartoDe(a: Ajustes, p: Plano) {
  const [todos, caben] = [sillas(p), sillas(planoEnLinea(a, p))]
  const enLinea = Math.min(a.enLinea, caben)
  return { todos, caben, enLinea, guardados: todos - enLinea }
}

// ─── El tiempo ──────────────────────────────────────────────────────────────

export function diceMinutos(n: Min): string {
  const [h, m] = [Math.floor(n / 60), n % 60]
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : h === 1 ? '1 hora' : `${h} horas`
}
export const diceAntes = (n: Min) => (n === 0 ? 'el mismo momento' : n >= 1440 && n % 1440 === 0 ? (n === 1440 ? '1 día' : `${n / 1440} días`) : diceMinutos(n))
export const diceHoras = (n: number) => (n === 0 ? 'la hora' : diceAntes(n * 60))

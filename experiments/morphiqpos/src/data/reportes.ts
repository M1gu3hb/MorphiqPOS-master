import { MOTIVOS_CANCELAR, MOTIVOS_CORTESIA, MOTIVOS_DESCUENTO } from './caja'
import { CARTA_INICIAL, CATEGORIAS } from './menu'
import { DIAS, MESEROS, PAGOS, PLATILLOS, SEMANA } from './restaurante'

// Los reportes de la dueña: la semana y el mes, por día, por mesero, por platillo y por forma de pago, y lo que se
// descontó, se regaló o se canceló. Todo es de ejemplo y determinista (sin azar): sale de los mismos números del día
// (restaurante.ts), así la semana de «El día» y la de aquí dicen lo mismo.

export type Periodo = 'semana' | 'mes'

export type DiaReporte = { clave: string; nombre: string; venta: number; antes: number; hoy?: boolean }
export type FilaMesero = { nombre: string; iniciales: string; venta: number; mesas: number; propina: number }
export type FilaPlatillo = { nombre: string; categoria: string; unidades: number; venta: number }
export type ClaseRebaja = 'descuento' | 'cortesia' | 'cancelacion'
export type FilaMotivo = { clase: ClaseRebaja; motivo: string; veces: number; monto: number }

export type Reporte = {
  id: Periodo
  /** «Esta semana», «Este mes». */
  nombre: string
  /** Contra qué se compara: «la semana pasada». */
  contra: string
  dias: readonly DiaReporte[]
  venta: number
  antes: number
  tickets: number
  comensales: number
  meseros: readonly FilaMesero[]
  platillos: readonly FilaPlatillo[]
  /** Lo que menos sale: candidatos a salir de la carta o a empujarse. */
  lentos: readonly FilaPlatillo[]
  metodos: readonly { metodo: string; parte: number; monto: number }[]
  motivos: readonly FilaMotivo[]
}

const centavos = (n: number) => Math.round(n * 100) / 100
const suma = (ns: readonly number[]) => ns.reduce((t, n) => t + n, 0)
const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const hace = (dias: number) => {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return d
}

// ── Los días ────────────────────────────────────────────────────────────────

/** Lo que vendió el mismo día de la semana pasada (hoy: a esta misma hora). */
const SEMANA_PASADA = [48350, 40120, 39870, 46210, 55980, 57905, 44730]

const DIAS_SEMANA: readonly DiaReporte[] = SEMANA.map((d, i) => ({ clave: d.dia, nombre: i === 6 ? 'Hoy' : d.nombre, venta: d.venta, antes: SEMANA_PASADA[i], hoy: i === 6 || undefined }))

/** Cuánto pesa cada día de la semana (domingo a sábado) contra el mejor. */
const PESO = [0.84, 0.56, 0.5, 0.62, 0.7, 0.92, 1]
const LARGO_MES = 30
const DIAS_MES: readonly DiaReporte[] = Array.from({ length: LARGO_MES }, (_, i) => {
  const atras = LARGO_MES - 1 - i
  const fecha = hace(atras)
  const enSemana = i - (LARGO_MES - 7)
  // Los últimos siete son la semana de arriba; antes, la curva del negocio con su vaivén (sin azar).
  const venta = enSemana >= 0 ? SEMANA[enSemana].venta : Math.round(60400 * PESO[fecha.getDay()] * (0.94 + i * 0.003) * (1 + 0.05 * Math.sin(i * 2.4)))
  const antes = enSemana >= 0 ? SEMANA_PASADA[enSemana] : Math.round(venta * (0.93 + 0.05 * Math.cos(i * 1.7)))
  return { clave: String(fecha.getDate()), nombre: atras === 0 ? 'Hoy' : `${NOMBRES[fecha.getDay()]} ${fecha.getDate()}`, venta, antes, hoy: atras === 0 || undefined }
})

// ── Por mesero, por platillo, por forma de pago ─────────────────────────────

/** A cada mesero le va distinto según el periodo: la semana no es una copia de hoy. */
const SESGO: Record<Periodo, readonly number[]> = { semana: [1.03, 0.98, 1, 1.06, 0.9], mes: [0.99, 1.04, 0.97, 1.01, 0.98] }

function meserosDe(periodo: Periodo, venta: number, dias: number): FilaMesero[] {
  const crudo = MESEROS.map((m, i) => m.venta * SESGO[periodo][i])
  const escala = venta / suma(crudo)
  return MESEROS.map((m, i) => {
    const suya = centavos(crudo[i] * escala)
    return { nombre: m.nombre, iniciales: m.iniciales, venta: suya, mesas: Math.round(m.mesas * dias * 0.93 * SESGO[periodo][i]), propina: centavos(suya * (m.propina / m.venta)) }
  }).sort((a, b) => b.venta - a.venta)
}

const nombreCategoria = (id: string) => CATEGORIAS.find((c) => c.id === id)?.nombre ?? id
const deCarta = (id: string) => CARTA_INICIAL.find((p) => p.id === id)!

/** Además de los cinco de «El día», los que les siguen; y los tres que menos salen. Unidades de un día como hoy. */
const SIGUEN: readonly [string, number][] = [
  ['guacamole', 15],
  ['arrachera', 13],
  ['margarita', 12],
]
const LENTOS: readonly [string, number][] = [
  ['betabel', 1.3],
  ['pescado', 0.9],
  ['nieve', 0.7],
]

function platillosDe(periodo: Periodo, factor: number) {
  const vaiven = periodo === 'semana' ? [1, 1.04, 0.95, 1.08, 0.92, 1.1, 0.97, 1.02] : [1.02, 0.97, 1.05, 0.98, 1.03, 0.94, 1.06, 0.99]
  const fila = (nombre: string, categoria: string, precio: number, alDia: number, j: number): FilaPlatillo => {
    const unidades = Math.round(alDia * factor * (vaiven[j] ?? 1))
    return { nombre, categoria, unidades, venta: unidades * precio }
  }
  const platillos = [...PLATILLOS.map((p, j) => fila(p.nombre, p.categoria, p.precio, p.vendidos, j)), ...SIGUEN.map(([id, n], j) => fila(deCarta(id).nombre, nombreCategoria(deCarta(id).categoria), deCarta(id).precio, n, PLATILLOS.length + j))].sort((a, b) => b.unidades - a.unidades)
  const lentos = LENTOS.map(([id, n], j) => fila(deCarta(id).nombre, nombreCategoria(deCarta(id).categoria), deCarta(id).precio, n, j))
  return { platillos, lentos }
}

/** En el mes pesa un poco más la tarjeta (las cenas de quincena). */
const MEZCLA: Record<Periodo, readonly number[]> = { semana: PAGOS.map((p) => p.parte), mes: [0.64, 0.25, 0.11] }

// ── Descuentos, cortesías y cancelaciones ───────────────────────────────────

/** Veces por semana y monto promedio de cada motivo: lo que más pesa, arriba. */
const BASE_MOTIVOS: readonly [ClaseRebaja, string, number, number][] = [
  ['descuento', MOTIVOS_DESCUENTO[1], 9, 146],
  ['descuento', MOTIVOS_DESCUENTO[0], 6, 212],
  ['descuento', MOTIVOS_DESCUENTO[2], 5, 98],
  ['descuento', MOTIVOS_DESCUENTO[3], 3, 264],
  ['cortesia', MOTIVOS_CORTESIA[0], 7, 118],
  ['cortesia', MOTIVOS_CORTESIA[2], 4, 232],
  ['cortesia', MOTIVOS_CORTESIA[1], 3, 112],
  ['cancelacion', MOTIVOS_CANCELAR[1], 8, 186],
  ['cancelacion', MOTIVOS_CANCELAR[0], 6, 164],
  ['cancelacion', MOTIVOS_CANCELAR[2], 3, 318],
  ['cancelacion', MOTIVOS_CANCELAR[3], 2, 295],
]

const motivosDe = (semanas: number, sesgo: number): FilaMotivo[] =>
  BASE_MOTIVOS.map(([clase, motivo, veces, promedio], j) => {
    const n = Math.max(1, Math.round(veces * semanas * (1 + sesgo * Math.sin(j * 1.9))))
    return { clase, motivo, veces: n, monto: n * promedio }
  })

// ── Los dos reportes ────────────────────────────────────────────────────────

function armar(id: Periodo, nombre: string, contra: string, dias: readonly DiaReporte[]): Reporte {
  const venta = centavos(suma(dias.map((d) => d.venta)))
  const antes = centavos(suma(dias.map((d) => d.antes)))
  // Los tickets y los comensales guardan la proporción de hoy.
  const factor = venta / DIAS.hoy.venta
  return {
    id,
    nombre,
    contra,
    dias,
    venta,
    antes,
    tickets: Math.round(DIAS.hoy.tickets * factor),
    comensales: Math.round(DIAS.hoy.comensales * factor),
    meseros: meserosDe(id, venta, dias.length),
    ...platillosDe(id, factor),
    metodos: PAGOS.map((p, j) => ({ metodo: p.metodo, parte: MEZCLA[id][j], monto: centavos(venta * MEZCLA[id][j]) })),
    motivos: motivosDe(dias.length / 7, id === 'semana' ? 0 : 0.12),
  }
}

export const REPORTES: Record<Periodo, Reporte> = {
  semana: armar('semana', 'Esta semana', 'la semana pasada', DIAS_SEMANA),
  mes: armar('mes', 'Este mes', 'el mes pasado', DIAS_MES),
}

export const CLASES: Record<ClaseRebaja, { nombre: string; plural: string }> = {
  descuento: { nombre: 'Descuento', plural: 'Descuentos' },
  cortesia: { nombre: 'Cortesía', plural: 'Cortesías' },
  cancelacion: { nombre: 'Cancelación', plural: 'Cancelaciones' },
}

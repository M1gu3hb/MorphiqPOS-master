import { MOTIVOS_CANCELAR, MOTIVOS_CORTESIA, MOTIVOS_DESCUENTO } from './caja'
import { CARTA_INICIAL, CATEGORIAS } from './menu'
import { deMuestra, dibujoDe } from './menus'
import { DIAS, MESEROS, PAGOS, PLATILLOS, SEMANA } from './restaurante'

// Los reportes de la dueña: la semana y el mes, por día, por mesero, por platillo y por forma de pago, y lo que se
// descontó, se regaló o se canceló. Todo es de ejemplo y determinista (sin azar): sale de los mismos números del día
// (restaurante.ts), así la semana de «El día» y la de aquí dicen lo mismo.

export type Periodo = 'semana' | 'mes' | 'libre'
/** Lo más largo que se pide de una vez: tres meses. */
export const LARGO_MAXIMO = 92

export type DiaReporte = { clave: string; nombre: string; venta: number; antes: number; hoy?: boolean }
export type FilaMesero = { nombre: string; iniciales: string; venta: number; mesas: number; propina: number }
/** `costo`: lo que cuestan los insumos de todo lo vendido. Nulo: le falta la receta o el costo de algún insumo. */
export type FilaPlatillo = { nombre: string; categoria: string; unidades: number; venta: number; costo: number | null }
export type ClaseRebaja = 'descuento' | 'cortesia' | 'cancelacion'
export type FilaMotivo = { clase: ClaseRebaja; motivo: string; veces: number; monto: number }

export type Reporte = {
  id: Periodo
  /** «Esta semana», «Este mes». */
  nombre: string
  /** Para decirlo en una frase: «de esta semana», «del 1 dic al 14 dic». */
  cuando: string
  /** Contra qué se compara: «la semana pasada». */
  contra: string
  dias: readonly DiaReporte[]
  venta: number
  antes: number
  tickets: number
  /** Con el motor todavía no se cuentan. */
  comensales?: number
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
/** Lo que se vendió hace tantos días. Los últimos siete son la semana de arriba; antes, la curva del negocio con su vaivén (sin azar). */
function ventaDe(atras: number) {
  if (atras < 7) return SEMANA[6 - atras].venta
  const i = LARGO_MES - 1 - atras
  return Math.round(60400 * PESO[hace(atras).getDay()] * (0.94 + i * 0.003) * (1 + 0.05 * Math.sin(i * 2.4)))
}
function diaDe(atras: number, antes: number): DiaReporte {
  const fecha = hace(atras)
  return { clave: String(fecha.getDate()), nombre: atras === 0 ? 'Hoy' : `${NOMBRES[fecha.getDay()]} ${fecha.getDate()}`, venta: ventaDe(atras), antes, hoy: atras === 0 || undefined }
}
const DIAS_MES: readonly DiaReporte[] = Array.from({ length: LARGO_MES }, (_, i) => {
  const atras = LARGO_MES - 1 - i
  return diaDe(atras, atras < 7 ? SEMANA_PASADA[6 - atras] : Math.round(ventaDe(atras) * (0.93 + 0.05 * Math.cos(i * 1.7))))
})

// ── Por mesero, por platillo, por forma de pago ─────────────────────────────

/** A cada mesero le va distinto según el periodo: la semana no es una copia de hoy. */
const SESGO: Record<Periodo, readonly number[]> = { semana: [1.03, 0.98, 1, 1.06, 0.9], mes: [0.99, 1.04, 0.97, 1.01, 0.98], libre: [1, 1.02, 0.99, 1.03, 0.96] }

function meserosDe(periodo: Periodo, venta: number, dias: number): FilaMesero[] {
  const crudo = MESEROS.map((m, i) => m.venta * SESGO[periodo][i])
  const escala = venta / suma(crudo)
  return MESEROS.map((m, i) => {
    const suya = centavos(crudo[i] * escala)
    return { nombre: m.nombre, iniciales: m.iniciales, venta: suya, mesas: Math.round(m.mesas * dias * 0.93 * SESGO[periodo][i]), propina: centavos(suya * (m.propina / m.venta)) }
  }).sort((a, b) => b.venta - a.venta)
}

const nombreCategoria = (id: string) => CATEGORIAS.find((c) => c.id === id)?.nombre ?? id
const deCarta = (id: string) => CARTA_INICIAL.find((p) => p.id === deMuestra(id))!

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

/** De cada peso vendido, cuánto se va en insumos. Con el servidor sale de la receta (P18). */
const DE_CADA_PESO = { entradas: 0.27, brasa: 0.39, mar: 0.36, tacos: 0.31, postres: 0.24, bebidas: 0.21 }
const INSUMOS: Record<string, number> = Object.fromEntries(CATEGORIAS.map((c) => [c.nombre, DE_CADA_PESO[dibujoDe(c.id)]]))
/** A la nieve le falta su receta: su costo no se inventa. */
const SIN_RECETA = deCarta('nieve')?.nombre

function platillosDe(periodo: Periodo, factor: number) {
  const vaiven = periodo === 'semana' ? [1, 1.04, 0.95, 1.08, 0.92, 1.1, 0.97, 1.02] : [1.02, 0.97, 1.05, 0.98, 1.03, 0.94, 1.06, 0.99]
  const fila = (nombre: string, categoria: string, precio: number, alDia: number, j: number): FilaPlatillo => {
    const unidades = Math.round(alDia * factor * (vaiven[j] ?? 1))
    const venta = unidades * precio
    return { nombre, categoria, unidades, venta, costo: nombre === SIN_RECETA ? null : centavos(venta * (INSUMOS[categoria] ?? 0.32)) }
  }
  const platillos = [...PLATILLOS.map((p, j) => fila(p.nombre, p.categoria, p.precio, p.vendidos, j)), ...SIGUEN.map(([id, n], j) => fila(deCarta(id).nombre, nombreCategoria(deCarta(id).categoria), deCarta(id).precio, n, PLATILLOS.length + j))].sort((a, b) => b.unidades - a.unidades)
  const lentos = LENTOS.map(([id, n], j) => fila(deCarta(id).nombre, nombreCategoria(deCarta(id).categoria), deCarta(id).precio, n, j))
  return { platillos, lentos }
}

/** En el mes pesa un poco más la tarjeta (las cenas de quincena). */
const MEZCLA: Record<Periodo, readonly number[]> = { semana: PAGOS.map((p) => p.parte), mes: [0.64, 0.25, 0.11], libre: PAGOS.map((p) => p.parte) }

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

// ── Los reportes ────────────────────────────────────────────────────────

function armar(id: Periodo, nombre: string, cuando: string, contra: string, dias: readonly DiaReporte[]): Reporte {
  const venta = centavos(suma(dias.map((d) => d.venta)))
  const antes = centavos(suma(dias.map((d) => d.antes)))
  // Los tickets y los comensales guardan la proporción de hoy.
  const factor = venta / DIAS.hoy.venta
  return {
    id,
    nombre,
    cuando,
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

export const REPORTES: Record<Exclude<Periodo, 'libre'>, Reporte> = {
  semana: armar('semana', 'Esta semana', 'de esta semana', 'la semana pasada', DIAS_SEMANA),
  mes: armar('mes', 'Este mes', 'de este mes', 'el mes pasado', DIAS_MES),
}

const DIA = 86_400_000
/** «2026-12-23» a cuántos días de hoy está. Con mediodía de por medio, el cambio de horario no mueve la cuenta. */
function diasAtras(iso: string) {
  const [a, m, d] = iso.split('-').map(Number)
  const hoy = new Date()
  return Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12).getTime() - new Date(a, m - 1, d, 12).getTime()) / DIA)
}
const MES_CORTO = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

/** De un día a otro, los dos incluidos. Al revés se acomoda; lo que todavía no pasa no cuenta. */
export function reporteDe(desde: string, hasta: string): Reporte {
  const [a, b] = [diasAtras(desde), diasAtras(hasta)].map((n) => Math.max(0, n))
  const fin = Math.min(a, b)
  const inicio = Math.min(Math.max(a, b), fin + LARGO_MAXIMO - 1)
  const dias = Array.from({ length: inicio - fin + 1 }, (_, i) => {
    const atras = inicio - i
    return diaDe(atras, atras < 7 ? SEMANA_PASADA[6 - atras] : ventaDe(atras + 7))
  })
  const [de, al] = [MES_CORTO.format(hace(inicio)), MES_CORTO.format(hace(fin))]
  const cuando = de === al ? `del ${de}` : `del ${de} al ${al}`
  return armar('libre', `D${cuando.slice(1)}`, cuando, 'una semana antes', dias)
}

/** Las barras de la gráfica: por día, o por semana si son más de un mes. */
export function barrasDe(r: Reporte): readonly DiaReporte[] {
  if (r.dias.length <= 31) return r.dias
  const semanas: DiaReporte[] = []
  for (let fin = r.dias.length; fin > 0; fin -= 7) {
    const suyos = r.dias.slice(Math.max(0, fin - 7), fin)
    semanas.unshift({ clave: suyos[0].clave, nombre: `Semana del ${suyos[0].nombre}`, venta: centavos(suma(suyos.map((d) => d.venta))), antes: centavos(suma(suyos.map((d) => d.antes))), hoy: suyos.some((d) => d.hoy) || undefined })
  }
  return semanas
}

/** De cada cien pesos, cuántos quedan después de los insumos. Nulo: no se sabe su costo. */
export const dejaDe = (p: FilaPlatillo) => (p.costo === null || p.venta === 0 ? null : Math.round((1 - p.costo / p.venta) * 100))

/** Se vendió, y con qué se pagó no se dice todavía: a quien revisa le falta contar a ciegas su caja. */
export const FORMAS_DESPUES = 'Se ve al contar la caja'
export const faltanFormas = (r: Pick<Reporte, 'metodos' | 'venta'>) => r.metodos.length === 0 && r.venta > 0

// ── El archivo ──────────────────────────────────────────────────────────────

/** Una celda. Lo que empieza como fórmula se escribe como texto: Excel no la ejecuta. */
const celda = (x: string | number) => {
  if (typeof x === 'number') return Number.isInteger(x) ? String(x) : x.toFixed(2)
  const t = /^[=+\-@\t\r]/.test(x) ? `'${x}` : x
  return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}
const dinero = (n: number) => ({ toString: () => n.toFixed(2) })

/** Todo el reporte en un archivo que abre Excel: cada parte con su título y sus columnas. */
export function enCsv(r: Reporte) {
  type Fila = readonly (string | number | ReturnType<typeof dinero>)[]
  const escribe = (f: Fila) => f.map((x) => (typeof x === 'object' ? x.toString() : celda(x))).join(',')
  const filas: Fila[] = [
    [r.nombre],
    [],
    ['Día', 'Venta', 'Antes'],
    ...r.dias.map((d) => [d.nombre, dinero(d.venta), dinero(d.antes)]),
    ['Total', dinero(r.venta), dinero(r.antes)],
    [],
    ['Platillo', 'Sección', 'Vendidos', 'Venta', 'Insumos', 'Deja %'],
    ...[...r.platillos, ...r.lentos].map((p) => [p.nombre, p.categoria, p.unidades, dinero(p.venta), p.costo === null ? 'Sin costo' : dinero(p.costo), dejaDe(p) ?? '']),
    [],
    ['Mesero', 'Mesas', 'Venta', 'Propina'],
    ...r.meseros.map((m) => [m.nombre, m.mesas, dinero(m.venta), dinero(m.propina)]),
    [],
    ['Forma de pago', 'Monto'],
    ...(faltanFormas(r) ? [[FORMAS_DESPUES]] : r.metodos.map((m) => [m.metodo, dinero(m.monto)])),
    [],
    ['Lo que no se cobró', 'Motivo', 'Veces', 'Monto'],
    ...r.motivos.map((m) => [CLASES[m.clase].nombre, m.motivo, m.veces, dinero(m.monto)]),
  ]
  // La marca del principio le dice a Excel que los acentos van en UTF-8.
  return `\ufeff${filas.map(escribe).join('\r\n')}\r\n`
}

export const CLASES: Record<ClaseRebaja, { nombre: string; plural: string }> = {
  descuento: { nombre: 'Descuento', plural: 'Descuentos' },
  cortesia: { nombre: 'Cortesía', plural: 'Cortesías' },
  cancelacion: { nombre: 'Cancelación', plural: 'Cancelaciones' },
}

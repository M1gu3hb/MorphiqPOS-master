import { cartaViva, CATEGORIAS, DIBUJOS, type Categoria, type Platillo } from '~/data/menu'
import { aparteDe, MENU } from '~/data/menus'
import type { EstacionDeMenu } from '~/data/menus/tipos'

// LAS ESTACIONES DE LA COCINA (P07): cuáles hay, qué prepara cada una, a qué minuto se pone roja una comanda y si este
// aparato las lee. Aquí, puras cuentas: cada cambio recibe cómo está y contesta cómo queda. Guardarla es de site/estaciones.ts.

export type Estacion = Readonly<{ id: string; nombre: string; color: string; /** La que recibe lo que nadie más prepara. Siempre hay una. */ general?: boolean }>
/** Una parte de la carta del negocio, con cuántos platillos trae y cuántos van a otra estación porque así se dijo en su ficha. */
export type ParteDeLaCarta = Readonly<{ id: string; nombre: string; platillos: number; aparte: readonly Readonly<{ estacionId: string; platillos: number }>[] }>
export type Cocina = Readonly<{
  estaciones: readonly Estacion[]
  /** Quién prepara cada parte de la carta. */
  de: Readonly<Record<string, string>>
  /** Sólo con el motor: las partes de su carta y lo que de verdad tardan en salir. Sin esto, las de la carta de ejemplo. */
  partes?: readonly ParteDeLaCarta[]
  salenEn?: number | null
  /** Los platillos que no van con su parte de la carta: el postre frío que sale de la barra. Se elige en la ficha del platillo. */
  aparte?: Readonly<Record<string, string>>
  /** Minutos: desde el ámbar hay que apurar; desde el rojo va atrasada. */
  ambar: number
  roja: number
  /** Si este aparato lee cada comanda. Es del aparato: la tableta de la brasa lee y la de la caja no. */
  lee: boolean
  avisa: boolean
  /** Quien elige una estación en Cocina la ve en papeles, con su pase. Apagada, ve sus tarjetas. */
  porEstacion: boolean
  /** Las que se quitaron: las comandas que ya estaban en ellas conservan su nombre y su color. */
  quitadas?: readonly Estacion[]
}>
export type Parte = 'estaciones' | 'tiempos' | 'voz' | 'vista'

export const LAS_CATEGORIAS = CATEGORIAS.map((c) => c.id)
export const NOMBRE = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.nombre])) as Record<Categoria, string>
/** Los mismos ocho de las cajas. */
export const COLORES = ['#f2743a', '#2f7d74', '#7d5bd8', '#cf4f7d', '#f0b23c', '#3f9fd6', '#4a6cf0', '#7b8a3c'] as const
export const COMO_SE_LLAMA = ['Naranja', 'Verde', 'Morado', 'Rosa', 'Amarillo', 'Celeste', 'Azul', 'Olivo'] as const
export const TOPE = 6
/** Hasta dónde llega la regla de minutos. */
export const REGLA = 30

export type Como = 'bien' | 'apurar' | 'tarde'
export const comoVa = (minuto: number, c: Pick<Cocina, 'ambar' | 'roja'>): Como => (minuto >= c.roja ? 'tarde' : minuto >= c.ambar ? 'apurar' : 'bien')
export const DICHO: Record<Como, string> = { bien: 'En tiempo', apurar: 'Apurar', tarde: 'Atrasada' }

const DE_LA_CASA: Cocina = {
  estaciones: [
    { id: 'brasa', nombre: 'Brasa', color: '#f2743a' },
    { id: 'linea', nombre: 'Línea', color: '#2f7d74', general: true },
    { id: 'barra', nombre: 'Barra', color: '#7d5bd8' },
  ],
  de: { entradas: 'linea', brasa: 'brasa', mar: 'linea', tacos: 'brasa', postres: 'linea', bebidas: 'barra' },
  ambar: 8,
  roja: 14,
  lee: false,
  avisa: false,
  porEstacion: false,
}
const nombreEn = (id: string) => MENU?.estaciones[id as EstacionDeMenu] ?? id
/** Con otra carta de muestra son las mismas tres, con el nombre que les toca en esa cocina: los ids no cambian. */
export const DE_FABRICA: Cocina = MENU
  ? {
      ...DE_LA_CASA,
      estaciones: DE_LA_CASA.estaciones.map((e) => ({ ...e, nombre: nombreEn(e.id) })),
      de: Object.fromEntries(MENU.secciones.map((s) => [s.id, s.estacion])),
      ...(Object.keys(aparteDe(MENU)).length && { aparte: aparteDe(MENU) }),
    }
  : DE_LA_CASA

/** De los seis dibujos del pase, los que prepara esta estación (pase/del-negocio.ts). */
export const loDe = (c: Cocina, id: string) => DIBUJOS.filter((k) => c.de[k] === id)
/** Las partes de la carta, en su orden: las del negocio o las de ejemplo. */
export const partesDe = (c: Cocina): readonly Readonly<{ id: string; nombre: string }>[] => c.partes ?? CATEGORIAS
const nombreDeParte = (c: Cocina, id: string) => partesDe(c).find((p) => p.id === id)?.nombre ?? ''
export const generalDe = (c: Cocina) => c.estaciones.find((e) => e.general) ?? c.estaciones[0]!

type DeLaCarta = Pick<Platillo, 'id' | 'categoria'>
/** A qué estación va un platillo: la suya si tiene, si no la de su parte de la carta. Es el único lugar que lo decide. */
export const vaA = (c: Pick<Cocina, 'de' | 'aparte'>, p: DeLaCarta) => c.aparte?.[p.id] ?? c.de[p.categoria]!
export function platillosDe(c: Cocina, id: string, carta: readonly DeLaCarta[] = cartaViva()) {
  if (!c.partes) return carta.filter((p) => vaA(c, p) === id).length
  const suma = (son: ParteDeLaCarta['aparte']) => son.reduce((n, a) => n + a.platillos, 0)
  return c.partes.reduce((n, p) => n + (c.de[p.id] === id ? p.platillos - suma(p.aparte) : 0) + suma(p.aparte.filter((a) => a.estacionId === id)), 0)
}
/** «2 van a Barra»: los platillos de esta parte de la carta que prepara otra estación. `null`: ninguno. */
export function lasQueVanAparte(c: Cocina, categoria: string, carta: readonly DeLaCarta[] = cartaViva()) {
  const suyos = c.partes
    ? (c.partes.find((p) => p.id === categoria)?.aparte ?? []).flatMap((a) => Array<string>(a.platillos).fill(a.estacionId))
    : carta.filter((p) => p.categoria === categoria).map((p) => vaA(c, p))
  const fuera = suyos.filter((id) => id !== c.de[categoria])
  if (!fuera.length) return null
  const una = fuera.every((id) => id === fuera[0]) && c.estaciones.find((e) => e.id === fuera[0])
  return `${fuera.length} ${fuera.length === 1 ? 'va' : 'van'} a ${una ? una.nombre : 'otras'}`
}
/** Dónde se prepara un platillo, desde su ficha. `null`: donde su parte de la carta. */
export function conPlatilloEn(c: Cocina, platillo: string, estacion: string | null): Cocina {
  const { [platillo]: _, ...resto } = c.aparte ?? {}
  const { aparte: __, ...sin } = c
  const aparte = estacion ? { ...resto, [platillo]: estacion } : resto
  return Object.keys(aparte).length ? { ...sin, aparte } : sin
}

/** Lo que se le puede dar a una estación nueva: cada parte de la carta que hoy comparte estación. */
export const paraNueva = (c: Cocina) => partesDe(c).filter((k) => partesDe(c).filter((x) => c.de[x.id] === c.de[k.id]).length > 1).map((k) => k.id)

export function conEstacion(c: Cocina, categoria: string | null): { queda: Cocina; id: string } {
  // Con el motor el id lo pone la pantalla: así, repetir el envío no crea dos.
  const id = c.partes ? crypto.randomUUID() : `e${Math.max(0, ...[...c.estaciones, ...(c.quitadas ?? [])].map((e) => Number(/^e(\d+)$/.exec(e.id)?.[1] ?? 0))) + 1}`
  const color = COLORES.find((k) => !c.estaciones.some((e) => e.color === k)) ?? COLORES[0]
  const base = categoria ? nombreDeParte(c, categoria) : 'Estación nueva'
  const nombre = c.estaciones.some((e) => e.nombre === base) ? `${base} 2` : base
  return { id, queda: { ...c, estaciones: [...c.estaciones, { id, nombre, color }], de: categoria ? { ...c.de, [categoria]: id } : c.de } }
}
export function sinEstacion(c: Cocina, id: string): Cocina {
  const general = generalDe(c).id
  const de = Object.fromEntries(partesDe(c).map(({ id: k }) => [k, c.de[k] === id ? general : c.de[k]])) as Cocina['de']
  const aparte = c.aparte && Object.fromEntries(Object.entries(c.aparte).map(([p, e]) => [p, e === id ? general : e]))
  const va = c.estaciones.find((e) => e.id === id)
  return { ...c, ...(aparte && { aparte }), estaciones: c.estaciones.filter((e) => e.id !== id), de, quitadas: va ? [...(c.quitadas ?? []), va].slice(-TOPE) : c.quitadas }
}
export const repetida = (c: Cocina, id: string, nombre: string) => c.estaciones.some((e) => e.id !== id && e.nombre.trim().toLowerCase() === nombre.trim().toLowerCase())

const LETRAS = 32
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, LETRAS) : null)
const minuto = (v: unknown, de: number, a: number) => (typeof v === 'number' && Number.isInteger(v) && v >= de && v <= a ? v : null)
const unas = (v: unknown): Estacion[] =>
  (Array.isArray(v) ? v : []).flatMap((x: Partial<Estacion> | null) => {
    const [id, nombre] = [texto(x?.id), texto(x?.nombre)]
    return id && nombre ? [{ id, nombre, color: COLORES.find((k) => k === x?.color) ?? COLORES[0], ...(x?.general === true && { general: true }) }] : []
  })

/** Lo que estaba guardado, sin fiarse: lo que no se entiende vale lo de fábrica, y siempre queda una general. */
export function leerCocina(v: unknown): Cocina {
  const g = (typeof v === 'object' && v ? v : {}) as Partial<Record<keyof Cocina, unknown>>
  const guardadas = unas(g.estaciones).slice(0, TOPE)
  const F = DE_FABRICA
  if (!guardadas.length) return { ...F, lee: g.lee === true, avisa: g.avisa === true }
  const manda = guardadas.findIndex((e) => e.general)
  const estaciones = guardadas.map((e, i): Estacion => ({ id: e.id, nombre: e.nombre, color: e.color, ...(i === Math.max(0, manda) && { general: true }) }))
  const general = estaciones[Math.max(0, manda)]!.id
  const suyo = (g.de ?? {}) as Record<string, unknown>
  const de = Object.fromEntries(LAS_CATEGORIAS.map((k) => [k, estaciones.find((e) => e.id === suyo[k])?.id ?? general])) as Cocina['de']
  const aparte = Object.fromEntries(Object.entries((g.aparte ?? {}) as Record<string, unknown>).filter(([, e]) => estaciones.some((x) => x.id === e))) as Record<string, string>
  const ambar = minuto(g.ambar, 1, REGLA - 1) ?? F.ambar
  const roja = minuto(g.roja, 2, REGLA) ?? F.roja
  const quitadas = unas(g.quitadas).filter((q) => !estaciones.some((e) => e.id === q.id))
  return { estaciones, de, ...(Object.keys(aparte).length && { aparte }), ...(roja > ambar ? { ambar, roja } : { ambar: F.ambar, roja: F.roja }), lee: g.lee === true, avisa: g.avisa === true, porEstacion: g.porEstacion === true, ...(quitadas.length && { quitadas }) }
}

import { CATEGORIAS } from '~/data/menu'

import type { Centavos, Junta, Premio, Programa } from './tipos'

// LAS REGLAS DEL NEGOCIO. Cada cambio recibe cómo están y contesta cómo quedan. Lo guardado que no se entiende se queda como de fábrica.

export const TOPE = { visitas: { de: 3, a: 20 }, premios: 5, puntos: 5_000, nombre: 40, costo: 500_000, minimo: 500_000 } as const
export const MESES = [3, 6, 12, 24] as const
export const CUANTO_GUARDA = [180, 365, 730] as const

export const DE_FABRICA: Programa = {
  encendido: false,
  como: 'visitas',
  visitas: {
    cuantas: 8,
    minimo: 0,
    premios: [
      { id: 'cafe', nombre: 'Café de olla', en: 4, costo: 1_400 },
      { id: 'postre', nombre: 'Postre de la casa', en: 8, costo: 3_600 },
    ],
  },
  puntos: {
    porCada: 10_000,
    da: 10,
    premios: [
      { id: 'cafe', nombre: 'Café de olla', en: 80, costo: 1_400 },
      { id: 'postre', nombre: 'Postre de la casa', en: 150, costo: 3_600 },
      { id: 'taco', nombre: 'Orden de tacos', en: 300, costo: 7_800 },
    ],
  },
  fuera: [],
  conDescuento: true,
  paraLlevar: true,
  caduca: 12,
  caducaDesde: null,
  canjea: 'piso',
  enCobrar: false,
  topes: { porDia: 1 },
  guardaDias: 365,
}

export const premiosDe = (p: Programa) => p[p.como].premios
/** Los últimos en salir de la carta de premios no se reordenan solos: van de menor a mayor. */
const enOrden = (xs: readonly Premio[]) => [...xs].sort((a, b) => a.en - b.en)
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v)))

/** Cuántas visitas llenan la tarjeta. El último premio se va con ella, y los de en medio que ya no quepan se recorren. */
export function conCuantas(p: Programa, n: number): Programa {
  const cuantas = entre(n, TOPE.visitas.de, TOPE.visitas.a)
  const [medios, final] = [p.visitas.premios.slice(0, -1), p.visitas.premios.at(-1)!]
  const caben = medios.filter((m) => m.en < cuantas)
  return { ...p, visitas: { ...p.visitas, cuantas, premios: [...caben, { ...final, en: cuantas }] } }
}
/** Un premio nuevo, o el mismo cambiado. En visitas, dos no pueden ir en la misma. */
export function conPremio(p: Programa, premio: Premio): Programa {
  const lista = premiosDe(p)
  const final = p.como === 'visitas' ? lista.at(-1)! : null
  const ocupados = lista.filter((x) => x.id !== premio.id).map((x) => x.en)
  let en = p.como === 'visitas' ? (premio.id === final!.id ? p.visitas.cuantas : entre(premio.en, 1, p.visitas.cuantas - 1)) : entre(premio.en, 1, TOPE.puntos)
  if (p.como === 'visitas' && premio.id !== final!.id && ocupados.includes(en)) en = Array.from({ length: p.visitas.cuantas - 1 }, (_, i) => i + 1).sort((a, b) => Math.abs(a - en) - Math.abs(b - en)).find((x) => !ocupados.includes(x)) ?? 0
  if (!en) return p
  const limpio: Premio = { id: premio.id, nombre: premio.nombre.slice(0, TOPE.nombre), en, costo: entre(premio.costo, 0, TOPE.costo) }
  const hay = lista.some((x) => x.id === premio.id)
  if (!hay && lista.length >= TOPE.premios) return p
  return conPremios(p, hay ? lista.map((x) => (x.id === premio.id ? limpio : x)) : [...lista, limpio])
}
/** El que llena la tarjeta no se quita: siempre hay uno. */
export function sinPremio(p: Programa, id: string): Programa {
  const lista = premiosDe(p)
  if (lista.length < 2 || (p.como === 'visitas' && lista.at(-1)!.id === id)) return p
  return conPremios(p, lista.filter((x) => x.id !== id))
}
const conPremios = (p: Programa, premios: readonly Premio[]): Programa => (p.como === 'visitas' ? { ...p, visitas: { ...p.visitas, premios: enOrden(premios) } } : { ...p, puntos: { ...p.puntos, premios: enOrden(premios) } })
export const conJunta = (p: Programa, como: Junta): Programa => ({ ...p, como, topes: { porDia: como === 'visitas' ? 1 : 3 } })
/** A nadie se le vence de golpe: desde el cambio, por lo menos 30 días. */
export const conCaduca = (p: Programa, caduca: number | null, ahora: number): Programa => ({ ...p, caduca, caducaDesde: ahora })

// ─── Leer lo guardado ───────────────────────────────────────────────────────
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const entero = (v: unknown, a: number, b: number, si: number) => (Number.isInteger(v) && (v as number) >= a && (v as number) <= b ? (v as number) : si)
const siNo = (v: unknown, si: boolean) => (typeof v === 'boolean' ? v : si)
const una = <T>(v: unknown, cuales: readonly T[], si: T) => cuales.find((x) => x === v) ?? si

function leerPremios(v: unknown, si: readonly Premio[], tope: number): readonly Premio[] {
  if (!Array.isArray(v)) return si
  const vistos = new Set<string>()
  const buenos = v.flatMap((x): Premio[] => {
    const { id, nombre, en, costo } = objeto(x)
    if (typeof id !== 'string' || !id || vistos.has(id) || typeof nombre !== 'string' || !nombre.trim() || entero(en, 1, tope, 0) === 0) return []
    vistos.add(id)
    return [{ id, nombre: nombre.trim().slice(0, TOPE.nombre), en: en as number, costo: entero(costo, 0, TOPE.costo, 0) }]
  })
  return buenos.length ? enOrden(buenos).slice(0, TOPE.premios) : si
}
export function leerPrograma(guardado: unknown): Programa {
  const g = objeto(guardado)
  const [v, q, si] = [objeto(g.visitas), objeto(g.puntos), DE_FABRICA]
  const cuantas = entero(v.cuantas, TOPE.visitas.de, TOPE.visitas.a, si.visitas.cuantas)
  const suyos = leerPremios(v.premios, si.visitas.premios, TOPE.visitas.a).filter((x, i, xs) => i === xs.length - 1 || (x.en < cuantas && xs.findIndex((y) => y.en === x.en) === i))
  return {
    encendido: siNo(g.encendido, false),
    como: una(g.como, ['visitas', 'puntos'] as const, si.como),
    visitas: { cuantas, minimo: entero(v.minimo, 0, TOPE.minimo, 0), premios: suyos.map((x, i) => (i === suyos.length - 1 ? { ...x, en: cuantas } : x)) },
    puntos: { porCada: entero(q.porCada, 1_000, 100_000, si.puntos.porCada), da: entero(q.da, 1, 1_000, si.puntos.da), premios: leerPremios(q.premios, si.puntos.premios, TOPE.puntos) },
    fuera: CATEGORIAS.map((c) => c.id).filter((c) => Array.isArray(g.fuera) && g.fuera.includes(c)),
    conDescuento: siNo(g.conDescuento, si.conDescuento),
    paraLlevar: siNo(g.paraLlevar, si.paraLlevar),
    caduca: g.caduca === null ? null : una(g.caduca, MESES as readonly number[], si.caduca!),
    caducaDesde: typeof g.caducaDesde === 'number' && g.caducaDesde > 0 ? g.caducaDesde : null,
    canjea: una(g.canjea, ['piso', 'caja', 'gerencia'] as const, si.canjea),
    enCobrar: siNo(g.enCobrar, si.enCobrar),
    topes: { porDia: entero(objeto(g.topes).porDia, 1, 5, si.topes.porDia) },
    guardaDias: una(g.guardaDias, CUANTO_GUARDA as readonly number[], si.guardaDias),
  }
}

// ─── Lo que cuesta, en dinero ───────────────────────────────────────────────
export type LoQueCuesta = Readonly<{
  /** Lo que el cliente consume para llegar al premio. */
  consumo: Centavos
  /** Lo que el negocio gasta en premios por eso. */
  regala: Centavos
  /** Cuánto se va por cada $100, en centavos. */
  porCien: Centavos
}>
/**
 * Hasta llenar la tarjeta, con la cuenta de siempre. En puntos, el premio que sale más caro por lo que pide: es lo más que se puede ir.
 */
export function cuestaAlNegocio(p: Programa, cuentaDeSiempre: Centavos): LoQueCuesta {
  if (p.como === 'visitas') {
    const consumo = p.visitas.cuantas * Math.max(cuentaDeSiempre, p.visitas.minimo)
    const regala = p.visitas.premios.reduce((s, x) => s + x.costo, 0)
    return { consumo, regala, porCien: consumo ? Math.round((regala * 10_000) / consumo) : 0 }
  }
  const { porCada, da } = p.puntos
  const de = (x: Premio) => {
    const consumo = Math.ceil(x.en / da) * porCada
    return { consumo, regala: x.costo, porCien: Math.round((x.costo * 10_000) / consumo) }
  }
  return p.puntos.premios.map(de).reduce((a, b) => (b.porCien > a.porCien ? b : a))
}
/** Cuánto hay que consumir para ese premio. */
export const consumoPara = (p: Programa, x: Premio, cuentaDeSiempre: Centavos): Centavos => (p.como === 'puntos' ? Math.ceil(x.en / p.puntos.da) * p.puntos.porCada : x.en * Math.max(cuentaDeSiempre, p.visitas.minimo))

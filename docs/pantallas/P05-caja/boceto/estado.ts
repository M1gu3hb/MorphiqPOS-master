import { CAJAS_DE_FABRICA } from '~/data/cajas'

// P05 · Las cajas del negocio y las reglas del dinero. Todo es del negocio, no del aparato.

export type Caja = Readonly<{
  id: string
  nombre: string
  color: string
  /** Con cuánto abre ella sola. Sin él, con lo de todas. */
  monto?: number
  /** Quién la tiene abierta ahora: mientras, no se quita. */
  turno?: Readonly<{ quien: string; desde: string }>
}>
export type Reglas = Readonly<{
  /** Desde cuánto pide PIN un retiro, en pesos. 0: siempre. */
  retiro: number
  pagan: 'ambos' | 'caja' | 'almacen' | 'gerencia'
  cancela: 'pin' | 'gerencia'
  /** Qué parte de la propina va a cocina. */
  cocina: number
  /** Lo que cobra el banco por la terminal, en centésimas de punto: 350 es 3.5 %. */
  comision: number
  sale: 'ambos' | 'papel' | 'pdf'
  costos: boolean
}>
export type Config = Readonly<{ cajas: readonly Caja[]; monto: number; reglas: Reglas }>

const COLORES = ['#2f7d74', '#f2743a', '#f0b23c', '#4a6cf0', '#cf4f7d', '#7d5bd8', '#3f9fd6', '#7b8a3c'] as const
export const LOS_COLORES: readonly string[] = COLORES
/** Las que caben en una sucursal: así las guarda el motor. */
export const TOPE = 4
/** Lugares, no números: el siguiente que no se ha usado. */
const LUGARES = ['Barra', 'Salón', 'Terraza', 'Para llevar', 'Entrada'] as const

export const REGLAS: Reglas = { retiro: 500, pagan: 'ambos', cancela: 'pin', cocina: 30, comision: 350, sale: 'ambos', costos: false }
export const DE_FABRICA: Config = {
  cajas: CAJAS_DE_FABRICA.cajas.slice(0, 3).map((c, i) => ({ ...c, ...(i === 1 && { turno: { quien: 'Itzel Ramírez', desde: '13:00' } }), ...(i === 2 && { turno: { quien: 'Tomás Aguilar', desde: '12:30' } }) })),
  monto: CAJAS_DE_FABRICA.monto,
  reglas: REGLAS,
}

const igual = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'es', { sensitivity: 'base' }) === 0
export const choca = (c: Config, id: string, nombre: string) => c.cajas.find((x) => x.id !== id && igual(x.nombre, nombre))
export const montoDe = (c: Config, id: string | null) => c.cajas.find((x) => x.id === id)?.monto ?? c.monto

/** Una más, al final, con el lugar y el color que siguen. */
export function anadir(c: Config): { config: Config; id: string } {
  const nombre = LUGARES.find((l) => !c.cajas.some((x) => igual(x.nombre, l))) ?? `Caja ${c.cajas.length + 1}`
  const usados = c.cajas.map((x) => x.color)
  const color = COLORES.find((k) => !usados.includes(k)) ?? COLORES[c.cajas.length % COLORES.length]!
  const id = `c${Math.max(0, ...c.cajas.map((x) => Number(/^c(\d+)$/.exec(x.id)?.[1] ?? 0))) + 1}`
  return { config: { ...c, cajas: [...c.cajas, { id, nombre, color }] }, id }
}
export const cambiar = (c: Config, id: string, que: Partial<Caja>): Config => ({ ...c, cajas: c.cajas.map((x) => (x.id === id ? { ...x, ...que } : x)) })
export const quitar = (c: Config, id: string): Config => ({ ...c, cajas: c.cajas.filter((x) => x.id !== id) })
export function mover(c: Config, id: string, a: number): Config {
  const suya = c.cajas.find((x) => x.id === id)
  if (!suya) return c
  const demas = c.cajas.filter((x) => x.id !== id)
  return { ...c, cajas: [...demas.slice(0, a), suya, ...demas.slice(a)] }
}

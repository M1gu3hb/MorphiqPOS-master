import type { GrupoEnPantalla } from '@morphiqpos/contracts'

import type { Categoria, Grupo } from './menu'

// CÓMO SE CONOCEN AQUÍ LAS SECCIONES Y LOS GRUPOS DE UN NEGOCIO, que llegan del servidor con su id y su nombre. Lo usan el punto de
// venta (site/datos/traducir-orden.ts) y el teléfono del comensal (portal/datos/traducir.ts): una sección tiene el mismo color en los dos.

export const parecido = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Las secciones que la pantalla ya conoce traen su color y su empaque: se reconocen por cómo se llaman. */
const CONOCIDAS: readonly (readonly [Categoria, RegExp])[] = [
  ['entradas', /^(entradas?|botanas?|antojitos|para (empezar|compartir))$/],
  ['brasa', /^(de la |a la |las )?(brasas?|parrilla|carnes?|cortes)$/],
  ['mar', /^(del )?(mar|mariscos|pescados?( y mariscos)?)$/],
  ['tacos', /^tacos\b/],
  ['postres', /^(postres?|dulces?)$/],
  ['bebidas', /^(bebidas?|barra|cocteles|cervezas|vinos)\b/],
]

/** `ya`: cómo se le venía diciendo a cada una. Mientras se edita no cambia, aunque se llame de otro modo o entre otra. */
export function seccionesDe(suyas: readonly { id: string; nombre: string }[], ya: ReadonlyMap<string, Categoria> = new Map()): readonly Categoria[] {
  const libres = new Map(CONOCIDAS)
  for (const { id } of suyas) if (ya.has(id)) libres.delete(ya.get(id)!)
  const porNombre = suyas.map(({ id, nombre }) => {
    if (ya.has(id)) return ya.get(id)
    const una = [...libres].find(([, suena]) => suena.test(parecido(nombre)))?.[0]
    if (una) libres.delete(una)
    return una
  })
  // Las demás toman un color que nadie esté usando (el de las bebidas no: es la que va en vaso) y, si se acaban, ninguno.
  libres.delete('bebidas')
  const sobran = [...libres.keys()]
  return porNombre.map((una, i) => una ?? sobran.shift() ?? (suyas[i].id as Categoria))
}

/** «Sin» sólo al principio: «Opciones sin gluten» no quita nada. Las demás, donde estén: «Ingredientes a quitar», «¿Qué no lleva?». */
const QUITA = /^sin\b|\b(quit|retir)|\bno (le |les |lo )?(pon|llev)/
const SUMA = /\b(extras?|agreg|anad|adicional)/
/** Con qué palabra se lee lo que se elige en un grupo, por cómo lo llamó el negocio. Si sirve para poner y para quitar, no se adivina. */
export const seLeeDe = (nombre: string): Grupo['seLee'] => {
  const n = parecido(nombre).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  if (QUITA.test(n)) return SUMA.test(n) ? undefined : 'sin'
  if (/^(extras?|agrega|adicional)/.test(n)) return 'extras'
  return /^(nivel de )?(picante|picor)/.test(n) ? 'picante' : undefined
}

/** «sin cebolla», «con aguacate», «picante bravo». Lo dicen igual todas las pantallas; si la opción ya trae su palabra, no se repite. */
export function conSuPalabra(como: string | undefined, nombre: string): string {
  const dice = nombre.toLowerCase()
  if (como === 'picante') return `picante ${dice}`
  if ((como !== 'sin' && como !== 'extras') || /^(sin|con)\b/.test(dice)) return dice
  // «Quitar: nada» no es «sin nada».
  if (como === 'sin' && /^(nada|ningun[oa]?)$/.test(parecido(nombre))) return 'con todo'
  return `${como === 'sin' ? 'sin' : 'con'} ${dice}`
}

export type GrupoDelMotor = Pick<GrupoEnPantalla, 'nombre' | 'tipo' | 'obligatorio' | 'minimo' | 'maximo'> & { opciones: readonly { id: string; nombre: string; precioCentavos: number }[] }
/** `dinero`: en qué lo quiere quien lo pide. El punto de venta, en pesos; el portal, en centavos. */
export function grupoDe(g: GrupoDelMotor, dinero: (centavos: number) => number): Grupo {
  const seLee = seLeeDe(g.nombre)
  const opciones = g.opciones.map((o) => ({ id: o.id, nombre: o.nombre, ...(o.precioCentavos !== 0 && { precio: dinero(o.precioCentavos) }) }))
  const comun = { nombre: g.nombre, opciones, ...(seLee && { seLee }) }
  const pide = Math.max(g.minimo ?? 0, g.obligatorio ? 1 : 0)
  const maximo = g.tipo === 'unica' ? 1 : (g.maximo ?? undefined)
  if (g.tipo === 'unica' && pide) return { ...comun, modo: 'una' }
  const minimo = Math.min(pide, maximo ?? Infinity)
  return { ...comun, modo: 'varias', ...(minimo > 0 && { minimo }), ...(maximo !== undefined && { maximo }), ...(maximo === 1 && !minimo && { opcional: true as const }) }
}

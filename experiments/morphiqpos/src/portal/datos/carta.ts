import { cartaViva, GRUPOS, MARCAS, type Categoria, type Opciones, type Platillo as DelMenu } from '~/data/menu'
import { parecido } from '~/data/secciones'

import { fotoDe } from './fotos'
import type { Grupo, Platillo } from './tipos'

// La carta que ve el comensal: la misma del punto de venta, en centavos y con sus grupos adentro.

const aCentavos = (pesos: number) => Math.round(pesos * 100)
const grupoDe = (id: keyof typeof GRUPOS): Grupo => ({ ...GRUPOS[id], id, opciones: GRUPOS[id].opciones.map((o) => (o.precio ? { ...o, precio: aCentavos(o.precio) } : { id: o.id, nombre: o.nombre })) })

export const cartaDelMenu = (platillos: readonly DelMenu[] = cartaViva()): readonly Platillo[] =>
  platillos.filter((p) => !p.baja && !p.oculto?.includes('mesa')).map(({ baja: _, medidas: __, oculto: ___, grupos, peso, ...p }) => ({ ...p, precio: aCentavos(p.precio), ...(peso && { peso: peso.unidad, nota: `${p.nota}. Precio por ${peso.unidad === 'g' ? 'kilo' : 'litro'}` }), foto: fotoDe(p.id), ...(grupos && { grupos: grupos.map(grupoDe) }) }))

/** Lo que se suma con un solo toque. */
export const opcionesDe = (p: Platillo): Opciones => opcionesLimpias(p, {})

/** Sólo lo que ese platillo ofrece: lo ajeno se cae y, donde hay que elegir una, siempre va una. */
export function opcionesLimpias(p: Platillo, o: Opciones): Opciones {
  const limpias: Opciones = {}
  for (const g of p.grupos ?? []) {
    const hay = [...new Set(o[g.id] ?? [])].filter((id) => g.opciones.some((x) => x.id === id))
    if (g.modo === 'varias') hay.length && (limpias[g.id] = hay.slice(0, g.maximo))
    else limpias[g.id] = [hay[0] ?? g.defecto ?? g.opciones[0].id]
  }
  return limpias
}

/** Donde se elige una: en una sola fila si caben en un teléfono sin apretarse; si no, en fichas de dos en dos, como los extras. */
export const cabeEnFila = (g: Grupo) => g.opciones.length <= 4 && g.opciones.reduce((s, x) => s + x.nombre.length, 0) <= 36

/** Los grupos obligatorios a los que les falta algo por elegir. */
export const faltaElegir = (p: Platillo, o: Opciones) => (p.grupos ?? []).filter((g) => (o[g.id]?.length ?? 0) < (g.minimo ?? 0)).map((g) => g.id)

/** El término siempre se pregunta, y también lo que hay que elegir y el negocio no dijo cuál es el de siempre. */
export const sePregunta = (p: Platillo) => !!p.grupos?.some((g) => g.id === 'termino' || (g.modo === 'una' && !g.defecto) || parecido(g.nombre) === 'termino')

/** Lo que se juntó antes de que cambiara la carta: ahora hay que elegirle algo, o se cobra por lo que pesa. Así no sale; no se elige por nadie. */
export const cambioEnLaCarta = (p: Platillo, o: Opciones) =>
  !!p.peso || (p.grupos ?? []).some((g) => g.opciones.filter((x) => o[g.id]?.includes(x.id)).length < (g.modo === 'varias' ? (g.minimo ?? 0) : 1))

/** Una pieza con sus extras. */
export const precioDe = (p: Platillo, o: Opciones) => (p.grupos ?? []).reduce((s, g) => s + g.opciones.reduce((x, op) => x + (op.precio && o[g.id]?.includes(op.id) ? op.precio : 0), 0), p.precio)

/** «Tres cuartos · con aguacate»: igual que lo dice Orden. Lo que es de siempre no se dice. */
export function resumenDe(p: Platillo, o: Opciones, nota?: string) {
  const partes: string[] = []
  for (const g of p.grupos ?? [])
    for (const x of g.opciones) {
      if (!o[g.id]?.includes(x.id)) continue
      const dice = x.nombre.toLowerCase()
      const como = g.seLee ?? g.id
      if (como === 'sin') partes.push(`sin ${dice}`)
      else if (como === 'extras') partes.push(`con ${dice}`)
      else if (como === 'picante') x.id !== g.defecto && partes.push(`picante ${dice}`)
      else partes.push(dice)
    }
  if (nota) partes.push(`«${nota}»`)
  const t = partes.join(' · ')
  return t && t[0].toUpperCase() + t.slice(1)
}

/** Sin acentos ni mayúsculas: «tuetano» encuentra «Tuétano». */
const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Lo que coincide con todas las palabras: primero por su nombre, luego por lo que lleva, su marca o su sección. */
export function busca(texto: string, carta: readonly Platillo[], secciones: Partial<Record<Categoria, string>> = {}): readonly Platillo[] {
  const palabras = llano(texto).split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  const pesa = (p: Platillo) => {
    const nombre = llano(p.nombre)
    const todo = llano([p.nombre, p.nota, secciones[p.categoria] ?? p.categoria, ...(p.marcas ?? []).map((m) => MARCAS[m])].join(' '))
    if (!palabras.every((x) => todo.includes(x))) return 0
    return 1 + palabras.filter((x) => nombre.includes(x)).length + (nombre.startsWith(palabras[0]) ? 1 : 0)
  }
  return carta.map((p) => [pesa(p), p] as const).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([, p]) => p)
}

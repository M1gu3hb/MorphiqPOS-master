import type { Mesa, Region } from './acomodo'

// P06 · Lo que se edita: pestañas, secciones y mesas.

/** Una pestaña: un piso, o una sección que se sacó aparte. `alto`: el plano crece hacia abajo cuando ya no cabe otra fila. */
export type Pestana = { id: string; nombre: string; alto: number }
export type Seccion = { id: string; nombre: string; pestana: string; barra?: boolean; apagada?: boolean }
export type Salon = { pestanas: readonly Pestana[]; secciones: readonly Seccion[]; mesas: readonly Mesa[] }

export const ALTO = 62
const BARRA = 9

/**
 * El lugar de cada sección en su pestaña. Una sola ocupa todo; con más, la primera va a la izquierda y las otras a la
 * derecha, y la barra abajo. Con Salón, Terraza y Barra da justo el plano de hoy.
 */
export function lugares(secciones: readonly Seccion[], alto: number): Record<string, Region> {
  const barra = secciones.find((s) => s.barra)
  const [primera, ...resto] = secciones.filter((s) => !s.barra)
  const piso = barra ? alto - 12 : alto
  const cada = piso / Math.max(1, resto.length)
  return Object.fromEntries([
    ...(primera ? [[primera.id, { x0: 1, y0: 1, x1: resto.length || barra ? 60 : 99, y1: alto }]] : []),
    ...resto.map((s, i) => [s.id, { x0: 62, y0: i ? i * cada + 4 : 1, x1: 100, y1: (i + 1) * cada }]),
    ...(barra ? [[barra.id, { x0: 64, y0: alto - 12, x1: 100, y1: alto - 12 + BARRA }]] : []),
  ])
}

export const deLaPestana = (s: Salon, id: string) => {
  const secciones = s.secciones.filter((x) => x.pestana === id)
  const alto = s.pestanas.find((p) => p.id === id)?.alto ?? ALTO
  return { secciones, alto, mesas: s.mesas.filter((m) => secciones.some((x) => x.id === m.zona)), lugar: lugares(secciones, alto) }
}

/** Lleva las mesas de una sección a su lugar nuevo, sin moverlas entre ellas. */
const mudar = (mesas: readonly Mesa[], id: string, de: Region, a: Region) => {
  const dx = (a.x0 + a.x1) / 2 - (de.x0 + de.x1) / 2
  return mesas.map((m) => (m.zona === id ? { ...m, x: m.x + Math.round(dx * 2) / 2, y: m.y + (a.y0 - de.y0) } : m))
}

/** Sacar una sección a su propia pestaña. */
export function sacar(s: Salon, id: string): Salon {
  const sec = s.secciones.find((x) => x.id === id)!
  const antes = deLaPestana(s, sec.pestana).lugar[id]
  const i = s.pestanas.findIndex((p) => p.id === sec.pestana)
  const pestanas = [...s.pestanas.slice(0, i + 1), { id, nombre: sec.nombre, alto: ALTO }, ...s.pestanas.slice(i + 1)]
  const secciones = s.secciones.map((x) => (x.id === id ? { ...x, pestana: id } : x))
  return { pestanas, secciones, mesas: mudar(s.mesas, id, antes, lugares(secciones.filter((x) => x.pestana === id), ALTO)[id]) }
}

export const siguiente = (mesas: readonly Mesa[]) => Math.max(0, ...mesas.map((m) => m.n)) + 1
export const conCuenta = (m: Mesa) => !['libre', 'reservada', 'fuera'].includes(m.estado)
export const comoSeLlama = (m: Mesa) => m.nombre ?? String(m.n)

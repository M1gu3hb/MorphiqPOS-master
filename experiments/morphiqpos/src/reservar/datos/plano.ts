import type { MesaDelMapa, Pestana, Seccion } from '~/data/mapa'

import { leerJson } from './disco'
import { CAMBIO_DE_DIA, type Pared } from './fechas'
import type { Ocupa } from './reglas'
import { MAPA_DE_MUESTRA, PISO_DE_MUESTRA } from './salon-de-muestra'
import type { Plano, ZonaDelPlano } from './tipos'

// EL MAPA DE MESAS, COMO LO VE LA PÁGINA: dónde está cada mesa y cuántos caben. Lo que pasa en ellas sólo sirve para saber si
// están ocupadas, y no sale de aquí. El mapa se lee como lo guarda el punto de venta, sin cargar nada de él.

const CLAVE_DEL_MAPA = 'morphiqpos-mapa'
/** Lo que el punto de venta abierto dice de sus mesas (site/libro-en-linea.ts). */
export const CLAVE_DEL_PISO = 'morphiqpos-reservas-piso'
type Disco = Pick<Storage, 'getItem'>

export type MapaLeido = Readonly<{ pestanas: readonly Pestana[]; secciones: readonly Seccion[]; mesas: readonly Omit<MesaDelMapa, 'mesero' | 'lados'>[] }>
/** Él ya lo revisó antes de guardarlo (data/mapa.ts); aquí sólo se cuida que se entienda. */
function leeMapa(x: unknown): MapaLeido | null {
  const son = (xs: unknown, textos: readonly string[], numeros: readonly string[] = []) => Array.isArray(xs) && xs.every((v) => !!v && textos.every((k) => typeof v[k] === 'string') && numeros.every((k) => Number.isFinite(v[k])))
  const g = (x ?? {}) as MapaLeido
  return son(g.pestanas, ['id', 'nombre'], ['alto']) && son(g.secciones, ['id', 'nombre', 'pestana']) && son(g.mesas, ['id', 'zona', 'forma'], ['n', 'sillas', 'x', 'y', 'w', 'h']) ? g : null
}
export const mapaDe = (d: Disco): MapaLeido => leeMapa(leerJson(d, CLAVE_DEL_MAPA)) ?? MAPA_DE_MUESTRA

type Region = Pick<ZonaDelPlano, 'x0' | 'y0' | 'x1' | 'y1'>
/** El lugar de cada sección en su piso, igual que en Mesas (`lugares`, en data/mapa.ts). La misma prueba cuida que den lo mismo. */
export function regiones(secciones: readonly Seccion[], alto: number): Readonly<Record<string, Region>> {
  const barra = secciones.find((s) => s.barra)
  const [primera, ...resto] = secciones.filter((s) => !s.barra)
  const deBarra = (barra?.fondo ?? 9) + 3
  const cada = Math.floor(((barra ? alto - deBarra : alto) / Math.max(1, resto.length)) * 2) / 2
  return {
    ...(primera && { [primera.id]: { x0: 1, y0: 1, x1: resto.length || barra ? 60 : 99, y1: alto } }),
    ...Object.fromEntries(resto.map((s, i) => [s.id, { x0: 62, y0: i ? i * cada + 4 : 1, x1: 100, y1: (i + 1) * cada }])),
    ...(barra && { [barra.id]: { x0: 64, y0: alto - deBarra, x1: 100, y1: alto - 3 } }),
  }
}

export function planoDe(m: MapaLeido): Plano {
  const abiertas = m.secciones.filter((s) => !s.apagada)
  const zonas = m.pestanas.flatMap((p) => {
    const donde = regiones(m.secciones.filter((s) => s.pestana === p.id), p.alto)
    return abiertas.filter((s) => s.pestana === p.id).map((s) => ({ id: s.id, nombre: s.nombre, piso: p.id, barra: !!s.barra, ...donde[s.id] }))
  })
  return {
    pisos: m.pestanas.filter((p) => zonas.some((z) => z.piso === p.id)).map(({ id, nombre, alto }) => ({ id, nombre, alto })),
    zonas,
    mesas: m.mesas.filter((x) => zonas.some((z) => z.id === x.zona)).map((x) => ({ id: x.id, nombre: x.nombre ?? String(x.n), zona: x.zona, forma: x.forma, sillas: x.sillas, x: x.x, y: x.y, w: x.w, h: x.h })),
  }
}

/** Lo que dura una mesa que ya se sentó, si nadie dice otra cosa. */
const SENTADOS = 90
const QUEDA_AL_MENOS = 30
export type DelPiso = Readonly<{ n: number; estado: string; minutos: number; comensales: number; reserva?: Readonly<{ hora: string; personas: number; enLinea?: string }> }>
/** Lo que ocupan ahora las mesas con gente, las que están fuera de servicio y las que la casa apartó para esta noche. */
export function ocupaDe(mesas: readonly DelPiso[], mapa: MapaLeido, ahora: Pared): readonly Ocupa[] {
  return mesas.flatMap((m): Ocupa[] => {
    const id = mapa.mesas.find((x) => x.n === m.n)?.id
    if (!id || m.estado === 'libre') return []
    const de = (desde: number, hasta: number, personas: number) => [{ mesa: id, dia: ahora.dia, desde, hasta, personas, enLinea: false }]
    if (m.estado === 'fuera') return de(0, 1440 + CAMBIO_DE_DIA, 0)
    if (m.estado === 'reservada') {
      // La que entró en línea ya la cuenta el libro.
      if (m.reserva?.enLinea) return []
      const [h, min] = (m.reserva?.hora ?? '').split(':').map(Number)
      if (!Number.isInteger(h) || !Number.isInteger(min)) return []
      const a = h * 60 + min
      // Las 00:30 de esta noche van después de las 23:59.
      const desde = a < CAMBIO_DE_DIA ? a + 1440 : a
      return de(desde, desde + SENTADOS, m.reserva!.personas)
    }
    const desde = ahora.min - m.minutos
    return de(desde, Math.max(desde + SENTADOS, ahora.min + QUEDA_AL_MENOS), m.comensales)
  })
}
/** Con el punto de venta abierto, lo que él dice; si no, el salón de ejemplo. */
export function pisoDe(d: Disco, mapa: MapaLeido, ahora: Pared): readonly Ocupa[] {
  const x = leerJson(d, CLAVE_DEL_PISO) as { dia?: unknown; mesas?: unknown } | null
  const suyas = x?.dia === ahora.dia && Array.isArray(x.mesas) ? (x.mesas as DelPiso[]) : null
  return ocupaDe(suyas ?? PISO_DE_MUESTRA, mapa, ahora)
}

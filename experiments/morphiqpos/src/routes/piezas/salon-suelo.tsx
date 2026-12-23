import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import type { Region } from '~/data/acomodo'
import { ALTO } from '~/data/mapa'
import { estadoVisual, PLANO, type Mesa } from '~/data/salon'
import type { Seccion } from '~/site/mapa'

// EL SUELO DEL PLANO: los rótulos de las secciones, su raya, el mueble de la barra y el contorno de las mesas unidas. Lo
// usan la pantalla de Mesas y el editor (P06), para que el plano sea el mismo en las dos.

/** De puntos del plano a su lugar en `.a-plano`, que siempre mide 100 por 62: lo que creció se sale por abajo. */
const alto = (v: number) => `${Number(((v / ALTO) * 100).toFixed(3))}%`
export const enPlano = (x: number, y: number, w?: number, h?: number): CSSProperties => ({ left: `${x}%`, top: alto(y), ...(w !== undefined && { width: `${w}%` }), ...(h !== undefined && { height: alto(h) }) })
export const enRegion = (r: Region) => enPlano(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)

/** Lo que mide a lo alto la caja del plano, si creció. Va en la que lo envuelve: `.a-plano` no cambia de medida. */
export const altoDelPlano = (puntos: number): CSSProperties | undefined => (puntos > ALTO ? { aspectRatio: `100 / ${puntos}` } : undefined)

export type Rotulo = (s: Seccion, style: CSSProperties, className?: string) => ReactNode

export function Suelo({ secciones, lugar, alto: puntos, rotulo, sinNombreSiSola, sinMueble }: { secciones: readonly Seccion[]; lugar: Record<string, Region>; alto: number; rotulo: Rotulo; /** Con una sola sección su nombre ya lo dice la pestaña. */ sinNombreSiSola?: boolean; sinMueble?: boolean }) {
  const barra = secciones.find((s) => s.barra)
  const [primera, ...resto] = secciones.filter((s) => !s.barra)
  const conNombre = !(sinNombreSiSola && secciones.length === 1)
  // La raya llega hasta la fila de la barra; sin barra, casi hasta abajo.
  const raya = (barra ? lugar[barra.id].y0 - 4.12 : puntos - 2.48) - 1.24
  return (
    <>
      {primera && conNombre && rotulo(primera, { left: 0, top: '-1.75rem' })}
      {resto.map((s, i) => rotulo(s, i ? { ...enPlano(64, lugar[s.id].y0), translate: '0 -100%' } : { left: '64%', top: '-1.75rem' }))}
      {resto.length > 0 && <span aria-hidden className="absolute top-[2%] left-[61%] w-px bg-raya" style={{ height: alto(raya) }} />}
      {/* Su rótulo va en el eje de la barra, pegado a su arranque: nombra el mueble, no la fila de bancos. */}
      {barra && conNombre && rotulo(barra, { right: '36.75%', top: alto(puntos - 2.232) }, '-translate-y-1/2')}
      {barra && !sinMueble && <span aria-hidden className="a-hundido absolute left-[64.5%] h-[5%] w-[35%] rounded-full" style={{ top: alto(puntos - 3.596) }} />}
    </>
  )
}

type ParUnido = { key: string; caja: { left: string; top: string; width: string; height: string }; puente: { left: string; top: string; width: string; height: string } }

const SALIDA_UNIDAS = 240
/** Lo más que mide un puente, en puntos: más o menos una mesa. */
const PUENTE = 10

/** Están una junto a la otra, a la par y sin nadie en medio. Si no, no hay puente que dibujar: cada una lleva su eslabón. */
function vecinas(a: Mesa, b: Mesa, mesas: readonly Mesa[]) {
  const [dx, dy] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)]
  const [w, h] = [(a.w + b.w) / 2, (a.h + b.h) / 2]
  const aLaPar = dx >= dy ? dx - w <= PUENTE && dy < Math.min(a.h, b.h) * 0.3 : dy - h <= PUENTE && dx < Math.min(a.w, b.w) * 0.3
  if (!aLaPar) return false
  const [x0, x1] = [Math.min(a.x - a.w / 2, b.x - b.w / 2), Math.max(a.x + a.w / 2, b.x + b.w / 2)]
  const [y0, y1] = [Math.min(a.y - a.h / 2, b.y - b.h / 2), Math.max(a.y + a.h / 2, b.y + b.h / 2)]
  return !mesas.some((m) => m.n !== a.n && m.n !== b.n && m.x + m.w / 2 > x0 && m.x - m.w / 2 < x1 && m.y + m.h / 2 > y0 && m.y - m.h / 2 < y1)
}

/** Las que ya tienen su puente dibujado. */
export const conPuente = (mesas: readonly Mesa[]) => new Set(paresUnidos(mesas).flatMap((p) => p.key.split('-').map(Number)))

/** La geometría (en % del plano) del contorno común y del puente de cada par de mesas unidas. */
function paresUnidos(mesas: readonly Mesa[]): ParUnido[] {
  const pad = 1.7
  const sale = (m: Mesa) => (m.forma === 'larga' ? m.w * 0.47 : m.forma === 'banco' ? m.w * 0.43 : m.w * 0.355)
  const px = (u: number) => `${(u / PLANO.ancho) * 100}%`
  const py = (u: number) => `${(u / PLANO.alto) * 100}%`
  const vistos = new Set<string>()
  return mesas
    .filter((m) => estadoVisual(m) === 'unida' && m.unidaCon !== undefined)
    .flatMap((m) => {
      const con = mesas.find((x) => x.n === m.unidaCon)
      if (!con || estadoVisual(con) !== 'unida') return []
      // Cada par una vez: las dos se señalan. En un grupo de tres, la tercera señala a la que trae la cuenta y ésta a otra.
      const [a, b] = m.n < con.n ? [m, con] : [con, m]
      if (vistos.has(`${a.n}-${b.n}`)) return []
      vistos.add(`${a.n}-${b.n}`)
      if (!vecinas(a, b, mesas)) return []
      const x0 = Math.min(a.x - a.w / 2, b.x - b.w / 2) - pad
      const x1 = Math.max(a.x + a.w / 2, b.x + b.w / 2) + pad
      const y0 = Math.min(a.y - a.h / 2, b.y - b.h / 2) - pad
      const y1 = Math.max(a.y + a.h / 2, b.y + b.h / 2) + pad
      const horizontal = Math.abs(a.x - b.x) >= Math.abs(a.y - b.y)
      const [p, q] = horizontal ? (a.x < b.x ? [a, b] : [b, a]) : a.y < b.y ? [a, b] : [b, a]
      const puente = horizontal
        ? { left: px(p.x + sale(p) - 0.4), top: py(p.y - 0.85), width: px(q.x - sale(q) - (p.x + sale(p)) + 0.8), height: py(1.7) }
        : { left: px(p.x - 0.85), top: py(p.y + sale(p) - 0.4), width: px(1.7), height: py(q.y - sale(q) - (p.y + sale(p)) + 0.8) }
      return [{ key: `${a.n}-${b.n}`, caja: { left: px(x0), top: py(y0), width: px(x1 - x0), height: py(y1 - y0) }, puente }]
    })
}

/**
 * El contorno común y el puente de dos mesas unidas, por debajo de las mesas. Al separarlas, el par no se quita de golpe:
 * se queda un momento con `data-sale` y se cierra hacia el centro (la inversa de su entrada, partes/mesas.css).
 */
export function Unidas({ mesas, apagadas }: { mesas: readonly Mesa[]; apagadas: boolean }) {
  const actuales = useMemo(() => paresUnidos(mesas), [mesas])
  const [previos, setPrevios] = useState(actuales)
  const [salen, setSalen] = useState<readonly ParUnido[]>([])
  // Se calcula al renderizar (no en un efecto) para que el par que se va siga montado en ESE mismo cuadro:
  // el elemento es el mismo y la transición de salida corre; si se quitara y se volviera a poner, no habría nada que animar.
  if (previos !== actuales) {
    const vivas = new Set(actuales.map((p) => p.key))
    const idos = previos.filter((p) => !vivas.has(p.key))
    setPrevios(actuales)
    setSalen((s) => [...s.filter((p) => !vivas.has(p.key) && !idos.some((i) => i.key === p.key)), ...idos])
  }
  useEffect(() => {
    if (!salen.length) return
    const t = window.setTimeout(() => setSalen((s) => s.filter((p) => !salen.includes(p))), SALIDA_UNIDAS + 80)
    return () => window.clearTimeout(t)
  }, [salen])
  const vivas = new Set(actuales.map((p) => p.key))
  // Una sola lista con llave estable: el mismo elemento pasa de «unido» a «sale» y la transición corre.
  const todos = [...actuales, ...salen.filter((p) => !vivas.has(p.key))].sort((x, y) => (x.key < y.key ? -1 : 1))
  return (
    <>
      {todos.map((par) => {
        const sale = !vivas.has(par.key)
        return (
          <span key={par.key} aria-hidden className="contents">
            <span className="a-unidas" data-sale={sale ? '' : undefined} data-apagada={apagadas ? '' : undefined} style={par.caja} />
            <span className="a-puente" data-sale={sale ? '' : undefined} data-apagada={apagadas ? '' : undefined} style={par.puente} />
          </span>
        )
      })}
    </>
  )
}

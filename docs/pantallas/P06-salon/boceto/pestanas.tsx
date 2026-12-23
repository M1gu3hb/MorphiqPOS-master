import { Add01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

import { cx, Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'

import type { Mesa } from './acomodo'
import type { Dedo } from './casos'
import type { Pestana } from './salon'

// P06 · Las pestañas (pisos y secciones que se sacaron aparte) y lo que vuela con el dedo entre ellas y el plano.

/** En la pantalla de todos los días: cuántas mesas piden algo en el piso que no se ve. */
export const conPendientes = (nombre: string, pide: number): ReactNode =>
  pide ? (
    <>
      {nombre}
      <b className="sl-pide" aria-label={`, ${pide} por atender`}>
        {pide}
      </b>
    </>
  ) : (
    nombre
  )

export function Pestanas({ pestanas, valor, alCambiar, alNueva, ranura, seVa, escribe }: { pestanas: readonly Pestana[]; valor: string; alCambiar: (id: string) => void; alNueva: () => void; /** El hueco que se abre para la sección que llega. */ ranura?: string; seVa?: string; escribe?: ReactNode }) {
  const hay = pestanas.length > 1 || ranura
  return (
    <div className="sl-pestanas">
      {hay && (
        <span className={cx('sl-pestanas-riel', Boolean(escribe) && 'sl-pestanas-escribe')}>
          <Segmentado etiqueta="Piso" talla="md" opciones={pestanas.map((p) => ({ value: p.id, label: p.id === seVa ? <span className="opacity-30">{p.nombre}</span> : p.id === valor && escribe ? escribe : p.nombre }))} valor={valor} alCambiar={alCambiar} />
          {ranura && <span className="sl-ranura">{ranura}</span>}
        </span>
      )}
      {hay ? (
        <button type="button" className="a-redondo sl-mas" aria-label="Agregar un piso" onClick={alNueva}>
          <Ico icon={Add01Icon} size={18} />
        </button>
      ) : (
        <Boton tono="secundario" antes={Add01Icon} onClick={alNueva}>
          Piso
        </Boton>
      )}
    </div>
  )
}

/** El centro de algo de la pantalla, para poner encima lo que va con el dedo. */
function useCentro(en: string | undefined) {
  const [p, setP] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (!en) return setP(null)
    const mide = () => {
      const visible = [...document.querySelectorAll(en)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)
      if (visible) setP({ x: visible.left + visible.width / 2, y: visible.top + visible.height / 2 })
    }
    mide()
    const id = setInterval(mide, 200)
    return () => clearInterval(id)
  }, [en])
  return p
}

const enPunto = (p: { x: number; y: number }, dx = 0, dy = 0): CSSProperties => ({ left: p.x + dx, top: p.y + dy })

/** La yema del dedo, para las imágenes. */
export function Yema({ dedo }: { dedo?: Dedo }) {
  const p = useCentro(dedo?.en)
  return p && dedo ? <span aria-hidden className="sl-dedo" style={enPunto(p, dedo.dx, dedo.dy)} /> : null
}

/** La sección que va en el dedo: su nombre y sus mesas en chico. */
export function SeccionQueVuela({ nombre, mesas, sobre }: { nombre: string; mesas: readonly Mesa[]; sobre: string }) {
  const p = useCentro(sobre)
  const x0 = Math.min(...mesas.map((m) => m.x - m.w / 2))
  const y0 = Math.min(...mesas.map((m) => m.y - m.h / 2))
  const ancho = Math.max(...mesas.map((m) => m.x + m.w / 2)) - x0
  const alto = Math.max(...mesas.map((m) => m.y + m.h / 2)) - y0
  if (!p) return null
  return (
    <span aria-hidden className="sl-vuela" style={enPunto(p, 4, 14)}>
      <span className="a-etiqueta">{nombre}</span>
      <span className="sl-mini" style={{ aspectRatio: `${ancho} / ${alto}` }}>
        {mesas.map((m) => (
          <i key={m.n} data-forma={m.forma} style={{ left: `${((m.x - x0) / ancho) * 100}%`, top: `${((m.y - y0) / alto) * 100}%`, width: `${((m.w * 0.72) / ancho) * 100}%`, aspectRatio: `${m.w} / ${m.h}` }} />
        ))}
      </span>
    </span>
  )
}

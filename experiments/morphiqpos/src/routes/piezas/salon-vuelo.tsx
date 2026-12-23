import type { Mesa } from '~/data/acomodo'
import { cx, vars } from '~/ui/base'
import { MesaObjeto } from '~/ui/mesa'

import type { Gesto } from './salon-gestos'

// LO QUE VA EN EL DEDO: la mesa, la silla o la sección entera en chico. Vive encima de todo y no se puede tocar.

/** Las mesas de una sección, en chico. */
function EnChico({ nombre, mesas }: { nombre: string; mesas: readonly Mesa[] }) {
  const x0 = Math.min(...mesas.map((m) => m.x - m.w / 2))
  const y0 = Math.min(...mesas.map((m) => m.y - m.h / 2))
  const ancho = Math.max(...mesas.map((m) => m.x + m.w / 2)) - x0
  const alto = Math.max(...mesas.map((m) => m.y + m.h / 2)) - y0
  return (
    <span className="sl-hoja">
      <span className="a-etiqueta">{nombre}</span>
      {mesas.length > 0 && (
        <span className="sl-mini" style={{ aspectRatio: `${ancho} / ${alto}` }}>
          {mesas.map((m) => (
            <i key={m.n} data-forma={m.forma} style={{ left: `${((m.x - x0) / ancho) * 100}%`, top: `${((m.y - y0) / alto) * 100}%`, width: `${((m.w * 0.72) / ancho) * 100}%`, aspectRatio: `${m.w} / ${m.h}` }} />
          ))}
        </span>
      )}
    </span>
  )
}

export function Vuelo({ gesto, seccion, alMontar }: { gesto: Gesto | null; /** La que se saca o se junta. */ seccion?: { nombre: string; mesas: readonly Mesa[] }; alMontar: (el: HTMLElement | null) => void }) {
  if (!gesto || gesto.tipo === 'crece') return null
  return (
    <div ref={alMontar} aria-hidden inert className="sl-vuelo">
      {gesto.tipo === 'mueve' && <MesaObjeto mesa={gesto.mesa} className={cx('sl-suelta', gesto.sobre ? 'sl-a-pestana' : !gesto.vista && 'sl-fuera')} style={vars({ '--a-mesa-u': `${gesto.u}px` })} />}
      {gesto.tipo === 'silla' && <i className="sl-silla-va" style={{ width: gesto.u * 3.3, height: gesto.u * 1.1, rotate: `${gesto.a * 90}deg` }} />}
      {(gesto.tipo === 'saca' || gesto.tipo === 'junta') && seccion && <EnChico {...seccion} />}
    </div>
  )
}

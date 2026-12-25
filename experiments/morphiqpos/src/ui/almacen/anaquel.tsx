import { useAlmacen } from '~/site/almacen'
import type { InsumoDelAlmacen } from '~/data/almacen'

import { cx } from '../base'
import { cuantoQueda } from './dicho'
import { Envase } from './envase'

/** Una repisa con sus envases parados encima. Lo que queda se ve antes de leerlo; la etiqueta lo dice con número. */
export function Anaquel({ nombre, insumos, hoy, elegido, alTocar }: { nombre: string; insumos: readonly InsumoDelAlmacen[]; hoy: number; elegido?: string | null; alTocar: (id: string) => void }) {
  const a = useAlmacen()
  if (!insumos.length) return null
  return (
    <section>
      <h3 className="a-etiqueta">{nombre}</h3>
      <ul className="a-anaquel">
        {insumos.map((i) => {
          const q = cuantoQueda(a, i, hoy)
          return (
            <li key={i.id} data-nivel={q.nivel}>
              <button type="button" onClick={() => alTocar(i.id)} aria-pressed={elegido === i.id} className="a-anaquel-cosa press">
                <span className="a-anaquel-lugar">
                  <Envase i={i} />
                </span>
                <span className="a-anaquel-etiqueta">
                  <span className="block text-[0.875rem] font-medium text-balance">{i.nombre}</span>
                  <span className="block truncate text-[0.8125rem] tabular-nums">{q.hay}</span>
                  <span className={cx('block truncate text-[0.8125rem]', q.nivel === 'nada' ? 'text-mal' : q.nivel === 'poco' ? 'text-alerta' : 'text-suave')}>{q.dura || ' '}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

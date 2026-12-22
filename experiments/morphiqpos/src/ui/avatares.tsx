import { Add01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { momento } from '~/momentos'

import { cx, Ico } from './base'
import { avisar } from './aviso'
import type { Categoria } from '~/data/menu'
import type { Forzar } from './superficies-base'

// Los meseros del turno: iniciales sobre círculos con color, encimados. «>>» muestra a los que no caben
// y «+» suma a uno del equipo. Los colores salen de los de categoría (`data-categoria`), así que en claro y en
// oscuro la tinta de las iniciales ya viene probada contra su fondo.

export type Persona = { nombre: string; iniciales: string; cat: Categoria }

export function Avatares({
  equipo,
  pool = [],
  cabe = 4,
  cargando,
  deshabilitado,
  forzar,
  etiqueta = 'Meseros del turno',
}: {
  equipo: readonly Persona[]
  /** Quienes se pueden sumar con «+». */
  pool?: readonly Persona[]
  /** Cuántos se ven antes del «>>». */
  cabe?: number
  cargando?: boolean
  deshabilitado?: boolean
  /** Fuerza «encima» o «presionado» en los dos botones (para la muestra). */
  forzar?: Forzar
  etiqueta?: string
}) {
  const [lista, setLista] = useState(equipo)
  const [abierta, setAbierta] = useState(false)
  const quedan = pool.filter((p) => !lista.some((l) => l.nombre === p.nombre))
  const ocultos = Math.max(0, lista.length - cabe)
  const vistos = abierta ? lista : lista.slice(0, cabe)

  if (cargando)
    return (
      <div role="status" className="s-avatares" data-cargando>
        <span className="sr-only">Cargando al equipo…</span>
        {[0, 1, 2, 3].map((j) => (
          <span key={j} aria-hidden className="s-avatar">
            <span className="a-hueso size-full rounded-full" />
          </span>
        ))}
      </div>
    )

  const suma = () => {
    const p = quedan[0]
    if (!p) return
    setLista((l) => [...l, p])
    setAbierta(true)
    momento('entraTurno')
    avisar({ titulo: `${p.nombre} entró al turno`, tono: 'bien', icono: Tick02Icon })
  }

  return (
    <div className="s-avatares" role="group" aria-label={`${etiqueta}: ${lista.length}`} data-deshabilitado={deshabilitado ? '' : undefined}>
      <ul className="contents">
        {vistos.map((p) => (
          <li key={p.nombre} className="s-avatar" data-categoria={p.cat} title={p.nombre}>
            <span aria-hidden>{p.iniciales}</span>
            <span className="sr-only">{p.nombre}</span>
          </li>
        ))}
      </ul>
      {ocultos > 0 && (
        <button
          type="button"
          className={cx('s-avatar s-avatar-b')}
          data-forzar={forzar}
          aria-expanded={abierta}
          aria-label={abierta ? 'Mostrar menos meseros' : `Mostrar ${ocultos} ${ocultos === 1 ? 'mesero más' : 'meseros más'}`}
          disabled={deshabilitado}
          onClick={() => setAbierta((a) => !a)}
        >
          <span aria-hidden className="s-dobles" data-abierta={abierta ? '' : undefined}>
            »
          </span>
        </button>
      )}
      <button type="button" className="s-avatar s-avatar-b s-avatar-mas" data-forzar={forzar} aria-label={quedan[0] ? `Sumar a ${quedan[0].nombre} al turno` : 'Todo el equipo ya está en el turno'} disabled={deshabilitado || quedan.length === 0} onClick={suma}>
        <Ico icon={Add01Icon} size={19} stroke={1.9} />
      </button>
    </div>
  )
}

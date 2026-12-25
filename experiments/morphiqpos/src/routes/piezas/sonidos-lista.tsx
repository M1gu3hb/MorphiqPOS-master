import { PlayIcon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'

import { GRUPOS_MOMENTO, MOMENTO_IDS, MOMENTOS, type MomentoId } from '~/momentos'
import { usePrefs } from '~/site/prefs'
import { BIBLIOTECA } from '~/sonido/biblioteca'
import { sonidoDe } from '~/sonido/mapa'
import { Ico } from '~/ui/base'

import type { Sonidos } from './sonidos-estado'

// TODOS LOS MOMENTOS, por grupo, con lo que suena en cada uno. Tocar uno lo oye y lo elige; las flechas recorren.

/** La luz de la elegida viaja de una a otra. */
function useLuz(id: MomentoId) {
  const lista = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const caja = lista.current
    const suya = caja?.querySelector<HTMLElement>(`[data-momento=${id}]`)?.parentElement
    if (!caja || !suya) return
    const pone = () => {
      caja.style.setProperty('--luz-y', `${suya.offsetTop}px`)
      caja.style.setProperty('--luz-alto', `${suya.offsetHeight}px`)
    }
    pone()
    const mide = new ResizeObserver(pone)
    mide.observe(caja)
    return () => mide.disconnect()
  }, [id])
  // A la vista, sin mover la página: sólo su lista.
  useEffect(() => {
    const caja = lista.current?.closest<HTMLElement>('.sn-lista')
    const suya = lista.current?.querySelector<HTMLElement>(`[data-momento=${id}]`)
    if (!caja || !suya || caja.scrollHeight <= caja.clientHeight) return
    const [c, r] = [caja.getBoundingClientRect(), suya.getBoundingClientRect()]
    const falta = r.top < c.top + 56 ? r.top - c.top - 56 : r.bottom > c.bottom - 20 ? r.bottom - c.bottom + 20 : 0
    if (falta) caja.scrollBy({ top: falta })
  }, [id])
  return lista
}
export function Lista({ s, alAbrir }: { s: Sonidos; alAbrir: (id: MomentoId, conTeclas: boolean) => void }) {
  const { teclado } = usePrefs()
  const lista = useLuz(s.id)
  const teclas = (ev: KeyboardEvent<HTMLElement>, id: MomentoId) => {
    const i = MOMENTO_IDS.indexOf(id)
    const a = ev.key === 'ArrowDown' ? i + 1 : ev.key === 'ArrowUp' ? i - 1 : ev.key === 'Home' ? 0 : ev.key === 'End' ? MOMENTO_IDS.length - 1 : null
    const otro = a === null ? undefined : MOMENTO_IDS[a]
    if (a === null) return
    ev.preventDefault()
    if (!otro) return
    s.al.ir(otro)
    lista.current?.querySelector<HTMLElement>(`[data-momento=${otro}]`)?.focus({ preventScroll: true })
  }
  return (
    <div ref={lista} className="sn-grupos">
      <span aria-hidden className="sn-luz" />
      {GRUPOS_MOMENTO.map((g) => (
        <section key={g.id} aria-label={g.nombre}>
          <h3>{g.nombre}</h3>
          <ul>
            {MOMENTO_IDS.filter((id) => MOMENTOS[id].grupo === g.id).map((id) => {
              const { titulo } = MOMENTOS[id]
              const suena = BIBLIOTECA[sonidoDe(id, s.familia, teclado, s.aMano).receta].nombre
              const aMano = s.aMano[id] !== undefined
              return (
                <li key={id} data-a-mano={aMano ? '' : undefined}>
                  <button type="button" className="sn-oir" data-sonido="ninguno" tabIndex={-1} aria-label={`Oír «${titulo}»`} onClick={() => s.al.oirMomento(id)}>
                    <Ico icon={PlayIcon} size={15} />
                  </button>
                  <button
                    type="button"
                    className="sn-fila"
                    data-momento={id}
                    data-sonido="ninguno"
                    aria-pressed={id === s.id}
                    tabIndex={id === s.id ? 0 : -1}
                    onClick={(ev) => alAbrir(id, ev.detail === 0)}
                    onKeyDown={(ev) => teclas(ev, id)}
                  >
                    <strong>{titulo}</strong>
                    <span key={suena}>{suena}</span>
                    <i aria-hidden />
                    {aMano && <span className="sr-only">, a mano</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

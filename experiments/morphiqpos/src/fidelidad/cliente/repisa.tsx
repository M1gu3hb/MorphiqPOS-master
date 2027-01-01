import { cx, vars } from '~/portal/base'

import type { Avance } from '../datos/vista'
import { miles } from '../cara/palabras'
import { Premio } from '../premios'
import { caminoDe, type EnCamino } from './camino'

// LA REPISA: los premios parados en su lugar, y lo andado hasta ellos. El que sigue es el grande.

export function diceEnRepisa({ premio, estado }: EnCamino, como: Avance['como']): string {
  if (estado === 'ya') return 'Ya ganado'
  if (estado === 'dado') return 'Ya canjeado'
  return como === 'puntos' ? `${miles(premio.en)} puntos` : `${premio.en} ${premio.en === 1 ? 'visita' : 'visitas'}`
}

/** Con esto, a un premio le tocan dos renglones y la repisa le hace lugar. */
const seParte = (letras: number, premios: number) => letras > (premios <= 2 ? 20 : premios === 3 ? 13 : 8)
export function Repisa({ a }: { a: Avance }) {
  const { premios, va, pasos } = caminoDe(a)
  if (!premios.length) return null
  return (
    <div className="rp" data-cuantos={premios.length} data-largo={premios.some((p) => seParte(p.premio.nombre.length, premios.length)) || undefined} style={vars({ '--va': (va / 100).toFixed(4) })}>
      <ul className="rp-premios" aria-label="Los premios">
        {premios.map((p) => (
          <li key={p.premio.id} data-estado={p.estado} data-grande={p.grande || undefined} style={vars({ '--x': `${p.x}%` })}>
            <span className="rp-cosa">
              <span className="rp-luz">
                <i className="rp-rayos" />
              </span>
              <Premio nombre={p.premio.nombre} />
            </span>
            <span className="rp-dice">
              <b>{p.premio.nombre}</b>
              <span>{diceEnRepisa(p, a.como)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="rp-tabla" aria-hidden>
        <i className={cx('rp-va', pasos.length > 0 && 'rp-delgado')} />
        {pasos.map((p, i) => (
          <i key={i} className="rp-paso" data-lleno={p.lleno || undefined} style={vars({ '--x': `${p.x}%`, '--turno': `${i * 40}ms` })} />
        ))}
      </div>
    </div>
  )
}

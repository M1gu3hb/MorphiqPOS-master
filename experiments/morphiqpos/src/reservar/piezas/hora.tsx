import { useEffect, useMemo, useState } from 'react'

import { momento } from '~/portal/momentos'
import { RuletaSuelta } from '~/ui/ruleta-suelta'

import type { HoraLibre, Min } from '../datos/tipos'
import { cx, enCalma, flechas } from '../base'
import { diceHora } from '../textos'

/** La que se propone: la más cercana a las ocho y media de las que hay. */
const CENA = 20 * 60 + 30
export const proponeHora = (horas: readonly HoraLibre[]) => horas.filter((h) => h.hay !== 'no').sort((a, b) => Math.abs(a.min - CENA) - Math.abs(b.min - CENA))[0]?.min ?? null

const CASILLAS = 12
/** La ruleta de Mesas, con las horas de ese día. Las llenas pasan apagadas y la rueda nunca se queda en ellas. */
export function Rueda({ horas, min, alPasar, alElegir, tanda }: { horas: readonly HoraLibre[]; min: Min; alPasar: (min: Min) => void; alElegir: (min: Min) => void; tanda: string }) {
  // Un hueco entre la última y la primera: ahí se nota dónde acaba la noche.
  const vuelta = Math.max(CASILLAS, horas.length + 1)
  const hay = (p: number) => !!horas[p] && horas[p].hay !== 'no'
  const valor = Math.max(0, horas.findIndex((h) => h.min === min))
  const [pasa, ponPasa] = useState<number | null>(null)
  const calma = useMemo(enCalma, [])
  useEffect(() => ponPasa(null), [tanda])
  const enCentro = horas[pasa ?? valor]
  const brinca = (hacia: 1 | -1) => {
    for (let i = valor + hacia; i >= 0 && i < horas.length; i += hacia)
      if (hay(i)) {
        momento('opcion')
        return alElegir(horas[i].min)
      }
  }
  return (
    <RuletaSuelta
      className="r-ruleta"
      valor={valor}
      vuelta={vuelta}
      texto={(p) => (horas[p] ? diceHora(horas[p].min) : '')}
      puede={hay}
      tanda={tanda}
      calma={calma}
      alBrincar={() => momento('opcion')}
      alPasar={(p) => {
        ponPasa(p)
        if (p !== null && horas[p]) alPasar(horas[p].min)
      }}
      alElegir={(p) => {
        ponPasa(null)
        if (horas[p]) alElegir(horas[p].min)
      }}
    >
      <div
        className="r-visor"
        role="slider"
        tabIndex={0}
        aria-label="Hora"
        aria-valuemin={0}
        aria-valuemax={horas.length - 1}
        aria-valuenow={valor}
        aria-valuetext={diceHora(min)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
          if (!d) return
          e.preventDefault()
          brinca(d)
        }}
      >
        <span data-no={enCentro && enCentro.hay === 'no' ? '' : undefined}>{enCentro ? diceHora(enCentro.min) : diceHora(min)}</span>
      </div>
    </RuletaSuelta>
  )
}

const TARDE = 18 * 60
/** Las horas en letras: para los diseños sin rueda. */
export function ListaDeHoras({ horas, min, alElegir, grande }: { horas: readonly HoraLibre[]; min: Min | null; alElegir: (min: Min) => void; grande?: boolean }) {
  const partes = [horas.filter((h) => h.min < TARDE), horas.filter((h) => h.min >= TARDE)].filter((p) => p.length)
  const primera = horas.find((h) => h.min === min && h.hay !== 'no') ?? horas.find((h) => h.hay !== 'no')
  return (
    <div className={cx('r-horas', grande && 'r-en-grande')} role="radiogroup" aria-label="Hora">
      {partes.map((parte) => (
        <div key={parte[0].min < TARDE ? 'comida' : 'cena'} role="none">
          {partes.length > 1 && !grande && <p>{parte[0].min < TARDE ? 'Comida' : 'Cena'}</p>}
          <div role="none">
            {parte.map((h) => (
              <button key={h.min} type="button" role="radio" aria-checked={h.min === min} tabIndex={h === primera ? 0 : -1} disabled={h.hay === 'no'} aria-label={h.hay === 'no' ? `${diceHora(h.min)}, lleno` : diceHora(h.min)} onKeyDown={flechas} onClick={() => (momento('opcion'), alElegir(h.min))}>
                {diceHora(h.min)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

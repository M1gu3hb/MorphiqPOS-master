import type { KeyboardEvent } from 'react'

import { momento } from '~/portal/momentos'

import { diaCompleto, nombreDelDia, nombreDelMes } from '../datos/fechas'
import type { Dia, DiaLibre } from '../datos/tipos'
import { vars } from '../base'
import { semanasDe, type Casilla } from '../semanas'

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const dice = (c: Pick<Casilla, 'dia' | 'hay' | 'hoy'>) => `${diaCompleto(c.dia)}${c.hoy ? ', hoy' : ''}${c.hay === 'lleno' ? ', lleno' : c.hay === 'cerrado' ? ', no abre' : ''}`

/** Las flechas van de día en día y de semana en semana, saltando lo que no se puede. */
function teclas(e: KeyboardEvent<HTMLElement>) {
  const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key]
  if (!paso) return
  e.preventDefault()
  const todos = [...e.currentTarget.closest('[data-dias]')!.querySelectorAll<HTMLButtonElement>('button[data-dia]')]
  for (let i = todos.indexOf(e.currentTarget as HTMLButtonElement) + paso; i >= 0 && i < todos.length; i += paso) if (todos[i].dataset.hay === 'si') return todos[i].focus()
}

export function Semanas({ dias, dia, alElegir }: { dias: readonly DiaLibre[]; dia: Dia | null; alElegir: (d: Dia) => void }) {
  const semanas = semanasDe(dias)
  const plano = semanas.flat()
  const donde = plano.findIndex((c) => c.dia === dia)
  const parada = donde >= 0 ? plano[donde].dia : plano.find((c) => c.hay === 'si')?.dia
  return (
    <div className="r-dias" data-dias="" role="group" aria-label="Día" style={vars({ '--semanas': semanas.length })}>
      <div className="r-letras" aria-hidden>
        {LETRAS.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
      <div className="r-semanas">
        {donde >= 0 && (
          <span aria-hidden className="r-gota" style={vars({ '--col': donde % 7, '--fila': Math.floor(donde / 7) })}>
            <i key={donde} />
          </span>
        )}
        {plano.map((c) =>
          c.hay === 'pasado' ? (
            <span key={c.dia} aria-hidden />
          ) : (
            <button key={c.dia} type="button" data-dia="" data-hay={c.hay} data-hoy={c.hoy ? '' : undefined} aria-pressed={c.dia === dia} aria-label={dice(c)} aria-disabled={c.hay !== 'si' || undefined} tabIndex={c.dia === parada ? 0 : -1} onKeyDown={teclas} onClick={() => c.hay === 'si' && (momento('opcion'), alElegir(c.dia))}>
              {c.mes && <small>{c.mes}</small>}
              <b>{c.n}</b>
              {c.hay === 'lleno' && <small>lleno</small>}
              {c.hoy && c.hay !== 'lleno' && <small>hoy</small>}
            </button>
          ),
        )}
      </div>
    </div>
  )
}

/** Los días en letras grandes, uno por renglón. */
export function ListaDeDias({ dias, dia, alElegir }: { dias: readonly DiaLibre[]; dia: Dia | null; alElegir: (d: Dia) => void }) {
  const parada = dia ?? dias.find((d) => d.hay === 'si')?.dia
  return (
    <div className="r-en-grande" data-dias="" role="group" aria-label="Día">
      {dias.map((d, i) => (
        <button key={d.dia} type="button" data-dia="" data-hay={d.hay} aria-pressed={d.dia === dia} aria-disabled={d.hay !== 'si' || undefined} aria-label={dice({ ...d, hoy: i === 0 })} tabIndex={d.dia === parada ? 0 : -1} onKeyDown={teclas} onClick={() => d.hay === 'si' && (momento('opcion'), alElegir(d.dia))}>
          {i === 0 ? 'hoy' : i === 1 ? 'mañana' : nombreDelDia(d.dia)} {i > 1 && <b>{Number(d.dia.slice(8))}</b>}
          <small>{d.hay === 'lleno' ? 'lleno' : d.hay === 'cerrado' ? 'no abre' : i < 2 || d.dia.endsWith('-01') ? `${Number(d.dia.slice(8))} de ${nombreDelMes(d.dia)}` : ''}</small>
        </button>
      ))}
    </div>
  )
}

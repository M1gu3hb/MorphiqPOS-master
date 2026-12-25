import { momento } from '~/portal/momentos'

import { nombreDelDia, numeroDelDia } from '../datos/fechas'
import type { Hilo } from '../usa-reserva'
import type { Paso } from '../pasos'
import { diceHora, dicePersonas } from '../textos'

/** Lo que ya escogió, en un renglón que va creciendo. Tocar una parte regresa a ella. */
export function Riel({ h, lugar }: { h: Hilo; lugar: string | null }) {
  const { b, vista, casa } = h
  const partes = [
    { paso: 'personas', dice: dicePersonas(b.personas), hay: true },
    { paso: 'dia', dice: b.dia && `${nombreDelDia(b.dia).slice(0, 3)} ${numeroDelDia(b.dia)}`, hay: !!b.dia },
    { paso: 'hora', dice: b.min !== null && diceHora(b.min), hay: b.min !== null },
    { paso: 'lugar', dice: lugar, hay: casa.elige !== 'asignan' && !!lugar && (!!b.lugar || b.cualquiera) },
  ] as const satisfies readonly { paso: Paso; dice: string | false | null; hay: boolean }[]
  return (
    <nav className="r-riel" aria-label="Tu reserva" data-ve={vista !== 'personas' && vista !== 'mia' ? '' : undefined} inert={vista === 'personas' || vista === 'mia'}>
      {partes
        .filter((p) => p.hay || p.paso === vista)
        .map((p) => (
          <button key={p.paso} type="button" aria-current={p.paso === vista ? 'step' : undefined} onClick={() => p.paso !== vista && (momento('opcion'), h.va(p.paso))}>
            <span key={String(p.dice)}>{p.dice || { dia: 'Día', hora: 'Hora', lugar: 'Lugar', personas: '' }[p.paso]}</span>
          </button>
        ))}
    </nav>
  )
}

import { useId, useRef, useState } from 'react'

import { momento } from '~/portal/momentos'
import { CampoTelefono } from '~/publico/campos'
import { dice } from '~/publico/pasos'
import { Privacidad } from '~/publico/privacidad'
import type { useComprobar } from '~/publico/usa-comprobar'

import type { Casa, Pregunta, Respuestas } from '../datos/tipos'
import { PIDE } from '../textos'

const CELEBRAN = ['Cumpleaños', 'Aniversario', 'Cita', 'Trabajo']

/** Quién eres. Lo que el negocio pregunta de más va después y nunca es obligatorio. */
export function Quien({ casa, nombre, respuestas, alCambiar, conocido, alOlvidar, c, falta }: { casa: Casa; nombre: string; respuestas: Respuestas; alCambiar: (c: { nombre?: string; respuestas?: Respuestas }) => void; conocido: { a: string } | null; alOlvidar: () => void; c: ReturnType<typeof useComprobar>; /** Le picó a reservar sin su nombre. */ falta: boolean }) {
  const [idNombre, mal, idOcasion] = [useId(), useId(), useId()]
  const pon = (p: Pregunta, t: string) => alCambiar({ respuestas: { ...respuestas, [p]: t } })
  const [abiertas, abre] = useState<readonly Pregunta[]>(() => casa.preguntas.filter((p) => p !== 'ocasion' && respuestas[p]))
  const nueva = useRef<Pregunta | null>(null)
  const sueltas = casa.preguntas.filter((p) => p !== 'ocasion')
  return (
    <div className="r-quien">
      <div className="r-campo" data-mal={falta || undefined}>
        <label htmlFor={idNombre}>Tu nombre</label>
        <input id={idNombre} name="nombre" autoComplete="name" autoCapitalize="words" enterKeyHint="next" maxLength={60} value={nombre} aria-invalid={falta || undefined} aria-describedby={falta ? `${idNombre}m` : undefined} onChange={(e) => alCambiar({ nombre: e.target.value })} />
        {falta && (
          <p id={`${idNombre}m`} role="alert" className="r-mal">
            Falta tu nombre.
          </p>
        )}
      </div>
      {conocido ? (
        <p className="r-conocido">
          <span>
            Tu teléfono termina en <b>{conocido.a}</b>
          </span>
          <button type="button" className="r-liga" onClick={alOlvidar}>
            Usar otro
          </button>
        </p>
      ) : (
        <div className="pu">
          <CampoTelefono valor={c.telefono} alCambiar={c.escribeTelefono} mal={!!c.mal} descrito={mal} ocupado={c.ocupado} />
          {c.mal && (
            <p id={mal} role="alert" className="pu-mal">
              {dice(c.mal)}
            </p>
          )}
        </div>
      )}
      {casa.preguntas.includes('ocasion') && (
        <fieldset className="r-ocasion">
          <legend id={idOcasion}>{PIDE.ocasion}</legend>
          <div>
            {CELEBRAN.map((x) => (
              <button key={x} type="button" aria-pressed={respuestas.ocasion === x} onClick={() => (momento('opcion'), pon('ocasion', respuestas.ocasion === x ? '' : x))}>
                {x}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {sueltas.map((p) =>
        abiertas.includes(p) ? (
          <div key={p} className="r-campo">
            <label htmlFor={`${idNombre}${p}`}>{PIDE[p]}</label>
            <input
              id={`${idNombre}${p}`}
              ref={(e) => {
                if (e && nueva.current === p) {
                  nueva.current = null
                  e.focus()
                }
              }}
              type={p === 'correo' ? 'email' : 'text'}
              autoComplete={p === 'correo' ? 'email' : 'off'}
              maxLength={140}
              value={respuestas[p] ?? ''}
              onChange={(e) => pon(p, e.target.value)}
            />
          </div>
        ) : null,
      )}
      <div className="r-mas">
        {sueltas
          .filter((p) => !abiertas.includes(p))
          .map((p) => (
            <button key={p} type="button" className="r-liga" onClick={() => ((nueva.current = p), abre([...abiertas, p]))}>
              {{ nota: 'Agregar una nota', alergias: 'Avisar de una alergia', correo: 'Dejar tu correo', ocasion: '' }[p]}
            </button>
          ))}
        <Privacidad negocio={casa.negocio.nombre} domicilio={casa.negocio.domicilio} contacto={casa.negocio.telefono} para="reserva" dias={casa.guardaDias} sinCodigo={casa.comprueba === false} />
      </div>
    </div>
  )
}

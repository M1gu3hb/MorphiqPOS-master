import { useState } from 'react'

import { Boton, vars } from './base'
import { TOPE } from './datos/esquema'
import type { Foto } from './datos/tipos'
import { momento } from './momentos'
import { PlatoDeTacos } from './plato'
import { loQueCambio } from './textos'

// ¿Cómo estuvo? Un plato: entre mejor estuvo, más vacío queda.

const NOTAS = ['Mal', 'Regular', 'Bien', 'Muy bien', 'Plato limpio'] as const
const DE_ENTRADA = 4

export function Valorar({ foto, pregunta, dicho, alEnviar, alVerCarta }: { foto: Foto; /** El negocio quiere saberlo. */ pregunta: boolean; dicho: string | null; alEnviar: (nota: number, comentario: string) => void; alVerCarta: () => void }) {
  const [n, setN] = useState<number>(DE_ENTRADA)
  const [comentario, setComentario] = useState('')
  const ya = foto.toca === 'gracias' || !pregunta
  // Pidieron justo cuando se cobraba: se queda dicho mientras sigan aquí.
  const noEntro = foto.dice?.que === 'cobrada' ? loQueCambio(foto) : null
  return (
    <main className="p-vista" data-vista="valorar">
      <div className="p-vista-rollo p-valora">
        {noEntro && (
          <p className="p-no-entro" role="alert">
            {noEntro}
          </p>
        )}
        <h2>{ya ? 'Gracias' : '¿Cómo estuvo?'}</h2>
        <PlatoDeTacos quedan={ya ? 0 : 5 - n} />
        {ya ? (
          <p className="p-nota-dicha">Vuelvan pronto.</p>
        ) : (
          <>
            <p className="p-nota-dicha" aria-hidden>
              {NOTAS[n - 1]}
            </p>
            <input
              className="p-riel"
              type="range"
              min={1}
              max={5}
              step={1}
              value={n}
              onChange={(e) => {
                momento('opcion')
                setN(+e.target.value)
              }}
              aria-label="Cómo estuvo"
              aria-valuetext={NOTAS[n - 1]}
              style={vars({ '--v': (n - 1) / 4 })}
            />
            <label className="p-campo">
              <span>{n <= 2 ? '¿Qué pasó?' : '¿Algo que quieras contarnos?'}</span>
              <textarea rows={3} maxLength={TOPE.comentario} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            </label>
          </>
        )}
      </div>
      <p className="p-dicho" data-suelto="" role="status">
        {dicho}
      </p>
      <footer className="p-vista-pie">
        {ya ? (
          <Boton ancho tono="secundario" onClick={alVerCarta}>
            Ver la carta
          </Boton>
        ) : (
          <Boton ancho onClick={() => alEnviar(n, comentario)}>
            Enviar
          </Boton>
        )}
      </footer>
    </main>
  )
}

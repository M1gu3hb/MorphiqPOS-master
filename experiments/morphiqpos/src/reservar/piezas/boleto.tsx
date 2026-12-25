import { encode } from 'uqr'

import { diaCompleto } from '../datos/fechas'
import type { Dia, Estado, Min } from '../datos/tipos'
import { diceHora, dicePersonas } from '../textos'

/** El folio en cuadritos. Sólo dice el folio: con él no se abre nada, se busca en el libro del restaurante. */
function Cuadritos({ de }: { de: string }) {
  const { data, size } = encode(de, { ecc: 'M', border: 0 })
  const d = data.flatMap((fila, y) => fila.map((si, x) => (si ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Código del folio ${de}`} shapeRendering="crispEdges">
      <path d={d} />
    </svg>
  )
}

/** El boleto. La mesa puesta se queda en su esquina (reservar.tsx). Mientras se llena es sólo el talón; al quedar, se abre completo con su folio. */
export function Boleto({ dia, min, personas, lugar, nombre, folio, estado }: { dia: Dia; min: Min; personas: number; lugar: string | null; nombre: string; folio: string | null; estado: Estado | null }) {
  const vale = estado === null || !['cancelada', 'rechazada', 'vencida', 'no-llego'].includes(estado)
  return (
    <div className="r-boleto" data-abierto={folio ? '' : undefined} data-vale={vale ? '' : undefined}>
      <div className="r-talon">
        <strong>{diceHora(min)}</strong>
        <span>{diaCompleto(dia)}</span>
        <p>
          <span>{dicePersonas(personas)}</span>
          {lugar && <span>{lugar}</span>}
        </p>
      </div>
      {folio && (
        <div className="r-folio">
          <Cuadritos de={folio} />
          <div>
            <span>A nombre de</span>
            <b>{nombre}</b>
            <span>Folio</span>
            <b className="r-letras-folio">{folio}</b>
          </div>
        </div>
      )}
    </div>
  )
}

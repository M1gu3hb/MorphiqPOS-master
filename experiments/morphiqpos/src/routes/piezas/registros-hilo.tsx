import { Cancel01Icon } from '@hugeicons/core-free-icons'

import { cuantoPaso, horaDe, type Suceso } from '~/data/registros'
import { mxn } from '~/data/restaurante'
import { verVenta } from '~/site/tickets'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'

/** Lo mismo, contado en orden: qué pasó primero, cuánto tardó y en qué acabó. */
export function SuHilo({ suyos, elegido, alCerrar, sinTitulo }: { suyos: readonly Suceso[]; elegido: Suceso; alCerrar?: () => void; sinTitulo?: boolean }) {
  const duro = suyos.length > 1 ? suyos.at(-1)!.minuto - suyos[0]!.minuto : 0
  const venta = suyos.find((x) => x.venta)?.venta
  return (
    <div className="re-suyo" key={elegido.hilo}>
      {!sinTitulo && (
        <h2>
          {elegido.de}
          <button type="button" className="a-menu-boton" data-redondo="" aria-label="Quitar" onClick={alCerrar}>
            <Ico icon={Cancel01Icon} size={18} />
          </button>
        </h2>
      )}
      <ol>
        {suyos.map((x, i) => {
          const paso = i ? x.minuto - suyos[i - 1]!.minuto : 0
          return (
            <li key={x.id} data-este={x.id === elegido.id ? '' : undefined}>
              {paso > 0 && <span className="re-paso">{cuantoPaso(paso)}</span>}
              <time>{horaDe(x.minuto)}</time>
              <p>
                {x.quien && <strong>{x.quien} </strong>}
                {x.dice}
                {x.pesos !== undefined && `\u00a0· ${mxn(Math.abs(x.pesos))}`}
                {x.detalle && <small>{x.detalle}</small>}
                {x.autorizo && x.autorizo !== x.quien && <small>Autorizó {x.autorizo}</small>}
                {x.ojo && <em>{x.ojo}</em>}
              </p>
            </li>
          )
        })}
      </ol>
      {duro > 0 && <p className="re-duro">En total, {cuantoPaso(duro)}.</p>}
      {venta && (
        <Boton tono="secundario" onClick={(e) => verVenta(venta, e.currentTarget)}>
          Ver su ticket
        </Boton>
      )}
    </div>
  )
}

/** Lo que conviene ver primero, sin tener que buscarlo. */
export function ParaMirar({ ojos, alElegir, sinTitulo }: { ojos: readonly Suceso[]; alElegir: (x: Suceso) => void; sinTitulo?: boolean }) {
  return (
    <div className="re-mirar">
      {!sinTitulo && <h2>{ojos.length ? 'Para mirar' : 'Nada raro por ahora'}</h2>}
      <ul>
        {ojos.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => alElegir(x)}>
              <time>{horaDe(x.minuto)}</time>
              <span>
                <em>{x.ojo}</em>
                <small>{[x.quien, x.dice].filter(Boolean).join(' ')}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

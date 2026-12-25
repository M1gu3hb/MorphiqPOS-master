import { esDeLlevar } from '~/data/llevar'
import { mxn } from '~/data/restaurante'
import { quedanPorCobrar, type Venta } from '~/data/tickets'
import { terminalRegresada } from '~/site/sesion'
import { cobrarla, verVentas } from '~/site/tickets'
import { Boton } from '~/ui/controles'

import { lugarDeVenta } from './tickets-estado'

/** Las que se enseñan una por una; las demás se ven en Ventas. */
const CABEN = 6

/** Lo que sigue abierto antes de cerrar, con su salida ahí mismo. Sin nada abierto, no ocupa lugar. `detiene`: es la última caja. */
export function SiguenAbiertas({ ventas, detiene }: { ventas: readonly Venta[]; detiene: boolean }) {
  const abiertas = ventas.filter((v) => v.estado === 'abierta')
  const regresar = ventas.flatMap((v) => v.devoluciones.filter((d) => !d.hecha && d.por.some((p) => p.metodo !== 'efectivo')).map((d) => ({ v, d })))
  if (!abiertas.length && !regresar.length) return null
  const bolsas = abiertas.filter((v) => esDeLlevar(v.mesa)).length
  const son = bolsas === 0 ? ['Sigue abierta 1 mesa', 'mesas'] : bolsas === abiertas.length ? ['Falta cobrar 1 bolsa', 'bolsas'] : ['', 'cuentas']
  return (
    <section className="ab" aria-label="Lo que sigue abierto">
      {abiertas.length > 0 && (
        <>
          <h2>
            {abiertas.length === 1 ? son[0] : `Siguen abiertas ${abiertas.length} ${son[1]}`} <span>· {mxn(quedanPorCobrar(abiertas))}</span>
          </h2>
          <ul>
            {abiertas.slice(0, CABEN).map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  className="ab-mesa"
                  aria-label={`Cobrar ${lugarDeVenta(v)}, ${mxn(quedanPorCobrar([v]))}`}
                  onClick={(e) => cobrarla(v, e.currentTarget)}
                >
                  <span>{lugarDeVenta(v)}</span>
                  <strong>{mxn(quedanPorCobrar([v]))}</strong>
                </button>
              </li>
            ))}
            {abiertas.length > CABEN && (
              <li>
                <Boton tono="secundario" talla="chico" onClick={(e) => verVentas('abiertas', e.currentTarget)}>
                  y {abiertas.length - CABEN} más
                </Boton>
              </li>
            )}
          </ul>
          <p className="a-etiqueta">{detiene ? 'Cóbralas para poder cerrar: ésta es la última caja abierta.' : 'Puedes cerrar: las cobra otra caja.'}</p>
        </>
      )}
      {regresar.map(({ v, d }) => (
        <div key={d.id} className="ab-regresar">
          <p>
            {v.folio}: {mxn(d.por.reduce((t, p) => t + (p.metodo === 'efectivo' ? 0 : p.monto), 0))} por regresar en la terminal.
          </p>
          <Boton tono="secundario" talla="chico" onClick={() => terminalRegresada(d.id)}>
            Ya se regresó
          </Boton>
        </div>
      ))}
    </section>
  )
}

import { mxn } from '~/data/restaurante'
import type { Venta } from '~/data/tickets'
import { useEnLinea } from '~/site/idavuelta'
import { navegar } from '~/site/router'
import { useGesto } from '~/site/sesion'
import { Boton } from '~/ui/controles'
import { EnDuda } from '~/ui/en-duda'
import { AUnToque, Motivos } from '~/ui/motivos'

import { MOTIVOS_DEVOLVER, type Devolviendo } from './tickets-estado'

const monto = (n: number) => mxn(n).replace('$', '')

const SI_O_NO = ['Sí', 'No'] as const
/** De cada platillo que salió del almacén: con «Sí» vuelve, con «No» se perdió. Ninguna sale puesta: contesta quien lo tiene en la mano. */
function OtraVez({ v, d }: { v: Venta; d: Devolviendo }) {
  if (!d.preguntas?.length) return null
  return (
    <fieldset className="ve-otra-vez">
      <legend>¿Se puede volver a vender?</legend>
      {d.preguntas.map(({ id, si }) => {
        const nombre = v.renglones.find((r) => r.id === id)?.nombre ?? ''
        return (
          <div key={id}>
            <span>
              {d.piezas[id]} {nombre}
            </span>
            <AUnToque etiqueta={`${nombre}: ¿se puede volver a vender?`} opciones={SI_O_NO} valor={si === null ? null : si ? 'Sí' : 'No'} alElegir={(x) => d.contestar?.(id, x === 'Sí')} />
          </div>
        )
      })}
    </fieldset>
  )
}

/** El papel de la devolución: lo que se separó del ticket, cuánto es y de dónde sale el dinero. Tocar un renglón lo regresa. */
export function PapelDeDevolucion({ v, d, alSalir }: { v: Venta; d: Devolviendo; alSalir: () => void }) {
  const enLinea = useEnLinea()
  const gesto = useGesto('devolverVenta', v.id)
  const fuera = v.renglones.filter((r) => d.piezas[r.id])
  const propina = d.hayPropina
  const caja = d.caja ?? 'la caja'
  return (
    <div className="ve-devolver">
      <div className="s-recibo-caja s-recibo-sombra ve-suelto" data-papel="80" data-vacio={fuera.length ? undefined : ''}>
        <div className="s-recibo">
          <p className="s-recibo-centro" data-fuerte>
            DEVOLUCIÓN
          </p>
          <div aria-hidden className="s-recibo-guiones" />
          {fuera.length ? (
            <ul className="s-recibo-platillos ve-renglones">
              {fuera.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => d.mover(r.id, -1)} aria-label={`Dejar cobrado: ${r.nombre}`}>
                    <span>{d.piezas[r.id]}</span>
                    <span>{r.nombre}</span>
                    <span>{monto((r.total * d.piezas[r.id]!) / r.cant)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ve-toca">Toca en el ticket lo que se devuelve</p>
          )}
          {fuera.length > 0 && propina > 0 && (
            <button type="button" className="ve-propina" aria-pressed={d.conPropina} onClick={() => d.setConPropina(!d.conPropina)}>
              <span>{d.conPropina ? 'Propina' : 'La propina se queda'}</span>
              <span>{monto(propina)}</span>
            </button>
          )}
          {d.yaDada && <p className="ve-dada">Ya es del equipo: ésta la pone el negocio.</p>}
          {d.monto > 0 && (
            <>
              <div aria-hidden className="s-recibo-guiones" />
              <dl className="s-recibo-sumas">
                <div data-total="">
                  <dt>Regresa</dt>
                  <dd>{mxn(d.monto)}</dd>
                </div>
                {d.por.map((p) => (
                  <div key={p.metodo}>
                    <dt>{p.metodo === 'efectivo' ? `De ${caja}` : p.metodo === 'tarjeta' ? 'En la terminal' : 'Por el banco'}</dt>
                    <dd>{monto(p.monto)}</dd>
                  </div>
                ))}
                {d.delAnticipo > 0 && (
                  <div>
                    <dt>De su anticipo, con gerencia</dt>
                    <dd>{monto(d.delAnticipo)}</dd>
                  </div>
                )}
              </dl>
              {d.corte && <p className="ve-dada">{d.corte}</p>}
            </>
          )}
        </div>
      </div>
      {(!d.esTodo || (d.no === 'partida' && d.caja)) && (
        <Boton tono="secundario" talla="chico" onClick={d.ponerTodo}>
          Devolver todo{propina > 0 ? ', con la propina' : ''}
        </Boton>
      )}
      <OtraVez v={v} d={d} />
      {fuera.length > 0 && <Motivos titulo="Por qué" opciones={MOTIVOS_DEVOLVER} valor={d.motivo as (typeof MOTIVOS_DEVOLVER)[number] | null} alElegir={d.setMotivo} />}
      {d.no === 'partida' && (
        <p className="ve-no" role="status">
          {d.caja ? `Se pagó en varias cajas: de ${caja} salen ${mxn(d.enCaja ?? 0)}. Quita algo o devuelve todo${propina > 0 ? ', con la propina' : ''}.` : 'La caja donde se cobró es de otro día: primero hay que hacer su corte.'}
        </p>
      )}
      {d.no && d.no !== 'partida' && (
        <div className="ve-no" role="status">
          <p>{d.no === 'cerrada' ? 'La caja está cerrada: de ahí sale el efectivo.' : d.enCaja === undefined ? `En ${caja} no alcanza el efectivo.` : `En ${caja} hay ${mxn(d.enCaja)}: no alcanza.`}</p>
          <Boton tono="secundario" talla="chico" onClick={() => navegar(d.no === 'cerrada' ? 'corte' : 'cajas')}>
            {d.no === 'cerrada' ? 'Abrir la caja' : 'Usar otra caja'}
          </Boton>
        </div>
      )}
      {!enLinea && <p className="ve-no">Sin conexión. Se devuelve al volver el internet, para que no salga dos veces.</p>}
      {gesto?.fase === 'no' && (
        <p className="ve-no" role="status">
          {gesto.porque}
        </p>
      )}
      <EnDuda gesto={gesto} que="No sabemos si se devolvió." className="" />
      <div className="ve-pie">
        <Boton disabled={!d.monto || !d.motivo || Boolean(d.no) || !enLinea || Boolean(d.preguntas?.some((p) => p.si === null))} cargando={d.pidiendo} onClick={d.confirmar}>
          {!d.monto ? 'Devolver' : `Devolver ${mxn(d.monto)}`}
        </Boton>
        <Boton tono="fantasma" onClick={alSalir}>
          Dejarlo así
        </Boton>
      </div>
    </div>
  )
}

import { useState } from 'react'

import { Boton, flechas } from './base'
import { cuentaDe, leePesos, pesos, piezas, porPedir } from './datos/cuenta'
import { TOPE } from './datos/esquema'
import type { Foto, Propina } from './datos/tipos'
import type { Estilo } from './estilos'
import { momento } from './momentos'
import { elMesero, loQueCambio, platillos, SENA } from './textos'
import { Vista } from './vista'

// La cuenta: el papel de siempre. La propina se elige aquí y el total ya la trae. Al abrir no hay ninguna elegida.

/** Lo que se está escribiendo en «Otra». Vacío o sin sentido no suma nada. */
const deTexto = (t: string): Propina | null => {
  const c = leePesos(t)
  return c && c <= TOPE.dinero ? { modo: 'monto', valor: c } : null
}

export function Cuenta({ foto, estilo, dicho, alCerrar, alPedir, alVerMesa }: { foto: Foto; estilo: Estilo; dicho: string | null; alCerrar: () => void; alPedir: (p: Propina | null) => void; alVerMesa: () => void }) {
  const { mesa, puede } = foto
  const ya = foto.cuenta?.propina ?? null
  const [elige, setElige] = useState<number | 'otra' | null>(ya?.modo === 'monto' ? 'otra' : (ya?.valor ?? null))
  const [otra, setOtra] = useState(ya?.modo === 'monto' ? String(ya.valor / 100) : '')
  const propina: Propina | null = foto.cuenta ? ya : elige === 'otra' ? deTexto(otra) : elige === null ? null : { modo: 'pct', valor: elige }
  const c = cuentaDe(foto, foto.yo, foto.cuenta || puede.propina ? propina : null, foto.carta)
  const sinPedir = piezas(porPedir(foto.lineas))
  const sinRecibir = piezas(foto.lineas.filter((l) => l.ronda)) > 0 && !c.renglones.length
  const hay = c.renglones.length > 0
  return (
    <Vista
      cual="cuenta"
      titulo="La cuenta"
      dicho={dicho ?? loQueCambio(foto)}
      alCerrar={alCerrar}
      pie={
        <footer className="p-vista-pie">
          {foto.cuenta || !hay ? (
            <Boton ancho tono="secundario" onClick={alCerrar}>
              {hay ? 'Volver a la carta' : 'Ver la carta'}
            </Boton>
          ) : (
            <Boton ancho onClick={() => alPedir(propina)}>
              Pedir la cuenta
            </Boton>
          )}
        </footer>
      }
    >
      <div className="p-papel">
        <p className="p-papel-cab">
          {mesa.nombre}
          {mesa.mesero && <span>Los atiende {mesa.mesero}</span>}
        </p>
        {hay ? (
          <>
            <ul>
              {c.renglones.map((r) => (
                <li key={r.nombre}>
                  <span className="p-cant">{r.cantidad}</span>
                  <span className="p-que">{r.nombre}</span>
                  <span className="p-num">{pesos(r.importe)}</span>
                </li>
              ))}
            </ul>
            {c.rebaja > 0 && (
              <p className="p-papel-prop">
                <span>Descuento</span>
                <span className="p-num">−{pesos(c.rebaja)}</span>
              </p>
            )}
            {c.iva > 0 && (
              <p className="p-papel-prop">
                <span>IVA {foto.ivaAparte / 100} %</span>
                <span className="p-num">{pesos(c.iva)}</span>
              </p>
            )}
            {c.pagado > 0 && (
              <>
                <p className="p-papel-prop">
                  <span>Cuenta</span>
                  <span className="p-num">{pesos(c.consumo)}</span>
                </p>
                <p className="p-papel-prop">
                  <span>Pagado</span>
                  <span className="p-num">{pesos(c.pagado)}</span>
                </p>
              </>
            )}
            {c.propina > 0 && (
              <p className="p-papel-prop">
                <span>{propina?.modo === 'pct' && foto.dejan === null ? `Propina ${propina.valor} %` : 'Propina'}</span>
                <span className="p-num">{pesos(c.propina)}</span>
              </p>
            )}
            <p className="p-papel-total">
              <span>{c.pagado > 0 ? 'Falta' : 'Total'}</span>
              <b>{pesos(c.total)}</b>
            </p>
            {c.mio > 0 && (
              <p className="p-papel-mio">
                Lo que pediste tú <span className="p-num">{pesos(c.mio)}</span>
              </p>
            )}
          </>
        ) : (
          <p>{sinRecibir ? 'Lo que pidieron entra a la cuenta cuando lo confirmen.' : 'Todavía no piden nada.'}</p>
        )}
      </div>
      {sinPedir > 0 && (
        <p className="p-pista">
          {platillos(sinPedir)} sin pedir: no {sinPedir === 1 ? 'va' : 'van'} en la cuenta.{' '}
          <button type="button" className="p-liga" onClick={alVerMesa}>
            Ver la mesa
          </button>
        </p>
      )}
      {hay && puede.propina && !foto.cuenta && foto.dejan === null && (
        <fieldset className="p-grupo p-propina">
          <legend>{mesa.mesero ? `Propina para ${mesa.mesero}` : 'Propina'}</legend>
          <div className="p-seg" role="radiogroup" aria-label="Propina">
            {[...puede.porcentajes, 'otra' as const].map((x, i) => (
              <button
                key={x}
                type="button"
                role="radio"
                aria-checked={elige === x}
                tabIndex={elige === x || (elige === null && i === 0) ? 0 : -1}
                onKeyDown={flechas}
                onClick={() => {
                  momento('opcion')
                  setElige(x)
                }}
              >
                <span>{x === 'otra' ? 'Otra' : `${x} %`}</span>
                <small>{x === 'otra' ? (elige === 'otra' && propina ? pesos(propina.valor) : 'tú dices') : pesos(Math.round((c.falta * x) / 100))}</small>
              </button>
            ))}
          </div>
          {elige === 'otra' && <OtraPropina texto={otra} vale={!!propina} mucha={c.propina > c.falta} alEscribir={setOtra} />}
          {elige !== null && (
            <button type="button" className="p-liga" onClick={() => setElige(null)}>
              Mejor la dejo al pagar
            </button>
          )}
        </fieldset>
      )}
      {foto.cuenta && (
        <p className="p-avisado" role="status">
          <b>{foto.visto.cuenta ? 'Cuenta pedida' : 'Pidiendo la cuenta'}</b>
          <span>
            {foto.visto.cuenta ? `${elMesero(mesa.mesero)} la lleva a su mesa.` : foto.tarda ? SENA : 'Avisando a tu mesero.'} {c.propina > 0 ? 'El total ya trae la propina.' : 'La propina la dejan al pagar.'}
          </span>
        </p>
      )}
    </Vista>
  )
}

function OtraPropina({ texto, vale, mucha, alEscribir }: { texto: string; vale: boolean; mucha: boolean; alEscribir: (t: string) => void }) {
  const mal = texto.trim() !== '' && !vale
  return (
    <>
      <label className="p-otra">
        <span>
          <input autoFocus inputMode="decimal" value={texto} onChange={(e) => alEscribir(e.target.value)} maxLength={12} placeholder="0" aria-label="Cuánto quieres dejar, en pesos" aria-invalid={mal} aria-describedby="p-otra-dice" autoComplete="off" enterKeyHint="done" />
        </span>
      </label>
      <p className="p-pista" id="p-otra-dice" role="status">
        {mal ? 'Escribe una cantidad, como 120 o 85.50.' : mucha ? 'Es más que la cuenta. Revísala antes de pedirla.' : ''}
      </p>
    </>
  )
}

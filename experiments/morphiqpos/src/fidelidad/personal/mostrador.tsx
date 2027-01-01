import { Cancel01Icon, GiftIcon, QrCodeScanIcon } from '@hugeicons/core-free-icons'
import { useId, useLayoutEffect, useState } from 'react'

import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { cx, Ico, teclasRadio } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { CAMPO, Contador } from '~/ui/entradas'
import { Hoja } from '~/ui/hoja'
import { LectorQr } from '~/ui/lector-qr'
import { Selector } from '~/ui/menus'

import { loQueSigue } from '../cara/palabras'
import { TOPES } from '../datos/servidor'
import type { Cuenta, Junta } from '../datos/tipos'
import { dice, elPremio, hace, tantos, unPremio } from '../textos'
import type { Atiende } from './atiende'
import { ClienteNuevo } from './cliente-nuevo'
import { DarSuEnlace } from './su-enlace'
import { SuQr } from './su-qr'

// LO QUE TOCA EL PERSONAL, junto a la tarjeta del cliente: el código o el teléfono, su cuenta y su premio. Un botón negro a la vez, abajo,
// donde llega el pulgar.

/** Buscar: el lector de mano escribe aquí, y la cámara queda al alcance del pulgar. */
export function Busca({ a, enfoca, conAlta, className }: { a: Atiende; enfoca?: boolean; conAlta?: boolean; className?: string }) {
  const [alta, setAlta] = useState(false)
  const [lector, setLector] = useState(false)
  const id = useId()
  // Mientras el lector de mano va escribiendo un código, no se busca a nadie.
  const buscando = a.texto.trim().length >= 3 && !/^mf1/i.test(a.texto.trim())
  return (
    <div className={cx('tj-busca', className)}>
      <label htmlFor={id} className="sr-only">
        Teléfono o nombre
      </label>
      <input id={id} className={cx(CAMPO, 'tj-campo')} value={a.texto} onChange={(ev) => a.setTexto(ev.target.value)} placeholder="Teléfono o nombre" autoFocus={enfoca} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
      <ul className="tj-hay" data-hay={buscando || undefined}>
        {a.encontradas.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => a.elige(x)}>
              <b>{x.nombre}</b>
              <span>
                termina en {x.termina}
                {x.sinTarjeta && ' · hazle su tarjeta'}
              </span>
            </button>
          </li>
        ))}
        {buscando && !a.encontradas.length && <li className="tj-nota">{a.noBusco ?? (a.buscando ? 'Buscando…' : /^[\d\s]+$/.test(a.texto) ? nadieCon(a.texto) : 'Nadie se llama así.')}</li>}
      </ul>
      {a.error && (
        <p role="alert" className="tj-error">
          {a.error}
        </p>
      )}
      <Boton antes={QrCodeScanIcon} className="tj-grande" onClick={() => (momento('abrir'), setLector(true))}>
        Leer su código
      </Boton>
      {conAlta && (
        <button type="button" className="tj-sin" onClick={() => (momento('abrir'), setAlta(true))}>
          Todavía no tiene
        </button>
      )}
      {a.alta ? (
        <ClienteNuevo abierta={alta} alCerrar={() => setAlta(false)} buscado={a.texto} alta={a.alta} />
      ) : (
        <Hoja abierta={alta} alCerrar={() => setAlta(false)} titulo="Que haga la suya">
          <SuQr dice="Lo escanea con su cámara. Pide su teléfono y su nombre, nada más." />
        </Hoja>
      )}
      <LectorQr
        abierto={lector}
        alCerrar={() => setLector(false)}
        titulo="Su código"
        nota="Está atrás de su tarjeta."
        alLeer={(texto) => {
          setLector(false)
          void a.lee(texto)
        }}
      />
    </div>
  )
}

/** El teléfono completo o sus últimas cuatro sí se buscan; con otra cantidad, se dice con cuáles. */
const nadieCon = (texto: string) => (MOTOR && [4, 10].includes(texto.replace(/\D/g, '').length) ? 'Nadie con ese teléfono.' : 'Con las últimas cuatro cifras o el teléfono completo.')

const loCobrado = (c: Cuenta) => enDinero((c.consumo - (c.devuelto ?? 0)) / 100)
function Cuentas({ a, como }: { a: Atiende; como: Junta }) {
  const van = a.cuentas.slice(0, 4)
  if (!van.length) return <p className="tj-nota">No hay cuentas pagadas sin sumar. {MOTOR ? 'Se suma con una cuenta pagada.' : `${como === 'visitas' ? 'La visita' : 'Los puntos'} van con una cuenta pagada.`}</p>
  return (
    <>
      <div className="tj-cuentas" role="radiogroup" aria-label="Qué cuenta se suma">
        {van.map((c) => {
          const si = a.cuenta?.folio === c.folio
          return (
            <button key={c.folio} type="button" role="radio" aria-checked={si} tabIndex={si ? 0 : -1} onKeyDown={teclasRadio} onClick={() => (momento('opcion'), a.eligeCuenta(c.folio))}>
              <DeCuenta c={c} />
            </button>
          )
        })}
      </div>
      {/* En un teléfono bajito las mismas se despliegan: así cabe la tarjeta. */}
      <Selector className="tj-una-cuenta" etiqueta="Qué cuenta se suma" opciones={van.map((c) => ({ value: c.folio, label: `${c.mesa}, ${hace(c.cuando)}, ${loCobrado(c)}` }))} valor={a.cuenta?.folio ?? ''} alCambiar={(folio) => (momento('opcion'), a.eligeCuenta(folio))} />
    </>
  )
}
const DeCuenta = ({ c }: { c: Cuenta }) => (
  <>
    <b>{c.mesa}</b>
    <span>{hace(c.cuando)}</span>
    <strong>{loCobrado(c)}</strong>
  </>
)

/** Con la tarjeta en la mano: sumar y entregar. */
export const Soltar = ({ a }: { a: Atiende }) => (
  <button type="button" className="tj-suelta" aria-label="Soltar esta tarjeta" onClick={a.suelta}>
    <Ico icon={Cancel01Icon} size={19} />
  </button>
)
type DeLaMano = {
  a: Atiende
  como: Junta
  /** Al cobrar ya se sabe cuál. */
  sinCuentas?: boolean
  /** Lo dice el título de la pantalla. */
  sinNombre?: boolean
  /** Se le puede dar el enlace de la suya. */
  enlaces?: boolean
  /** La cuenta que se acaba de cobrar ya está en su tarjeta: lo dice en lugar del botón. */
  yaSumo?: string
}
export function EnLaMano({ a, como, sinCuentas, sinNombre, enlaces, yaSumo }: DeLaMano) {
  const [mano, setMano] = useState(false)
  const { mia, previo, porCanjear } = a
  // El aviso de abajo cuelga de la página: mientras se pregunta por el premio, la marca va en la raíz para que suba (tarjetas.css).
  const pregunta = !!mia && !!porCanjear
  useLayoutEffect(() => {
    if (!pregunta) return
    const raiz = document.documentElement
    raiz.setAttribute('data-canje', '')
    return () => raiz.removeAttribute('data-canje')
  }, [pregunta])
  if (!mia) return null
  const no = previo?.no
  const darla = enlaces && a.enlace && <DarSuEnlace tarjeta={mia.id} nombre={mia.nombre} como={como} pide={a.enlace} cambia={a.cambiaEnlace} />
  return (
    <div className="tj-mano">
      {!sinNombre && (
        <div className="tj-quien">
          <span>
            <b>{mia.nombre}</b>
            <small>{loQueSigue(mia.avance) || tantos(mia.avance.saldo, como)}</small>
          </span>
          <Soltar a={a} />
        </div>
      )}
      <div className="tj-pasos">
        <div className="tj-paso" inert={!!porCanjear}>
          {a.canjeables.length > 0 && (
            <ul className="tj-premios" aria-label="Lo que puede llevarse">
              {a.canjeables.map((x) => (
                <li key={x.id}>
                  <Boton tono="secundario" antes={GiftIcon} onClick={() => a.pideCanje(x)}>
                    <span>{x.premio.nombre}</span>
                    {como === 'puntos' && <small>{x.premio.en}</small>}
                  </Boton>
                </li>
              ))}
            </ul>
          )}
          {a.porRegresar.length > 0 && (
            <ul className="tj-premios tj-regresa" aria-label="Premios de cuentas que se devolvieron">
              {a.porRegresar.map((x) => (
                <li key={x.movimiento}>
                  <Boton tono="fantasma" disabled={a.ocupado} onClick={() => void a.regresaPremio(x)}>
                    <span>Regresarle {elPremio(x)}</span>
                    <small>se devolvió</small>
                  </Boton>
                </li>
              ))}
            </ul>
          )}
          {!sinCuentas && <Cuentas a={a} como={como} />}
          {yaSumo ? (
            <p className="tj-nota">{yaSumo}</p>
          ) : (
            <Boton className="tj-grande" disabled={!previo || !!no} cargando={a.ocupado && !porCanjear} onClick={() => void a.sumar()}>
              {como === 'visitas' ? 'Sumar visita' : `Sumar ${tantos(previo?.cuanto ?? 0, como)}`}
            </Boton>
          )}
          <div className="tj-abajo" data-enlace={darla ? '' : undefined}>
            <span role={a.error ? 'alert' : undefined}>{a.error ?? (no && !yaSumo ? dice(no, como) : '')}</span>
            {darla}
            <button type="button" onClick={() => (momento('abrir'), setMano(true))}>
              Sumar sin cuenta
            </button>
          </div>
        </div>
        <div className="tj-paso tj-confirma" inert={!porCanjear}>
          <p>¿Le entregas {porCanjear ? unPremio(porCanjear.premio) : 'su premio'}?</p>
          <Boton className="tj-grande" cargando={a.ocupado && !!porCanjear} onClick={() => void a.canjear()}>
            Sí, entregado
          </Boton>
          <Boton tono="fantasma" onClick={() => a.pideCanje(null)}>
            Todavía no
          </Boton>
        </div>
      </div>
      <AMano abierta={mano} alCerrar={() => setMano(false)} a={a} como={como} />
    </div>
  )
}

const MOTIVOS = ['Se le olvidó enseñarla', 'Falló el internet', 'Se cobró en otra cuenta'] as const
function AMano({ abierta, alCerrar, a, como }: { abierta: boolean; alCerrar: () => void; a: Atiende; como: Junta }) {
  const [cuanto, setCuanto] = useState<number>(TOPES.mano[como].sola)
  const [motivo, setMotivo] = useState('')
  const [intento, setIntento] = useState(() => crypto.randomUUID?.() ?? String(Date.now()))
  const { sola, tope } = TOPES.mano[como]
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Sumar sin cuenta"
      nota={`Queda con tu nombre. Hasta ${tantos(sola, como)} lo hace la caja; más, gerencia.`}
      pie={
        <Boton
          disabled={motivo.trim().length < 4}
          cargando={a.ocupado}
          onClick={() =>
            void a.aMano({ cuanto, motivo, intento }).then((bien) => {
              if (!bien) return
              setMotivo('')
              setIntento(crypto.randomUUID?.() ?? String(Date.now()))
              alCerrar()
            })
          }
        >
          Sumar {tantos(cuanto, como)}
        </Boton>
      }
    >
      <div className="tj-amano">
        <Contador etiqueta={como === 'visitas' ? 'Visitas' : 'Puntos'} talla="grande" valor={cuanto} min={1} max={tope} alCambiar={setCuanto} />
        <div className="tj-motivos">
          {MOTIVOS.map((m) => (
            <button key={m} type="button" aria-pressed={motivo === m} onClick={() => (momento('opcion'), setMotivo(m))}>
              {m}
            </button>
          ))}
        </div>
        <label>
          <b>Por qué</b>
          <input className={CAMPO} value={motivo} maxLength={140} autoComplete="off" onChange={(ev) => setMotivo(ev.target.value)} />
          <small>Sin nombres ni teléfonos.</small>
        </label>
        {a.error && (
          <p role="alert" className="tj-error">
            {a.error}
          </p>
        )}
      </div>
    </Hoja>
  )
}

import { useState, type RefObject } from 'react'

import { momento } from '~/portal/momentos'
import { Hoja } from '~/publico/hoja'
import { Privacidad } from '~/publico/privacidad'

import { miles } from '../cara/palabras'
import type { Casa } from '../datos/puerta'
import type { Avance, LoMio, Renglon } from '../datos/vista'
import { enGrande } from './camino'
import { Grande } from './grande'
import { Repisa } from './repisa'

// LO SUYO, debajo de su tarjeta: qué sigue y qué gana. Lo que ya pasó, en una hoja que sube y se baja con el dedo.

const FECHA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })
const DIA = 86_400_000
const cuando = (t: number, ahora = Date.now()) => {
  const dias = Math.round((new Date(ahora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA)
  return dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : FECHA.format(t)
}
const QUE: Record<Renglon['que'], (x: Renglon) => string> = {
  sumo: (x) => (x.de === 'visitas' ? (x.cuanto === 1 ? 'Viniste' : 'Se sumaron') : 'Consumo'),
  gano: (x) => `Ganaste: ${x.premio}`,
  canjeo: (x) => `Canjeaste: ${x.premio}`,
  regreso: () => 'Se regresó una cuenta',
  caduco: () => 'Vencieron',
}
/** Cuando falta poco, la fecha; si no, la regla. Una fecha del año que entra se leería como una que ya pasó. */
export const loQueSeVence = (vence: number | null, meses: number | null, como: Avance['como'], ahora = Date.now()) =>
  vence !== null && vence - ahora < 60 * DIA ? `Ven antes del ${FECHA.format(vence)} y no pierdes ${como === 'visitas' ? 'tus visitas' : 'tus puntos'}.` : meses ? `Se vence si pasas ${meses} meses sin venir.` : ''

const PRIMEROS = 6
function Historia({ de }: { de: readonly Renglon[] }) {
  const [toda, setToda] = useState(false)
  if (!de.length) return <p>Todavía nada. Enseña tu código la próxima vez que pagues.</p>
  return (
    <>
      <ul className="tc-historia">
        {(toda ? de : de.slice(0, PRIMEROS)).map((x) => (
          <li key={x.id}>
            <span>{QUE[x.que](x)}</span>
            <time dateTime={new Date(x.cuando).toISOString()}>{cuando(x.cuando)}</time>
            <b>{x.cuanto !== 0 && `${x.cuanto > 0 ? '+' : '−'}${miles(Math.abs(x.cuanto))}`}</b>
          </li>
        ))}
      </ul>
      {!toda && de.length > PRIMEROS && (
        <button type="button" className="pu-liga" onClick={() => (momento('opcion'), setToda(true))}>
          Ver todo
        </button>
      )}
    </>
  )
}

/** Se pregunta ahí mismo, en su lugar. */
function Borrar({ alBorrar }: { alBorrar: () => Promise<boolean> }) {
  const [pregunta, setPregunta] = useState(false)
  const [mal, setMal] = useState(false)
  if (!pregunta)
    return (
      <button type="button" className="pu-liga" onClick={() => setPregunta(true)}>
        Borrar mi tarjeta
      </button>
    )
  return (
    <div className="tc-borrar" role="group" aria-labelledby="tc-borrar">
      <h3 id="tc-borrar">¿Borrar tu tarjeta?</h3>
      <p>Se borran tu nombre y tu teléfono, y pierdes lo que llevas. No se puede regresar.</p>
      {mal && (
        <p role="alert" className="pu-mal">
          No se pudo. Vuelve a intentar.
        </p>
      )}
      <div>
        <button type="button" className="pu-liga" autoFocus onClick={() => setPregunta(false)}>
          Mejor no
        </button>
        <button type="button" className="pu-liga tc-mal" onClick={() => void alBorrar().then((bien) => !bien && setMal(true))}>
          Sí, borrarla
        </button>
      </div>
    </div>
  )
}

/** Lo que ha pasado, y lo que casi nunca se busca: el aviso y cómo borrarla. Sin `alBorrar`, se le pide al negocio. */
export function Historial({ hoja, mia, casa, alBorrar }: { hoja: RefObject<HTMLDialogElement | null>; mia: LoMio; casa: Extract<Casa, { abierta: true }>; alBorrar?: () => Promise<boolean> }) {
  const { nombre, domicilio, contacto } = casa.negocio
  const vence = loQueSeVence(mia.vence, casa.programa.caduca, mia.avance.como)
  return (
    <Hoja hoja={hoja} titulo="tc-historial" className="tc-hoja">
      <h2 id="tc-historial">{mia.avance.como === 'visitas' ? 'Tus visitas' : 'Tus puntos'}</h2>
      <Historia de={mia.historia} />
      {vence && <p>{vence}</p>}
      <footer className="tc-pie">
        <Privacidad negocio={nombre} domicilio={domicilio} contacto={contacto || 'en el negocio'} para={alBorrar ? 'tarjeta' : 'enlace'} dias={casa.programa.guardaDias} />
        {alBorrar && <Borrar alBorrar={alBorrar} />}
      </footer>
    </Hoja>
  )
}

/** De un vistazo: qué falta, para qué, y los premios en su repisa. `dicho`: lo que acaba de pasar en la caja. */
export function ComoVas({ mia, dicho }: { mia: LoMio; dicho: string | null }) {
  const { avance: a } = mia
  const { titulo, debajo } = enGrande(a)
  const frase = dicho ?? titulo
  const vence = loQueSeVence(mia.vence, null, a.como)
  return (
    <section className="tc-mio" aria-label="Cómo vas">
      <div className="tc-dice" role="status">
        <Grande key={frase}>{frase}</Grande>
        <p key={dicho ? `${titulo} ${debajo}` : debajo}>{dicho ? `${titulo} ${debajo}` : debajo}</p>
        {vence && <p className="tc-vence">{vence}</p>}
      </div>
      <Repisa a={a} />
    </section>
  )
}

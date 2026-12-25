import { Add01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { aCentavos, enPesos, GIRO_IDS, GIROS, malPlatillo, TOPE_PLATILLOS, type GiroId, type Propuesto } from '~/data/arranque'
import { nombreLimpio } from '~/data/personal'
import { momento } from '~/momentos'
import { pon } from '~/site/arranque'
import { Ico } from '~/ui/base'
import { Motivos } from '~/ui/motivos'

import type { DePaso } from './arranque-pasos'

// La carta para empezar: se dice qué se vende y sale una corta con precios; se corrigen, se quita lo que no va y se agrega lo propio.

const NOMBRES = GIRO_IDS.map((g) => GIROS[g].nombre)
const giroDe = (nombre: string): GiroId => GIRO_IDS.find((g) => GIROS[g].nombre === nombre)!

/** El precio de un renglón: se escribe suelto y vale al salir; si no es un precio, regresa el de antes. */
function Precio({ p, alCambiar }: { p: Propuesto; alCambiar: (centavos: number) => void }) {
  const [texto, setTexto] = useState(enPesos(p.centavos))
  useEffect(() => setTexto(enPesos(p.centavos)), [p.centavos])
  const vale = () => {
    const c = aCentavos(texto)
    if (c === null) return setTexto(enPesos(p.centavos))
    setTexto(enPesos(c))
    if (c !== p.centavos) alCambiar(c)
  }
  return (
    <span className="pa-precio">
      <i aria-hidden>$</i>
      <input type="text" inputMode="decimal" autoComplete="off" aria-label={`Precio de ${p.nombre}`} value={texto} maxLength={9} onFocus={(e) => e.target.select()} onChange={(e) => setTexto(e.target.value)} onBlur={vale} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </span>
  )
}

export function PasoCarta({ a, cambia, guardado }: DePaso) {
  const id = useId()
  const [nuevo, setNuevo] = useState('')
  const [mal, setMal] = useState<string | null>(null)
  const lista = useRef<HTMLUListElement>(null)
  const pone = (platillos: readonly Propuesto[], giro = a.giro) => cambia('carta', () => pon('carta', { platillos, giro }))
  const elige = (nombre: string) => {
    const giro = giroDe(nombre)
    if (giro === a.giro && a.platillos.length > 0) return
    // Lo que ya se escribió a mano se queda; lo propuesto se cambia por lo del giro nuevo.
    const propuestos = new Set(GIRO_IDS.flatMap((g) => GIROS[g].carta.map((p) => p.nombre)))
    const propios = a.platillos.filter((p) => !propuestos.has(p.nombre))
    pone([...GIROS[giro].carta, ...propios], giro)
  }
  const agrega = () => {
    const dice = a.platillos.length >= TOPE_PLATILLOS ? 'Con ésos basta para empezar.' : malPlatillo(nuevo, a.platillos)
    setMal(dice)
    if (dice) return
    momento('agregar')
    pone([...a.platillos, { nombre: nombreLimpio(nuevo), categoria: a.platillos.at(-1)?.categoria ?? 'Carta', centavos: 10_000 }])
    setNuevo('')
    // Falta su precio: ahí queda el cursor.
    requestAnimationFrame(() => lista.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus())
  }
  return (
    <div className="pa-pregunta">
      <Motivos titulo="¿Qué vendes?" opciones={NOMBRES} valor={a.giro && GIROS[a.giro].nombre} alElegir={elige} className="pa-giros" />
      {a.platillos.length > 0 && (
        <ul ref={lista} className="pa-carta a-desliza">
          {a.platillos.map((p, i) => (
            <li key={p.nombre}>
              {p.categoria !== a.platillos[i - 1]?.categoria && <small>{p.categoria}</small>}
              <span>{p.nombre}</span>
              <Precio p={p} alCambiar={(centavos) => pone(a.platillos.map((x) => (x === p ? { ...x, centavos } : x)))} />
              <button
                type="button"
                className="pa-quita"
                aria-label={`Quitar ${p.nombre}`}
                onClick={() => {
                  momento('quitar')
                  pone(a.platillos.filter((x) => x !== p))
                }}
              >
                <Ico icon={Cancel01Icon} size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="pa-otro"
        onSubmit={(e) => {
          e.preventDefault()
          agrega()
        }}
      >
        <label htmlFor={id} className="sr-only">
          Otro platillo
        </label>
        <input
          id={id}
          name="platillo"
          type="text"
          autoComplete="off"
          maxLength={60}
          className="pa-campo"
          placeholder="Otro platillo"
          value={nuevo}
          aria-invalid={mal !== null}
          aria-describedby={mal ? `${id}-m` : undefined}
          onChange={(e) => {
            setNuevo(e.target.value)
            setMal(null)
          }}
        />
        <button type="submit" className="a-redondo" aria-label="Agregar platillo">
          <Ico icon={Add01Icon} size={20} />
        </button>
      </form>
      {mal && (
        <p id={`${id}-m`} role="alert" className="pa-mal">
          {mal}
        </p>
      )}
      {guardado('carta')}
    </div>
  )
}

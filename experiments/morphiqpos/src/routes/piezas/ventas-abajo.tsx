import { useEffect, useRef, useState, type ReactNode } from 'react'

import { enPorciento, FORMAS, LAS_FORMAS, pesos, type Puesto } from '~/data/cuenta-de-cien'
import { GAFETES } from '~/maqueta/cuenta-lugares'
import type { TopeDeDescuento } from '~/site/ventas'
import { cx, vars } from '~/ui/base'
import { Interruptor } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { Tarjeta } from '~/ui/tarjeta'

import type { Estado } from './ventas-estado'

// LO DEMÁS DE CADA PARTE: las propinas que se ofrecen, los puestos con su tope, con qué se paga y el interruptor del IVA.

const ELIGEN = [
  { value: 'cliente', label: 'Caja y cliente' },
  { value: 'caja', label: 'Sólo caja' },
  { value: 'todos', label: 'También el mesero' },
] as const
const DIVIDE = [
  { value: 'iguales', label: 'Partes iguales' },
  { value: 'platillos', label: 'Cada quien lo suyo' },
] as const
/** El más usado: con él se enciende. */
const IVA_DE_SIEMPRE = { puntosBase: 1600, incluido: true } as const

/** Una regla y, debajo de su nombre, por qué no se pudo. */
function Regla({ e: { nota }, cual, dice, children }: { e: Estado; cual: string; dice: string; children: ReactNode }) {
  const no = nota?.tipo === 'no' && nota.en === cual ? nota : undefined
  return (
    // Con cada intento que no sirve, vuelve a temblar.
    <div data-regla={cual} data-tiembla={no ? no.vez % 2 : undefined}>
      <span>
        <span aria-hidden>{dice}</span>
        {no && (
          <small key={no.vez} role="alert">
            {no.porque}
          </small>
        )}
      </span>
      {children}
    </div>
  )
}

/** Una de las que se ofrecen: se escribe y se guarda al salir de ella. */
function Ofrecida({ valor, alGuardar, alEscribir }: { valor: number; alGuardar: (v: number) => void; alEscribir: () => void }) {
  const [escrita, setEscrita] = useState<string | null>(null)
  const guarda = () => {
    // Vacía se queda como estaba.
    if (escrita && Number(escrita) !== valor) alGuardar(Number(escrita))
    setEscrita(null)
  }
  const alSalir = useRef(guarda)
  alSalir.current = guarda
  useEffect(() => () => alSalir.current(), [])
  return (
    <label className="cj-pct vc-ofrecida a-hundido">
      <input
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={`Propina de ${valor} por ciento`}
        value={escrita ?? String(valor)}
        onFocus={(x) => x.currentTarget.select()}
        onChange={(x) => {
          if (!/^\d{0,3}$/.test(x.target.value)) return
          alEscribir()
          setEscrita(x.target.value)
        }}
        onBlur={guarda}
        onKeyDown={(x) => {
          if (x.key === 'Enter') guarda()
          else if (x.key === 'Escape') setEscrita(null)
        }}
      />
      %
    </label>
  )
}

function DePropina({ e }: { e: Estado }) {
  const { propina } = e.vistos
  return (
    <>
      <Regla e={e} cual="ofrecidas" dice="Se ofrecen">
        <span className="vc-ofrecidas">
          {propina.sugeridas.map((p, i) => (
            <Ofrecida key={i} valor={p} alGuardar={(v) => e.al.ofrecer(i, v)} alEscribir={e.al.callar} />
          ))}
        </span>
      </Regla>
      <Regla e={e} cual="elige" dice="La elige">
        <Selector etiqueta="Quién elige la propina" opciones={ELIGEN} valor={propina.elige} alCambiar={e.al.eligen} />
      </Regla>
    </>
  )
}

function DeCobro({ e }: { e: Estado }) {
  const { formasDePago, dividir, alDividir, anotarBilletes, cobroConTerminal } = e.vistos
  return (
    <>
      {LAS_FORMAS.map((f) => (
        <Regla key={f} e={e} cual={f} dice={FORMAS[f]}>
          <Interruptor etiqueta={FORMAS[f]} activo={formasDePago.includes(f)} alCambiar={(v) => e.al.forma(f, v)} />
        </Regla>
      ))}
      {formasDePago.includes('efectivo') && (
        <Regla e={e} cual="billetes" dice="Anotar billetes al cobrar">
          <Interruptor etiqueta="Anotar billetes al cobrar" activo={anotarBilletes} alCambiar={e.al.billetes} />
        </Regla>
      )}
      {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && formasDePago.includes('tarjeta') && (
        <Regla e={e} cual="terminal" dice="Cobro con terminal">
          <Interruptor etiqueta="Cobro con terminal" activo={cobroConTerminal} alCambiar={e.al.terminal} />
        </Regla>
      )}
      {dividir && (
        <Regla e={e} cual="dividir" dice="Al dividir">
          <Selector etiqueta="Cómo empieza al dividir la cuenta" opciones={DIVIDE} valor={alDividir} alCambiar={e.al.dividir} />
        </Regla>
      )}
    </>
  )
}

function DeIva({ e }: { e: Estado }) {
  const { iva } = e.vistos
  const lleva = iva.puntosBase > 0
  return (
    <>
      <Regla e={e} cual="iva" dice="Tus cuentas llevan IVA">
        <Interruptor etiqueta="Tus cuentas llevan IVA" activo={lleva} alCambiar={(si) => e.al.verIva(si ? (e.ventas.iva.puntosBase ? e.ventas.iva : IVA_DE_SIEMPRE) : { puntosBase: 0 })} />
      </Regla>
      {lleva && (
        <Regla e={e} cual="incluido" dice="El precio ya lo trae">
          <Interruptor etiqueta="El precio ya trae el IVA" activo={iva.incluido} alCambiar={(incluido) => e.al.verIva({ incluido })} />
        </Regla>
      )}
    </>
  )
}

const PUESTOS: readonly { id: Puesto; nombre: 'Mesero' | 'Caja' }[] = [
  { id: 'mesero', nombre: 'Mesero' },
  { id: 'cajero', nombre: 'Caja' },
]
const dichoTope = ({ puntosBase, centavos }: TopeDeDescuento) => (puntosBase === 0 ? 'siempre pide PIN' : `hasta ${enPorciento(puntosBase)} %${centavos === null ? '' : `, máximo ${pesos(centavos)}`}`)
const Gafete = ({ de }: { de: keyof typeof GAFETES }) => <i aria-hidden className="vc-gafete" style={vars({ '--suyo': GAFETES[de] })} />

/** Cada puesto y hasta dónde llega: al tocarlo, la barra es la suya. */
const Puestos = ({ e: { vistos, puesto, al } }: { e: Estado }) => (
  <ul>
    {PUESTOS.map(({ id, nombre }) => (
      <li key={id} data-elegida={id === puesto ? '' : undefined}>
        <button type="button" className="cj-fila" aria-pressed={id === puesto} onClick={() => al.elegir(id)}>
          <Gafete de={nombre} />
          <strong>{nombre}</strong>
          <span>{dichoTope(vistos.descuentos.topes[id])}</span>
        </button>
      </li>
    ))}
    <li className="vc-gerencia">
      <Gafete de="Gerencia" />
      <strong>Gerencia</strong>
      <span>da el PIN</span>
    </li>
  </ul>
)

const DE = { propina: DePropina, descuento: Puestos, cobro: DeCobro, iva: DeIva } as const

export function Abajo({ e }: { e: Estado }) {
  const { parte, vistos } = e
  // Apagada, primero se enciende.
  if ((parte === 'propina' && !vistos.propina.activa) || (parte === 'descuento' && !vistos.descuentos.activos)) return null
  const Suyo = DE[parte]
  return (
    <Tarjeta key={parte} i={2} hueco="ac-lista-hueco cj-abajo" className={cx(parte === 'descuento' ? 'cj-lista vc-puestos' : 'cj-reglas')}>
      <Suyo e={e} />
    </Tarjeta>
  )
}

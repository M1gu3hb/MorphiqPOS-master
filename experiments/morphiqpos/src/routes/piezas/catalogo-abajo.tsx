import { Add01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { enCorto } from '~/data/medidas'
import type { Compra, MotivoDelNegocio } from '~/site/catalogo'
import { LA_CAMBIAN } from '~/site/datos/puestos'
import { Ico } from '~/ui/base'
import { useSeccion } from '~/ui/cambia'
import { Boton } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { Tarjeta } from '~/ui/tarjeta'

import { NUEVA, type Estado } from './catalogo-estado'

// LO DEMÁS DE CADA PARTE: cómo se compra cada cosa, los motivos y el interruptor de la carta. Arriba siempre se añade; lo que se
// escribe se guarda al salir de ahí.

const porque = ({ nota }: Estado, en: string) => (nota?.tipo === 'no' && nota.en === en ? nota : undefined)
function PorQueNo({ e, en, id }: { e: Estado; en: string; id: string }) {
  const no = porque(e, en)
  return no ? (
    <small key={no.vez} id={id} role="alert">
      {no.porque}
    </small>
  ) : null
}

/** Se añade como se dice: «caja de jitomate 12 kg». Al quedar, el campo se vacía para el siguiente. */
function Nueva({ e, etiqueta, ejemplo, alAnadir }: { e: Estado; etiqueta: string; ejemplo: string; alAnadir: (escrita: string) => boolean }) {
  const [escrita, setEscrita] = useState('')
  const no = porque(e, NUEVA)
  return (
    <li className="ct-nueva" data-tiembla={no ? no.vez % 2 : undefined}>
      <form
        onSubmit={(x) => {
          x.preventDefault()
          if (alAnadir(escrita)) setEscrita('')
        }}
      >
        <label>
          <Ico icon={Add01Icon} size={20} />
          <input
            aria-label={etiqueta}
            aria-invalid={no ? true : undefined}
            aria-describedby={no ? 'ct-no-nueva' : undefined}
            placeholder={ejemplo}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={60}
            value={escrita}
            onChange={(x) => {
              e.al.callar()
              setEscrita(x.target.value)
            }}
          />
        </label>
        {escrita.trim() && (
          <Boton type="submit" talla="chico">
            Añadir
          </Boton>
        )}
      </form>
      <PorQueNo e={e} en={NUEVA} id="ct-no-nueva" />
    </li>
  )
}

/** Un campo que se guarda al salir de él. Escape lo deja como estaba. */
function Escrito({ valor, etiqueta, className, inputMode, mal, describe, alEntrar, alEscribir, alGuardar, alDejar }: { valor: string; etiqueta: string; className: string; inputMode?: 'text'; mal: boolean; describe: string; alEntrar: () => void; alEscribir: (v: string) => void; alGuardar: (v: string) => void; alDejar: () => void }) {
  const [escrito, setEscrito] = useState<string | null>(null)
  const guarda = () => {
    if (escrito !== null && escrito.trim() && escrito !== valor) alGuardar(escrito)
    else alDejar()
    setEscrito(null)
  }
  const alSalir = useRef(guarda)
  alSalir.current = guarda
  const sucio = escrito !== null
  useEffect(() => () => void (sucio && alSalir.current()), [sucio])
  return (
    <input
      className={className}
      aria-label={etiqueta}
      aria-invalid={mal || undefined}
      aria-describedby={mal ? describe : undefined}
      inputMode={inputMode}
      autoComplete="off"
      enterKeyHint="done"
      maxLength={40}
      value={escrito ?? valor}
      onFocus={(x) => {
        alEntrar()
        x.currentTarget.select()
      }}
      onChange={(x) => {
        setEscrito(x.target.value)
        alEscribir(x.target.value)
      }}
      onBlur={guarda}
      onKeyDown={(x) => {
        if (x.key === 'Enter') x.currentTarget.blur()
        if (x.key !== 'Escape') return
        setEscrito(null)
        alDejar()
      }}
    />
  )
}
const Quitar = ({ que, alTocar }: { que: string; alTocar: () => void }) => (
  <button type="button" className="ct-quitar" aria-label={`Quitar ${que}`} onClick={alTocar}>
    <Ico icon={Cancel01Icon} size={18} />
  </button>
)

function DeCompra({ e, de }: { e: Estado; de: Compra }) {
  const suya = de.id === e.compra?.id
  const dice = `${de.empaque} de ${de.insumo.toLowerCase()}`
  return (
    <li data-elegida={suya ? '' : undefined} data-tiembla={porque(e, de.id) ? porque(e, de.id)!.vez % 2 : undefined}>
      <button type="button" className="ct-que" aria-pressed={suya} onClick={() => e.al.elegir(de.id)}>
        <strong>{de.insumo}</strong>
        <span>{de.empaque}</span>
      </button>
      <Escrito valor={enCorto(de.trae, de.unidad)} etiqueta={`Cuánto trae: ${dice}`} className="ct-trae a-hundido" mal={porque(e, de.id) !== undefined} describe={`ct-no-${de.id}`} alEntrar={() => e.al.elegir(de.id)} alEscribir={(v) => (e.al.callar(), e.al.ver(de, v))} alGuardar={(v) => e.al.traer(de, v)} alDejar={e.al.dejarDeVer} />
      <Quitar que={dice} alTocar={() => e.al.quitarCompra(de)} />
      <PorQueNo e={e} en={de.id} id={`ct-no-${de.id}`} />
    </li>
  )
}
const Medidas = ({ e }: { e: Estado }) => (
  <ul>
    <Nueva e={e} etiqueta="Añadir lo que compras" ejemplo="Caja de jitomate 12 kg" alAnadir={e.al.comprar} />
    {e.k.compras.map((de) => (
      <DeCompra key={de.id} e={e} de={de} />
    ))}
  </ul>
)

const lasVeces = ({ veces }: MotivoDelNegocio) => (veces === null ? null : <span className="ct-veces">{veces ? `${veces} este mes` : 'Sin usar'}</span>)
/** El que aquí sólo se ve. */
function Fijo({ e, de }: { e: Estado; de: MotivoDelNegocio }) {
  const suyo = de.id === e.motivo
  return (
    <li className="ct-fijo" data-elegida={suyo ? '' : undefined}>
      <button type="button" className="ct-que" aria-pressed={suyo} onClick={() => e.al.elegirMotivo(de.id)}>
        <strong>{de.nombre}</strong>
      </button>
      {lasVeces(de)}
    </li>
  )
}
function DeMotivo({ e, de }: { e: Estado; de: MotivoDelNegocio }) {
  const no = porque(e, de.id)
  return (
    <li data-elegida={de.id === e.motivo ? '' : undefined} data-tiembla={no ? no.vez % 2 : undefined}>
      <Escrito valor={de.nombre} etiqueta={`Motivo: ${de.nombre}`} className="ct-motivo" mal={no !== undefined} describe={`ct-no-${de.id}`} alEntrar={() => e.al.elegirMotivo(de.id)} alEscribir={(v) => (e.al.callar(), e.al.verMotivo(v))} alGuardar={(v) => e.al.nombrar(de.id, v)} alDejar={e.al.dejarDeVer} />
      {lasVeces(de)}
      <Quitar que={de.nombre} alTocar={() => e.al.quitarMotivo(de.id)} />
      <PorQueNo e={e} en={de.id} id={`ct-no-${de.id}`} />
    </li>
  )
}
function LosDe({ e }: { e: Estado }) {
  const lista = useRef<HTMLUListElement>(null)
  useSeccion(lista)
  return (
    <ul ref={lista} data-cambia="funde">
      {e.fija ? <li className="ct-sola">{e.para === 'merma' ? 'Son los mismos para todos los restaurantes.' : `Los cambia ${LA_CAMBIAN}.`}</li> : <Nueva e={e} etiqueta="Añadir motivo" ejemplo="Añadir motivo" alAnadir={e.al.anadirMotivo} />}
      {e.k.motivos[e.para].map((de) => (e.fija ? <Fijo key={de.id} e={e} de={de} /> : <DeMotivo key={de.id} e={e} de={de} />))}
    </ul>
  )
}
const Motivos = ({ e }: { e: Estado }) => <LosDe key={e.para} e={e} />
const Avisos = ({ e: { k, al } }: { e: Estado }) => (
  <div data-regla="agotado">
    <span aria-hidden>Lo que se acaba sale de la carta</span>
    <Interruptor etiqueta="Lo que se acaba sale de la carta" activo={k.avisos.apagaLaCarta} alCambiar={al.agotado} />
  </div>
)

const DE = { medidas: Medidas, motivos: Motivos, avisos: Avisos } as const
export function Abajo({ e }: { e: Estado }) {
  const Suyo = DE[e.parte]
  return (
    <Tarjeta key={e.parte} i={2} hueco="ac-lista-hueco cj-abajo ct-abajo" className={e.parte === 'avisos' ? 'cj-reglas' : 'ct-lista'}>
      <Suyo e={e} />
    </Tarjeta>
  )
}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { TOPE_COMISION, type Reglas } from '~/site/reglas-caja'
import { Interruptor } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { Tarjeta } from '~/ui/tarjeta'

import type { Estado } from './cajas-estado'

// LO DEMÁS DE RETIROS Y DEL CORTE: lo que se toca una vez en la vida.

const PAGAN = [
  { value: 'caja', label: 'Caja' },
  { value: 'gerencia', label: 'Gerencia' },
] as const
const CANCELA = [
  { value: 'pin', label: 'Con PIN' },
  { value: 'gerencia', label: 'Sólo gerencia' },
] as const
const SALE = [
  { value: 'ambos', label: 'Papel y PDF' },
  { value: 'papel', label: 'Papel' },
  { value: 'pdf', label: 'PDF' },
] as const
/** «3.5» son 350. */
const enCentesimas = (escrita: string) => Math.round((Number(escrita) || 0) * 100)
/** Nadie es de almacén todavía: lo guardado así se lee con quien sí puede. */
const quienPaga = (pagan: Reglas['pagan']) => (pagan === 'ambos' || pagan === 'caja' ? 'caja' : 'gerencia')

/** Una regla y, debajo de su nombre, por qué no se pudo. `campo`: el que se escribe; los menús ya dicen el suyo. */
function Regla({ e: { nota }, cual, dice, campo, children }: { e: Estado; cual: keyof Reglas; dice: string; campo?: string; children: ReactNode }) {
  const no = nota?.tipo === 'no' && nota.en === 'regla' && nota.de === cual ? nota : undefined
  return (
    // Con cada intento que no sirve, vuelve a temblar.
    <div data-regla={cual} data-tiembla={no ? no.vez % 2 : undefined}>
      <span>
        {campo ? <label htmlFor={campo}>{dice}</label> : <span aria-hidden>{dice}</span>}
        {no && (
          <small key={no.vez} id={`cj-no-${cual}`} role="alert">
            {no.porque}
          </small>
        )}
      </span>
      {children}
    </div>
  )
}

/** Se escribe y se guarda al salir de ella. Vacía es que no hay, y el corte no la enseña. */
function Comision({ e: { reglas, nota, al }, id }: { e: Estado; id: string }) {
  const [escrita, setEscrita] = useState<string | null>(null)
  const guarda = () => {
    if (escrita !== null) al.regla('comision', /\d/.test(escrita) ? enCentesimas(escrita) : null)
    setEscrita(null)
  }
  const alSalir = useRef(guarda)
  alSalir.current = guarda
  useEffect(() => () => alSalir.current(), [])
  const mal = nota?.tipo === 'no' && nota.en === 'regla' && nota.de === 'comision'
  return (
    <label className="cj-pct a-hundido">
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        aria-label="Comisión de la terminal, por ciento"
        aria-invalid={mal || undefined}
        aria-describedby={mal ? 'cj-no-comision' : undefined}
        placeholder="0"
        value={escrita ?? (reglas.comision === null ? '' : String(reglas.comision / 100))}
        onFocus={(x) => x.currentTarget.select()}
        onChange={(x) => {
          const t = x.target.value.replace(',', '.')
          if (!/^\d{0,3}(\.\d{0,2})?$/.test(t)) return
          // La tecla que se pasa no entra, y se dice hasta dónde llega.
          if (enCentesimas(t) > TOPE_COMISION) return al.regla('comision', enCentesimas(t))
          al.callar()
          setEscrita(t)
        }}
        onBlur={guarda}
        onKeyDown={(x) => {
          if (x.key === 'Enter') guarda()
          else if (x.key === 'Escape') {
            al.callar()
            setEscrita(null)
          }
        }}
      />
      %
    </label>
  )
}

export function LasReglas({ e }: { e: Estado }) {
  const { reglas, al } = e
  const comision = useId()
  return (
    <Tarjeta key={e.parte} i={2} hueco="ac-lista-hueco cj-abajo" className="cj-reglas">
      {e.parte === 'retiros' ? (
        <>
          <Regla e={e} cual="pagan" dice="Le pagan a proveedores">
            <Selector etiqueta="Quién le paga a proveedores con dinero de la caja" opciones={PAGAN} valor={quienPaga(reglas.pagan)} alCambiar={(v) => v !== quienPaga(reglas.pagan) && al.regla('pagan', v)} />
          </Regla>
          <Regla e={e} cual="cancela" dice="Cancelar lo ya enviado">
            <Selector etiqueta="Quién cancela lo que ya se mandó a cocina" opciones={CANCELA} valor={reglas.cancela} alCambiar={(v) => al.regla('cancela', v)} />
          </Regla>
        </>
      ) : (
        <>
          <Regla e={e} cual="comision" dice="Comisión de la terminal" campo={comision}>
            <Comision e={e} id={comision} />
          </Regla>
          <Regla e={e} cual="sale" dice="El corte sale en">
            <Selector etiqueta="En qué sale el corte" opciones={SALE} valor={reglas.sale} alCambiar={(v) => al.regla('sale', v)} />
          </Regla>
          <Regla e={e} cual="aCiegas" dice="Contar sin ver cuánto debe haber">
            <Interruptor etiqueta="Contar sin ver cuánto debe haber" activo={reglas.aCiegas} alCambiar={(v) => al.regla('aCiegas', v)} />
          </Regla>
        </>
      )}
    </Tarjeta>
  )
}

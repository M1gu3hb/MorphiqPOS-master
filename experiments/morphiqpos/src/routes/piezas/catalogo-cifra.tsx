import type { ReactNode } from 'react'

import { comoSeDice, enCorto } from '~/data/medidas'
import type { ParaQue } from '~/site/catalogo'
import { useEnLinea } from '~/site/idavuelta'
import { cx, vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Segmentado } from '~/ui/controles'
import { Suelta } from '~/ui/tarjeta'
import { Tecleada } from '~/ui/tecleada'

import { Enlazado } from './cajas-cifra'
import { diasDichos, type Estado } from './catalogo-estado'

// LA RESPUESTA ENORME de cada parte: cuánto trae lo que está en la báscula, cuántos motivos hay y con cuánto se avisa.

/** `letras`: la respuesta es una palabra; de cuántas letras es la más larga que puede salir ahí. */
type Dice = { antes: string; grande: ReactNode; letras?: number; lee: string; pie?: ReactNode }
const palabra = (antes: string, dice: string, letras: number, pie?: ReactNode): Dice => ({ antes, grande: dice, letras, lee: `${antes} ${dice}`, pie })

function deMedidas({ compra }: Estado): Dice {
  if (!compra) return palabra('En el catálogo no hay', 'Nada', 5)
  const { numero, medida } = comoSeDice(compra.trae, compra.unidad)
  const antes = `${compra.empaque.endsWith('a') ? 'Una' : 'Un'} ${compra.empaque.toLowerCase()} de ${compra.insumo.toLowerCase()} trae`
  return { antes, grande: <Tecleada texto={numero} prefijo="" sufijo={medida} className="ac-cifra" />, lee: `${antes} ${numero} ${medida}` }
}
const PARA = [
  { value: 'merma', label: 'Merma' },
  { value: 'cancelar', label: 'Cancelar' },
  { value: 'descuento', label: 'Descuento' },
  { value: 'cortesia', label: 'Cortesía' },
] as const satisfies readonly { value: ParaQue; label: string }[]
const CUANDO: Readonly<Record<ParaQue, string>> = { merma: 'Si algo se tira, hay', cancelar: 'Al cancelar, hay', descuento: 'Al descontar, hay', cortesia: 'Al invitar, hay' }
function deMotivos({ k, para, al }: Estado): Dice {
  const n = k.motivos[para].length
  const opciones = k.sinAlmacen ? PARA.filter((p) => p.value !== 'merma') : PARA
  return palabra(CUANDO[para], `${n} ${n === 1 ? 'motivo' : 'motivos'}`, 9, <Segmentado etiqueta="Para qué son los motivos" opciones={opciones} valor={para} alCambiar={al.paraQue} />)
}
const DIAS = [1, 2, 3, 5].map((d) => ({ value: String(d), label: diasDichos(d) }))
const NUNCA = { value: '0', label: 'No avisar' }
function deAvisos({ k, compra, al }: Estado): Dice {
  const { dias } = k.avisos
  // El aviso sale solo de lo que se gasta: con uno a la vista se entiende.
  const ejemplo = dias > 0 && compra?.gastoDiario ? `${compra.insumo}: avisa en ${enCorto(String(Number(compra.gastoDiario) * dias), compra.unidad)}` : null
  const pie = (
    <>
      <Segmentado etiqueta="Con cuánto se avisa" opciones={[...DIAS, NUNCA]} valor={String(dias)} alCambiar={(v) => al.dias(Number(v))} />
      <p className="ct-ejemplo">{ejemplo ?? '\u00a0'}</p>
    </>
  )
  return dias ? palabra('Avisa cuando quede para', diasDichos(dias), 7, pie) : palabra('Si algo se acaba', 'No avisa', 8, pie)
}
const DICE = { medidas: deMedidas, motivos: deMotivos, avisos: deAvisos } as const

function LaNota({ e: { nota, k, al } }: { e: Estado }) {
  const enLinea = useEnLinea()
  if (!k.guardado) {
    const otra = nota?.tipo === 'no' && nota.en === 'cifra' ? nota : null
    return (
      <p className="ac-nota" data-tiembla={otra ? otra.vez % 2 : undefined}>
        <b role="alert" key={otra?.vez}>
          {otra?.porque ?? 'No se guardó'}
        </b>{' '}
        {/* Con su `key`: al lograrlo, el foco no se queda en «Deshacer», que sale en este mismo lugar. */}
        <Enlazado key="reintentar" alTocar={al.reintentar}>
          Reintentar
        </Enlazado>
      </p>
    )
  }
  const guardado = nota?.tipo === 'guardado'
  const deshacer = guardado && k.puedeDeshacer && <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>
  if (!enLinea) {
    return (
      <p className="ac-nota">
        <b role="status">Sin conexión. Se guarda al volver.</b> {deshacer}
      </p>
    )
  }
  return guardado ? <p className="ac-nota">Guardado {deshacer}</p> : null
}

export function Cifra({ e }: { e: Estado }) {
  const { antes, grande, letras, lee, pie } = DICE[e.parte](e)
  return (
    <Suelta key={e.parte} i={1} className="ac-dice">
      <p className="sr-only" role="status">
        {lee}
      </p>
      <p aria-hidden className="ac-antes">
        <span key={antes} className="a-cambia">
          {antes}
        </span>
      </p>
      <div aria-hidden className={cx('ac-grande', letras !== undefined && 'ac-palabra')} style={letras ? vars({ '--letras': letras }) : undefined}>
        <Cambia key={letras === undefined ? 'cifra' : lee}>{grande}</Cambia>
      </div>
      {pie && <div className="ac-pie">{pie}</div>}
      <LaNota e={e} />
    </Suelta>
  )
}

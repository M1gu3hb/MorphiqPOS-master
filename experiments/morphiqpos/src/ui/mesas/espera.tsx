import { Cancel01Icon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { anotarEspera, despues, quitarEspera, regresarEspera, useGesto, useSesion, type EnEspera } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { CAMPO, Contador } from '../entradas'
import { useEstirar } from '../estirar'
import { Hoja } from '../hoja'

const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`
const cuanto = (desde: number, ahora: number) => {
  const min = Math.max(0, Math.floor((ahora - desde) / 60_000))
  return min === 0 ? 'acaba de llegar' : `espera hace ${min} min`
}

/** Dónde caben ahora mismo, de la más justa a la más grande. */
export const dondeCaben = (mesas: readonly Mesa[], cuantos: number) => mesas.filter((m) => m.estado === 'libre' && m.sillas >= cuantos).sort((a, b) => a.sillas - b.sillas)

/** Con el motor, mientras el servidor contesta no se toca dos veces. */
function Quitar({ e, alQuitar }: { e: EnEspera; alQuitar: () => void }) {
  const va = useGesto('quitarEspera', e.id)?.fase === 'enviando'
  return (
    <button type="button" className="a-redondo size-11 shrink-0" aria-label={`Quitar a ${e.nombre} de la lista`} disabled={va} onClick={alQuitar}>
      <Ico icon={Cancel01Icon} size={18} />
    </button>
  )
}

/** La lista de espera: quién llegó primero, cuántos son y si ya hay dónde sentarlos. «Sentar» lleva al plano a tocar la mesa. */
export function HojaEspera({ abierta, alCerrar, alSentar }: { abierta: boolean; alCerrar: () => void; alSentar: (e: EnEspera) => void }) {
  const s = useSesion()
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [cuantos, setCuantos] = useState(2)
  const [ahora, setAhora] = useState(() => Date.now())
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!abierta) return
    setAhora(Date.now())
    const t = window.setInterval(() => setAhora(Date.now()), 20_000)
    return () => window.clearInterval(t)
  }, [abierta])
  const lista = s.espera ?? []
  const ol = useRef<HTMLOListElement>(null)
  const estira = useEstirar(ol, lista.map((e) => e.id).join())
  const falta = nombre.trim().length < 2
  const anota = useGesto('anotarEspera', 'lista')?.fase === 'enviando'
  const anotar = () => {
    if (falta) return campo.current?.focus()
    despues(anotarEspera(nombre.trim(), cuantos), () => {
      momento('reserva')
      setNombre('')
      setCuantos(2)
      setAhora(Date.now())
      campo.current?.focus()
    })
  }
  const quitar = (e: EnEspera) => {
    despues(quitarEspera(e.id), () => {
      momento('quitar')
      avisar({ titulo: `${e.nombre} ya no espera`, icono: UserMultipleIcon, accion: { texto: 'Deshacer', alHacer: () => void regresarEspera(e) } })
    })
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Lista de espera"
      nota={lista.length ? `${lista.length === 1 ? 'Espera 1 grupo' : `Esperan ${lista.length} grupos`}, ${personas(lista.reduce((t, e) => t + e.personas, 0))}.` : 'Anota a quien llega y no tiene mesa.'}
      pie={
        <Boton aria-disabled={falta || undefined} cargando={anota} onClick={anotar} data-sonido="ninguno">
          <span key={falta ? 'falta' : 'anota'} className="a-cambia">
            {falta ? 'Escribe a nombre de quién' : `Anotar a ${nombre.trim().split(' ')[0]}`}
          </span>
        </Boton>
      }
    >
      <div className="grid">
        <ol ref={ol} {...estira} className={cx('relative grid', lista.length > 0 && '-mt-3')}>
          {lista.map((e) => {
            const caben = dondeCaben(s.mesas, e.personas)
            return (
              <li key={e.id} data-e={e.id} className="flex items-center gap-3 border-b border-raya py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-medium break-words">{e.nombre}</p>
                  <p className="a-etiqueta mt-0.5 tabular-nums">
                    {personas(e.personas)} · {cuanto(e.llego, ahora)}
                  </p>
                </div>
                <Boton tono={caben.length ? 'secundario' : 'fantasma'} talla="chico" aria-disabled={!caben.length || undefined} aria-label={caben.length ? `Sentar a ${e.nombre}` : `${e.nombre}: todavía no hay mesa para ${e.personas}`} onClick={() => caben.length && alSentar(e)}>
                  {caben.length ? 'Sentar' : 'Sin mesa'}
                </Boton>
                <Quitar e={e} alQuitar={() => quitar(e)} />
              </li>
            )
          })}
        </ol>
        <form
          className={cx('grid gap-4 transition-[margin] duration-300', lista.length > 0 && 'mt-6')}
          onSubmit={(ev) => {
            ev.preventDefault()
            anotar()
          }}
        >
          <div>
            <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
              A nombre de
            </label>
            <input ref={campo} id={`${id}-n`} type="text" name="espera" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(ev) => setNombre(ev.target.value)} placeholder="Por ejemplo: Familia Ruiz" className={`${CAMPO} mt-2`} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-[0.9375rem] font-medium">Cuántos son</p>
            <Contador etiqueta="Personas que esperan" valor={cuantos} min={1} max={40} alCambiar={setCuantos} />
          </div>
        </form>
      </div>
    </Hoja>
  )
}

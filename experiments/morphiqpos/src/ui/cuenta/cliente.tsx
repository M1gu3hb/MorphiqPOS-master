import { Search01Icon, UserAdd01Icon, UserIcon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { buscarClientes, visitasDe, type Cliente } from '~/data/clientes'
import { mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { laMesa } from '~/site/nombres'
import { altaCliente, nombreDeMesa, ponerCliente, useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { CAMPO } from '../entradas'
import { Estado } from '../estado'
import { Hoja } from '../hoja'

// El cliente de la cuenta: se busca por nombre o por teléfono, o se da de alta ahí mismo. Con cliente, la cuenta
// lleva su nombre, el ticket por WhatsApp sabe a qué número va y la visita cuenta al cobrar.

/** El cliente de una mesa, si tiene. */
export const clienteDeMesa = (s: { clientes: readonly Cliente[]; clienteDe: Readonly<Record<number, string>> }, mesa: number) => s.clientes.find((c) => c.id === s.clienteDe[mesa]) ?? null

function Ficha({ c, elegido, alElegir }: { c: Cliente; elegido: boolean; alElegir: () => void }) {
  return (
    <li>
      <button type="button" aria-pressed={elegido} onClick={alElegir} className={cx('a-cliente w-full text-left', elegido && 'a-cliente-puesto')}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[0.9375rem] font-medium">{c.nombre}</span>
          <span className="a-etiqueta shrink-0 tabular-nums">{visitasDe(c)}</span>
        </span>
        <span className="a-etiqueta mt-0.5 block tabular-nums">
          {c.telefono}
          {c.visitas > 0 && ` · vino ${c.ultima} · ${mxn0(c.gasto)} en total`}
        </span>
        {c.ultimoPedido && <span className="mt-1.5 block text-[0.8125rem] text-pretty text-suave">Pidió: {c.ultimoPedido}</span>}
        {c.nota &&
          (/alergi/i.test(c.nota) ? (
            <Estado tono="alerta" className="mt-1">
              {c.nota}
            </Estado>
          ) : (
            <span className="mt-1 block text-[0.8125rem] font-medium text-pretty">{c.nota}</span>
          ))}
      </button>
    </li>
  )
}

export function HojaCliente({ abierta, alCerrar, mesa }: { abierta: boolean; alCerrar: () => void; mesa: number }) {
  const s = useSesion()
  const actual = clienteDeMesa(s, mesa)
  const [texto, setTexto] = useState('')
  const [alta, setAlta] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const buscar = useRef<HTMLInputElement>(null)
  const id = useId()
  useEffect(() => {
    if (!abierta) return
    setTexto('')
    setAlta(false)
    setNombre('')
    setTelefono('')
  }, [abierta])

  const lista = buscarClientes(s.clientes, texto)
  const poner = (c: Cliente | null) => {
    ponerCliente(mesa, c?.id ?? null)
    momento('opcion')
    alCerrar()
    if (c) avisar({ titulo: `La cuenta de ${laMesa(mesa)} es de ${c.nombre}`, detalle: c.visitas ? `${visitasDe(c)} · vino ${c.ultima}` : 'Primera visita', icono: UserIcon })
  }
  const abrirAlta = () => {
    // Lo que se buscó ya es el nombre (o el teléfono, si son números).
    const soloNumeros = /^[\d\s]+$/.test(texto)
    setNombre(soloNumeros ? '' : texto.trim())
    setTelefono(soloNumeros ? texto.trim() : '')
    setAlta(true)
  }
  const telefonoBien = telefono.replace(/\D/g, '').length === 10
  const guardar = () => {
    if (!nombre.trim() || !telefonoBien) return
    const nuevo = altaCliente({ nombre: nombre.trim(), telefono: telefono.replace(/\D/g, '').replace(/(\d{2})(\d{4})(\d{4})/, '$1 $2 $3') })
    ponerCliente(mesa, nuevo)
    momento('agregar')
    alCerrar()
    avisar({ titulo: `${nombre.trim()} ya es cliente`, detalle: `La cuenta de ${laMesa(mesa)} va a su nombre`, icono: UserAdd01Icon })
  }

  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={alta ? 'Cliente nuevo' : 'Cliente de la cuenta'}
      nota={alta ? 'Con su teléfono le llega el ticket por WhatsApp.' : `${nombreDeMesa(mesa)} · busca por nombre o teléfono`}
      pie={
        alta ? (
          <>
            <Boton tono="fantasma" onClick={() => setAlta(false)} className="mr-auto">
              Volver a buscar
            </Boton>
            <Boton disabled={!nombre.trim() || !telefonoBien} onClick={guardar}>
              Guardar y poner en la cuenta
            </Boton>
          </>
        ) : actual ? (
          <Boton tono="fantasma" onClick={() => poner(null)} className="mr-auto">
            Quitar a {actual.nombre.split(' ')[0]} de la cuenta
          </Boton>
        ) : undefined
      }
    >
      {alta ? (
        <div className="grid gap-4">
          <div>
            <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
              Nombre
            </label>
            <input id={`${id}-n`} type="text" name="nombre" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Como le dicen en el restaurante…" className={cx(CAMPO, 'mt-2')} />
          </div>
          <div>
            <label htmlFor={`${id}-t`} className="text-[0.9375rem] font-medium">
              Teléfono
            </label>
            <input id={`${id}-t`} type="tel" name="telefono" inputMode="tel" autoComplete="off" spellCheck={false} value={telefono} maxLength={14} onChange={(e) => setTelefono(e.target.value)} placeholder="10 dígitos…" aria-describedby={`${id}-ta`} className={cx(CAMPO, 'mt-2 tabular-nums')} />
            <p id={`${id}-ta`} className="a-etiqueta mt-1.5">
              {telefono && !telefonoBien ? 'Son 10 dígitos.' : 'Sólo se usa para mandarle su ticket.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="relative">
            <Ico icon={Search01Icon} size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" />
            <input ref={buscar} type="search" name="cliente" aria-label="Buscar cliente por nombre o teléfono" autoComplete="off" spellCheck={false} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre o teléfono…" className={cx(CAMPO, 'pl-10')} />
          </div>
          {lista.length > 0 ? (
            <ul className="grid gap-2">
              {lista.map((c) => (
                <Ficha key={c.id} c={c} elegido={c.id === actual?.id} alElegir={() => poner(c)} />
              ))}
            </ul>
          ) : (
            <p className="a-etiqueta text-pretty">Nadie con «{texto.trim()}». Si es su primera visita, dalo de alta: toma diez segundos.</p>
          )}
          <Boton tono="secundario" antes={UserAdd01Icon} onClick={abrirAlta} className="justify-self-start">
            {texto.trim() ? `Dar de alta «${texto.trim()}»` : 'Dar de alta un cliente'}
          </Boton>
        </div>
      )}
    </Hoja>
  )
}

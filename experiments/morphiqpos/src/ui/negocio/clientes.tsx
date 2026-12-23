import { ArrowRight01Icon, Search01Icon, UserAdd01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { buscarClientes, visitasDe, type Cliente } from '~/data/clientes'
import { mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { laMesa } from '~/site/nombres'
import { altaCliente, useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { CAMPO } from '../entradas'
import { Estado } from '../estado'
import { BarrasH } from '../graficas2'
import { Hoja } from '../hoja'
import { Tarjeta } from '../tarjeta'

// Los clientes frecuentes, para la dueña: quién viene, cada cuánto, cuánto deja y qué conviene saber de él. Son los
// mismos a los que se les pone nombre a la cuenta en Cobrar: dar de alta a alguien aquí lo deja listo allá.

/** Una alergia no es una nota más: se ve en el tono de alerta, como en Cocina. */
const esAlergia = (nota: string) => /alergi/i.test(nota)

const iniciales = (nombre: string) => {
  const p = nombre.trim().split(/\s+/)
  return (p[0][0] + (p[1]?.[0] ?? '')).toUpperCase()
}

function Detalle({ c, mesa }: { c: Cliente; mesa?: number }) {
  return (
    <div className="grid gap-6">
      {mesa !== undefined && <p className="rounded-control bg-hundido px-4 py-3 text-[0.9375rem]">Ahora mismo está en <span className="font-medium">{laMesa(mesa)}</span>.</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        <div>
          <dt className="a-etiqueta">Ha venido</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{c.visitas === 0 ? 'Todavía no' : visitasDe(c)}</dd>
        </div>
        <div>
          <dt className="a-etiqueta">Última vez</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium first-letter:uppercase">{c.visitas === 0 ? 'Será su primera' : c.ultima}</dd>
        </div>
        <div>
          <dt className="a-etiqueta">Ha dejado</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn0(c.gasto)}</dd>
        </div>
        <div>
          <dt className="a-etiqueta">Por visita</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{c.visitas ? mxn0(c.gasto / c.visitas) : '—'}</dd>
        </div>
        <div className="col-span-2">
          <dt className="a-etiqueta">Teléfono para su ticket</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums" translate="no">
            {c.telefono}
          </dd>
        </div>
        {c.ultimoPedido && (
          <div className="col-span-2">
            <dt className="a-etiqueta">Lo último que pidió</dt>
            <dd className="mt-1 text-[0.9375rem] text-pretty">{c.ultimoPedido}</dd>
          </div>
        )}
      </dl>
      {c.nota && (
        <p className="border-t border-raya pt-5 text-[0.9375rem] text-pretty">
          <span className="a-etiqueta block">Conviene saber</span>
          {esAlergia(c.nota) ? (
            <Estado tono="alerta" talla="grande" className="mt-1">
              {c.nota}
            </Estado>
          ) : (
            <span className="mt-1 block font-medium">{c.nota}</span>
          )}
        </p>
      )}
    </div>
  )
}

function Alta({ alCerrar, sugerido }: { alCerrar: () => void; sugerido: string }) {
  const id = useId()
  const soloNumeros = /^[\d\s]+$/.test(sugerido)
  const [nombre, setNombre] = useState(soloNumeros ? '' : sugerido.trim())
  const [telefono, setTelefono] = useState(soloNumeros ? sugerido.trim() : '')
  const telefonoBien = telefono.replace(/\D/g, '').length === 10
  const falta = nombre.trim().length < 2 ? 'Escribe su nombre' : !telefonoBien ? 'Faltan dígitos del teléfono' : null
  const campoNombre = useRef<HTMLInputElement>(null)
  const campoTelefono = useRef<HTMLInputElement>(null)
  const guardar = () => {
    // Con algo faltante no se guarda: el foco va al primer campo que falta.
    if (falta) return (nombre.trim().length < 2 ? campoNombre : campoTelefono).current?.focus()
    altaCliente({ nombre: nombre.trim(), telefono: telefono.replace(/\D/g, '').replace(/(\d{2})(\d{4})(\d{4})/, '$1 $2 $3') })
    momento('agregar')
    alCerrar()
    avisar({ titulo: `${nombre.trim()} ya es cliente`, detalle: 'En Cobrar ya se le puede poner la cuenta a su nombre', icono: UserAdd01Icon })
  }
  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        guardar()
      }}
    >
      <div>
        <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
          Nombre
        </label>
        <input ref={campoNombre} id={`${id}-n`} type="text" name="nombre" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Como le dicen en el restaurante…" className={cx(CAMPO, 'mt-2')} />
      </div>
      <div>
        <label htmlFor={`${id}-t`} className="text-[0.9375rem] font-medium">
          Teléfono
        </label>
        <input ref={campoTelefono} id={`${id}-t`} type="tel" name="telefono" inputMode="tel" autoComplete="off" spellCheck={false} value={telefono} maxLength={14} onChange={(e) => setTelefono(e.target.value)} placeholder="10 dígitos…" aria-describedby={`${id}-ta`} className={cx(CAMPO, 'mt-2 tabular-nums')} />
        <p id={`${id}-ta`} className="a-etiqueta mt-1.5">
          {telefono && !telefonoBien ? 'Son 10 dígitos.' : 'Sólo se usa para mandarle su ticket por WhatsApp.'}
        </p>
      </div>
      <div className="flex justify-end">
        <p className="sr-only" role="status">
          {falta ?? ''}
        </p>
        <Boton icono={UserAdd01Icon} aria-disabled={falta !== null} onClick={guardar} data-sonido="ninguno">
          {falta ?? 'Dar de alta'}
        </Boton>
      </div>
    </form>
  )
}

type Abierta = { que: 'ficha'; id: string } | { que: 'alta' } | null

export function Clientes() {
  const s = useSesion()
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState<Abierta>(null)
  const [vista, setVista] = useState<Abierta>(null)
  useEffect(() => {
    if (abierta) setVista(abierta)
  }, [abierta])
  const lista = buscarClientes(s.clientes, texto)
  const cliente = vista?.que === 'ficha' ? s.clientes.find((c) => c.id === vista.id) : undefined
  const mesaDe = (id: string) => {
    const par = Object.entries(s.clienteDe).find(([, c]) => c === id)
    return par ? Number(par[0]) : undefined
  }
  const cerrar = () => setAbierta(null)
  const mejores = [...s.clientes].sort((a, b) => b.gasto - a.gasto).slice(0, 4)
  const visitas = s.clientes.reduce((t, c) => t + c.visitas, 0)
  const gasto = s.clientes.reduce((t, c) => t + c.gasto, 0)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="a-etiqueta">Clientes frecuentes</h2>
            <p className="mt-1 text-[0.9375rem] tabular-nums">
              <span className="font-medium">{s.clientes.length} clientes</span>
              <span className="text-suave"> · {visitas} visitas entre todos</span>
            </p>
          </div>
          <Boton antes={UserAdd01Icon} onClick={() => setAbierta({ que: 'alta' })} aria-haspopup="dialog">
            Nuevo cliente
          </Boton>
        </div>
        <div className="relative mt-5">
          <Ico icon={Search01Icon} size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" />
          <input type="search" name="cliente" aria-label="Buscar cliente por nombre o teléfono" autoComplete="off" spellCheck={false} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre o teléfono…" className={cx(CAMPO, 'pl-10')} />
        </div>
        {lista.length === 0 ? (
          <div className="mt-5">
            <p className="text-[0.9375rem] text-pretty text-suave">
              <span className="font-medium text-tinta">Nadie con «{texto.trim()}».</span> Si es su primera visita, dalo de alta: toma diez segundos y su ticket le llega al teléfono.
            </p>
            <Boton tono="secundario" antes={UserAdd01Icon} className="mt-4" onClick={() => setAbierta({ que: 'alta' })} aria-haspopup="dialog">
              Dar de alta «{texto.trim()}»
            </Boton>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-raya">
            {lista.map((c) => {
              const mesa = mesaDe(c.id)
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setAbierta({ que: 'ficha', id: c.id })} aria-haspopup="dialog" className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 py-3 text-left outline-offset-2">
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-hundido text-[0.75rem] font-semibold text-suave">
                      {iniciales(c.nombre)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-medium">{c.nombre}</span>
                      <span className="a-etiqueta block truncate tabular-nums">
                        {mesa !== undefined ? `En ${laMesa(mesa)} ahora · ` : ''}
                        {c.visitas === 0 ? 'Primera vez' : `${visitasDe(c)} · vino ${c.ultima}`}
                        {c.nota && !esAlergia(c.nota) ? ` · ${c.nota}` : ''}
                      </span>
                      {c.nota && esAlergia(c.nota) && (
                        <Estado tono="alerta" className="mt-0.5">
                          {c.nota}
                        </Estado>
                      )}
                    </span>
                    <span className="shrink-0 text-right text-[0.9375rem] tabular-nums">
                      {mxn0(c.gasto)}
                      <span className="a-etiqueta block">{c.visitas ? `${mxn0(c.gasto / c.visitas)} por visita` : 'sin visitas'}</span>
                    </span>
                    <Ico icon={ArrowRight01Icon} size={16} className="shrink-0 text-tenue max-sm:hidden" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta i={2} hueco="lg:col-span-5" className="p-6 sm:p-7">
        <h2 className="a-etiqueta">Los que más dejan</h2>
        <BarrasH
          className="mt-4"
          etiqueta={`Los clientes que más han dejado: ${mejores.map((c) => `${c.nombre}, ${mxn0(c.gasto)}`).join('; ')}`}
          filas={mejores.map((c) => ({ clave: c.id, nombre: c.nombre, detalle: `${visitasDe(c)} · vino ${c.ultima}`, valor: c.gasto, texto: mxn0(c.gasto) }))}
          vacia="Todavía no hay clientes con visitas."
        />
        <p className="mt-6 border-t border-raya pt-5 text-[0.875rem] text-pretty text-suave">
          Entre todos han dejado <span className="font-medium text-tinta tabular-nums">{mxn0(gasto)}</span>. Para que una visita cuente, en Cobrar toca «Cliente» y ponle su nombre a la cuenta: su ticket le llega por WhatsApp.
        </p>
      </Tarjeta>

      <Hoja abierta={abierta !== null} alCerrar={cerrar} titulo={vista?.que === 'alta' ? 'Nuevo cliente' : (cliente?.nombre ?? 'Cliente')} nota={vista?.que === 'alta' ? 'Con su teléfono le llega el ticket por WhatsApp.' : undefined}>
        {vista?.que === 'alta' ? <Alta key={String(abierta !== null)} alCerrar={cerrar} sugerido={texto} /> : cliente ? <Detalle c={cliente} mesa={mesaDe(cliente.id)} /> : null}
      </Hoja>
    </div>
  )
}

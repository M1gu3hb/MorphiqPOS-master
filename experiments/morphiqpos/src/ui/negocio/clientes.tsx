import { ArrowRight01Icon, Search01Icon, UserAdd01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { visitasDe } from '~/data/clientes'
import { mxn0 } from '~/data/restaurante'
import { conElMotor, useClientes, useFicha } from '~/site/datos/clientes'
import { laMesa } from '~/site/nombres'

import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { CAMPO } from '../entradas'
import { Estado } from '../estado'
import { BarrasH } from '../graficas2'
import { Hoja } from '../hoja'
import { Tarjeta } from '../tarjeta'
import { DatosDelCliente } from './cliente-datos'
import { Detalle, PieDelCliente } from './cliente-ficha'

// Los clientes frecuentes, para la dueña: quién viene, cada cuánto, cuánto deja y qué conviene saber de él. Son los
// mismos a los que se les pone nombre a la cuenta en Cobrar: dar de alta a alguien aquí lo deja listo allá.

/** Una alergia no es una nota más: se ve en el tono de alerta, como en Cocina. */
const esAlergia = (nota: string) => /alergi/i.test(nota)

const iniciales = (nombre: string) => {
  const p = nombre.trim().split(/\s+/)
  return (p[0][0] + (p[1]?.[0] ?? '')).toUpperCase()
}
/** Con el motor el ticket todavía no se le manda solo a nadie. */
const PARA_QUE_CUENTE = conElMotor ? 'Para que una visita cuente, en Cobrar toca «Cliente» y ponle su nombre a la cuenta.' : 'Para que una visita cuente, en Cobrar toca «Cliente» y ponle su nombre a la cuenta: su ticket le llega por WhatsApp.'

type Abierta = { que: 'ficha' | 'corregir'; id: string } | { que: 'alta' } | null

export function Clientes() {
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState<Abierta>(null)
  const [vista, setVista] = useState<Abierta>(null)
  useEffect(() => {
    if (abierta) setVista(abierta)
  }, [abierta])
  const { clientes: lista, suman, trayendo, porque, mas } = useClientes(texto)
  const suya = useFicha(abierta && 'id' in abierta ? abierta.id : undefined)
  // Mientras la hoja se va, lo que decía.
  const ultima = useRef(suya)
  if (suya) ultima.current = suya
  const cliente = suya ?? (!abierta && vista && 'id' in vista && ultima.current?.id === vista.id ? ultima.current : undefined)
  const cerrar = () => setAbierta(null)
  const mejores = suman?.mejores ?? []
  const buscado = texto.trim()

  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="a-etiqueta">Clientes frecuentes</h2>
            <p className="mt-1 text-[0.9375rem] tabular-nums">
              <span className="font-medium">{suman ? `${suman.clientes} ${suman.clientes === 1 ? 'cliente' : 'clientes'}` : 'Clientes'}</span>
              {suman && <span className="text-suave"> · {suman.visitas} {suman.visitas === 1 ? 'visita' : 'visitas'} entre todos</span>}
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
        {(porque || (trayendo && lista.length === 0)) && (
          <p role="status" className="mt-5 text-[0.9375rem] text-pretty text-suave">
            {!porque ? 'Trayendo los clientes…' : lista.length === 0 ? `No se pudieron ver los clientes. ${porque}` : `Esto es lo último que se vio. ${porque}`}
          </p>
        )}
        {lista.length === 0 && (trayendo || porque) ? null : lista.length === 0 ? (
          <div className="mt-5">
            <p className="text-[0.9375rem] text-pretty text-suave">
              <span className="font-medium text-tinta">{buscado ? `Nadie con «${buscado}».` : 'Todavía no hay clientes.'}</span> {buscado ? 'Si es su primera visita, dalo' : 'Da'} de alta{buscado ? '' : ' al primero'}: toma diez segundos{conElMotor ? '.' : ' y su ticket le llega al teléfono.'}
            </p>
            <Boton tono="secundario" antes={UserAdd01Icon} className="mt-4" onClick={() => setAbierta({ que: 'alta' })} aria-haspopup="dialog">
              {buscado ? `Dar de alta «${buscado}»` : 'Dar de alta un cliente'}
            </Boton>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-raya">
            {lista.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setAbierta({ que: 'ficha', id: c.id })} aria-haspopup="dialog" className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 py-3 text-left outline-offset-2">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-hundido text-[0.75rem] font-semibold text-suave">
                    {iniciales(c.nombre)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-medium">{c.nombre}</span>
                    <span className="a-etiqueta block truncate tabular-nums">
                      {c.mesa !== undefined ? `En ${laMesa(c.mesa)} ahora · ` : ''}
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
            ))}
          </ul>
        )}
        {mas && (
          <Boton tono="fantasma" className="mt-3" onClick={() => void mas()}>
            Ver más
          </Boton>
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
          Entre todos han dejado <span className="font-medium text-tinta tabular-nums">{mxn0(suman?.gasto ?? 0)}</span>. {PARA_QUE_CUENTE}
        </p>
      </Tarjeta>

      <Hoja
        abierta={abierta !== null}
        alCerrar={cerrar}
        titulo={vista?.que === 'alta' ? 'Nuevo cliente' : (cliente?.nombre ?? 'Cliente')}
        nota={vista?.que === 'alta' ? (conElMotor ? 'Con su teléfono lo encuentras la próxima vez.' : 'Con su teléfono le llega el ticket por WhatsApp.') : undefined}
        pie={conElMotor && vista?.que === 'ficha' && cliente ? <PieDelCliente key={cliente.id} c={cliente} alCorregir={() => setAbierta({ que: 'corregir', id: cliente.id })} alBorrar={cerrar} /> : undefined}
      >
        {vista?.que === 'alta' ? (
          <DatosDelCliente key={String(abierta !== null)} alTerminar={(id) => setAbierta(id ? { que: 'ficha', id } : null)} sugerido={texto} />
        ) : !cliente ? (
          conElMotor && vista && (
            <p role="status" className="a-etiqueta">
              Trayendo su ficha…
            </p>
          )
        ) : vista?.que === 'corregir' ? (
          <DatosDelCliente key={cliente.id} c={cliente} alTerminar={(id) => setAbierta(id ? { que: 'ficha', id } : null)} />
        ) : (
          <Detalle c={cliente} />
        )}
      </Hoja>
    </div>
  )
}

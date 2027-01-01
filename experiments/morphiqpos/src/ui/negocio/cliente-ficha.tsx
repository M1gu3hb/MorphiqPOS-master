import { Delete02Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { telefonoDe, visitasDe, type Cliente } from '~/data/clientes'
import { mxn, mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { conElMotor, type FichaEnPantalla } from '~/site/datos/clientes'
import { useSoloLaVe } from '~/site/datos/puestos'
import { hayFrecuentes } from '~/site/frecuentes'
import { laMesa } from '~/site/nombres'

import { avisar } from '../aviso'
import { Boton } from '../controles'
import { Estado } from '../estado'
import { useSinSegundoToque } from '../hoja'

// LA FICHA DE UN CLIENTE: cuánto ha venido, qué ha dejado y qué conviene saber de él. Con el motor dice además qué pide más y cada
// una de sus visitas, y desde aquí se corrige, se une con otra suya o se borra.

/** Una alergia no es una nota más: se ve en el tono de alerta, como en Cocina. */
const esAlergia = (nota: string) => /alergi/i.test(nota)
const DIA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const DIA_Y_ANO = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const elDia = (ms: number) => (new Date(ms).getFullYear() === new Date().getFullYear() ? DIA : DIA_Y_ANO).format(ms)

const Dato = ({ que, children, ancho }: { que: string; children: React.ReactNode; ancho?: true }) => (
  <div className={ancho && 'col-span-2'}>
    <dt className="a-etiqueta">{que}</dt>
    <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{children}</dd>
  </div>
)

/** Otra ficha con su mismo teléfono. Se unen sólo si alguien lo pide. */
function MismoTelefono({ c, otra }: { c: Cliente; otra: FichaEnPantalla['mismoTelefono'][number] }) {
  const [va, setVa] = useState(false)
  const [no, setNo] = useState('')
  const unir = async () => {
    if (!conElMotor || va) return
    setVa(true)
    setNo('')
    const r = await conElMotor.unirClientes(c.id, otra.id)
    setVa(false)
    if (!r.ok) return setNo(r.porque)
    momento('unir')
    avisar({ titulo: 'Las dos fichas ya son una', detalle: `Las visitas quedaron con ${c.nombre}` })
  }
  return (
    <div role="group" aria-label={`${otra.nombre} tiene el mismo teléfono`} className="rounded-control bg-hundido px-4 py-3">
      <p className="text-[0.9375rem] text-pretty">
        <span className="font-medium">{otra.nombre}</span> tiene el mismo teléfono<span className="text-suave tabular-nums"> · {visitasDe(otra)}</span>. Si es la misma persona, une las dos fichas. Después no se separan.
      </p>
      {no && (
        <p role="alert" className="mt-1">
          <Estado tono="alerta">{no}</Estado>
        </p>
      )}
      <Boton tono="secundario" className="mt-2" cargando={va} onClick={() => void unir()} data-sonido="ninguno">
        Unirlas en ésta
      </Boton>
    </div>
  )
}

/** Lo que sólo sabe el servidor. */
function SuHistoria({ c: { pide, ultimasVisitas, visitas } }: { c: FichaEnPantalla }) {
  if (!ultimasVisitas.length) return null
  return (
    <>
      <div className="border-t border-raya pt-5">
        <h3 className="a-etiqueta">Lo que más pide</h3>
        <p className="mt-1 text-[0.9375rem] text-pretty">{pide.map(({ nombre, piezas }) => (piezas === 1 ? nombre : `${nombre} (${piezas})`)).join(', ')}</p>
      </div>
      <div className="border-t border-raya pt-5">
        <h3 className="a-etiqueta">{visitas > ultimasVisitas.length ? `Sus últimas ${ultimasVisitas.length} visitas` : 'Sus visitas'}</h3>
        <ul className="mt-1 divide-y divide-raya">
          {ultimasVisitas.map((v) => (
            <li key={v.id} className="flex items-baseline justify-between gap-4 py-2.5 text-[0.9375rem]">
              <span className="min-w-0">
                <span className="block truncate">{v.dice}</span>
                <span className="a-etiqueta block tabular-nums">
                  {elDia(v.cuando)} · folio {v.folio}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{mxn(v.gasto)}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

export function Detalle({ c }: { c: Cliente | FichaEnPantalla }) {
  return (
    <div className="grid grid-cols-1 gap-6">
      {c.mesa !== undefined && <p className="rounded-control bg-hundido px-4 py-3 text-[0.9375rem]">Ahora mismo está en <span className="font-medium">{laMesa(c.mesa)}</span>.</p>}
      {'mismoTelefono' in c && c.mismoTelefono.map((otra) => <MismoTelefono key={otra.id} c={c} otra={otra} />)}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        <Dato que="Ha venido">{c.visitas === 0 ? 'Todavía no' : visitasDe(c)}</Dato>
        <Dato que="Última vez">
          <span className="block first-letter:uppercase">{c.visitas === 0 ? 'Será su primera' : c.ultima}</span>
        </Dato>
        <Dato que="Ha dejado">{mxn0(c.gasto)}</Dato>
        <Dato que="Por visita">{c.visitas ? mxn0(c.gasto / c.visitas) : '—'}</Dato>
        <Dato que={conElMotor ? 'Teléfono' : 'Teléfono para su ticket'} ancho>
          <span translate="no">{telefonoDe(c)}</span>
        </Dato>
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
            <Estado tono="alerta" talla="grande" className="mt-1 whitespace-normal!">
              {c.nota}
            </Estado>
          ) : (
            <span className="mt-1 block font-medium">{c.nota}</span>
          )}
        </p>
      )}
      {'ultimasVisitas' in c && <SuHistoria c={c} />}
    </div>
  )
}

/** Corregirlo, o borrarlo: esto lo hace la dirección, y antes dice qué se va y qué se queda. */
export function PieDelCliente({ c, alCorregir, alBorrar }: { c: Cliente; alCorregir: () => void; alBorrar: () => void }) {
  const soloLaVe = useSoloLaVe()
  const [dudando, setDudando] = useState(false)
  const [va, setVa] = useState(false)
  const [no, setNo] = useState('')
  const alTocar = useSinSegundoToque(dudando)
  const borrar = async () => {
    if (!conElMotor || va) return
    setVa(true)
    setNo('')
    const r = await conElMotor.borrarCliente(c.id)
    setVa(false)
    if (!r.ok) return setNo(r.porque)
    momento('quitar')
    alBorrar()
    avisar({ titulo: 'Se borró el cliente', detalle: c.visitas ? 'Sus ventas se quedan, sin su nombre' : 'Su nombre y su teléfono ya no están', icono: Delete02Icon })
  }
  if (!dudando) {
    return (
      <div key="pie" className="flex w-full flex-wrap items-center justify-end gap-3" onClickCapture={alTocar}>
        {!soloLaVe && (
          <Boton tono="fantasma" antes={Delete02Icon} className="mr-auto" onClick={() => setDudando(true)}>
            Borrar
          </Boton>
        )}
        <Boton tono="secundario" antes={PencilEdit02Icon} onClick={alCorregir}>
          Corregir
        </Boton>
      </div>
    )
  }
  return (
    <div key="dudando" role="group" aria-label={`Borrar a ${c.nombre}`} className="a-asoma w-full" onClickCapture={alTocar}>
      <p className="text-[0.9375rem] text-pretty">
        {hayFrecuentes().si ? 'Se borran su nombre, su teléfono, su nota y su tarjeta, con lo que haya juntado. ' : 'Se borran su nombre, su teléfono y su nota. '}
        {c.visitas > 0 && 'Sus ventas se quedan completas, sin decir de quién fueron. '}No se puede deshacer.
      </p>
      {no && (
        <p role="alert" className="mt-1">
          <Estado tono="alerta">{no}</Estado>
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        <Boton tono="fantasma" autoFocus onClick={() => setDudando(false)}>
          Dejarlo
        </Boton>
        <Boton tono="secundario" antes={Delete02Icon} cargando={va} onClick={() => void borrar()} data-sonido="ninguno">
          Borrarlo
        </Boton>
      </div>
    </div>
  )
}

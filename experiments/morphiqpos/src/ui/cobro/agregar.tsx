import { Add01Icon, Alert02Icon, ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { CATEGORIAS, cartaViva, opcionesDe, platillo, precioDe, resumenDe, seElige, type Como, type Opciones, type Platillo } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { mandaAlCobrar } from '~/portal/pedido'
import { agregarParaCobrar } from '~/site/para-cobrar'
import { agregarAparte, lineasDe, nombreDeMesa, sesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import { Ico } from '~/ui/base'
import { BotonElegido, Grupos, useEleccion } from '~/ui/comanda/eleccion'
import { Boton } from '~/ui/controles'
import { Contador } from '~/ui/entradas'
import { useEstirar } from '~/ui/estirar'
import { Hoja } from '~/ui/hoja'

// «Un café más», sin salir de Cobrar. Se junta aquí y entra a la cuenta al mandarlo a cocina, todo de una vez: si cierran la
// hoja, la cuenta se queda como estaba. Lo que se pide al final (bebidas y postres) va primero; lo demás, abajo o buscándolo.

const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const PRIMERO = ['bebidas', 'postres']
/** Las secciones de la carta de ahora: con el motor son las del negocio, con sus propias claves, y se reconocen por su nombre. */
const enOrden = () => [...new Set([...PRIMERO.flatMap((x) => CATEGORIAS.filter((c) => c.id === x || llano(c.nombre) === x)), ...CATEGORIAS])]

type Pide = { id: string; platillo: string; opciones: Opciones; cantidad: number; nota?: string; como: Como }
const cuesta = (x: Pide) => {
  const p = cartaViva().find((y) => y.id === x.platillo)
  return p ? precioDe(p, x.opciones, x.como) * x.cantidad : 0
}

/**
 * Entran a la cuenta y salen a cocina, cada uno en su renglón: lo que el mesero o la mesa tengan pendiente, aunque sea igual, se queda
 * como estaba. Lo que se acabó con la hoja abierta no entra, y se dice.
 */
export function agregaYManda(mesa: number, piden: readonly Omit<Pide, 'id'>[]) {
  const seAcabo = piden.filter((x) => platillo(x.platillo).agotado)
  const van = piden.filter((x) => !seAcabo.includes(x))
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) agregarParaCobrar(mesa, van.map(({ platillo, opciones, cantidad, nota, como }) => ({ platillo, opciones, cantidad, nota: nota?.trim() || undefined, ...como })))
  else {
    const antes = lineasDe(sesion(), mesa)
    van.forEach((x) => agregarAparte(mesa, x.platillo, x.opciones, x.cantidad, x.nota, [], undefined, x.como))
    mandaAlCobrar(
      mesa,
      lineasDe(sesion(), mesa)
        .filter((l) => !l.enviada && !antes.includes(l))
        .map((l) => l.id),
    )
  }
  if (seAcabo.length) avisar({ titulo: `Se acabó: ${[...new Set(seAcabo.map((x) => platillo(x.platillo).nombre))].join(', ')}`, detalle: 'No se agregó a la cuenta.', tono: 'alerta', icono: Alert02Icon })
}

export function HojaAgregar({ abierta, alCerrar, mesa }: { abierta: boolean; alCerrar: () => void; mesa: number }) {
  const [busca, setBusca] = useState('')
  const [con, setCon] = useState<Platillo | null>(null)
  const [piden, setPiden] = useState<readonly Pide[]>([])
  const serie = useRef(0)
  const lista = useRef<HTMLUListElement>(null)
  const estira = useEstirar(lista, piden.map((x) => x.id).join())
  const texto = llano(busca.trim())
  const carta = cartaViva().filter((p) => !p.baja && (!texto || llano(`${p.nombre} ${p.nota}`).includes(texto)))
  const piezas = piden.reduce((t, x) => t + x.cantidad, 0)
  const cerrar = () => {
    setBusca('')
    setCon(null)
    setPiden([])
    alCerrar()
  }
  const junta = (x: Omit<Pide, 'id'>) => {
    momento('agregar')
    const suyo = JSON.stringify([x.platillo, x.opciones, x.nota, x.como])
    setPiden((v) => {
      const igual = x.como.peso === undefined && v.find((y) => JSON.stringify([y.platillo, y.opciones, y.nota, y.como]) === suyo)
      return igual ? v.map((y) => (y === igual ? { ...y, cantidad: y.cantidad + x.cantidad } : y)) : [...v, { ...x, id: `p${++serie.current}` }]
    })
  }
  const toca = (p: Platillo) => {
    if (p.agotado) return
    if (seElige(p)) return setCon(p)
    junta({ platillo: p.id, opciones: opcionesDe(p), cantidad: 1, como: {} })
  }
  if (con)
    return (
      <Elige
        key={con.id}
        p={con}
        abierta={abierta}
        alVolver={() => setCon(null)}
        alCerrar={cerrar}
        alAgregar={(x) => {
          junta(x)
          setCon(null)
        }}
      />
    )
  return (
    <Hoja
      abierta={abierta}
      alCerrar={cerrar}
      titulo="Agregar a la cuenta"
      nota={nombreDeMesa(mesa)}
      pie={
        <>
          <p className="a-etiqueta mr-auto min-w-0 text-pretty tabular-nums" role="status">
            {piezas ? `Se suman ${mxn(piden.reduce((t, x) => t + cuesta(x), 0))}` : 'Toca lo que quieren.'}
          </p>
          <Boton
            icono={ArrowRight01Icon}
            disabled={!piezas}
            onClick={(e) => {
              agregaYManda(mesa, piden)
              momento('enviar', { desde: e.currentTarget })
              cerrar()
            }}
          >
            Mandar a cocina
          </Boton>
        </>
      }
    >
      <ul ref={lista} {...estira} aria-label="Lo que se agrega" className="divide-y divide-raya">
        {piden.map((x) => (
          <li key={x.id} data-e={x.id} className="flex min-h-14 items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-medium text-pretty">{cartaViva().find((p) => p.id === x.platillo)?.nombre}</span>
              <span className="a-etiqueta block text-pretty tabular-nums">{[resumenDe({ platillo: x.platillo, opciones: x.opciones, nota: x.nota, ...x.como }), mxn(cuesta(x))].filter(Boolean).join(' · ')}</span>
            </span>
            <Contador
              etiqueta={`Cuántos: ${cartaViva().find((p) => p.id === x.platillo)?.nombre}`}
              valor={x.cantidad}
              min={0}
              max={20}
              alCambiar={(n) => setPiden((v) => (n > 0 ? v.map((y) => (y.id === x.id ? { ...y, cantidad: n } : y)) : v.filter((y) => y.id !== x.id)))}
            />
          </li>
        ))}
      </ul>
      <input
        type="search"
        name="agregar-a-la-cuenta"
        autoComplete="off"
        enterKeyHint="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        aria-label="Buscar en la carta"
        placeholder="Buscar en toda la carta…"
        className="a-hundido a-buscar mt-3 block h-11 w-full rounded-full px-5 text-[0.9375rem] outline-offset-2 placeholder:text-suave"
      />
      {enOrden().map(({ id, nombre }) => {
        const suyos = carta.filter((p) => p.categoria === id)
        if (!suyos.length) return null
        return (
          <section key={id} aria-label={nombre} className="mt-5">
            <h3 className="a-etiqueta">{nombre}</h3>
            <ul className="divide-y divide-raya">
              {suyos.map((p) => (
                <li key={p.id}>
                  <button type="button" className="a-agrega" aria-disabled={p.agotado || undefined} onClick={() => toca(p)}>
                    <span className="min-w-0 flex-1 text-pretty">{p.nombre}</span>
                    <span className="text-suave tabular-nums">{p.agotado ? 'Agotado' : mxn(p.precio)}</span>
                    <Ico icon={Add01Icon} size={18} className={p.agotado ? 'invisible' : undefined} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {!carta.length && <p className="a-etiqueta mt-6 text-center text-pretty">Nada en la carta se llama así.</p>}
    </Hoja>
  )
}

/** El que lleva opciones, medida o peso: cómo lo quieren, antes de juntarlo. */
function Elige({ p, abierta, alVolver, alCerrar, alAgregar }: { p: Platillo; abierta: boolean; alVolver: () => void; alCerrar: () => void; alAgregar: (x: Omit<Pide, 'id'>) => void }) {
  const e = useEleccion(p)
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={p.nombre}
      nota={mxn(e.importe)}
      pie={
        <>
          <Boton tono="secundario" antes={ArrowLeft01Icon} className="mr-auto" onClick={alVolver}>
            La carta
          </Boton>
          <Contador etiqueta={`Cuántos: ${p.nombre}`} valor={e.cantidad} min={1} max={20} alCambiar={e.setCantidad} />
          <BotonElegido e={e} onClick={() => alAgregar({ platillo: p.id, opciones: e.opciones, cantidad: e.cantidad, nota: e.nota.trim() || undefined, como: e.como })}>
            Agregar
          </BotonElegido>
        </>
      }
    >
      <Grupos p={p} e={e} />
    </Hoja>
  )
}

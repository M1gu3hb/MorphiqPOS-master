import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { billetes, sumaDe, type Arranque } from '~/data/arranque'
import { momento } from '~/momentos'
import { pesos as dinero } from '~/portal/datos/cuenta'
import { pon } from '~/site/arranque'
import { Boton } from '~/ui/controles'
import { Contador } from '~/ui/entradas'

// LA VENTA DE PRÁCTICA: pedir, cocina, cobrar y el papel, con su carta de verdad. En la maqueta se levanta por dónde va la venta. No
// toma folio, no entra a la caja ni a ventas: al terminar se borra. Con el motor son las pantallas de siempre marcadas PRÁCTICA.

export type Va = 'pide' | 'cocina' | 'cobra' | 'papel'
/** Lo que se levanta en la maqueta en cada momento. */
export const ARRIBA: Record<Va, string> = { pide: 'aparatos', cocina: 'cocina', cobra: 'cobro', papel: 'ticket' }
/** Lo que ya llegó a la maqueta para entonces. */
export const LLEGO: Record<Va, readonly string[]> = {
  pide: ['aparatos'],
  cocina: ['aparatos', 'avisos'],
  cobra: ['aparatos', 'avisos', 'cobro', 'cajas'],
  papel: ['aparatos', 'avisos', 'cobro', 'cajas', 'ticket'],
}

type Pedido = Readonly<Record<string, number>>
export function usePractica() {
  const [va, setVa] = useState<Va>('pide')
  const [pedido, setPedido] = useState<Pedido>({})
  const [paga, setPaga] = useState<number | null>(null)
  const otra = () => {
    setVa('pide')
    setPedido({})
    setPaga(null)
  }
  return { va, setVa, pedido, setPedido, paga, setPaga, otra }
}

/** Con cuántos platillos se practica: los primeros de su carta. */
const DE_LA_CARTA = 5

type Props = ReturnType<typeof usePractica> & { a: Arranque; alIrACarta: () => void }

export function PasoPractica(p: Props) {
  const { a, va } = p
  if (a.practico) return <Lista a={a} otra={p.otra} />
  if (a.platillos.length === 0)
    return (
      <div className="pa-pregunta">
        <h2>Falta la carta</h2>
        <p>Con un platillo ya puedes practicar.</p>
        <Boton icono={ArrowRight01Icon} onClick={p.alIrACarta}>
          Poner la carta
        </Boton>
      </div>
    )
  if (va === 'pide') return <Pide {...p} />
  if (va === 'cocina') return <Cocina {...p} />
  if (va === 'cobra') return <Cobra {...p} />
  return <Papel {...p} />
}

function Pide({ a, pedido, setPedido, setVa }: Props) {
  const total = sumaDe(a, pedido)
  return (
    <div className="pa-pregunta">
      <h2>{a.mesas ? 'La mesa 1 te pide' : 'Te piden en el mostrador'}</h2>
      <ul className="pa-pide">
        {a.platillos.slice(0, DE_LA_CARTA).map((x) => (
          <li key={x.nombre}>
            <span>
              {x.nombre}
              <small>{dinero(x.centavos)}</small>
            </span>
            <Contador valor={pedido[x.nombre] ?? 0} max={20} etiqueta={x.nombre} alCambiar={(n) => setPedido({ ...pedido, [x.nombre]: n })} />
          </li>
        ))}
      </ul>
      <Boton
        icono={ArrowRight01Icon}
        aria-disabled={total === 0}
        data-sonido="ninguno"
        onClick={() => {
          if (total === 0) return
          momento('enviar')
          setVa('cocina')
        }}
      >
        {total === 0 ? 'Toca lo que pidieron' : `Mandar a cocina · ${dinero(total)}`}
      </Boton>
    </div>
  )
}

const renglones = (a: Arranque, pedido: Pedido) => a.platillos.filter((x) => (pedido[x.nombre] ?? 0) > 0).map((x) => ({ ...x, n: pedido[x.nombre]! }))

function Cocina({ a, pedido, setVa }: Props) {
  return (
    <div className="pa-pregunta">
      <h2>Ya la tiene cocina</h2>
      <ul className="pa-comanda">
        {renglones(a, pedido).map((x) => (
          <li key={x.nombre}>
            <b>{x.n}</b>
            {x.nombre}
          </li>
        ))}
      </ul>
      <Boton
        icono={ArrowRight01Icon}
        data-sonido="ninguno"
        onClick={() => {
          momento('comandaLista')
          setVa('cobra')
        }}
      >
        Ya está listo
      </Boton>
    </div>
  )
}

function Cobra({ a, pedido, paga, setPaga, setVa }: Props) {
  const total = sumaDe(a, pedido)
  return (
    <div className="pa-pregunta">
      <h2>Son {dinero(total)}</h2>
      <p>¿Con cuánto te pagan?</p>
      <div className="pa-atajos">
        {billetes(total).map((b) => (
          <button key={b} type="button" className="a-pestana a-hundido" aria-pressed={paga === b} data-puesto={paga === b ? '' : undefined} onClick={() => setPaga(b)}>
            {b === total ? 'Justo' : dinero(b)}
          </button>
        ))}
      </div>
      <p className="pa-cambio" role="status">
        {paga !== null && (paga === total ? 'Sin cambio' : `Das ${dinero(paga - total)} de cambio`)}
      </p>
      <Boton
        icono={ArrowRight01Icon}
        aria-disabled={paga === null}
        data-sonido="ninguno"
        onClick={() => {
          if (paga === null) return
          momento('cobro')
          setVa('papel')
        }}
      >
        {paga === null ? 'Elige con cuánto' : 'Cobrar'}
      </Boton>
    </div>
  )
}

function Papel({ a, pedido, paga }: Props) {
  const total = sumaDe(a, pedido)
  return (
    <div className="pa-pregunta">
      <h2>Y sale su ticket</h2>
      <div className="pa-papel">
        <b>{a.nombre.trim() || 'Tu restaurante'}</b>
        <i>PRÁCTICA</i>
        <dl>
          {renglones(a, pedido).map((x) => (
            <div key={x.nombre}>
              <dt>
                {x.n} {x.nombre}
              </dt>
              <dd>{dinero(x.centavos * x.n)}</dd>
            </div>
          ))}
          <div className="pa-total">
            <dt>Total</dt>
            <dd>{dinero(total)}</dd>
          </div>
          {paga !== null && paga > total && (
            <div>
              <dt>Cambio</dt>
              <dd>{dinero(paga - total)}</dd>
            </div>
          )}
        </dl>
      </div>
      <Boton
        icono={ArrowRight01Icon}
        data-sonido="ninguno"
        onClick={() => {
          momento('ticket')
          pon('practica', { practico: true })
        }}
      >
        Terminar y borrarla
      </Boton>
    </div>
  )
}

function Lista({ a, otra }: { a: Arranque; otra: () => void }) {
  return (
    <div className="pa-pregunta">
      <h2>{a.nombre.trim() || 'Tu restaurante'} ya puede abrir</h2>
      <p>La venta de práctica se borró: no quedó en la caja, en ventas ni en el inventario.</p>
      <button
        type="button"
        className="pa-luego"
        onClick={() => {
          otra()
          pon('practica', { practico: false })
        }}
      >
        Practicar otra vez
      </button>
    </div>
  )
}

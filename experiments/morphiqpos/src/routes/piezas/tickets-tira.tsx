import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

import { METODOS } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { devueltoDe, enPedazos, formasDe, piezasDe, platilloQueSeVe, quedanPorCobrar, type Coincide, type Hallada, type Venta } from '~/data/tickets'
import { MOTOR } from '~/site/datos/encendido'
import { seMueve } from '~/site/prefs'
import { useSesion } from '~/site/sesion'
import { resorteCss, RESORTES } from '~/tokens'

import { diaDeVenta, lugarDeVenta, quedaCobrado } from './tickets-estado'
import type { DelDia, Lista } from './tickets-lista'

// LA TIRA: el día en un solo ticket, lo más nuevo arriba. Lo que se cobra entra por la ranura y empuja lo demás. Cada venta es una
// ficha de vidrio; la elegida se vuelve papel, y ese papel corre por debajo de las demás hasta su ticket.

/** Lo del día completo, no sólo lo que ya se bajó: la venta y la propina que dice el corte, ya sin lo devuelto. */
function Dia({ dia, suyo: { ventas, venta, propina, deOtroDia, sinMonto } }: { dia: Venta['dia']; suyo: DelDia }) {
  const cuantas = `${ventas} ${ventas === 1 ? 'venta' : 'ventas'}`
  const cual = <strong>{dia === 'hoy' ? 'Hoy' : 'Ayer'}</strong>
  // Quien cuenta a ciegas ve cuántas van, no cuánto suman.
  if (sinMonto)
    return (
      <li className="ve-dia">
        {cual}
        <span>{cuantas}</span>
        {ventas > 0 && <span className="ve-dia-menos">Cuánto suman se ve al contar la caja</span>}
      </li>
    )
  return (
    <li className="ve-dia">
      {cual}
      <strong>{mxn(venta)}</strong>
      <span>{cuantas}</span>
      <span>{propina > 0 && `y ${mxn(propina)} de propina`}</span>
      {deOtroDia > 0 && <span className="ve-dia-menos">Ya sin {mxn(deOtroDia)} de {MOTOR ? 'otro día' : 'ayer'} que se devolvieron hoy</span>}
    </li>
  )
}

/** Lo que mide la orilla cortada del ticket. */
const ORILLA = 12
const ESTADO: Partial<Record<Venta['estado'], string>> = { abierta: 'Sin cobrar', devuelta: 'Devuelta', cancelada: 'Cancelada sin cobrar' }
/** Sin decir cuánto fue, todas llevan su palabra. De las abiertas sí se sabe lo que falta. */
const SIN_MONTO: Partial<Record<Venta['estado'], string>> = { ...ESTADO, cobrada: 'Cobrada', parte: 'Devuelta en parte' }

type Estaba = { arriba: number; corta: boolean }
/** El papel que une la venta elegida con su ticket. Al elegir otra es el mismo: corre desde donde estaba. Si a esa altura ya no hay ticket, se recoge. */
function Lengua({ estaba }: { estaba: RefObject<Estaba | null> }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const renglon = el.parentElement!
    const antes = estaba.current
    if (antes) el.toggleAttribute('data-corta', antes.corta)
    const { top } = el.getBoundingClientRect()
    if (antes && seMueve()) {
      const { curva, ms } = resorteCss(RESORTES.vivo)
      el.animate([{ transform: `translateY(${antes.arriba - top}px)` }, { transform: 'none' }], { duration: ms, easing: curva })
    }
    const ticket = document.querySelector('.ve-ticket')
    const mide = () => {
      if (!ticket) return
      const suyo = renglon.getBoundingClientRect()
      const del = ticket.getBoundingClientRect()
      el.toggleAttribute('data-corta', suyo.bottom > del.bottom - ORILLA || suyo.top < del.top + ORILLA)
    }
    mide()
    const o = new ResizeObserver(mide)
    if (ticket) o.observe(ticket)
    const corren = [renglon.parentElement, ticket?.closest('.ve-derecha')]
    corren.forEach((x) => x?.addEventListener('scroll', mide, { passive: true }))
    return () => {
      estaba.current = { arriba: el.getBoundingClientRect().top, corta: el.hasAttribute('data-corta') }
      o.disconnect()
      corren.forEach((x) => x?.removeEventListener('scroll', mide))
    }
  }, [estaba])
  return <i ref={ref} aria-hidden className="ve-lengua" />
}

type DelRenglon = { h: Hallada; busca: string; elegida: boolean; nueva: boolean; estaba: RefObject<Estaba | null>; alElegir: (v: Venta) => void }
function Renglon({ h, busca, elegida, nueva, estaba, alElegir }: DelRenglon) {
  const { venta: v, por } = h
  const marca = (c: Coincide, texto: ReactNode) => (por.includes(c) ? <mark>{texto}</mark> : texto)
  const piezas = por.includes('platillo') ? piezasDe(busca) : []
  const { nombre, mas } = platilloQueSeVe(v, piezas)
  const total = v.estado === 'abierta' ? quedanPorCobrar([v]) : v.estado === 'devuelta' ? devueltoDe(v) || quedaCobrado(v) : quedaCobrado(v)
  const callado = v.sinMonto && v.estado !== 'abierta'
  return (
    <li data-nueva={nueva ? '' : undefined}>
      {elegida && <Lengua estaba={estaba} />}
      <button type="button" className="ve-venta s-toca a-cristal" data-talla="ficha" data-brillo={elegida ? 'no' : undefined} data-borde={elegida ? 'no' : undefined} data-venta={v.id} data-estado={v.estado} aria-current={elegida || undefined} onClick={() => alElegir(v)}>
        <span className="ve-hora">
          {v.dia === 'ayer' && <small>{diaDeVenta(v)} </small>}
          {v.hora || 'Ahora'}
        </span>
        <span className="ve-que">
          <strong>
            {marca('mesa', lugarDeVenta(v))}
            {(v.cliente || v.mesero) && <> · {marca('persona', v.cliente ?? v.mesero)}</>}
          </strong>
          <small>
            {v.folio && <>{marca('folio', v.folio)} · </>}
            {nombre && enPedazos(nombre, piezas).map((p, i) => (p.marca ? <mark key={i}>{p.texto}</mark> : p.texto))}
            {mas > 0 && ` y ${mas} más`}
          </small>
        </span>
        <span className="ve-cuanto">
          {callado ? (
            <small>{SIN_MONTO[v.estado]}</small>
          ) : (
            <>
              <strong>{marca('monto', mxn(total))}</strong>
              <small>{(v.estado === 'abierta' && v.pagos.length > 0 && 'Falta una parte') || ESTADO[v.estado] || (v.estado === 'parte' ? `Devueltos ${mxn(devueltoDe(v))}` : marca('forma', new Intl.ListFormat('es-MX').format(formasDe(v))))}</small>
            </>
          )}
        </span>
      </button>
    </li>
  )
}

export function Tira({ lista: { halladas, dias, esNueva, hayMas, vuelta, pedirMas }, busca, buscando, elegida, alElegir, vacia }: { lista: Lista; busca: string; buscando: boolean; elegida?: string; alElegir: (v: Venta) => void; vacia: ReactNode }) {
  const fin = useRef<HTMLLIElement>(null)
  const { turno } = useSesion()
  // Dónde iba el papel al soltar la venta de antes. Sólo sirve en el mismo cambio.
  const estaba = useRef<Estaba | null>(null)
  useEffect(() => {
    estaba.current = null
  })
  const pedir = useRef(pedirMas)
  pedir.current = pedirMas
  // De 40 en 40: lo demás se pide al llegar abajo.
  useEffect(() => {
    if (!fin.current) return
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && pedir.current(), { rootMargin: '400px' })
    o.observe(fin.current)
    return () => o.disconnect()
  }, [vuelta, halladas.length, hayMas])
  let antes: string | undefined
  return (
    <div className="ve-rollo">
      <i aria-hidden className="ve-ranura" data-abierta={turno ? '' : undefined} />
      <ul className="ve-tira" aria-label="Ventas, de la más nueva a la más vieja" tabIndex={-1}>
        {halladas.flatMap((h) => {
          const grupo = h.venta.estado === 'abierta' ? 'abiertas' : h.venta.dia
          const cabeza = !buscando && grupo !== antes && grupo !== 'abiertas'
          antes = grupo
          return [
            cabeza && <Dia key={grupo} dia={grupo} suyo={dias[grupo]} />,
            <Renglon key={h.venta.id} h={h} busca={busca} elegida={h.venta.id === elegida} nueva={esNueva(h.venta.id)} estaba={estaba} alElegir={alElegir} />,
          ]
        })}
        {!halladas.length && <li className="ve-nada">{vacia}</li>}
        {hayMas && <li ref={fin} aria-hidden className="ve-fin" />}
      </ul>
    </div>
  )
}

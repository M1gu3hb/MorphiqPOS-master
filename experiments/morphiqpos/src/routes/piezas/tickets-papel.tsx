import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { devueltoDe, quedanDe, type Venta } from '~/data/tickets'
import { seMueve } from '~/site/prefs'
import { useEstirar } from '~/ui/estirar'
import { partesDePrecuenta, partesDeTicket, type Parte } from '~/ui/papeles'
import { PapelImpreso } from '~/ui/ticket'

import { papelDe, quedaCobrado, type Devolviendo } from './tickets-estado'
import { LoQueLleva } from './tickets-lleva'

// El ticket de verdad: las mismas partes que salen de la impresora, y debajo de cada platillo lo que sólo leyó cocina, que en el papel
// del cliente no sale. Es siempre la misma hoja: al elegir otra venta lo suyo se
// imprime a partir de su renglón, donde el papel se une con la tira, y la hoja cambia de largo. Al devolver, sus renglones se tocan y pasan al papel de al lado.

const monto = (n: number) => mxn(n).replace('$', '')

type DelTicket = {
  v: Venta
  devolviendo?: Devolviendo
}
export function TicketDeVenta({ v, devolviendo }: DelTicket) {
  const papel = useRef<HTMLDivElement>(null)
  const hoja = useRef<HTMLDivElement>(null)
  const [va, setVa] = useState<{ v: Venta; antes?: Venta }>({ v })
  if (va.v !== v) setVa(va.v.id === v.id ? { ...va, v } : { v, antes: seMueve() ? va.v : undefined })
  // El papel se alarga o se acorta con lo que trae.
  const estira = useEstirar(papel, JSON.stringify([v.id, v.estado, v.devoluciones.length, devolviendo?.piezas, Boolean(devolviendo?.monto)]), { entra: false })
  // A qué altura de la hoja está el renglón que se tocó: de ahí sale lo suyo.
  useLayoutEffect(() => {
    const suya = hoja.current!.getBoundingClientRect()
    const renglon = document.querySelector(`[data-venta="${CSS.escape(v.id)}"]`)?.getBoundingClientRect()
    const alto = renglon?.height ? renglon.top + renglon.height / 2 - suya.top : 0
    hoja.current!.style.setProperty('--de', `${Math.max(0, Math.min(suya.height, alto))}px`)
  }, [v.id])
  useEffect(() => {
    papel.current?.closest('.ve-derecha')?.scrollTo({ top: 0, behavior: seMueve() ? 'smooth' : 'auto' })
  }, [v.id])
  return (
    <div className="s-recibo-caja s-recibo-sombra ve-ticket" data-papel="80">
      <div ref={papel} {...estira} className="s-recibo" data-devolviendo={devolviendo ? '' : undefined}>
        <div key={v.id} ref={hoja} className="ve-hoja" data-llega={va.antes ? '' : undefined}>
          <Impreso v={v} devolviendo={devolviendo} />
        </div>
        {va.antes && (
          <div key={`se va ${va.antes.id}`} aria-hidden inert className="ve-hoja" data-glass-skip="" data-se-va onAnimationEnd={() => setVa((x) => ({ ...x, antes: undefined }))}>
            <Impreso v={va.antes} />
          </div>
        )}
      </div>
    </div>
  )
}

/** Lo impreso. Al devolver, el total dice al momento con cuánto se queda la venta. */
function Impreso({ v, devolviendo }: { v: Venta; devolviendo?: Devolviendo }) {
  const partes = v.estado === 'abierta' ? partesDePrecuenta(papelDe(v)) : partesDeTicket(papelDe(v))
  const primero = partes.findIndex((p) => p.tipo === 'platillo')
  // De la lista no se supo cuánto fue: mientras llega el ticket entero dice qué llevó, sin inventar un total.
  if (v.sinMonto) return <PapelImpreso partes={[...partes.slice(0, primero), ...v.renglones.map((r): Parte => ({ tipo: 'texto', texto: r.nombre }))]} />
  const ultimo = partes.map((p) => p.tipo).lastIndexOf('platillo')
  const ya = devueltoDe(v)
  const sale = devolviendo?.monto ?? 0
  const queda = quedaCobrado(v) - sale
  const despues: Parte[] = partes.slice(ultimo + 1).flatMap((p): Parte[] =>
    // Con algo devuelto, lo que falta por pagar ya no dice nada, y el anticipo no se le resta a lo que queda: sólo se dice cuánto puso.
    p.tipo === 'suma' && p.nombre === 'Por pagar' && (ya > 0 || sale > 0) ? [] :
    p.tipo === 'suma' && p.nombre === 'Anticipo' && (ya > 0 || sale > 0) ? [{ ...p, nombre: 'Con su anticipo', valor: monto(v.anticipo ?? 0) }] :
    p.tipo === 'total' && (ya > 0 || sale > 0) ? [{ tipo: 'suma', nombre: 'Se cobró', valor: monto(quedaCobrado(v) + ya) }, { tipo: 'suma', nombre: sale > 0 ? 'Se devuelve' : 'Devuelto', valor: `−${monto(ya + sale)}` }, { ...p, nombre: 'Queda', valor: mxn(queda) }] : [p],
  )
  return (
    <>
      <PapelImpreso partes={partes.slice(0, primero)} />
      <ul className="s-recibo-platillos ve-renglones">
        {v.renglones.map((r) => {
          const hay = quedanDe(v, r)
          // Lo invitado no se separa: se va con lo último.
          const salen = devolviendo?.piezas[r.id] ?? (devolviendo?.esTodo && r.total === 0 ? hay : 0)
          const quedan = hay - salen
          const importe = monto((r.total * quedan) / r.cant)
          return (
            <li key={r.id} data-fuera={quedan === 0 ? '' : undefined}>
              {devolviendo && quedan > 0 ? (
                <button type="button" onClick={() => devolviendo.mover(r.id, 1)} aria-label={`Devolver ${quedan > 1 ? 'una de ' : ''}${r.nombre}`}>
                  <span>{quedan}</span>
                  <span>
                    {r.nombre}
                    <LoQueLleva r={r} />
                  </span>
                  <span>{importe}</span>
                </button>
              ) : (
                <p>
                  <span>{quedan || r.cant}</span>
                  <span>
                    {r.nombre}
                    <LoQueLleva r={r} />
                    {hay === 0 && <small>Devuelto</small>}
                    {hay > 0 && hay < r.cant && <small>{r.cant - hay} {r.cant - hay === 1 ? 'devuelta' : 'devueltas'}</small>}
                  </span>
                  <span>{quedan ? importe : monto(r.total)}</span>
                </p>
              )}
            </li>
          )
        })}
      </ul>
      <PapelImpreso partes={despues} />
    </>
  )
}

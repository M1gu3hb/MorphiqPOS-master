import { useEffect, useRef, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { devueltoDe, quedanDe, type Venta } from '~/data/tickets'
import { seMueve } from '~/site/prefs'
import { vars } from '~/ui/base'
import { useEstirar } from '~/ui/estirar'
import { partesDePrecuenta, partesDeTicket, type Parte } from '~/ui/papeles'
import { PapelImpreso } from '~/ui/ticket'

import { papelDe, quedaCobrado, type Devolviendo } from './tickets-estado'

// El ticket de verdad: las mismas partes que salen de la impresora. Es siempre la misma hoja: al elegir otra venta corre hacia
// donde está su renglón y cambia de largo. Al devolver, sus renglones se tocan y pasan al papel de al lado.

const monto = (n: number) => mxn(n).replace('$', '')

type DelTicket = {
  v: Venta
  /** Su lugar en la tira: dice hacia dónde corre el papel. */
  lugar: number
  devolviendo?: Devolviendo
}
export function TicketDeVenta({ v, lugar, devolviendo }: DelTicket) {
  const papel = useRef<HTMLDivElement>(null)
  const [va, setVa] = useState<{ v: Venta; lugar: number; antes?: Venta; hacia: number }>({ v, lugar, hacia: 0 })
  if (va.v !== v || va.lugar !== lugar) setVa(va.v.id === v.id ? { ...va, v, lugar } : { v, lugar, antes: seMueve() ? va.v : undefined, hacia: seMueve() ? Math.sign(lugar - va.lugar) || 1 : 0 })
  // El papel se alarga o se acorta con lo que trae.
  const estira = useEstirar(papel, JSON.stringify([v.id, v.estado, v.devoluciones.length, devolviendo?.piezas, Boolean(devolviendo?.monto)]), { entra: false })
  useEffect(() => {
    papel.current?.closest('.ve-derecha')?.scrollTo({ top: 0, behavior: seMueve() ? 'smooth' : 'auto' })
  }, [v.id])
  return (
    <div className="s-recibo-caja s-recibo-sombra ve-ticket" data-papel="80">
      <div ref={papel} {...estira} className="s-recibo" data-devolviendo={devolviendo ? '' : undefined} style={vars({ '--hacia': va.hacia })}>
        <div key={v.id} className="ve-hoja" data-llega={va.hacia ? '' : undefined}>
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
          const salen = devolviendo?.piezas[r.id] ?? 0
          const quedan = hay - salen
          const importe = monto((r.total * quedan) / r.cant)
          return (
            <li key={r.id} data-fuera={quedan === 0 ? '' : undefined}>
              {devolviendo && quedan > 0 ? (
                <button type="button" onClick={() => devolviendo.mover(r.id, 1)} aria-label={`Devolver ${quedan > 1 ? 'una de ' : ''}${r.nombre}`}>
                  <span>{quedan}</span>
                  <span>{r.nombre}</span>
                  <span>{importe}</span>
                </button>
              ) : (
                <p>
                  <span>{quedan || r.cant}</span>
                  <span>
                    {r.nombre}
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

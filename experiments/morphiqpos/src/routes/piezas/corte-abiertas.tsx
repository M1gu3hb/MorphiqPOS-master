import { esDeLlevar } from '~/data/llevar'
import { mxn } from '~/data/restaurante'
import { quedanPorCobrar, type Venta } from '~/data/tickets'
import { conectada } from '~/site/datos/encendido'
import { atender, pedidoDe } from '~/site/llevar'
import { navegar } from '~/site/router'
import { elegirMesa, nombreDeMesa, terminalRegresada } from '~/site/sesion'
import type { SigueAbierta } from '~/site/datos/traducir-corte'
import { cobrarla, useVentas, verVentas } from '~/site/tickets'
import { Boton } from '~/ui/controles'

import { lugarDeVenta } from './tickets-estado'

/** Las que se enseñan una por una; las demás se ven en Ventas. */
const CABEN = 6

const cobrar = ({ mesa }: SigueAbierta, desde: Element) => {
  const bolsa = esDeLlevar(mesa) ? pedidoDe(mesa) : undefined
  if (bolsa) atender(bolsa)
  else elegirMesa(mesa)
  navegar('cobrar', desde)
}
type Fila = Readonly<{ id: string; mesa: number; lugar: string; monto: number; cobrar: (desde: Element) => void }>

/** Lo que sigue abierto antes de cerrar, con su salida ahí mismo. Sin nada abierto, no ocupa lugar. `detiene`: es la última caja. `abiertas`: las que mandó el motor; sin él salen de Ventas. */
export function SiguenAbiertas({ abiertas: suyas, detiene }: { abiertas?: readonly SigueAbierta[]; detiene: boolean }) {
  const ventas = useVentas()
  const deVentas = (v: Venta): Fila => ({ id: v.id, mesa: v.mesa, lugar: lugarDeVenta(v), monto: quedanPorCobrar([v]), cobrar: (desde) => cobrarla(v, desde) })
  const abiertas = suyas ? suyas.map((x): Fila => ({ ...x, lugar: nombreDeMesa(x.mesa), cobrar: (desde) => cobrar(x, desde) })) : ventas.filter((v) => v.estado === 'abierta').map(deVentas)
  const monto = Math.round(abiertas.reduce((t, v) => t + v.monto * 100, 0)) / 100
  const regresar = (suyas ? [] : ventas).flatMap((v) => v.devoluciones.filter((d) => !d.hecha && d.por.some((p) => p.metodo !== 'efectivo')).map((d) => ({ v, d })))
  if (!abiertas.length && !regresar.length) return null
  const bolsas = abiertas.filter((v) => esDeLlevar(v.mesa)).length
  const son = bolsas === 0 ? ['Sigue abierta 1 mesa', 'mesas'] : bolsas === abiertas.length ? ['Falta cobrar 1 bolsa', 'bolsas'] : ['', 'cuentas']
  return (
    <section className="ab" aria-label="Lo que sigue abierto">
      {abiertas.length > 0 && (
        <>
          <h2>
            {abiertas.length === 1 ? son[0] : `Siguen abiertas ${abiertas.length} ${son[1]}`} <span>· {mxn(monto)}</span>
          </h2>
          <ul>
            {(conectada('ventas') ? abiertas.slice(0, CABEN) : abiertas).map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  className="ab-mesa"
                  aria-label={`Cobrar ${v.lugar}, ${mxn(v.monto)}`}
                  onClick={(e) => v.cobrar(e.currentTarget)}
                >
                  <span>{v.lugar}</span>
                  <strong>{mxn(v.monto)}</strong>
                </button>
              </li>
            ))}
            {abiertas.length > CABEN && conectada('ventas') && (
              <li>
                <Boton tono="secundario" talla="chico" onClick={(e) => verVentas('abiertas', e.currentTarget)}>
                  y {abiertas.length - CABEN} más
                </Boton>
              </li>
            )}
          </ul>
          <p className="a-etiqueta">{detiene ? 'Cóbralas para poder cerrar: ésta es la última caja abierta.' : 'Puedes cerrar: las cobra otra caja.'}</p>
        </>
      )}
      {regresar.map(({ v, d }) => (
        <div key={d.id} className="ab-regresar">
          <p>
            {v.folio}: {mxn(d.por.reduce((t, p) => t + (p.metodo === 'efectivo' ? 0 : p.monto), 0))} por regresar en la terminal.
          </p>
          <Boton tono="secundario" talla="chico" onClick={() => terminalRegresada(d.id)}>
            Ya se regresó
          </Boton>
        </div>
      ))}
    </section>
  )
}

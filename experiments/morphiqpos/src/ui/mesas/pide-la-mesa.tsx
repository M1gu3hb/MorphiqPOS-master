import { Calendar03Icon, ChefHatIcon, Notification03Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'

import { platillo, piezasDe, resumenDe } from '~/data/menu'
import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import type { Persona } from '~/portal/datos/tipos'
import type { Pedido, Renglon } from '~/portal/pedido'
import { en, Plato, sillas } from '~/portal/piezas'
import { sinAlergia } from '~/portal/pos/comanda'
import { MOTOR } from '~/site/datos/encendido'
import { hayDinero, marcarDespues, sesion } from '~/site/sesion'
import { cx, Ico, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Estado } from '~/ui/estado'

import { personas } from './reserva'
import { YA_COBRADO } from './ya-cobrado'

// LO QUE PIDE LA MESA (P27). Llegó de sus teléfonos y espera a que su mesero lo confirme. La misma mesa del plano, con
// cada platillo enfrente de quien lo pidió; abajo, uno por uno. Todo va palomeado: se toca lo que no sale todavía, y se
// queda en su orden como cualquier «va después».

/** La inicial de cada quien que lo pidió, con el color de su silla. */
export const DeQuienes = ({ gente, talla = 28 }: { gente: readonly Persona[]; talla?: number }) => (
  <span className="pm-gente" style={vars({ '--t': `${talla}px` })}>
    {gente.map((q) => (
      <span key={q.id} className="pm-inicial" data-categoria={q.cat} title={q.nombre}>
        <span aria-hidden>{q.inicial}</span>
        <span className="sr-only">{q.nombre}. </span>
      </span>
    ))}
  </span>
)

/** Platos que caben enfrente de cada quien; si pidió más, uno dice cuántos faltan. */
const CABEN = 2
/** Lo que queda debajo de los botones: el aire de la hoja o de la tarjeta, más el hueco de la lista. */
const AIRE = { hoja: 44, tarjeta: 62 }
/** Un renglón completo y lo que se asoma del otro. */
const LO_MENOS = 88

/** La lista toma el alto que sobra y se desliza sola: así «Mandar» está siempre a la vista. */
function useAltoDeLista(clave: string) {
  const lista = useRef<HTMLUListElement>(null)
  const pie = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const mide = () => {
      if (!lista.current || !pie.current) return
      const hoja = lista.current.closest('dialog')
      let arriba = 0
      for (let e: HTMLElement | null = lista.current; e && e !== hoja; e = e.offsetParent as HTMLElement | null) arriba += e.offsetTop
      const alto = hoja ? hoja.clientHeight - AIRE.hoja : innerHeight - AIRE.tarjeta
      lista.current.style.maxHeight = `${Math.max(LO_MENOS, alto - arriba - pie.current.offsetHeight)}px`
    }
    mide()
    addEventListener('resize', mide)
    return () => removeEventListener('resize', mide)
  }, [clave])
  return { lista, pie }
}

const queEs = (r: Renglon) => r.es ?? platillo(r.linea.platillo)
const agotada = (r: Renglon) => !!r.falto || (!r.es && !!platillo(r.linea.platillo).agotado)
const sale = (r: Renglon) => !agotada(r) && !r.linea.despues
/** La alergia que ya va dicha arriba no se repite. Si la nota dice cualquier otra cosa, se lee completa. */
const detalleDe = ({ linea: l, de }: Renglon) => resumenDe({ ...l, nota: sinAlergia(l.nota ?? '', de.map((d) => d.quien.alergia ?? '')) || undefined })

/** La mesa vista desde arriba: el plato lleno sale ahora; el pálido espera. */
export function MesaQuePide({ mesa, pedido: { gente, renglones } }: { mesa: Mesa; pedido: Pedido }) {
  // Puede haber más teléfonos que sillas: se acercó alguien.
  const s = sillas(Math.max(mesa.sillas, 2, ...gente.map((g) => g.silla + 1)))
  return (
    <span className="p-mesa pm-mesa" style={vars({ '--lado': Math.ceil(s.length / 2) })} aria-hidden>
      {s.map((p, k) => {
        const q = gente.find((g) => g.silla === k)
        return (
          <span key={k} className="p-silla" data-categoria={q?.cat} data-suya={q ? '' : undefined} style={en(p.x, p.abajo)}>
            {q?.inicial}
          </span>
        )
      })}
      <span className="p-tabla">
        {gente.map((g) => {
          const silla = s[g.silla]
          if (!silla) return null
          const todos = renglones.flatMap((r) => r.de.filter((d) => d.quien.id === g.id).map((d) => ({ r, cantidad: d.cantidad })))
          const suyos = todos.length > CABEN ? todos.slice(0, CABEN - 1) : todos
          return (
            <span key={g.id} className="p-lugar" data-lado={silla.abajo ? 'abajo' : 'arriba'} data-n={Math.min(todos.length, CABEN)} style={{ left: `${silla.x}%` }}>
              {suyos.map(({ r, cantidad }) => (
                <Plato key={r.linea.id} cat={queEs(r).categoria} cantidad={cantidad} estado={sale(r) ? 'listo' : 'pedido'} />
              ))}
              {todos.length > CABEN && <span className="p-plato pm-mas">+{todos.length - suyos.length}</span>}
            </span>
          )
        })}
      </span>
    </span>
  )
}

type Props = {
  mesa: Mesa
  pedido: Pedido
  /** Salen estos renglones. Con la mesa sin abrir, primero se abre. */
  alMandar: (ids: readonly string[], desde: HTMLElement) => void
  /** Ver la orden para cambiarla; con la mesa sin abrir, sólo abrirla. */
  alOtra: (e: MouseEvent<HTMLButtonElement>) => void
  /** Con el motor: va en camino y todavía no contesta. */
  cargando?: boolean
}

export function PideLaMesa({ mesa, pedido: suyo, alMandar, alOtra, cargando }: Props) {
  // Con el motor, lo que no sale todavía se decide aquí y se dice al mandar; en la demostración es un «va después» de la comanda.
  const [esperan, setEsperan] = useState<ReadonlySet<string>>(new Set())
  const pedido = esperan.size ? { ...suyo, renglones: suyo.renglones.map((r) => (esperan.has(r.linea.id) ? { ...r, linea: { ...r.linea, despues: true } } : r)) } : suyo
  const { gente, renglones, sinAbrir, alergias, llaman } = pedido
  const deja = (id: string, espera: boolean) => {
    if (!MOTOR) return marcarDespues(pedido.n, id, espera)
    const quedan = new Set(esperan)
    if (espera) quedan.add(id)
    else quedan.delete(id)
    setEsperan(quedan)
  }
  const salen = renglones.filter(sale)
  const n = piezasDe(salen.map((r) => r.linea))
  const reserva = sinAbrir ? mesa.reserva : undefined
  const { lista, pie } = useAltoDeLista(`${mesa.n}-${alergias.length}-${!!reserva}-${!!llaman}`)
  const platillos = n === 1 ? '1 platillo' : `${n} platillos`
  /** Todo lo que pidieron se acabó: sólo queda decírselos. */
  const nadaQueMandar = renglones.every(agotada)
  const pagaron = hayDinero(sesion(), pedido.n)
  return (
    <div className="pm">
      <MesaQuePide mesa={mesa} pedido={pedido} />
      {(reserva || llaman) && (
        <div className="pm-ojo">
          {reserva && (
            <Estado tono="alerta" icono={Calendar03Icon}>
              Apartada a las {reserva.hora}: {reserva.nombre}, {personas(reserva.personas)}
            </Estado>
          )}
          {llaman && (
            <Estado tono="alerta" icono={Notification03Icon}>
              {llaman === 'tiempo' ? 'Además se pasó el tiempo de espera' : 'También llaman al mesero'}
            </Estado>
          )}
        </div>
      )}
      {alergias.map((g) => (
        <p key={g.id} className="pm-alergia">
          <DeQuienes gente={[g]} />
          <Estado tono="alerta">
            {g.nombre}: alergia a {g.alergia}
          </Estado>
        </p>
      ))}
      <ul ref={lista} className="pm-lista a-desliza" aria-label="Lo que pidió la mesa">
        {renglones.map((r, i) => {
          const { linea: l, de } = r
          const falta = agotada(r)
          const va = sale(r)
          const resumen = detalleDe(r)
          const clave = de.map((d) => d.quien.id).join()
          const otra = renglones[i - 1]?.de.map((d) => d.quien.id).join() !== clave
          const dice = (
            <>
              <span className="pm-quien">{otra && <DeQuienes gente={de.map((d) => d.quien)} talla={de.length > 1 ? 22 : 28} />}</span>
              <span className="pm-cant">{l.cantidad}</span>
              <span className="pm-que">
                <b>{queEs(r).nombre}</b>
                {falta ? <small data-mal="">{pagaron && !r.falto ? `${YA_COBRADO}.` : 'Se agotó. Avísale a la mesa.'}</small> : resumen && <small>{resumen}</small>}
              </span>
            </>
          )
          return (
            <li key={l.id} data-nueva={otra ? '' : undefined}>
              {sinAbrir || falta ? (
                <div className="pm-renglon">{dice}</div>
              ) : (
                <button
                  type="button"
                  className="pm-renglon"
                  role="checkbox"
                  aria-checked={va}
                  onClick={() => {
                    momento('opcion')
                    deja(l.id, va)
                  }}
                >
                  {dice}
                  <span className={cx('pm-sale', va && 'pm-si')} aria-hidden>
                    {va && <Ico icon={Tick02Icon} size={16} stroke={2.2} />}
                  </span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div ref={pie} className="pm-pie" data-junto={sinAbrir ? undefined : ''}>
        {!(sinAbrir && nadaQueMandar) && (
          <Boton tono="secundario" onClick={alOtra}>
            {sinAbrir ? 'Sólo abrir' : 'Cambiar'}
          </Boton>
        )}
        <Boton
          tono="primario"
          antes={nadaQueMandar ? undefined : ChefHatIcon}
          cargando={cargando}
          data-sonido="ninguno"
          aria-disabled={n === 0 && !nadaQueMandar ? true : undefined}
          onClick={(e: MouseEvent<HTMLElement>) => (n > 0 || nadaQueMandar) && alMandar(salen.map((r) => r.linea.id), e.currentTarget)}
        >
          {nadaQueMandar ? (sinAbrir ? `Abrir para ${gente.length}` : 'Ya les avisé') : n === 0 ? 'Elige qué sale' : sinAbrir ? `Abrir para ${gente.length} y mandar` : `Mandar ${platillos}`}
        </Boton>
      </div>
    </div>
  )
}

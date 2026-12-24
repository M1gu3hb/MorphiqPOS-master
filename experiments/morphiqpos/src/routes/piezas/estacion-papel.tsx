import { Alert02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import { reloj, urgenciaDe, type Comanda, type Pieza } from '~/data/cocina'
import { ALERGIA } from '~/data/dicho'
import { espera, laDetiene, loDeLaEstacion, porHacer, porVer, type Monton } from '~/data/estacion'
import { platillo } from '~/data/menu'
import { edadDe } from '~/pase/muestra'
import { horaDe } from '~/data/llevar'
import { useEstaciones } from '~/site/estaciones'
import { pedidoDe, usePedidoDe } from '~/site/llevar'
import { laMesa } from '~/site/nombres'
import { nombreDeMesa } from '~/site/sesion'
import { Ico, vars } from '~/ui/base'
import { Matriz } from '~/ui/cifra'

import type { Toques } from './estacion-estado'

// El papel colgado del riel: arriba su reloj, abajo lo que falta, un renglón por platillo. El renglón entero es el botón.

/** «Mesa 4» o, si es para llevar, a nombre de quién. */
export const deQuien = (mesa: number) => pedidoDe(mesa)?.nombre || nombreDeMesa(mesa)
const sinComillas = (t: string) => t.replace(/[«»]/g, '')
const partes = (p: Pieza) => p.detalle.split(' · ').filter(Boolean)

function Renglon({ c, p, toques, nombre, espera: falta }: { c: Comanda; p: Pieza; toques: Toques; /** Lo que va en grande. */ nombre: string; espera: number }) {
  const cancelada = porVer(p)
  const hecha = p.hecha && !cancelada
  const detalle = sinComillas(partes(p).filter((x) => !ALERGIA.test(x)).join(' · '))
  const cuantos = cancelada ? p.canceladas! : p.cantidad
  const dice = cancelada ? 'cancelado, tócalo para quitarlo' : hecha ? 'listo, tócalo para regresarlo' : ''
  return (
    <li data-e={p.id}>
      <button
        type="button"
        className="et-renglon"
        data-pieza={p.id}
        data-como={cancelada ? 'cancelada' : hecha ? 'hecha' : falta ? 'espera' : undefined}
        aria-pressed={hecha}
        aria-label={[`${cuantos} ${platillo(p.platillo).nombre}`, detalle, laMesa(c.mesa), dice].filter(Boolean).join(', ')}
        onClick={(e) => (cancelada ? toques.enterado(c, p) : hecha ? toques.regresar(c, p) : toques.terminar([{ c, p, desde: e.currentTarget }]))}
      >
        <b>{cuantos}</b>
        <span>
          <strong>{nombre}</strong>
          {detalle && <small>{detalle}</small>}
          {!!p.canceladas && !cancelada && !hecha && <small data-tono="mal">Cancelaron {p.canceladas}</small>}
          {!hecha && !cancelada && falta > 0 && <small data-tono="tenue">Empiézalo en {falta} min</small>}
        </span>
        {(hecha || cancelada) && <em>{cancelada ? 'Enterado' : 'Regresar'}</em>}
      </button>
    </li>
  )
}

function Papel({ id, entro, ahora, titulo, aviso, alergias, marca, nueva, todo, children, dice }: { id: string; entro: number; ahora: number; titulo: ReactNode; aviso?: string; alergias: readonly string[]; marca?: boolean; nueva?: boolean; todo?: { texto: string; alTocar: () => void }; children: ReactNode; dice: string }) {
  const cocina = useEstaciones()
  const segundos = Math.max(0, Math.floor((ahora - entro) / 1000))
  return (
    <li className="et-hueco" data-e={id} data-comanda={id}>
      <article className="et-papel" aria-label={dice} data-urgencia={urgenciaDe(segundos, cocina)} data-marca={marca ? '' : undefined} data-nueva={nueva ? '' : undefined} style={vars({ '--edad': edadDe(segundos / 60, cocina).toFixed(2) })}>
        <header>
          <Matriz texto={reloj(segundos)} alto={26} lectura={`Lleva ${Math.floor(segundos / 60)} minutos`} />
          <h2>{titulo}</h2>
        </header>
        {alergias.map((a) => (
          <p key={a} className="et-alergia">
            <Ico icon={Alert02Icon} size={20} stroke={2} />
            {a}
          </p>
        ))}
        {aviso && <p className="et-aviso">{aviso}</p>}
        <ul>{children}</ul>
        {todo && (
          <button type="button" className="et-todo" onClick={todo.alTocar}>
            <Ico icon={Tick02Icon} size={20} stroke={2.2} />
            {todo.texto}
          </button>
        )}
      </article>
    </li>
  )
}

const deLaAlergia = (piezas: readonly Pieza[]) => [...new Set(piezas.filter((p) => p.cantidad > 0).flatMap(partes).filter((x) => ALERGIA.test(x)).map(sinComillas))]
/** Los renglones de un papel, para que cada platillo salga volando del suyo. */
const renglonDe = (id: string) => document.querySelector(`[data-pieza="${CSS.escape(id)}"]`)

export function PapelDeComanda({ c, id, ahora, toques }: { c: Comanda; id: string; ahora: number; toques: Toques }) {
  const mias = loDeLaEstacion(c, id).filter((p) => porHacer(p) || porVer(p) || toques.quedan.has(p.id))
  const pendientes = mias.filter(porHacer)
  const detiene = laDetiene(c, id)
  const llevar = usePedidoDe(c.mesa)
  return (
    <Papel
      id={c.id}
      entro={c.entro}
      ahora={ahora}
      dice={`Comanda de ${laMesa(c.mesa)}`}
      titulo={
        <>
          {deQuien(c.mesa)}
          {llevar && <small>Para llevar · {horaDe(llevar.para)}</small>}
        </>
      }
      alergias={deLaAlergia(c.piezas)}
      marca={detiene}
      aviso={detiene ? 'Lo demás ya está en el pase' : undefined}
      nueva={!c.vista}
      todo={pendientes.length > 1 ? { texto: pendientes.length === 2 ? 'Los dos' : `Los ${pendientes.length}`, alTocar: () => toques.terminar(pendientes.map((p) => ({ c, p, desde: renglonDe(p.id) }))) } : undefined}
    >
      {mias.map((p) => (
        <Renglon key={p.id} c={c} p={p} toques={toques} nombre={platillo(p.platillo).nombre} espera={espera(c, p, ahora)} />
      ))}
    </Papel>
  )
}

export function PapelDeMonton({ m, ahora, toques }: { m: Monton; ahora: number; toques: Toques }) {
  const { nombre } = platillo(m.platillo)
  const pendientes = m.piezas.filter((x) => porHacer(x.p))
  return (
    <Papel
      id={m.platillo}
      entro={m.entro}
      ahora={ahora}
      dice={`${m.cuantos} ${nombre}`}
      titulo={
        <>
          <b>{m.cuantos}</b> {nombre}
        </>
      }
      alergias={deLaAlergia(m.piezas.map((x) => x.p))}
      todo={pendientes.length > 1 ? { texto: `Todos`, alTocar: () => toques.terminar(pendientes.map((x) => ({ ...x, desde: renglonDe(x.p.id) }))) } : undefined}
    >
      {m.piezas.map(({ c, p }) => (
        <Renglon key={p.id} c={c} p={p} toques={toques} nombre={deQuien(c.mesa)} espera={espera(c, p, ahora)} />
      ))}
    </Papel>
  )
}

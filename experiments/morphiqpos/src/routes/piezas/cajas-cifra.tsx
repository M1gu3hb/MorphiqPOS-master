import { useEffect, useRef, type ReactNode } from 'react'

import { montosDe } from '~/data/cajas'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { useEnLinea } from '~/site/idavuelta'
import { cx, vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Deslizador, Teclado } from '~/ui/entradas'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { paraTeclear, Tecleada, vistoDe } from '~/ui/tecleada'

import type { Estado } from './cajas-estado'

// LA RESPUESTA ENORME de cada parte: con cuánto abren, desde cuánto pide PIN un retiro y cuánto le toca a cocina. Debajo,
// lo que la cambia y lo que se dijo de ese cambio.

const RETIROS = [0, 500, 1000] as const
const OTRO = { value: 'otro', label: 'Otro' } as const
const CIFRA_LARGA = 100_000
/** Desde aquí, y con «Siempre», en el teléfono ya no cabe «Guardado» a su derecha. */
const CIFRA_ANCHA = 10_000
export const Enlazado = ({ alTocar, children }: { alTocar: () => void; children: ReactNode }) => (
  <button type="button" className="ac-enlace" onClick={alTocar}>
    {children}
  </button>
)

type Dice = { antes: string; grande: ReactNode; letras?: string; pie: ReactNode; lee: string }

/** Unas cantidades a un toque y «Otro», que saca el teclado. Tocarlo otra vez, también. */
function Cantidades({ etiqueta, opciones, valor, e, alElegir }: { etiqueta: string; opciones: readonly { value: string; label: string }[]; valor: string; e: Estado; alElegir: (v: string) => void }) {
  return (
    <div onClick={(x) => x.target instanceof Element && x.target.closest('button')?.textContent === OTRO.label && e.al.teclear()}>
      <Segmentado etiqueta={etiqueta} opciones={[...opciones, OTRO]} valor={e.escrita ? OTRO.value : valor} alCambiar={(v) => (v === OTRO.value ? e.al.teclear() : alElegir(v))} />
    </div>
  )
}

function deCuanto(e: Estado): Dice {
  const { suya, sola, cajas, pesos, escrita, al } = e
  // Mientras se escribe su nombre, aquí ya lo dice.
  const quien = (suya && e.nombre?.trim()) || (suya ?? (sola ? cajas[0] : undefined))?.nombre
  const antes = quien ? `${quien} abre con` : 'Todas abren con'
  return {
    antes,
    grande: <Tecleada texto={vistoDe(escrita?.texto ?? paraTeclear(pesos))} apagada={escrita?.texto === ''} className="ac-cifra" />,
    lee: `${antes} ${enDinero(Number(escrita?.texto ?? pesos))}`,
    pie:
      suya && !sola ? (
        <Cantidades key="una" e={e} etiqueta={`Con cuánto abre ${suya.nombre}`} opciones={[{ value: 'todas', label: 'Como todas' }]} valor={suya.montoCentavos === undefined ? 'todas' : OTRO.value} alElegir={() => al.cantidad(null)} />
      ) : (
        <Cantidades key="todas" e={e} etiqueta={antes} opciones={montosDe(pesos).map((m) => ({ value: String(m), label: enDinero(m) }))} valor={String(pesos)} alElegir={(v) => al.cantidad(Number(v))} />
      ),
  }
}

function deRetiros(e: Estado): Dice {
  const { pesos, escrita, al } = e
  const siempre = !escrita && pesos === 0
  const antes = siempre ? 'Los retiros piden PIN' : 'Los retiros piden PIN desde'
  return {
    antes,
    grande: siempre ? 'Siempre' : <Tecleada texto={vistoDe(escrita?.texto ?? paraTeclear(pesos))} apagada={escrita?.texto === ''} className="ac-cifra" />,
    letras: siempre ? 'Siempre' : undefined,
    lee: `${antes} ${siempre ? 'siempre' : enDinero(Number(escrita?.texto ?? pesos))}`,
    pie: (
      <Cantidades
        e={e}
        etiqueta="Desde cuánto pide PIN un retiro"
        opciones={RETIROS.map((m) => ({ value: String(m), label: m ? enDinero(m) : 'Siempre' }))}
        valor={(RETIROS as readonly number[]).includes(pesos) ? String(pesos) : OTRO.value}
        alElegir={(v) => al.cantidad(Number(v))}
      />
    ),
  }
}

/** La propina que va a cocina. Todo lo que dura un gesto es un solo cambio: se deshace completo. */
function Reparto({ e }: { e: Estado }) {
  const sigue = useRef(false)
  const empieza = () => {
    sigue.current = false
  }
  const { cocina } = e.reglas
  return (
    <div className="cj-desliza" onPointerDownCapture={empieza} onFocus={empieza}>
      <Deslizador
        valor={cocina}
        alCambiar={(v) => {
          e.al.regla('cocina', v, { sigue: sigue.current, suena: 'paso', dicho: '' })
          sigue.current = true
        }}
        min={0}
        max={50}
        paso={5}
        etiqueta="Parte de la propina para cocina"
        texto={`${cocina} por ciento`}
      />
    </div>
  )
}
const deCorte = (e: Estado): Dice => ({
  antes: 'De la propina, a cocina le toca',
  grande: <Tecleada texto={String(e.reglas.cocina)} prefijo="" sufijo="%" className="ac-cifra" />,
  lee: `De la propina, a cocina le toca ${e.reglas.cocina} por ciento`,
  pie: <Reparto e={e} />,
})

function LaNota({ e: { nota, escrita, guardado, guardando, puedeDeshacer, al } }: { e: Estado }) {
  const enLinea = useEnLinea()
  const deshacer = nota?.tipo === 'guardado' && puedeDeshacer && <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>
  if (nota?.tipo === 'no' && nota.en === 'cifra') {
    return (
      <p className="ac-nota">
        <b role="alert">{nota.porque}</b>
      </p>
    )
  }
  // Mientras se escribe otra cantidad, lo de la anterior espera.
  if (escrita) return null
  if (!guardado) {
    // Si tampoco se pudo al reintentar, dice por qué y se puede otra vez.
    const otra = nota?.tipo === 'no' && nota.en === 'guardar' ? nota : null
    return (
      <p className="ac-nota" data-tiembla={otra ? otra.vez % 2 : undefined}>
        <b role="alert" key={otra?.vez}>
          {otra?.porque ?? 'No se guardó'}
        </b>{' '}
        {/* Con su `key`: al lograrlo, el foco no se queda en «Deshacer», que sale en este mismo lugar. */}
        <Enlazado key="reintentar" alTocar={al.reintentar}>
          Reintentar
        </Enlazado>
      </p>
    )
  }
  if (!enLinea) {
    return (
      <p className="ac-nota">
        <b role="status">Sin conexión. Se guarda al volver.</b> {deshacer}
      </p>
    )
  }
  return nota?.tipo === 'guardado' ? (
    <p className="ac-nota">
      <span>{guardando ? 'Guardando…' : 'Guardado'}</span> {deshacer}
    </p>
  ) : null
}

export function Cifra({ e }: { e: Estado }) {
  const { parte, pesos, escrita, nota } = e
  const dice = parte === 'corte' ? deCorte(e) : parte === 'retiros' ? deRetiros(e) : deCuanto(e)
  const tiembla = nota?.tipo === 'no' && nota.en === 'cifra' ? nota.vez : 0
  const cuanto = parte === 'corte' ? 0 : Number(escrita?.texto ?? pesos)
  const ancha = dice.letras !== undefined || cuanto >= CIFRA_ANCHA
  return (
    <Suelta i={1} className="ac-dice">
      {/* En el corte lo dice la barra al moverse. */}
      <p className="sr-only" role={parte === 'corte' ? undefined : 'status'}>
        {dice.lee}
      </p>
      <p aria-hidden className="ac-antes">
        <span key={dice.antes} className="a-cambia">
          {dice.antes}
        </span>
      </p>
      <div aria-hidden key={tiembla} data-tiembla={tiembla ? '' : undefined} data-larga={cuanto >= CIFRA_LARGA ? '' : undefined} data-ancha={ancha ? '' : undefined} className={cx('ac-grande', dice.letras && 'ac-palabra')} style={dice.letras ? vars({ '--letras': dice.letras.length }) : undefined}>
        <Cambia key={dice.letras ?? 'cifra'}>{dice.grande}</Cambia>
      </div>
      <div className="ac-pie">{dice.pie}</div>
      <LaNota e={e} />
    </Suelta>
  )
}

export function TecladoDeCantidad({ e }: { e: Estado }) {
  return (
    <Tarjeta i={2} hueco="ac-lista-hueco cj-abajo" className="ac-teclado">
      <Teclado entero etiqueta={e.parte === 'retiros' ? 'Desde cuánto pide PIN' : 'Con cuánto abre'} alPulsar={e.al.pulsar} />
      <Boton onClick={e.al.listo}>Listo</Boton>
    </Tarjeta>
  )
}

/** En la computadora y la terminal, la cantidad también se escribe sin tocar «Otro». Entrar la guarda y Esc la deja como estaba. */
export function useTeclasDeCantidad({ parte, escrita, al }: Estado) {
  const oye = useRef<(x: KeyboardEvent) => void>(() => {})
  oye.current = (x) => {
    if (parte === 'corte' || x.defaultPrevented || x.isComposing || x.metaKey || x.ctrlKey || x.altKey || document.querySelector('dialog[open], [role="dialog"], [role="menu"], [role="listbox"]')) return
    const en = x.target instanceof Element ? x.target : null
    if (en?.closest('input, textarea, select, [contenteditable="true"]')) return
    if (escrita && x.key === 'Escape') return al.olvidarCantidad()
    if (escrita && x.key === 'Enter') {
      // Quien recorre las teclas con el tabulador las aprieta con Entrar; los demás ya terminaron.
      if (en?.closest('.ac-teclado button')?.matches(':focus-visible')) return
      x.preventDefault()
      return al.listo()
    }
    const borra = x.key === 'Backspace' && escrita
    if (!borra && !/^\d$/.test(x.key)) return
    x.preventDefault()
    momento(borra ? 'borrar' : 'tecla')
    al.pulsar(borra ? 'borrar' : x.key)
  }
  useEffect(() => {
    const tecla = (x: KeyboardEvent) => oye.current(x)
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [])
}

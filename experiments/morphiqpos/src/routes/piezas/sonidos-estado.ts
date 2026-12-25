import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { momento, MOMENTO_IDS, MOMENTOS, type MomentoId } from '~/momentos'
import * as a from '~/site/avisos-del-negocio'
import { prefs, seMueve, usePrefs } from '~/site/prefs'
import { BIBLIOTECA, type Receta } from '~/sonido/biblioteca'
import { formaDe } from '~/sonido/buscar'
import { alistar, probar } from '~/sonido/gestor'
import { sonidoDe, type SonidosAMano } from '~/sonido/mapa'

import type { Estado } from './avisos-estado'

// ELEGIR CADA SONIDO (P11): qué momento se está eligiendo y qué se está oyendo. Oír no pone nada: se pone con «Poner». En el
// teléfono son dos vistas, los momentos y los sonidos; en lo demás van lado a lado.

export type Vista = 'momentos' | 'sonidos'
/** Lo que sonó: `vez` cambia aunque sea el mismo otra vez. */
export type Oido = Readonly<{ forma: readonly number[]; dura: number; vez: number }>
export const BARRAS = 56

type ConVista = Document & { startViewTransition?: (cambio: () => void) => { ready: Promise<void>; finished: Promise<void> } }
/** Las piezas viajan de su sitio al nuevo (styles/partes/sonidos.css). Donde no se puede, y en la versión ligera, el cambio va directo. */
export function pasar(como: 'entra' | 'sale' | 'abre' | 'cierra', cambio: () => void, alLlegar: () => void) {
  const doc = document as ConVista
  const cambia = () => {
    flushSync(cambio)
    alLlegar()
  }
  if (!doc.startViewTransition || !seMueve() || prefs().version === 'ligera') return cambia()
  const d = document.documentElement
  d.setAttribute('data-sonidos-paso', como)
  const v = doc.startViewTransition(cambia)
  v.ready.catch(() => {})
  v.finished.catch(() => {}).finally(() => d.removeAttribute('data-sonidos-paso'))
}
/** Donde los momentos y los sonidos no caben lado a lado (styles/partes/sonidos.css). */
export const esAngosta = () => matchMedia('(max-width: 699px)').matches

/** Al volver a entrar, donde se quedó. */
let ultimo: MomentoId = MOMENTO_IDS[0]!
/** El momento que cambió entre una lista y otra. */
const elQueCambio = (antes: SonidosAMano, luego: SonidosAMano) => {
  const cambiaron = MOMENTO_IDS.filter((id) => antes[id] !== luego[id])
  return cambiaron.length === 1 ? cambiaron[0]! : null
}

export function useSonidos(e: Estado) {
  const { familia, aMano } = e.vivos.voz
  const { teclado } = usePrefs()
  const [id, setId] = useState(ultimo)
  const [prueba, setPrueba] = useState<Receta | null>(null)
  const [oido, setOido] = useState<Oido | null>(null)
  const [puesto, setPuesto] = useState(false)
  const [vista, setVista] = useState<Vista>('momentos')
  const [q, setQ] = useState('')
  const vez = useRef(0)
  const alto = useRef(0)

  const actual = sonidoDe(id, familia, teclado, aMano).receta
  const deSiempre = sonidoDe(id, familia, teclado, {}).receta
  const ve = prueba ?? actual
  const es = { familia, aMano, id, actual, deSiempre, ve, nuevo: ve !== actual, esAMano: aMano[id] !== undefined, oido, puesto, vista, q }

  const oir = (de: MomentoId, r: Receta) => {
    const esta = ++vez.current
    void probar(de, r)
      .then((b) => {
        if (b && esta === vez.current) setOido({ forma: formaDe(b, BARRAS), dura: b.duration, vez: esta })
      })
      .catch(() => undefined)
  }
  // Lo que suena al llegar se dibuja al primer toque: antes, el aparato no deja sonar.
  useEffect(() => alistar(id, actual), [id, actual])

  const ir = (otro: MomentoId) => {
    ultimo = otro
    setId(otro)
    setPrueba(null)
    setPuesto(false)
    oir(otro, sonidoDe(otro, familia, teclado, aMano).receta)
  }
  const vecino = (salto: number) => MOMENTO_IDS[(MOMENTO_IDS.indexOf(id) + salto + MOMENTO_IDS.length) % MOMENTO_IDS.length]!
  const poner = (r: Receta) => {
    if (!e.hacer(() => a.ponerSonido(id, r === deSiempre ? null : r), `${MOMENTOS[id].titulo}: ${BIBLIOTECA[r].nombre}`)) return
    setPrueba(null)
    setPuesto(true)
    oir(id, r)
  }
  const al = {
    ir,
    oirMomento: (de: MomentoId) => oir(de, sonidoDe(de, familia, teclado, aMano).receta),
    alistar: (r: Receta) => alistar(id, r),
    probar(r: Receta) {
      setPrueba(r)
      setPuesto(false)
      oir(id, r)
    },
    /** Pone lo que se está oyendo; si ya es el suyo, pasa al siguiente momento. */
    poner: () => (es.nuevo ? poner(ve) : ir(vecino(1))),
    vecino: (salto: number) => ir(vecino(salto)),
    comoEstaba: () => poner(deSiempre),
    /** Se regresa a lo que tiene puesto, y se oye, para comparar. */
    elSuyo: () => al.probar(actual),
    deshacer() {
      const antes = a.avisosVivos()!.voz.aMano
      e.al.deshacer()
      const cual = elQueCambio(antes, a.avisosVivos()!.voz.aMano)
      setPrueba(null)
      setPuesto(false)
      if (cual) setId((ultimo = cual))
    },
    todosComoEstaban() {
      if (!e.hacer(() => a.ponerVoz({ aMano: {} }), 'Todos como estaban')) return
      momento('deshacer')
      setPrueba(null)
    },
    pegar(voz: { familia: typeof familia; aMano: SonidosAMano }) {
      if (!e.hacer(() => a.ponerVoz(voz), 'Sonidos puestos')) return false
      setPrueba(null)
      return true
    },
    buscar: setQ,
    ver(v: Vista) {
      if (v === vista) return
      if (v === 'sonidos') alto.current = window.scrollY
      pasar(v === 'sonidos' ? 'abre' : 'cierra', () => setVista(v), () => {
        window.scrollTo(0, v === 'sonidos' ? 0 : alto.current)
        const a = document.querySelector<HTMLElement>(v === 'sonidos' ? '.sn-poner' : '.sn-fila[aria-pressed=true]')
        a?.focus({ preventScroll: true })
        // Se pudo avanzar varios momentos: se regresa a donde se va.
        if (v === 'momentos') a?.scrollIntoView({ block: 'nearest' })
      })
    },
  }
  return { ...es, al }
}
export type Sonidos = ReturnType<typeof useSonidos>

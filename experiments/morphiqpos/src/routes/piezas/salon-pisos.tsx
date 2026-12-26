import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'

import { ALTO, lugares } from '~/data/mapa'
import type { Mesa } from '~/data/salon'
import { deLaPestana, useMapa, type Pestana, type Seccion } from '~/site/mapa'
import { sesion, zonas } from '~/site/sesion'

// EN QUÉ PISO SE ESTÁ. Vive fuera de las pantallas: al ir de Mesas al editor, y de regreso, se sigue en el mismo.

/** Entre una pestaña que se trae a la vista y la orilla (px): lo que ocupa el desvanecido. */
const AIRE = 28

let elegido: string | undefined
const oyentes = new Set<() => void>()
const oir = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
export function ponerPiso(id: string | undefined) {
  if (id === undefined || id === elegido) return
  elegido = id
  oyentes.forEach((f) => f())
}
/** El piso que se ve: el elegido o, si ya no está, el primero. */
export function usePiso(pisos: readonly Pestana[]): Pestana | undefined {
  const id = useSyncExternalStore(oir, () => elegido, () => elegido)
  return pisos.find((p) => p.id === id) ?? pisos[0]
}

/** Con el motor el mapa todavía no llega: el plano se arma con las zonas del negocio, en los tres lugares de siempre. */
function deLasZonas() {
  const secciones: Seccion[] = Object.entries(zonas()).map(([id, z]) => ({ id, nombre: z.nombre, pestana: '', ...(id === 'barra' && { barra: true }) }))
  return { secciones, alto: ALTO, lugar: lugares(secciones, ALTO), sinMueble: zonas().barra?.mueble !== true }
}

/** Lo que dibuja la pantalla de Mesas: los pisos con algo abierto, y las secciones abiertas del que se ve. */
export function usePisoDeMesas() {
  const mapa = useMapa()
  // Con el motor, una cerrada se sigue viendo mientras quede alguna de sus mesas por atender.
  const abiertas = mapa.secciones.filter((s) => !s.apagada || sesion().mesas.some((m) => m.zona === s.id))
  const pisos = mapa.pestanas.filter((p) => abiertas.some((s) => s.pestana === p.id))
  const piso = usePiso(pisos)
  const pisoDe = (n: number) => mapa.secciones.find((s) => s.id === mapa.mesas.find((m) => m.n === n)?.zona)?.pestana
  if (!piso) return { pisos, piso: undefined, pisoDe, ...deLasZonas() }
  const { alto, lugar } = deLaPestana(mapa, piso.id)
  return { pisos, piso: piso.id, pisoDe, secciones: abiertas.filter((s) => s.pestana === piso.id), alto, lugar, sinMueble: false }
}

/** Las pestañas que no caben se deslizan. La que está puesta siempre se ve y, cuando en otra piden algo, también ésa. */
export function useRiel(valor: string | undefined, piden = '') {
  const riel = useRef<HTMLSpanElement>(null)
  const antes = useRef(valor)
  useLayoutEffect(() => {
    // Si acaban de elegir una, esa manda: lo que pidan en otra no se la lleva de la vista.
    const eligio = antes.current !== valor
    antes.current = valor
    const r = riel.current
    if (!r) return
    const orillas = () => {
      r.toggleAttribute('data-antes', r.scrollLeft > 1)
      r.toggleAttribute('data-despues', r.scrollLeft < r.scrollWidth - r.clientWidth - 1)
    }
    const mostrar = (x: Element) => {
      const [a, b] = [x.getBoundingClientRect(), r.getBoundingClientRect()]
      r.scrollLeft += Math.min(0, a.left - b.left - AIRE) || Math.max(0, a.right - b.right + AIRE)
    }
    const acomodar = () => {
      // Se mide lo que ocupan, no lo que se desborda: el vidrio que las recorre se sale un poco.
      const suyas = [...r.children].filter((x): x is HTMLElement => x instanceof HTMLElement && !(x instanceof HTMLInputElement))
      const ocupan = suyas.length ? suyas[suyas.length - 1].offsetLeft + suyas[suyas.length - 1].offsetWidth - suyas[0].offsetLeft : 0
      r.toggleAttribute('data-larga', ocupan > r.clientWidth - 2 * parseFloat(getComputedStyle(r).paddingLeft) + 1)
      const cuales = [r.querySelector('[aria-checked=true]'), r.querySelector('.sl-pide')?.closest('[role=radio]')]
      for (const x of eligio ? cuales.reverse() : cuales) if (x) mostrar(x)
      orillas()
    }
    acomodar()
    const mira = new ResizeObserver(acomodar)
    mira.observe(r)
    for (const x of r.children) mira.observe(x)
    r.addEventListener('scroll', orillas, { passive: true })
    return () => {
      mira.disconnect()
      r.removeEventListener('scroll', orillas)
    }
  }, [valor, piden])
  return riel
}

/** Las que esperan a alguien: llaman o pidieron la cuenta. */
const PIDEN: readonly Mesa['estado'][] = ['llamando', 'cuenta']
export const cuantasPiden = (mesas: readonly Mesa[]) => mesas.filter((m) => PIDEN.includes(m.estado)).length

/** El nombre de un piso que no se ve, con cuántas mesas piden algo ahí. */
export const conPendientes = (nombre: string, piden: number): ReactNode =>
  piden ? (
    <>
      {nombre}
      <b className="sl-pide">
        {piden}
        <span className="sr-only"> por atender</span>
      </b>
    </>
  ) : (
    nombre
  )

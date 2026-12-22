import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

import { animacionActiva, useAnimacion } from '~/site/prefs'
import { RESORTES, resorteCss } from '~/tokens'

// «Listas que se estiran»: en vez de saltar, una lista se acomoda. Al agregar, quitar, reordenar o cambiar de
// altura una línea, las hermanas se deslizan a su lugar (FLIP), la altura del contenedor sigue con un resorte,
// la que entra crece desde cero con un fundido y la que sale se pliega (se queda su nodo hasta que termina).
//
// Uso: el contenedor lleva `ref` y `{...props}`; cada hijo directo que deba animarse lleva `data-e="<su key>"`.
//
//   const lista = useRef<HTMLUListElement>(null)
//   const estira = useEstirar(lista, items.map((i) => i.id).join())
//   <ul ref={lista} {...estira}>{items.map((i) => <li key={i.id} data-e={i.id} />)}</ul>
//
// `clave` es un texto que cambia cuando la lista cambia de forma (ids en orden, y lo que cambie la altura de una
// línea). Con el interruptor «estirar» apagado, en «calma» o con la pestaña oculta no hace nada: todo es instantáneo.
// Se puede anidar (un contenedor dentro de una línea de otro). Sólo transform/opacity en las líneas (propiedades
// `translate` y `scale`, que se componen sin pisarse) y la altura de un único contenedor.

const FIRME = resorteCss(RESORTES.firme)

type Foto = { x: number; y: number; w: number; h: number; op: number; el: HTMLElement }
type Toma = { alto: number; hijos: Map<string, Foto> }

export type OpcionesEstirar = {
  /** Las líneas nuevas entran con crecimiento y fundido (por defecto sí). Apágalo si ya traen su propia entrada. */
  entra?: boolean
  /** Si esto cambia, la lista cambió de estructura (no de contenido): se reacomoda sin animar. */
  base?: string
}

// ─── Retraso de las entradas ────────────────────────────────────────────────
// La gota líquida (gota.tsx) tarda en llegar: lo que entra por ese «agregar» espera a la gota. El hueco se abre
// de inmediato; el contenido aparece cuando la gota cae.
let demora = { ms: 0, hasta: 0 }
/** Las entradas del siguiente cambio de listas esperan `ms` (sólo vale para lo que se pinte en los próximos 150 ms). */
export function retrasarEntradas(ms: number) {
  demora = { ms, hasta: performance.now() + 150 }
}
const retrasoAhora = () => (performance.now() < demora.hasta ? demora.ms : 0)

/**
 * Un valor que, si cambia por un «agregar» con gota, se muestra cuando la gota cae (con las líneas que entran): las
 * piezas y los totales de la comanda. Sin gota cambia al momento. `clave` dice cuándo cambió (un texto con lo que
 * se muestra). Varios cambios seguidos se muestran cada uno a su tiempo, y uno sin gota pasa por encima de los que
 * esperaban.
 */
export function useConLaGota<T>(valor: T, clave: string): T {
  const [visto, setVisto] = useState({ valor, clave })
  const cuenta = useRef({ clave, serie: 0, mostrada: 0 })
  useLayoutEffect(() => {
    const c = cuenta.current
    if (clave === c.clave) return
    c.clave = clave
    const n = ++c.serie
    const muestra = () => {
      if (n <= c.mostrada) return
      c.mostrada = n
      setVisto({ valor, clave })
    }
    const ms = retrasoAhora()
    if (ms > 0) window.setTimeout(muestra, ms)
    else muestra()
  })
  return visto.clave === clave ? valor : visto.valor
}

// ─── Medidas ────────────────────────────────────────────────────────────────

const reales = (el: HTMLElement) => Array.from(el.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.dataset.e !== undefined && c.dataset.fantasma === undefined)

/** Dónde está cada hijo ahora mismo (con sus animaciones en curso: así una interrupción parte de lo que se ve). */
function tomar(el: HTMLElement): Toma {
  const o = el.getBoundingClientRect()
  const hijos = new Map<string, Foto>()
  for (const c of reales(el)) {
    const r = c.getBoundingClientRect()
    hijos.set(c.dataset.e!, { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, op: Number.parseFloat(getComputedStyle(c).opacity) || 1, el: c })
  }
  return { alto: o.height, hijos }
}

function entrar(c: HTMLElement, retraso: number) {
  c.animate([{ scale: '0.96', clipPath: 'inset(0 -8px 100% -8px)' }, { scale: '1', clipPath: 'inset(0 -8px -8px -8px)' }], { duration: FIRME.ms, easing: FIRME.curva, delay: retraso, fill: 'backwards' })
  c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out', delay: retraso, fill: 'backwards' })
}

/** El nodo que React ya quitó vuelve, fuera del flujo y en su lugar, y se pliega; al terminar se retira. */
function salir(cont: HTMLElement, f: Foto) {
  const n = f.el
  for (const a of n.getAnimations()) a.cancel()
  n.dataset.fantasma = ''
  n.setAttribute('aria-hidden', 'true')
  n.setAttribute('inert', '')
  Object.assign(n.style, { position: 'absolute', left: `${f.x}px`, top: `${f.y}px`, width: `${f.w}px`, height: `${f.h}px`, margin: '0', pointerEvents: 'none', boxSizing: 'border-box' })
  // Al principio: así no le quita el «último hijo» a la línea real que lleva el divisor (divide-y).
  cont.prepend(n)
  const pliega = n.animate([{ scale: '1', clipPath: 'inset(0 -8px -8px -8px)' }, { scale: '0.96', clipPath: 'inset(0 -8px 100% -8px)' }], { duration: FIRME.ms, easing: FIRME.curva, fill: 'forwards' })
  n.animate([{ opacity: f.op }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' })
  const quita = () => n.remove()
  pliega.finished.then(quita, quita)
}

// ─── El hook ────────────────────────────────────────────────────────────────

export function useEstirar(ref: RefObject<HTMLElement | null>, clave: string, { entra = true, base = '' }: OpcionesEstirar = {}) {
  const activo = useAnimacion('estirar')
  const est = useRef({ clave: null as string | null, base: '', toma: null as Toma | null, movs: new Map<Element, Animation>(), alto: null as Animation | null })
  const s = est.current

  // En el render el DOM todavía es el de antes del cambio: aquí se toma la foto de «de dónde venían».
  if (s.clave === null || clave === s.clave) s.toma = null
  else if (ref.current && animacionActiva('estirar')) s.toma = tomar(ref.current)

  useLayoutEffect(() => {
    const el = ref.current
    const toma = s.toma
    const cambioBase = s.base !== base
    s.toma = null
    s.clave = clave
    s.base = base
    if (!el) return
    // Retarget: lo que seguía en vuelo se cancela; la foto ya recogió dónde se veía.
    for (const a of s.movs.values()) a.cancel()
    s.movs.clear()
    s.alto?.cancel()
    s.alto = null
    if (!toma || cambioBase || !animacionActiva('estirar')) return

    if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
    const o = el.getBoundingClientRect()
    const retraso = retrasoAhora()
    const ahora = new Set<string>()
    for (const c of reales(el)) {
      const id = c.dataset.e!
      ahora.add(id)
      const antes = toma.hijos.get(id)
      if (antes) {
        const r = c.getBoundingClientRect()
        const dx = antes.x - (r.left - o.left)
        const dy = antes.y - (r.top - o.top)
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) s.movs.set(c, c.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: FIRME.ms, easing: FIRME.curva }))
      } else if (entra) entrar(c, retraso)
    }
    for (const [id, f] of toma.hijos) if (!ahora.has(id) && !f.el.isConnected) salir(el, f)
    // La altura del contenedor sigue con el resorte (lo de abajo se acomoda con ella).
    const alto = o.height
    if (Math.abs(toma.alto - alto) > 1) s.alto = el.animate([{ height: `${toma.alto}px` }, { height: `${alto}px` }], { duration: FIRME.ms, easing: FIRME.curva })
  }, [clave, base, ref, s])

  return { 'data-estira': activo ? '' : undefined } as { 'data-estira'?: '' }
}

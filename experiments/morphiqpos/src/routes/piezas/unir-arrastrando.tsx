import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react'

import { unionDe, type Union } from '~/data/grupos'
import { PLANO, type Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { LaMesa } from '~/site/nombres'
import { seMueve } from '~/site/prefs'
import { RESORTES, resorteCss } from '~/tokens'

import { seguirDedo, type Punto } from './salon-dedo'

// UNIR ARRASTRANDO: se lleva una mesa encima de otra y quedan unidas. La mesa no cambia de lugar: al soltarla vuelve al
// suyo, y lo que queda es la unión. Con el dedo hay que dejarlo puesto un momento, para no pelear con correr la página.

/** Cuánto se deja el dedo antes de que la mesa se suelte del plano. */
const PRESIONA = 260
/** Holgura alrededor de cada mesa, en unidades del plano: no hay que atinarle al centro. */
const HOLGURA = 1.5

/** `cuentas`: las dos ya consumieron, así que antes de unirlas se pregunta. */
export type Encima = { n: number; union: Union; cuentas: boolean }

export function useUnirArrastrando({ mesas, consumo, plano, alUnir }: { mesas: readonly Mesa[]; consumo: (n: number) => number; plano: RefObject<HTMLElement | null>; alUnir?: (una: number, otra: number) => void }) {
  const [va, setVa] = useState<{ n: number; encima: Encima | null } | null>(null)
  const vivas = useRef({ mesas, consumo })
  vivas.current = { mesas, consumo }
  const quita = useRef<() => void>(undefined)
  useEffect(() => () => quita.current?.(), [])

  const alBajar = (e: PointerEvent<HTMLElement>) => {
    const caja = plano.current
    const mesa = (e.target as Element).closest<HTMLElement>('[data-mesa]')
    if (!alUnir || !caja || !mesa || mesa.getAttribute('aria-disabled') === 'true') return
    const n = Number(mesa.dataset.mesa)
    const tacto = e.pointerType === 'touch'
    let suelta = !tacto
    let encima: Encima | null = null
    const dondeCaja = caja.getBoundingClientRect()
    const desde = { x: e.clientX - dondeCaja.left, y: e.clientY - dondeCaja.top }

    // Con el dedo puesto, el navegador ya no corre la página ni abre su menú.
    const oyentes = new AbortController()
    const { signal } = oyentes
    const reloj = tacto ? window.setTimeout(() => ((suelta = true), mesa.setAttribute('data-lista', '')), PRESIONA) : 0
    if (tacto) {
      mesa.addEventListener('touchmove', (ev) => suelta && ev.cancelable && ev.preventDefault(), { signal, passive: false })
      mesa.addEventListener('contextmenu', (ev) => ev.preventDefault(), { signal })
    }
    const limpiar = () => {
      window.clearTimeout(reloj)
      oyentes.abort()
      mesa.removeAttribute('data-lista')
    }
    addEventListener('pointerup', limpiar, { signal })
    addEventListener('pointercancel', limpiar, { signal })
    quita.current = limpiar

    const enPlano = (p: Punto) => {
      const r = caja.getBoundingClientRect()
      return { x: p.x - r.left, y: p.y - r.top, ux: ((p.x - r.left) / r.width) * PLANO.ancho, uy: ((p.y - r.top) / r.height) * PLANO.alto }
    }
    const volver = () => {
      const viene = mesa.style.transform
      mesa.style.transform = ''
      mesa.removeAttribute('data-arrastra')
      setVa(null)
      if (!viene || !seMueve()) return
      const { curva, ms } = resorteCss(RESORTES.firme)
      mesa.animate([{ transform: viene }, { transform: 'none' }], { duration: ms, easing: curva })
    }
    const mirar = (p: Punto) => {
      const { x, y, ux, uy } = enPlano(p)
      mesa.style.transform = `translate(${x - desde.x}px, ${y - desde.y}px)`
      const { mesas, consumo } = vivas.current
      const cae = mesas
        .filter((m) => m.n !== n && Math.abs(ux - m.x) <= m.w / 2 + HOLGURA && Math.abs(uy - m.y) <= m.h / 2 + HOLGURA)
        .sort((a, b) => Math.hypot(ux - a.x, uy - a.y) - Math.hypot(ux - b.x, uy - b.y))[0]
      if (cae?.n === encima?.n) return
      const union = cae && unionDe(mesas.map((m) => ({ ...m, consumo: consumo(m.n) })), n, cae.n, LaMesa)
      encima = union ? { n: cae.n, union, cuentas: union.ok && union.juntan.some((x) => consumo(x) > 0) } : null
      if (encima?.union.ok) momento('opcion')
      setVa({ n, encima })
    }
    seguirDedo(e, {
      empiezaEn: () => suelta,
      empieza: () => {
        mesa.setAttribute('data-arrastra', '')
        setVa({ n, encima: null })
      },
      mueve: mirar,
      // Cuenta dónde se soltó, no lo último que alcanzó a dibujarse: en una máquina lenta es otra mesa.
      suelta: (p) => {
        mirar(p)
        volver()
        if (encima) alUnir(n, encima.n)
      },
      cancela: volver,
      abajo: () => innerHeight,
      riel: () => ({ el: null, de: 0, a: innerWidth, corre: 0 }),
    })
  }
  return { va, alBajar }
}

/** Sobre la mesa que la recibe: qué va a pasar al soltarla, o por qué no se puede. */
export function DiceUnion({ encima, mesas }: { encima: Encima | null | undefined; mesas: readonly Mesa[] }) {
  const m = encima && mesas.find((x) => x.n === encima.n)
  const { union, cuentas } = encima ?? {}
  const dice = !union ? '' : !union.ok ? union.porque : cuentas ? 'Juntar las dos cuentas' : 'Unir'
  return (
    <>
      <p role="status" className="sr-only">
        {dice}
      </p>
      {m && (
        <p aria-hidden key={m.n} className="a-pildora a-unir-dice" data-tono="solido" data-talla="grande" data-no={union!.ok ? undefined : ''} style={{ left: `${(m.x / PLANO.ancho) * 100}%`, top: `${((m.y - m.h / 2) / PLANO.alto) * 100}%` } as CSSProperties}>
          {dice}
        </p>
      )}
    </>
  )
}

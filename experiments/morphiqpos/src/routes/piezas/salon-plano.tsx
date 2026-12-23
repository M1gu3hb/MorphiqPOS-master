import { Add01Icon } from '@hugeicons/core-free-icons'
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'

import type { Mesa, Region } from '~/data/acomodo'
import { ALTO, lugares } from '~/data/mapa'
import type { Seccion } from '~/site/mapa'
import { RESORTES, resorteCss } from '~/tokens'
import { cx, Ico, vars } from '~/ui/base'
import { MesaObjeto } from '~/ui/mesa'

import type { Aterriza, Gesto } from './salon-gestos'
import { conPuente, enPlano, enRegion, Suelo, Unidas } from './salon-suelo'

// EL PLANO QUE SE EDITA (P06). El suelo y las mesas son los de la pantalla de Mesas; lo que se agrega al editar va en capas
// aparte: la cuadrícula, la huella de donde caerá, la esquina y la mesa que va en el dedo.

/** De aquí para arriba se dibuja de dónde se recorrió una mesa; con menos, el contorno sólo estorba. */
const SE_NOTA = 3.5
const RECORRE = resorteCss(RESORTES.firme)
const CAE = resorteCss(RESORTES.vivo)
const TIEMBLA = [0, -5, 5, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` }))

const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`

/**
 * Lo que cambia de lugar llega caminando desde donde estaba, también si ya venía en camino, y la que se soltó cae desde el
 * dedo. Sólo `transform`: el plano no se vuelve a acomodar en cada cuadro.
 */
function useRecorrido(caja: RefObject<HTMLElement | null>, mesas: readonly Mesa[], enMano: number | undefined, aterriza: RefObject<Aterriza | null>, anima: boolean) {
  const eran = useRef(new Map<number, Mesa>())
  const van = useRef(new WeakMap<Element, Animation>())
  useLayoutEffect(() => {
    const antes = eran.current
    eran.current = new Map(mesas.map((m) => [m.n, m]))
    const plano = caja.current?.querySelector<HTMLElement>('.a-plano')
    const cae = aterriza.current
    if (enMano === undefined) aterriza.current = null
    if (!plano || !anima) return
    const u = plano.clientWidth / 100
    for (const m of mesas) {
      const era = antes.get(m.n)
      const suelta = enMano === undefined && cae?.n === m.n
      if (m.n === enMano || (!suelta && (!era || (era.x === m.x && era.y === m.y)))) continue
      const el = plano.querySelector<HTMLElement>(`[data-mesa="${m.n}"]`)
      if (!el) continue
      const va = new DOMMatrix(getComputedStyle(el).transform)
      van.current.get(el)?.cancel()
      const r = plano.getBoundingClientRect()
      const [x, y] = suelta && cae ? [cae.x - r.left - m.x * u, cae.y - r.top - m.y * u] : [(era!.x - m.x) * u + va.e, (era!.y - m.y) * u + va.f]
      const { curva, ms } = suelta ? CAE : RECORRE
      van.current.set(el, el.animate([{ transform: `translate(${x}px, ${y}px)${suelta ? ' scale(1.1)' : ''}` }, { transform: 'none' }], { duration: ms, easing: curva }))
    }
  }, [caja, mesas, enMano, aterriza, anima])
}

/** La esquina de donde se jala: abraza la mesa donde ya no hay sillas. */
function Asa({ mesa, alCambiar }: { mesa: Mesa; alCambiar: (sillas: number) => void }) {
  if (mesa.forma === 'banco') return null
  const teclas = (e: KeyboardEvent) => {
    const paso = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    alCambiar(mesa.sillas + paso)
  }
  return (
    <span role="slider" tabIndex={0} aria-label="Tamaño" aria-valuemin={1} aria-valuemax={12} aria-valuenow={mesa.sillas} aria-valuetext={personas(mesa.sillas)} className="sl-asa" style={enPlano(mesa.x + mesa.w / 2, mesa.y + mesa.h / 2)} onKeyDown={teclas}>
      <svg aria-hidden viewBox="0 0 22 22">
        <path d="M19 4v5a10 10 0 0 1-10 10H4" />
      </svg>
    </span>
  )
}

/** De dónde se recorrieron las demás, y cómo era la que se está jalando. */
function Rastros({ gesto, mesas, eran }: { gesto: Gesto | null; mesas: readonly Mesa[]; eran: readonly Mesa[] }) {
  if (gesto?.tipo !== 'mueve' && gesto?.tipo !== 'crece') return null
  const enMano = gesto.tipo === 'crece' ? gesto.de.n : gesto.que
  const corridas = eran.filter((r) => mesas.some((m) => m.n === r.n && m.n !== enMano && Math.hypot(m.x - r.x, m.y - r.y) >= SE_NOTA))
  return [...corridas, ...(gesto.tipo === 'crece' ? [gesto.de] : [])].map((r) => <span key={r.n} aria-hidden className="sl-rastro" data-forma={r.forma} style={enPlano(r.x, r.y, r.w * 0.82, r.h * 0.82)} />)
}

export type PlanoProps = {
  secciones: readonly Seccion[]
  lugar: Record<string, Region>
  alto: number
  /** Como quedan con lo que va en el dedo, y como están guardadas. */
  mesas: readonly Mesa[]
  eran: readonly Mesa[]
  elegida?: number
  seccion?: string
  gesto: Gesto | null
  aterriza: RefObject<Aterriza | null>
  anima: boolean
  /** La que estorba. `vez` cambia con cada intento, para que vuelva a temblar. */
  estorba?: { n?: number; vez: number }
  escribe?: ReactNode
  alElegir: (n: number) => void
  alElegirSeccion: (id: string) => void
  alPresionar: (e: PointerEvent<HTMLDivElement>) => void
  alCambiarSillas: (n: number) => void
  alTocarElSuelo: () => void
  alPrimera: () => void
}

export function PlanoSalon({ secciones, lugar, alto, mesas, eran, elegida, seccion, gesto, aterriza, anima, estorba, escribe, alElegir, alElegirSeccion, alPresionar, alCambiarSillas, alTocarElSuelo, alPrimera }: PlanoProps) {
  const caja = useRef<HTMLDivElement>(null)
  const mesa = mesas.find((m) => m.n === elegida)
  const juntas = useMemo(() => conPuente(mesas), [mesas])
  const lleva = gesto?.tipo === 'mueve' ? gesto : undefined
  const enMano = lleva && typeof lleva.que === 'number' ? lleva.que : undefined
  const cae = lleva?.vista?.cabe ? mesas.find((m) => m.n === lleva.vista!.n) : undefined
  const llega = lleva?.vista && lleva.vista.seccion !== lleva.mesa.zona && secciones.length > 1 ? lugar[lleva.vista.seccion] : undefined
  const junta = gesto?.tipo === 'junta' && gesto.adentro ? lugares([...secciones, { id: gesto.id, nombre: '', pestana: '' }], alto)[gesto.id] : undefined
  const recibe = llega ?? junta
  const mide = lleva !== undefined || gesto?.tipo === 'crece'
  const seVa = gesto?.tipo === 'saca' ? gesto.id : undefined
  useRecorrido(caja, mesas, enMano, aterriza, anima)

  const vez = estorba?.vez
  useLayoutEffect(() => {
    if (estorba?.n === undefined || !anima) return
    caja.current?.querySelector(`[data-mesa="${estorba.n}"]`)?.animate(TIEMBLA, { duration: 420, easing: 'ease-out' })
    // Sólo cuando hay un intento nuevo.
  }, [vez])

  const apagada = (m: Mesa) => m.zona === seVa || secciones.some((s) => s.id === m.zona && s.apagada) || (seccion !== undefined && m.zona !== seccion)
  const rotulo = (s: Seccion, style: CSSProperties, className?: string) => (
    <button key={s.id} type="button" className={cx('a-etiqueta sl-rotulo', className)} data-seccion={s.id} data-apagada={s.apagada || s.id === seVa ? '' : undefined} aria-pressed={seccion === s.id} style={style} onClick={() => alElegirSeccion(s.id)}>
      {s.nombre}
      {s.apagada && <span className="sr-only">, cerrada</span>}
    </button>
  )
  return (
    <div ref={caja} className="sl-plano" style={vars({ '--sl-alto': alto })} onPointerDown={alPresionar} onClick={(e) => !(e.target as Element).closest('button, input, [role=slider]') && alTocarElSuelo()}>
      <div className="a-plano">
        {mide && <span aria-hidden className="sl-cuadricula" style={{ height: `calc(${(alto / ALTO) * 100}% + 2.4%)` }} />}
        {recibe && <span aria-hidden className="sl-recibe" style={enRegion(recibe)} />}
        <Suelo secciones={secciones} lugar={lugar} alto={alto} rotulo={rotulo} sinNombreSiSola />
        {lleva?.vista?.guias.x !== undefined && <span aria-hidden className="sl-guia" data-eje="x" style={{ left: `${lleva.vista.guias.x}%`, height: `${(alto / ALTO) * 100}%` }} />}
        {lleva?.vista?.guias.y !== undefined && <span aria-hidden className="sl-guia" data-eje="y" style={{ top: enPlano(0, lleva.vista.guias.y).top }} />}
        <Rastros gesto={gesto} mesas={mesas} eran={eran} />
        {!mesas.length && !lleva && (
          <button type="button" className="sl-huella sl-primera" aria-label="Añadir la primera mesa" style={enPlano(11, 11, 11, 11)} onClick={alPrimera}>
            <Ico icon={Add01Icon} size={22} />
          </button>
        )}
        <Unidas mesas={mesas} apagadas={false} />
        {cae && <span aria-hidden className="sl-huella" data-forma={cae.forma} style={enPlano(cae.x, cae.y, cae.w, cae.h)} />}
        {mesas
          .filter((m) => typeof lleva?.que !== 'object' || m.n !== lleva.vista?.n)
          .map((m) => (
            // La que va en el dedo se queda aquí, sin verse: es la que tiene el foco y la que sigue al dedo.
            <MesaObjeto key={m.n} mesa={m} enPlano conPuente={juntas.has(m.n)} elegida={m.n === elegida} apagada={apagada(m)} className={cx(m.n === estorba?.n && 'sl-choca', m.n === elegida && escribe !== undefined && 'sl-escribiendo', m.n === enMano && 'sl-ausente')} alElegir={() => alElegir(m.n)} />
          ))}
        {mesa && !lleva && !escribe && gesto?.tipo !== 'silla' && <Asa mesa={mesa} alCambiar={alCambiarSillas} />}
        {mesa && gesto?.tipo === 'crece' && (
          <span className="sl-gente" style={enPlano(mesa.x, mesa.y - mesa.h / 2)}>
            {personas(mesa.sillas)}
          </span>
        )}
        {gesto?.tipo === 'silla' && gesto.a !== gesto.de && <i aria-hidden className="sl-silla-era" style={{ ...enPlano(gesto.era.x, gesto.era.y, 3.3, 1.1), rotate: gesto.era.giro }} />}
        {mesa && escribe && (
          <span className="sl-escribe" style={enPlano(mesa.x, mesa.y)}>
            {escribe}
          </span>
        )}
      </div>
    </div>
  )
}

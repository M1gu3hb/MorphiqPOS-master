import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon } from '@hugeicons/core-free-icons'
import { Suspense, use, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { cached } from '../site/load'
import { Link, hrefOf } from '../site/router'
import { CATALOG, type PageMeta } from './catalog'
import { DEMOS, DemoBoundary } from './demos'

// Los componentes como tarjetas en vivo (el índice de la documentación del sitio original, en español).
// Cada tarjeta pinta la demo principal de su componente sobre el escenario neutro.
//
// Cuándo aparece la demo de una tarjeta: al momento, salvo cuando un giro de página (`sweepPage`) abre esta
// página: el giro sostiene la pantalla dentro de una transición de vista hasta que la página está lista, y
// pintar todas las demos a la vez la sostenía ese rato. Entonces sólo se pintan al momento las que están en
// pantalla; las demás llegan una a una, desde arriba, cuando el navegador descansa o cuando se acercan.

type Waiting = { el: HTMLElement; index: number; show: () => void }
const waiting = new Set<Waiting>()
const turning = () => document.documentElement.hasAttribute('data-sweep') || !!document.querySelector('[data-sweep-band], [data-glass-gather]')
const onScreen = (el: Element, margin = 0) => {
  const r = el.getBoundingClientRect()
  return r.bottom > -margin && r.top < innerHeight + margin
}
const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(() => fn()) : requestAnimationFrame(() => setTimeout(fn)))

function show(ws: Waiting[], now = false) {
  if (!ws.length) return
  const last = Math.max(...ws.map((w) => w.index))
  const all = [...waiting].filter((w) => w.index <= last)
  for (const w of all) waiting.delete(w)
  if (now) flushSync(() => all.forEach((w) => w.show()))
  else all.forEach((w) => w.show())
  if (!waiting.size) stop()
}
const check = () => show([...waiting].filter((w) => onScreen(w.el)), true)
let near: IntersectionObserver | null = null
let pumping = false
function start(w: Waiting) {
  if (!near) {
    near = new IntersectionObserver(
      (entries) => {
        if (turning()) return
        const seen = new Set(entries.filter((e) => e.isIntersecting).map((e) => e.target))
        show([...waiting].filter((x) => seen.has(x.el)))
      },
      { rootMargin: '100% 0px' },
    )
    addEventListener('scroll', check, { passive: true })
    addEventListener('resize', check)
    requestAnimationFrame(check)
  }
  near.observe(w.el)
  if (pumping) return
  pumping = true
  idle(function next() {
    if (!waiting.size) return void (pumping = false)
    if (!turning()) show([[...waiting].sort((a, b) => a.index - b.index)[0]])
    idle(next)
  })
}
function stop() {
  near?.disconnect()
  near = null
  removeEventListener('scroll', check)
  removeEventListener('resize', check)
}

function useDemoShown(index: number) {
  const [shown, setShown] = useState(() => index === 0 || typeof document === 'undefined' || !turning())
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (shown) return
    const el = stage.current!
    const w: Waiting = { el, index, show: () => setShown(true) }
    waiting.add(w)
    if (onScreen(el) || el.getBoundingClientRect().top + scrollY < innerHeight) return show([w])
    start(w)
    return () => {
      waiting.delete(w)
      near?.unobserve(el)
      if (!waiting.size) stop()
    }
  }, [shown, index])
  return [shown, stage] as const
}

function HeroDemo({ id }: { id: string }) {
  const { Component } = use(cached(`demo:${id}`, DEMOS[id]))
  return <Component />
}

function Tile({ page, index, wide = false }: { page: PageMeta; index: number; wide?: boolean }) {
  const [shown, stage] = useDemoShown(index)
  return (
    <article className={`group/tile @container relative flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-stage ${wide ? 'sm:col-span-2' : ''}`}>
      <div
        ref={stage}
        className={`flex w-full flex-1 items-center justify-center pt-16 pb-2 sm:pt-24 sm:pb-6 has-[>[data-bleed]]:px-0! ${wide ? 'min-h-[360px] px-5 sm:min-h-[480px] sm:px-6' : 'min-h-[280px] px-5 sm:min-h-[420px] sm:px-6'}`}
      >
        {shown && page.hero && (
          <DemoBoundary brief>
            <Suspense fallback={null}>
              <HeroDemo id={page.hero} />
            </Suspense>
          </DemoBoundary>
        )}
      </div>
      <Link to={hrefOf(page.slug)} aria-label={`Abrir: ${page.title}`} className="group/link relative flex items-end justify-between gap-6 px-7 pt-4 pb-6">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex items-baseline gap-2">
            <span className="text-[19px] leading-tight font-semibold tracking-[-0.02em] text-foreground">{page.title}</span>
            {page.verb && <span className="font-mono text-micro tracking-[0.12em] text-cyan uppercase">{page.verb}</span>}
          </span>
          <span className="max-w-[40ch] text-body-sm leading-snug text-muted-foreground">{page.signature}</span>
        </span>
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] text-foreground transition-[background-color,translate] duration-150 group-hover/link:bg-foreground/[0.11] motion-safe:group-hover/link:translate-x-0.5"
        >
          <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
        </span>
      </Link>
    </article>
  )
}

/** El primero a todo lo ancho y los demás de dos en dos; uno suelto al final también va a lo ancho. */
export function ComponentGrid({ only }: { only?: string[] }) {
  const list = only ? CATALOG.filter((p) => only.includes(p.slug)) : CATALOG
  const [first, ...rest] = list
  if (!first) return null
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Tile page={first} index={0} wide />
      {rest.map((p, i) => (
        <Tile key={p.slug} page={p} index={i + 1} wide={rest.length % 2 === 1 && i === rest.length - 1} />
      ))}
    </div>
  )
}

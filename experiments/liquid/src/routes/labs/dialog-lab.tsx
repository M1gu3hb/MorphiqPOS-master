import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog'
import { column } from '@/site/chrome'
import { keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// GlassDialog en el banco de pruebas: dónde está su botón, a qué velocidad se ve y si la página se oscurece
// detrás. Del sitio original (src/routes/{-$locale}/dialog-lab.tsx), en español; allá sólo existía en desarrollo.
// Ese laboratorio se escribió cuando GlassDialog era el popup que se transforma (GlassPopup con
// `opening: 'morph'`, como Popover y las opciones del Dropdown Menu) y el kit lo dejó atrás: en esta versión el
// panel sube siempre en medio de la pantalla, con un movimiento CSS propio (MOTION en glass-dialog.tsx) y el
// vidrio de Card. Por eso aquí falta su perilla «Viene de» (`from`, que GlassDialog ya no acepta: allá no hacía
// nada), «Oscurecer la página» se traduce al `dim` numérico del kit (un `true` allá daba un negro total) y la
// cámara lenta también frena las transiciones CSS del panel, que el motor no mueve.

// Cámara lenta: los cuadros llegan tan seguido como siempre, pero el reloj que traen corre a `rate`, así que
// los resortes del motor (y nada más de la página) se mueven así de lento.
const clock = { rate: 1, real: 0, shown: 0 }

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con abrir este laboratorio con `?pump` en la URL.
const pumped = typeof window !== 'undefined' && keyOf(window.location.pathname) === 'dialog-lab' && window.location.search.includes('pump')
if (pumped) {
  const w = window as unknown as { __pump: (n: number) => void; requestAnimationFrame: (cb: FrameRequestCallback) => number; cancelAnimationFrame: (id: number) => void }
  let queue: FrameRequestCallback[] = []
  let now = performance.now()
  w.requestAnimationFrame = (cb) => queue.push(cb)
  w.cancelAnimationFrame = () => {}
  // Una pestaña oculta tampoco informa intersecciones: todo lo observado cuenta como en pantalla.
  window.IntersectionObserver = class {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(target: Element) {
      queueMicrotask(() => this.cb([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver))
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  } as unknown as typeof IntersectionObserver
  w.__pump = (n) => {
    for (let i = 0; i < n; i++) {
      now += (1000 / 60) * clock.rate
      const run = queue
      queue = []
      for (const cb of run) cb(now)
    }
  }
}

/** Las partes del diálogo que se mueven con CSS: el panel (con todo lo de adentro) y la sombra que oscurece la página. */
const CSS_PARTS = '[data-slot="dialog-content"], [data-slot="dialog-backdrop"]'

const RATES = [1, 0.5, 0.25, 0.1]
const PLACES = ['middle', 'below', 'corner'] as const
type Place = (typeof PLACES)[number]

/** Dónde está el botón en el escenario. */
const SPOT: Record<Place, string> = {
  middle: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
  below: 'bottom-16 left-1/2 -translate-x-1/2',
  corner: 'top-8 left-8',
}

const T = {
  trigger: 'Eliminar proyecto',
  title: '¿Eliminar este proyecto?',
  description: 'Sus archivos, su historial y todos los enlaces que se compartieron desde él se van con él. Esto no se puede deshacer.',
  cancel: 'Cancelar',
  confirm: 'Eliminar',
  play: 'Reproducción',
  speed: 'Velocidad',
  loop: 'Abrir y cerrar solo',
  place: 'Dónde está el botón',
  places: { middle: 'En medio', below: 'Abajo', corner: 'Esquina' } satisfies Record<Place, string>,
  dim: 'Oscurecer la página',
  note: 'El panel sube siempre en medio de la pantalla, con su propio movimiento (CSS) y el vidrio de Card, más esmerilado; la velocidad también lo frena.',
  words: ['Proyectos', 'Atlas', 'Puerto', 'Notas de campo'],
}

export default function DialogLab() {
  const [open, setOpen] = useState(false)
  const [rate, setRate] = useState(1)
  const [loop, setLoop] = useState(false)
  const [place, setPlace] = useState<Place>('middle')
  const [dim, setDim] = useState(true)

  // El reloj lento, mientras el laboratorio esté en pantalla.
  useEffect(() => {
    if (pumped) return
    const real = window.requestAnimationFrame
    clock.real = 0
    window.requestAnimationFrame = (cb) =>
      real.call(window, (now) => {
        if (!clock.real) clock.real = clock.shown = now
        // Todas las llamadas de un mismo cuadro reciben el mismo instante.
        clock.shown += (now - clock.real) * clock.rate
        clock.real = now
        cb(clock.shown)
      })
    return () => {
      window.requestAnimationFrame = real
      clock.rate = 1
    }
  }, [])
  // Y lo que el motor no mueve: cada transición o animación CSS que arranca en el panel o en la sombra va a
  // la misma velocidad.
  useEffect(() => {
    const slow = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element) || !target.closest(CSS_PARTS)) return
      for (const animation of target.getAnimations()) animation.playbackRate = clock.rate
    }
    document.addEventListener('transitionrun', slow, true)
    document.addEventListener('animationstart', slow, true)
    return () => {
      document.removeEventListener('transitionrun', slow, true)
      document.removeEventListener('animationstart', slow, true)
    }
  }, [])
  useEffect(() => {
    clock.rate = rate
  }, [rate])
  // Se abre y se cierra solo, dejando que el vidrio se asiente a la velocidad a la que se reproduce.
  useEffect(() => {
    if (!loop) return
    const id = setInterval(() => setOpen((o) => !o), 1500 / rate)
    return () => clearInterval(id)
  }, [loop, rate])

  const choice = (on: boolean) => `press rounded-md px-2 py-1 text-caption ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[minmax(0,1fr)_18rem]`}>
      <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-col gap-5 pt-6 lg:pb-6">
        <LabHead lab="dialog-lab" />
        {/* El escenario: lo único que el vidrio dobla. */}
        <section aria-label="Escenario" className="relative isolate min-h-[560px] flex-1 overflow-hidden rounded-2xl bg-stage">
          {/* Una página que el vidrio pueda doblar: color plano y formas simples, como en las demos. */}
          <div aria-hidden className="absolute inset-0 -z-10">
            <span className="absolute top-[18%] left-[22%] size-72 rounded-full bg-[#ff5a36]" />
            <span className="absolute top-[38%] left-[46%] size-96 rounded-full bg-[#2f6bff]" />
            <span className="absolute top-[58%] left-[30%] h-40 w-80 rounded-full bg-[#ffc233]" />
            <div className="absolute top-[30%] left-[34%] flex flex-col gap-2 text-4xl font-semibold tracking-tight whitespace-nowrap text-neutral-900 sm:text-6xl dark:text-white">
              {T.words.map((word) => (
                <span key={word}>{word}</span>
              ))}
            </div>
          </div>
          <div className={`absolute ${SPOT[place]}`}>
            {/* Mientras se abre y se cierra solo, un clic en un control no debe cerrarlo. */}
            <GlassDialog open={open} onOpenChange={(next: boolean) => !loop && setOpen(next)}>
              <GlassDialogTrigger>
                <HugeiconsIcon icon={Delete02Icon} />
                {T.trigger}
              </GlassDialogTrigger>
              {/* `dim` es cuánto se oscurece la página (0–1): sin número, el del kit (0.3); 0, nada. */}
              <GlassDialogContent dim={dim ? undefined : 0}>
                <GlassDialogTitle>{T.title}</GlassDialogTitle>
                <GlassDialogDescription>{T.description}</GlassDialogDescription>
                <GlassDialogFooter>
                  <GlassDialogClose>{T.cancel}</GlassDialogClose>
                  <GlassDialogClose variant="solid">{T.confirm}</GlassDialogClose>
                </GlassDialogFooter>
              </GlassDialogContent>
            </GlassDialog>
          </div>
        </section>
      </div>
      <aside data-glass-skip="" className="flex flex-col lg:sticky lg:top-16 lg:self-start lg:py-6">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground">
          <h2 className="text-body-sm font-semibold">{T.play}</h2>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{T.speed}</span>
            <span className="flex gap-1">
              {RATES.map((r) => (
                <button key={r} type="button" aria-pressed={rate === r} onClick={() => setRate(r)} className={`${choice(rate === r)} font-mono tabular-nums`}>
                  {r}×
                </button>
              ))}
            </span>
          </div>
          <label className="flex items-center justify-between gap-2">
            <span>{T.loop}</span>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} className="accent-brand" />
          </label>
          <hr className="border-border" />
          <div className="flex flex-col gap-1.5">
            <span>{T.place}</span>
            <span className="flex flex-wrap gap-1">
              {PLACES.map((p) => (
                <button key={p} type="button" aria-pressed={place === p} onClick={() => setPlace(p)} className={`${choice(place === p)} whitespace-nowrap`}>
                  {T.places[p]}
                </button>
              ))}
            </span>
          </div>
          <label className="flex items-center justify-between gap-2">
            <span>{T.dim}</span>
            <input type="checkbox" checked={dim} onChange={(e) => setDim(e.target.checked)} className="accent-brand" />
          </label>
          <p className="text-micro text-muted-foreground">{T.note}</p>
        </div>
      </aside>
    </div>
  )
}

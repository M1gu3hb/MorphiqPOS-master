import { HugeiconsIcon } from '@hugeicons/react'
import { ChevronDownIcon, Delete02Icon, Download01Icon, EllipsisIcon, FolderInputIcon, HeartIcon, Share08Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { MENU } from '@/components/liquid-glass/engine'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuSeparator, GlassMenuSub, GlassMenuSubContent, GlassMenuSubTrigger, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { column } from '@/site/chrome'
import { Link, hrefOf, keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const DEFAULTS = { ...MENU }

// El popup que crece (GlassPopup con `opening: 'grow'`, MENU en engine.ts) en un Menú. El botón y la tarjeta
// son los de Select y se afinan en /liquid/select-lab; aquí sólo este movimiento. El menú no toma luz de una
// presión. Del sitio original (src/routes/{-$locale}/menu-lab.tsx), en español; allá sólo existía en desarrollo.

// Cámara lenta: los cuadros llegan tan seguido como siempre, pero el reloj que traen corre a `rate`, así que
// los resortes del motor (y nada más de la página) se mueven así de lento.
const clock = { rate: 1, real: 0, shown: 0 }

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con abrir este laboratorio con `?pump` en la URL.
const pumped = typeof window !== 'undefined' && keyOf(window.location.pathname) === 'menu-lab' && window.location.search.includes('pump')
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

type Key = keyof typeof MENU
type Knob = { key: Key; min: number; max: number; step: number; label: string; hint: string }

// El resorte, de ida y de vuelta.
const SPRING_KNOBS: Knob[] = [
  { key: 'open', min: 0.1, max: 1.5, step: 0.01, label: 'Apertura (s)', hint: 'Más o menos lo que tarda el vidrio en llegar al menú' },
  { key: 'openBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote al abrir', hint: '0: llega sin pasarse del menú. Más alto: se pasa y regresa' },
  { key: 'close', min: 0.1, max: 1.5, step: 0.01, label: 'Cierre (s)', hint: 'Más o menos lo que tarda el vidrio en volver al botón' },
  { key: 'closeBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote al cerrar', hint: '0: llega al botón y se detiene. Más alto: antes se hunde un poco de más' },
]

// El camino: los resortes de la forma y qué tan redonda se mantiene en el trayecto.
const SHAPE_KNOBS: Knob[] = [
  { key: 'reach', min: 0.1, max: 1.5, step: 0.005, label: 'Lado que va adelante (s)', hint: 'El resorte del lado que corre hacia el menú' },
  { key: 'reachBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote del lado de adelante', hint: 'Cuánto se pasa del menú el vidrio antes de volver' },
  { key: 'size', min: 0.1, max: 1.5, step: 0.005, label: 'Tamaño (s)', hint: 'El resorte del tamaño en el camino: si es más corto que el del lado, arrastra también el lado del botón' },
  { key: 'sizeBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote del tamaño', hint: '0: el tamaño llega y se detiene' },
  { key: 'reachAcross', min: 0.1, max: 1.5, step: 0.005, label: 'Lado de través (s)', hint: 'El mismo lado, en el otro eje' },
  { key: 'reachAcrossBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote de través', hint: 'Cuánto se pasa del menú de través' },
  { key: 'sizeAcross', min: 0.1, max: 1.5, step: 0.005, label: 'Tamaño de través (s)', hint: 'El tamaño en el otro eje' },
  { key: 'sizeAcrossBounce', min: 0, max: 0.8, step: 0.01, label: 'Rebote del tamaño de través', hint: '0: llega y se detiene' },
  { key: 'round', min: 0, max: 0.5, step: 0.01, label: 'Redondez en el camino', hint: 'Esquinas nunca más cerradas que esto × el lado más corto (0.5 = una píldora todo el camino)' },
  { key: 'roundFrom', min: 0, max: 1, step: 0.01, label: 'Redondo hasta', hint: 'Se mantiene así de redondo hasta esta parte del camino (0–1)' },
  { key: 'roundUntil', min: 0, max: 1, step: 0.01, label: 'Esquinas propias en', hint: 'Llega a las esquinas propias del menú en esta parte del camino' },
]

// Lo que va sobre el vidrio: la etiqueta del botón y el contenido del menú, y el vidrio mismo.
const CONTENT_KNOBS: Knob[] = [
  { key: 'labelFrom', min: 0, max: 1, step: 0.01, label: 'La etiqueta se va desde', hint: 'La etiqueta del botón empieza a irse en esta parte del camino' },
  { key: 'labelTo', min: 0, max: 1, step: 0.01, label: 'La etiqueta ya se fue en', hint: 'Y ya se fue aquí; en ese momento la capa del menú toma el vidrio' },
  { key: 'labelBlur', min: 0, max: 12, step: 0.5, label: 'Desenfoque de la etiqueta (px)', hint: 'Qué tan suave se vuelve la etiqueta al irse' },
  { key: 'contentFrom', min: 0, max: 1, step: 0.01, label: 'El contenido aparece desde', hint: 'Las opciones del menú empiezan a verse en esta parte del camino' },
  { key: 'contentTo', min: 0, max: 1, step: 0.01, label: 'Contenido completo en', hint: 'Y ya están del todo aquí' },
  { key: 'contentBlur', min: 0, max: 14, step: 0.5, label: 'Desenfoque del contenido (px)', hint: 'El desenfoque del que salen las opciones (0 = ninguno: lo más ligero)' },
  { key: 'contentZoom', min: 0, max: 0.6, step: 0.01, label: 'Aumento del contenido', hint: 'Qué tanto más grande que sí mismo se ve el contenido al llegar (0 = su tamaño)' },
  { key: 'contentZoomFrom', min: 0, max: 0.95, step: 0.01, label: 'El aumento baja desde', hint: 'Empieza a volver a su tamaño en esta parte del camino' },
  { key: 'frostFrom', min: 0, max: 1, step: 0.01, label: 'Vidrio de tarjeta desde', hint: 'El vidrio transparente del botón empieza a dar paso al de la tarjeta' },
  { key: 'frostTo', min: 0, max: 1, step: 0.01, label: 'Vidrio de tarjeta en', hint: 'Y ya es el de la tarjeta aquí. No lo pases de «La etiqueta ya se fue en»' },
]

const RATES = [1, 0.5, 0.25, 0.1]
const SIDES = ['bottom', 'top', 'right', 'left'] as const
const ALIGNS = ['start', 'center', 'end'] as const
const TRIGGERS = ['icon', 'label'] as const

const T = {
  title: 'Menú',
  play: 'Reproducción',
  playNote: 'Frena el vidrio para verlo cuadro por cuadro, o deja que se abra y se cierre solo mientras mueves las perillas.',
  speed: 'Velocidad',
  loop: 'Abrir y cerrar solo',
  place: 'Dónde queda el menú',
  side: 'Lado',
  align: 'Alineación',
  trigger: 'Botón',
  sides: { bottom: 'Abajo', top: 'Arriba', right: 'Derecha', left: 'Izquierda' },
  aligns: { start: 'Inicio', center: 'Centro', end: 'Final' },
  triggers: { icon: 'Ícono', label: 'Etiqueta' },
  spring: 'Resorte',
  shape: 'Forma',
  content: 'Etiqueta, contenido, vidrio',
  copy: 'Copiar valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  label: 'Opciones',
  more: 'Más',
  items: ['Guardar en la biblioteca', 'Compartir', 'Descargar'],
  move: 'Mover a',
  places: ['Favoritos', 'Archivo', 'Carpeta nueva…'],
  remove: 'Eliminar',
}

const ICONS = [HeartIcon, Share08Icon, Download01Icon]

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-menu-tuning-1'
const PLACE_STORE = 'glass-menu-place-1'

const link = 'text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground'

function Knobs({ knobs, values, onChange }: { knobs: Knob[]; values: typeof MENU; onChange: (key: Key, value: number) => void }) {
  return knobs.map((k) => (
    <label key={k.key} className="flex flex-col gap-1" title={k.hint}>
      <span className="flex items-baseline justify-between gap-2">
        <span>{k.label}</span>
        <span className="font-mono text-caption text-muted-foreground tabular-nums">{values[k.key]}</span>
      </span>
      <input type="range" min={k.min} max={k.max} step={k.step} value={values[k.key]} onChange={(e) => onChange(k.key, Number(e.target.value))} className="w-full accent-brand" />
      <span className="text-micro text-muted-foreground">{k.hint}</span>
    </label>
  ))
}

/** Una fila de opciones, una presionada. */
function Choice<V extends string>({ label, options, names, value, onChange }: { label: string; options: readonly V[]; names: Record<V, string>; value: V; onChange: (value: V) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span>{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className="press rounded-md border border-border px-2 py-1 text-caption text-muted-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {names[option]}
          </button>
        ))}
      </div>
    </div>
  )
}

type Place = { side: (typeof SIDES)[number]; align: (typeof ALIGNS)[number]; trigger: (typeof TRIGGERS)[number] }

export default function MenuLab() {
  const [open, setOpen] = useState(false)
  const [rate, setRate] = useState(1)
  const [loop, setLoop] = useState(false)
  const [values, setValues] = useState({ ...DEFAULTS })
  const [place, setPlace] = useState<Place>({ side: 'bottom', align: 'end', trigger: 'icon' })
  const [copied, setCopied] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
      const where = JSON.parse(localStorage.getItem(PLACE_STORE) ?? 'null')
      if (where) setPlace((p) => ({ ...p, ...where }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])
  useEffect(() => {
    Object.assign(MENU, values)
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  useEffect(() => {
    try {
      localStorage.setItem(PLACE_STORE, JSON.stringify(place))
    } catch {
      // No hay almacenamiento.
    }
  }, [place])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(() => () => void Object.assign(MENU, DEFAULTS), [])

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
  useEffect(() => {
    clock.rate = rate
  }, [rate])
  // Se abre y se cierra solo, dejando que el vidrio se asiente a la velocidad a la que se reproduce.
  useEffect(() => {
    if (!loop) return
    const id = setInterval(() => setOpen((o) => !o), 1300 / rate)
    return () => clearInterval(id)
  }, [loop, rate])

  const text = JSON.stringify(values, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }
  const change = (key: Key, value: number) => setValues((v) => ({ ...v, [key]: value }))
  // En pantalla ancha, uno a cada lado del escenario (más angostos por debajo de xl); en tableta, lado a lado
  // bajo el escenario; en un teléfono, uno debajo del otro.
  const aside = 'flex flex-col lg:sticky lg:top-16 lg:row-start-1 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6'
  const panel = 'flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain'
  const heading = 'text-body-sm font-semibold'

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[14rem_minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]`}>
      <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-col gap-5 pt-6 md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pb-6">
        <LabHead lab="menu-lab" />
        {/* El escenario: lo único que el vidrio dobla. */}
        <section aria-label="Escenario" className="relative isolate flex min-h-[620px] flex-1 items-center justify-center overflow-hidden rounded-2xl bg-stage">
          {/* La cuadrícula fina de la demo Press, centrada en el botón, con lugar a cada lado para un menú. */}
          <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
            {Array.from({ length: COLS * ROWS }, (_, i) => (
              <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
                <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
                <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
              </span>
            ))}
          </div>
          {/* Mientras se abre y se cierra solo, presionar una perilla no debe cerrarlo. */}
          <GlassMenu open={open} onOpenChange={(next: boolean) => !loop && setOpen(next)}>
            {place.trigger === 'icon' ? (
              <GlassMenuTrigger aria-label={T.more} className="w-12 px-0">
                <HugeiconsIcon icon={EllipsisIcon} />
              </GlassMenuTrigger>
            ) : (
              <GlassMenuTrigger>
                {T.label}
                <HugeiconsIcon icon={ChevronDownIcon} className="opacity-60" />
              </GlassMenuTrigger>
            )}
            <GlassMenuContent side={place.side} align={place.align}>
              {T.items.map((label, i) => (
                <GlassMenuItem key={label}>
                  <HugeiconsIcon icon={ICONS[i]} />
                  {label}
                </GlassMenuItem>
              ))}
              <GlassMenuSub>
                <GlassMenuSubTrigger>
                  <HugeiconsIcon icon={FolderInputIcon} />
                  {T.move}
                </GlassMenuSubTrigger>
                <GlassMenuSubContent>
                  {T.places.map((label) => (
                    <GlassMenuItem key={label}>{label}</GlassMenuItem>
                  ))}
                </GlassMenuSubContent>
              </GlassMenuSub>
              <GlassMenuSeparator />
              <GlassMenuItem destructive>
                <HugeiconsIcon icon={Delete02Icon} />
                {T.remove}
              </GlassMenuItem>
            </GlassMenuContent>
          </GlassMenu>
        </section>
      </div>
      {/* La reproducción y el lugar, a la izquierda. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-1`}>
        <div className={panel}>
          <h2 className={heading}>{T.play}</h2>
          <p className="text-caption text-muted-foreground">{T.playNote}</p>
          <div className="flex flex-col gap-1.5">
            <span>{T.speed}</span>
            <div className="flex flex-wrap gap-1">
              {RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rate === r}
                  onClick={() => setRate(r)}
                  className="press rounded-md border border-border px-2 py-1 font-mono text-caption text-muted-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
                >
                  {r}×
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-2">
            <span>{T.loop}</span>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} className="accent-brand" />
          </label>
          <h2 className={`${heading} mt-2`}>{T.place}</h2>
          <Choice label={T.side} options={SIDES} names={T.sides} value={place.side} onChange={(side) => setPlace((p) => ({ ...p, side }))} />
          <Choice label={T.align} options={ALIGNS} names={T.aligns} value={place.align} onChange={(align) => setPlace((p) => ({ ...p, align }))} />
          <Choice label={T.trigger} options={TRIGGERS} names={T.triggers} value={place.trigger} onChange={(trigger) => setPlace((p) => ({ ...p, trigger }))} />
        </div>
      </aside>
      {/* El movimiento en sí, a la derecha. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-3`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className={heading}>{T.title}</h2>
            <button type="button" onClick={() => setValues({ ...DEFAULTS })} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">
            Los cambios se aplican al momento: abre el menú para verlos. El botón y la tarjeta son los de Select; ésos se afinan en el{' '}
            <Link to={hrefOf('select-lab')} className={link}>
              laboratorio de Select
            </Link>
            . El menú no toma luz al presionarlo.
          </p>
          <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
            {copied ? T.copied : T.copy}
          </button>
          <h3 className="mt-1 font-medium">{T.spring}</h3>
          <Knobs knobs={SPRING_KNOBS} values={values} onChange={change} />
          <h3 className="mt-1 font-medium">{T.shape}</h3>
          <Knobs knobs={SHAPE_KNOBS} values={values} onChange={change} />
          <h3 className="mt-1 font-medium">{T.content}</h3>
          <Knobs knobs={CONTENT_KNOBS} values={values} onChange={change} />
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={8}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </div>
      </aside>
    </div>
  )
}

const COLS = 13
const ROWS = 13

/** 1 alrededor del centro de la cuadrícula, bajando a 0 en su orilla. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

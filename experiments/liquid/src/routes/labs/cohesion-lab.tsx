import { HugeiconsIcon } from '@hugeicons/react'
import { Mic01Icon, PlusIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { GlassButton, GlassLayer } from '@/components/liquid-glass'
import { COHESION } from '@/components/liquid-glass/engine'
import { column } from '@/site/chrome'
import { keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const COHESION_DEFAULTS = { ...COHESION }

// La cohesión: botones que se funden entre sí cuando se acercan (COHESION en engine.ts). Arrastra el vidrio
// suelto hacia el redondo, como en Liquid Glass Studio, o mantén presionado un botón de la fila y jálalo hacia
// su vecino. Del sitio original (src/routes/{-$locale}/cohesion-lab.tsx), en español. Allá sólo existía en desarrollo.

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con pedirlo en la URL al abrir este laboratorio (y sólo
// éste: el módulo puede cargarse antes, desde otra página, y ahí no debe tocar los cuadros).
if (typeof window !== 'undefined' && keyOf(window.location.pathname) === 'cohesion-lab' && window.location.search.includes('pump')) {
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
      now += 1000 / 60
      const run = queue
      queue = []
      for (const cb of run) cb(now)
    }
  }
}

type Values = Omit<typeof COHESION, 'on'>
type Knob = { key: keyof Values; min: number; max: number; step: number; label: string; hint: string }

// Cada perilla: su rango y qué hace.
const KNOBS: Knob[] = [
  {
    key: 'reach',
    min: 0,
    max: 1.2,
    step: 0.01,
    label: 'Alcance (× altura)',
    hint: 'Qué tan suave es el puente, como fracción de la altura del vidrio más bajo. Empiezan a fundirse cuando el hueco entre ellos es menor que esto, y se unen cuando es menor que la mitad',
  },
  { key: 'reachMin', min: 0, max: 40, step: 1, label: 'Mínimo (px)', hint: 'La suavidad nunca baja de esto' },
  { key: 'reachMax', min: 0, max: 80, step: 1, label: 'Máximo (px)', hint: 'La suavidad nunca pasa de esto' },
  {
    key: 'light',
    min: 0,
    max: 1,
    step: 0.01,
    label: 'Luz hacia el otro',
    hint: 'Cuánto de la luz de un clic en un vidrio pasa al vidrio con el que se fundió: 0 deja cada luz en su propio vidrio; 1 ilumina a los dos como un solo cuerpo',
  },
  {
    key: 'lightFade',
    min: 0.05,
    max: 4,
    step: 0.05,
    label: 'Desvanecido de la luz (× media altura)',
    hint: 'Qué tan adentro del otro vidrio llega esa luz, desde donde se juntan, antes de bajar a un tercio: bajo = sólo junto al puente; alto = todo el cuerpo',
  },
]

/** Los valores propios del kit para las perillas. */
const defaults = (): Values => ({ reach: COHESION_DEFAULTS.reach, reachMin: COHESION_DEFAULTS.reachMin, reachMax: COHESION_DEFAULTS.reachMax, light: COHESION_DEFAULTS.light, lightFade: COHESION_DEFAULTS.lightFade })

const T = {
  title: 'Cohesión',
  note: 'Arrastra el vidrio suelto hacia el redondo, o mantén presionado un botón de la fila y jálalo hacia su vecino. Mientras lo sostienes, un botón que se fundió con otro también lo ilumina. Los cambios se aplican al momento.',
  on: 'Que se fundan entre sí',
  copy: 'Copiar todos los valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  drag: 'Arrástrame',
  round: 'Fijo',
  add: 'Agregar',
  wide: 'Mantén y jala',
  record: 'Grabar',
  save: 'Guardar',
  share: 'Compartir',
  delete: 'Eliminar',
  up: 'Arriba',
  down: 'Abajo',
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-cohesion-tuning-2'

function Tuner() {
  const [values, setValues] = useState<Values>(defaults)
  const [on, setOn] = useState(true)
  const [copied, setCopied] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])
  // El motor lee COHESION en cada cuadro; un resize hace que cada vidrio se mida y se dibuje otra vez.
  useEffect(() => {
    Object.assign(COHESION, values, { on })
    window.dispatchEvent(new Event('resize'))
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values, on])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(COHESION, COHESION_DEFAULTS)
    },
    [],
  )

  const text = JSON.stringify({ COHESION: { on: true, ...values } }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }

  return (
    // A la derecha en pantalla ancha, debajo del escenario en una angosta.
    <aside data-glass-skip="" aria-label="Perillas" className="flex flex-col lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:shrink-0 lg:self-start lg:py-6 xl:w-72">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-body-sm font-semibold">{T.title}</h2>
          <button type="button" onClick={() => setValues(defaults())} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
            {T.reset}
          </button>
        </div>
        <p className="text-caption text-muted-foreground">{T.note}</p>
        <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
          {copied ? T.copied : T.copy}
        </button>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="accent-brand" />
          <span>{T.on}</span>
        </label>
        {KNOBS.map((k) => (
          <label key={k.key} className="flex flex-col gap-1" title={k.hint}>
            <span className="flex items-baseline justify-between gap-2">
              <span>{k.label}</span>
              <span className="font-mono text-caption text-muted-foreground tabular-nums">{values[k.key]}</span>
            </span>
            <input type="range" min={k.min} max={k.max} step={k.step} value={values[k.key]} onChange={(e) => setValues((v) => ({ ...v, [k.key]: Number(e.target.value) }))} className="w-full accent-brand" />
            <span className="text-micro text-muted-foreground">{k.hint}</span>
          </label>
        ))}
        <textarea
          readOnly
          aria-label="Valores para copiar"
          value={text}
          rows={6}
          onFocus={(e) => e.currentTarget.select()}
          className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
        />
      </div>
    </aside>
  )
}

/**
 * Un vidrio que sigue al puntero mientras se arrastra, sobre un resorte que va un poco detrás de él (como la
 * figura que se mueve en Liquid Glass Studio). Aquí se escribe el `translate` del anfitrión y el vidrio nunca se
 * jala. Un anfitrión que se movió es noticia para el vidrio: cada movimiento se anuncia como un scroll, y eso
 * hace que el vidrio claro tome su lugar y vuelva a leer lo que tiene detrás.
 */
function Loose({ label }: { label: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    const at = { x: 0, y: 0, vx: 0, vy: 0 }
    const goal = { x: 0, y: 0 }
    let grab: { id: number; dx: number; dy: number } | null = null
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = 0
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60
      last = now
      // Un resorte un poco más blando que el dedo: el vidrio lo sigue de cerca y se asienta sin rebotar.
      const omega = 18
      for (const axis of ['x', 'y'] as const) {
        const v = axis === 'x' ? 'vx' : 'vy'
        const a = -omega * omega * (at[axis] - goal[axis]) - 2 * omega * at[v]
        at[v] += a * dt
        at[axis] += at[v] * dt
      }
      host.style.translate = `${at.x.toFixed(2)}px ${at.y.toFixed(2)}px`
      window.dispatchEvent(new Event('scroll'))
      const moving = Math.abs(at.x - goal.x) > 0.05 || Math.abs(at.y - goal.y) > 0.05 || Math.hypot(at.vx, at.vy) > 0.5
      if (moving || grab) raf = requestAnimationFrame(tick)
      else last = 0
    }
    const start = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      host.setPointerCapture(e.pointerId)
      grab = { id: e.pointerId, dx: e.clientX - goal.x, dy: e.clientY - goal.y }
      start()
    }
    const move = (e: PointerEvent) => {
      if (grab?.id !== e.pointerId) return
      goal.x = e.clientX - grab.dx
      goal.y = e.clientY - grab.dy
      start()
    }
    const up = (e: PointerEvent) => {
      if (grab?.id === e.pointerId) grab = null
    }
    host.addEventListener('pointerdown', down)
    host.addEventListener('pointermove', move)
    host.addEventListener('pointerup', up)
    host.addEventListener('pointercancel', up)
    return () => {
      cancelAnimationFrame(raf)
      host.removeEventListener('pointerdown', down)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerup', up)
      host.removeEventListener('pointercancel', up)
    }
  }, [])
  // La letra sigue el tono que toma el vidrio (oscuro sobre el campo del tema oscuro), como en los botones del kit.
  // En un campo angosto (teléfono) descansa arriba a la izquierda: a media altura ya tocaría al redondo y se
  // fundirían antes de moverlo.
  return (
    <button
      ref={ref}
      type="button"
      data-glass-host=""
      className="absolute top-5 left-4 inline-flex h-16 w-40 cursor-grab touch-none items-center justify-center rounded-full bg-white/60 text-[17px] font-semibold text-neutral-900 select-none active:cursor-grabbing md:top-[calc(50%-2rem)] md:left-[12%] data-[glass-tone=dark]:text-white"
    >
      <GlassLayer tint={0.15} pull={false} />
      {label}
    </button>
  )
}

export default function CohesionLab() {
  return (
    <div className={`${column} flex flex-col gap-6 px-4 pb-10 sm:px-6 lg:flex-row lg:gap-8 lg:pb-0`}>
      <div className="flex min-w-0 flex-1 flex-col gap-5 pt-6 lg:min-h-[calc(100dvh-4rem)] lg:pb-6">
        <LabHead lab="cohesion-lab" />
        {/* El escenario: un color plano, lo único que el vidrio dobla. */}
        <section className="relative isolate flex flex-1 flex-col items-center justify-center gap-16 overflow-hidden rounded-2xl bg-stage px-3 py-12 sm:px-6">
          {/* Un campo para el vidrio suelto: figuras de color plano que doblar, y el vidrio redondo con el que se funde. */}
          <div className="relative h-80 w-full max-w-3xl overflow-hidden rounded-3xl bg-[#f4efe6] dark:bg-[#1d1b18]">
            <div aria-hidden className="absolute top-8 left-[8%] size-40 rounded-full bg-[#ff6b35]" />
            <div aria-hidden className="absolute right-[10%] bottom-6 size-48 rounded-full bg-[#2f6bff]" />
            <div aria-hidden className="absolute top-0 left-1/2 h-full w-10 -translate-x-1/2 bg-[#ffd23f]" />
            <div aria-hidden className="absolute top-1/2 left-0 h-6 w-full -translate-y-1/2 bg-[#1b998b]" />
            <button
              type="button"
              data-glass-host=""
              aria-label={T.round}
              className="absolute top-1/2 left-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60"
            >
              <GlassLayer tint={0.15} pull={false} />
            </button>
            <Loose label={T.drag} />
          </div>

          {/* Una fila muy junta: mantén presionado uno y jálalo hacia su vecino. */}
          <div className="flex items-center gap-2.5">
            <GlassButton size="lg" tint={0.2} aria-label={T.add} className="w-12 !px-0">
              <HugeiconsIcon icon={PlusIcon} />
            </GlassButton>
            <GlassButton size="lg" tint={0.2}>
              {T.wide}
            </GlassButton>
            <GlassButton size="lg" tint={0.2} aria-label={T.record} className="w-12 !px-0">
              <HugeiconsIcon icon={Mic01Icon} />
            </GlassButton>
          </div>

          {/* Vidrio teñido de distintos colores, y una pila. */}
          <div className="flex flex-wrap items-center justify-center gap-10">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <GlassButton material="tinted" size="lg" className="bg-blue-600 text-white">
                {T.save}
              </GlassButton>
              <GlassButton material="tinted" size="lg" className="bg-rose-600 text-white">
                {T.delete}
              </GlassButton>
              <GlassButton material="tinted" size="lg" className="border border-black/15 bg-white text-neutral-900">
                {T.share}
              </GlassButton>
            </div>
            <div className="flex flex-col items-center gap-2.5">
              <GlassButton size="lg" tint={0.2}>
                {T.up}
              </GlassButton>
              <GlassButton size="lg" material="tinted" className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
                {T.down}
              </GlassButton>
            </div>
          </div>
        </section>
      </div>
      <Tuner />
    </div>
  )
}

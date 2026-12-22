import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon, Mic01Icon, PlusIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { MIRROR, PULL } from '@/components/liquid-glass/engine'
import { column } from '@/site/chrome'
import { Link, hrefOf, keyOf } from '@/site/router'

import { LabHead } from './lab-head'
import { MIRROR_KNOBS, MIRROR_STORE } from './mirror-knobs'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const PULL_DEFAULTS = { ...PULL }
const MIRROR_DEFAULTS = { ...MIRROR }

// El tirón (`pull` en GlassButton y GlassLayer, PULL en engine.ts). Mantén presionado un botón y arrastra el
// puntero lejos de él. Jalado, un botón transparente se acerca a sus vecinos y su borde los refleja: ese reflejo
// (MIRROR) también está aquí en perillas, los mismos valores que afina /liquid/mirror-lab.
// Del sitio original (src/routes/{-$locale}/pull-lab.tsx), en español. Allá sólo existía en desarrollo.

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con pedirlo en la URL al abrir el laboratorio.
if (typeof window !== 'undefined' && keyOf(window.location.pathname) === 'pull-lab' && window.location.search.includes('pump')) {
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

type Knob<K extends string> = { key: K; min: number; max: number; step: number; label: string; hint: string }

// Cada perilla: su rango y qué hace.
const KNOBS: Knob<Exclude<keyof typeof PULL, 'on'>>[] = [
  { key: 'smallUntil', min: 0, max: 240, step: 1, label: 'Pequeño hasta (px)', hint: 'Un vidrio de hasta este tamaño sigue al puntero desde el punto donde se presionó; uno más grande, cuando el puntero pasa su borde' },
  { key: 'smallReach', min: 0, max: 24, step: 0.5, label: 'Pequeño: alcance (px)', hint: 'Lo más lejos que se jala un vidrio pequeño, antes de sumar su tamaño' },
  { key: 'smallReachPerPx', min: 0, max: 0.6, step: 0.01, label: 'Pequeño: alcance por px', hint: 'Alcance extra por cada px de su lado más largo' },
  { key: 'reach', min: 0, max: 24, step: 0.5, label: 'Grande: alcance (px)', hint: 'Lo más lejos que se jala un vidrio grande, antes de sumar su tamaño' },
  { key: 'reachPerPx', min: 0, max: 0.3, step: 0.005, label: 'Grande: alcance por px', hint: 'Alcance extra por cada px de su lado más largo' },
  { key: 'reachMax', min: 0, max: 60, step: 1, label: 'Grande: alcance máximo (px)', hint: 'Un vidrio grande nunca se jala más lejos que esto' },
  { key: 'resistance', min: 0.05, max: 2, step: 0.05, label: 'Rigidez de la liga', hint: 'Más alto: el vidrio llega antes a su límite' },
  { key: 'follow', min: 0.03, max: 0.8, step: 0.01, label: 'Seguimiento (s)', hint: 'Cuánto tarda el vidrio en alcanzar al puntero' },
  { key: 'followPerPx', min: 0, max: 0.003, step: 0.0001, label: 'Seguimiento por px (s)', hint: 'Segundos de más por cada px de su lado más largo: el vidrio grande es más lento' },
  { key: 'release', min: 0.1, max: 1.5, step: 0.01, label: 'Al soltar (s)', hint: 'Cuánto tarda en regresar a su lugar' },
  { key: 'releaseBounce', min: 0, max: 0.9, step: 0.01, label: 'Rebote al soltar', hint: '0: se asienta sin pasarse. Más alto: se tambalea más' },
  { key: 'stretch', min: 0, max: 3, step: 0.05, label: 'Estiramiento por tirón', hint: 'Cuánto se estira el vidrio según la distancia que se jala' },
  { key: 'stretchPerSpeed', min: 0, max: 0.0006, step: 0.00001, label: 'Estiramiento por velocidad', hint: 'Más estiramiento mientras el tirón mismo se mueve rápido' },
  { key: 'stretchPerDrift', min: 0, max: 0.0006, step: 0.00001, label: 'Estiramiento por desplazamiento', hint: 'Más estiramiento mientras se mueve el lugar del vidrio en la página' },
  { key: 'smallStretchMax', min: 0, max: 0.6, step: 0.01, label: 'Pequeño: estiramiento máximo', hint: 'Un vidrio pequeño nunca se estira más que esto' },
  { key: 'stretchMax', min: 0, max: 0.6, step: 0.01, label: 'Grande: estiramiento máximo', hint: 'Un vidrio grande nunca se estira más que esto' },
]

const T = {
  title: 'Tirón',
  note: 'Mantén presionado un botón, arrastra el puntero lejos de él y suelta. Los cambios se aplican al momento.',
  mirror: 'Reflejo',
  copy: 'Copiar todos los valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  add: 'Agregar',
  record: 'Grabar',
  wide: 'Mantén y arrastra',
  tinted: 'Continuar',
  square: 'Nuevo proyecto',
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-pull-tuning-1'

/** Un grupo de perillas sobre un juego de valores. */
function Knobs<K extends string>({ knobs, values, onChange }: { knobs: Knob<K>[]; values: Record<K, number>; onChange: (key: K, value: number) => void }) {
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

const link = 'text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground'

function Tuner() {
  const [values, setValues] = useState({ ...PULL_DEFAULTS })
  const [mirror, setMirror] = useState({ ...MIRROR_DEFAULTS })
  const [copied, setCopied] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
      const light = JSON.parse(localStorage.getItem(MIRROR_STORE) ?? 'null')
      if (light) setMirror((v) => ({ ...v, ...light }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])
  useEffect(() => {
    Object.assign(PULL, values)
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  // El motor lee MIRROR en cada cuadro que dibuja; un resize hace que cada vidrio se dibuje otra vez y tome
  // una foto nueva de lo que tiene alrededor.
  useEffect(() => {
    Object.assign(MIRROR, mirror)
    window.dispatchEvent(new Event('resize'))
    try {
      localStorage.setItem(MIRROR_STORE, JSON.stringify(mirror))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [mirror])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(PULL, PULL_DEFAULTS)
      Object.assign(MIRROR, MIRROR_DEFAULTS)
    },
    [],
  )

  const text = JSON.stringify({ PULL: values, MIRROR: mirror }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }
  // En pantalla ancha, uno a cada lado del escenario (más angostos por debajo de xl, para que los botones
  // quepan entre los dos); en tableta, lado a lado bajo el escenario; en un teléfono, uno debajo del otro.
  const aside = 'flex flex-col lg:sticky lg:top-16 lg:row-start-1 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6'
  const panel = 'flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain'
  const resetButton = 'press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground'
  // Arriba de cada panel, donde se ve sin desplazarse: los dos copian los dos juegos de valores.
  const copyButton = (
    <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
      {copied ? T.copied : T.copy}
    </button>
  )

  return (
    <>
      {/* El reflejo, a la izquierda: lo que un borde refleja del vidrio que tiene al lado. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-1`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.mirror}</h2>
            <button type="button" onClick={() => setMirror({ ...MIRROR_DEFAULTS })} className={resetButton}>
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">
            Lo que el borde del vidrio transparente refleja de sus vecinos: jala un botón transparente hacia el blanco (negro en tema claro) o hacia el azul, y mira el
            borde que les da la cara. La foto de alrededor se vuelve a tomar, como mucho, unas cuantas veces por segundo. Son los mismos valores que en el{' '}
            <Link to={hrefOf('mirror-lab')} className={link}>
              laboratorio de Reflejo
            </Link>
            .
          </p>
          {copyButton}
          <Knobs knobs={MIRROR_KNOBS} values={mirror} onChange={(key, value) => setMirror((v) => ({ ...v, [key]: value }))} />
        </div>
      </aside>
      {/* El tirón en sí, a la derecha. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-3`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.title}</h2>
            <button type="button" onClick={() => setValues({ ...PULL_DEFAULTS })} className={resetButton}>
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.note}</p>
          {copyButton}
          <Knobs knobs={KNOBS} values={values} onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))} />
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
    </>
  )
}

const TICKS = 61

export default function PullLab() {
  return (
    <div
      className={`${column} grid gap-6 px-4 pb-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[14rem_minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]`}
    >
      <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-col gap-5 pt-6 md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pb-6">
        <LabHead lab="pull-lab" />
        {/* El escenario: un color plano, lo único que el vidrio dobla. */}
        <section className="relative isolate flex flex-1 flex-col items-center justify-center gap-24 overflow-hidden rounded-2xl bg-stage px-4 py-20">
          {/* Lo pequeño (los redondos) sigue desde donde se presionó; el ancho, cuando el puntero pasa su borde. */}
          <div className="relative flex h-12 items-center gap-4">
            {/* Una regla contra la cual leer el tirón y el estiramiento: una línea fina por marca, más tenue hacia los extremos. */}
            <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 -z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-[7px]">
              {Array.from({ length: TICKS }, (_, i) => (
                <span
                  key={i}
                  className={`w-px bg-black/15 dark:bg-white/15 ${i % 10 === 0 ? 'h-28' : i % 5 === 0 ? 'h-20' : 'h-10'}`}
                  style={{ opacity: Math.min(1, (1 - Math.abs(i - (TICKS - 1) / 2) / ((TICKS - 1) / 2)) / 0.4) }}
                />
              ))}
            </div>
            <GlassButton pull size="lg" tint={0.2} aria-label={T.add} className="w-12 !px-0">
              <HugeiconsIcon icon={PlusIcon} />
            </GlassButton>
            <GlassButton pull size="lg" tint={0.2}>
              {T.wide}
            </GlassButton>
            <GlassButton pull size="lg" material="tinted" aria-label={T.record} className="w-12 bg-neutral-900 !px-0 text-white dark:bg-white dark:text-neutral-900">
              <HugeiconsIcon icon={Mic01Icon} />
            </GlassButton>
          </div>
          {/* Teñido y cuadrado, y el tamaño más grande. */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            <GlassButton pull size="xl" material="tinted" className="bg-sky-500 text-white" icon={<HugeiconsIcon icon={ArrowRight02Icon} />}>
              {T.tinted}
            </GlassButton>
            <GlassButton pull size="xl" tint={0.3} className="rounded-2xl" icon={<HugeiconsIcon icon={PlusIcon} />} iconPosition="start">
              {T.square}
            </GlassButton>
          </div>
        </section>
      </div>
      <Tuner />
    </div>
  )
}

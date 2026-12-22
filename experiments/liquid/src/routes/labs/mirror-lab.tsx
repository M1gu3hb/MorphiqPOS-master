import { HugeiconsIcon } from '@hugeicons/react'
import { PlayIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type ReactNode } from 'react'

import { GlassButton, GlassSlideToConfirm, GlassTabs } from '@/components/liquid-glass'
import { MIRROR } from '@/components/liquid-glass/engine'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { column } from '@/site/chrome'

import { LabHead } from './lab-head'
import { MIRROR_KNOBS as KNOBS, MIRROR_STORE as STORE } from './mirror-knobs'

// Los valores propios del kit, aparte de lo que cambian las perillas. Se vuelven a tomar al montar el
// laboratorio (abajo): este módulo puede cargarse antes, al pasar sobre un enlace desde /liquid/pull-lab,
// cuando MIRROR todavía tiene los valores afinados de allá.
const MIRROR_DEFAULTS = { ...MIRROR }

// Lo que el borde refleja de lo que tiene alrededor, en perillas. Junto a cada vidrio hay un vecino de color
// plano: muévelo, cámbiale el color y afina cómo el borde que le da la cara toma su color. Copia los valores a
// MIRROR (engine.ts) cuando se vean bien. Del sitio original (src/routes/{-$locale}/mirror-lab.tsx), en
// español; allá sólo existía en desarrollo.

const T = {
  title: 'Reflejo',
  note: 'Los cambios se aplican al momento. La foto de lo que hay alrededor se vuelve a tomar, como mucho, unas cuantas veces por segundo, así que un vecino que se movió puede tardar un instante en verse.',
  scene: 'Escena',
  sceneNote:
    'Sólo el vidrio transparente refleja. Mantén presionada la perilla de «Detener» o presiona una pestaña: su vidrio sólo es transparente mientras lo sostienes. Los dos botones de color están ahí para mostrar que no reflejan nada. El interruptor de tema está en la cabecera.',
  colour: 'Color del vecino',
  custom: 'Otro',
  gap: 'Distancia (px)',
  size: 'Alto del vecino (px)',
  side: 'Lado',
  above: 'Arriba',
  below: 'Abajo',
  off: 'Ocultar los vecinos',
  copy: 'Copiar valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  slide: 'Detener',
  play: 'Reproducir',
  publish: 'Publicar',
  cancel: 'Cancelar',
  tabs: ['Día', 'Semana', 'Mes'],
  select: 'Envío',
  placeholder: 'Elige una velocidad',
  options: ['Estándar', 'Exprés', 'El mismo día'],
}

const SWATCHES = ['#ff9330', '#ff3b5c', '#2f6bff', '#22c55e', '#ffd60a', '#ffffff', '#000000']

type Scene = { colour: string; gap: number; size: number; side: 'above' | 'below'; off: boolean }
const SCENE_DEFAULTS: Scene = { colour: SWATCHES[0], gap: 14, size: 56, side: 'above', off: false }

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const SCENE_STORE = 'glass-mirror-scene-1'

/** Un deslizador con su nombre, su valor y lo que hace. */
function Knob({ label, hint, value, min, max, step, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <label className="flex flex-col gap-1" title={hint}>
      <span className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <span className="font-mono text-caption text-muted-foreground tabular-nums">{value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-brand" />
      {hint && <span className="text-micro text-muted-foreground">{hint}</span>}
    </label>
  )
}

/** Una fila de opciones, con una elegida. */
function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (value: V) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span>{label}</span>
      <div className="flex gap-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className="press flex-1 rounded-md border border-border px-2 py-1 text-caption not-aria-pressed:hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Un vidrio con su vecino: una píldora de color plano a `gap` px, arriba o abajo. */
function Specimen({ scene, children }: { scene: Scene; children: ReactNode }) {
  return (
    <div className={`flex w-64 items-center ${scene.side === 'above' ? 'flex-col' : 'flex-col-reverse'}`} style={{ gap: scene.gap }}>
      <div aria-hidden className="w-full shrink-0 rounded-full" style={{ height: scene.size, backgroundColor: scene.colour, visibility: scene.off ? 'hidden' : 'visible' }} />
      {children}
    </div>
  )
}

export default function MirrorLab() {
  const [values, setValues] = useState({ ...MIRROR_DEFAULTS })
  const [scene, setScene] = useState<Scene>(SCENE_DEFAULTS)
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState('week')
  const [speed, setSpeed] = useState<string | null>(null)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    // A esta altura la página anterior ya devolvió sus valores al kit: éstos son los de fábrica.
    Object.assign(MIRROR_DEFAULTS, MIRROR)
    let saved = null
    try {
      saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      const place = JSON.parse(localStorage.getItem(SCENE_STORE) ?? 'null')
      if (place) setScene((s) => ({ ...s, ...place }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
    setValues({ ...MIRROR_DEFAULTS, ...saved })
  }, [])
  // El motor lee MIRROR en cada cuadro que dibuja; un resize hace que cada vidrio se dibuje otra vez y tome
  // una foto nueva de lo que tiene alrededor.
  useEffect(() => {
    Object.assign(MIRROR, values)
    window.dispatchEvent(new Event('resize'))
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
      localStorage.setItem(SCENE_STORE, JSON.stringify(scene))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values, scene])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(() => () => void Object.assign(MIRROR, MIRROR_DEFAULTS), [])

  const text = JSON.stringify({ MIRROR: values }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }
  const place = <K extends keyof Scene>(key: K, value: Scene[K]) => setScene((s) => ({ ...s, [key]: value }))

  // En pantalla ancha, uno a cada lado del escenario (más angostos por debajo de xl, para que el vidrio quepa
  // entre los dos); en tableta, lado a lado bajo el escenario; en un teléfono, uno debajo del otro.
  const aside = 'flex flex-col lg:sticky lg:top-16 lg:row-start-1 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6'
  const panel = 'flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain'
  const resetButton = 'press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground'

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[14rem_minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]`}>
      <div className="flex min-w-0 flex-col gap-5 pt-6 md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pb-6">
        <LabHead lab="mirror-lab" />
        {/* El escenario: el color plano sobre el que está el vidrio, y lo que su borde ve alrededor. */}
        <section aria-label="Escenario" className="relative isolate flex flex-col items-center gap-14 overflow-hidden rounded-2xl bg-stage px-4 pt-16 pb-20">
          <Specimen scene={scene}>
            {/* Un relleno tan discreto como el riel, para que la perilla sostenida sea vidrio oscuro, como en la referencia. */}
            <GlassSlideToConfirm className="w-full" size="xl" resetAfter={1200} onConfirm={() => undefined} fillClassName="bg-neutral-300 text-neutral-900 dark:bg-neutral-700 dark:text-white">
              {T.slide}
            </GlassSlideToConfirm>
          </Specimen>
          <Specimen scene={scene}>
            <GlassButton size="xl" tint={0} icon={<HugeiconsIcon icon={PlayIcon} />} iconPosition="start">
              {T.play}
            </GlassButton>
          </Specimen>
          <Specimen scene={scene}>
            <div className="flex gap-3">
              <GlassButton material="tinted" size="lg" className="bg-neutral-900 text-white">
                {T.publish}
              </GlassButton>
              <GlassButton material="tinted" size="lg" className="border border-black/15 bg-white text-neutral-900">
                {T.cancel}
              </GlassButton>
            </div>
          </Specimen>
          <Specimen scene={scene}>
            <div>
              <GlassTabs aria-label={T.scene} size="lg" value={tab} onValueChange={setTab} options={['day', 'week', 'month'].map((value, i) => ({ value, label: T.tabs[i] }))} />
            </div>
          </Specimen>
          <Specimen scene={scene}>
            <div className="w-full">
              <GlassSelect label={T.select} placeholder={T.placeholder} options={['standard', 'express', 'same-day'].map((value, i) => ({ value, label: T.options[i] }))} value={speed} onValueChange={setSpeed} name="speed" />
            </div>
          </Specimen>
        </section>
      </div>

      {/* La escena, a la izquierda: el vecino y aquello sobre lo que está el vidrio. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-1`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.scene}</h2>
            <button type="button" onClick={() => setScene(SCENE_DEFAULTS)} className={resetButton}>
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.sceneNote}</p>
          <div className="flex flex-col gap-1">
            <span>{T.colour}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {SWATCHES.map((colour) => (
                <button
                  key={colour}
                  type="button"
                  aria-label={`Color ${colour}`}
                  aria-pressed={scene.colour === colour}
                  onClick={() => place('colour', colour)}
                  className="press size-6 rounded-full border border-border-strong aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-foreground"
                  style={{ backgroundColor: colour }}
                />
              ))}
              <label className="flex items-center gap-1 text-caption text-muted-foreground">
                <input type="color" value={scene.colour} onChange={(e) => place('colour', e.target.value)} className="size-6 cursor-pointer rounded border border-border bg-transparent p-0" />
                {T.custom}
              </label>
            </div>
          </div>
          <Knob label={T.gap} value={scene.gap} min={0} max={120} step={1} onChange={(v) => place('gap', v)} />
          <Knob label={T.size} value={scene.size} min={8} max={120} step={1} onChange={(v) => place('size', v)} />
          <Choice
            label={T.side}
            value={scene.side}
            onChange={(v) => place('side', v)}
            options={[
              { value: 'above', label: T.above },
              { value: 'below', label: T.below },
            ]}
          />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={scene.off} onChange={(e) => place('off', e.target.checked)} className="accent-brand" />
            {T.off}
          </label>
        </div>
      </aside>

      {/* El reflejo en sí, a la derecha. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-3`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.title}</h2>
            <button type="button" onClick={() => setValues({ ...MIRROR_DEFAULTS })} className={resetButton}>
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.note}</p>
          {KNOBS.map((k) => (
            <Knob key={k.key} label={k.label} hint={k.hint} value={values[k.key]} min={k.min} max={k.max} step={k.step} onChange={(value) => setValues((v) => ({ ...v, [k.key]: value }))} />
          ))}
          <button type="button" onClick={copy} className="press mt-1 shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
            {copied ? T.copied : T.copy}
          </button>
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

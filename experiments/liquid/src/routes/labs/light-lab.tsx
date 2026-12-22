import { useEffect, useState, type ComponentType } from 'react'

import { LIGHT } from '@/components/liquid-glass/engine'
import CheckboxDemo from '@/docs/demos/checkbox'
import ActionButtonDemo from '@/docs/demos/glass-action-button-basic'
import BadgeDemo from '@/docs/demos/glass-badge-basic'
import ButtonClearDemo from '@/docs/demos/glass-button-clear'
import ButtonGroupDemo from '@/docs/demos/glass-button-group-basic'
import ButtonTintedDemo from '@/docs/demos/glass-button-tinted'
import CardDemo from '@/docs/demos/glass-card-basic'
import SlideDemo from '@/docs/demos/glass-slide-to-confirm-compact'
import TabsDemo from '@/docs/demos/glass-tabs-basic'
import TabsIconsDemo from '@/docs/demos/glass-tabs-icons'
import SliderDemo from '@/docs/demos/range-slider'
import SwitchDemo from '@/docs/demos/switch'
import { column } from '@/site/chrome'

import { LabHead } from './lab-head'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const LIGHT_DEFAULTS = { ...LIGHT }

// La luz bajo el puntero (LIGHT en engine.ts) en cada componente que no abre una superficie, cada uno en la demo
// de su página. Presiona un vidrio, mantenlo y arrastra lejos. Select, Dropdown Menu y Popover llevan su propia
// luz. Del sitio original (src/routes/{-$locale}/light-lab.tsx), en español. Allá sólo existía en desarrollo.

type Key = Exclude<keyof typeof LIGHT, 'on'>
type Knob = { key: Key; min: number; max: number; step: number; label: string; hint: string }

// Cada perilla: su rango y qué hace.
const KNOBS: Knob[] = [
  { key: 'strength', min: 0, max: 1, step: 0.01, label: 'Fuerza, página clara', hint: 'Qué tan blanco se pone el vidrio bajo el puntero con la luz al máximo' },
  { key: 'strengthDark', min: 0, max: 1, step: 0.01, label: 'Fuerza, página oscura', hint: 'Lo mismo en una página oscura, donde el blanco se nota antes' },
  { key: 'press', min: 0, max: 1, step: 0.01, label: 'Al presionar', hint: 'Cuánto de la luz máxima enciende un clic' },
  { key: 'size', min: 0.1, max: 3, step: 0.05, label: 'Radio × lado más largo', hint: 'Hasta dónde llega la luz, como fracción del lado más largo del vidrio' },
  { key: 'sizeMin', min: 0, max: 200, step: 1, label: 'Radio mínimo (px)', hint: 'Un vidrio pequeño recibe una luz al menos así de ancha' },
  { key: 'sizeMax', min: 20, max: 600, step: 5, label: 'Radio máximo (px)', hint: 'Un vidrio grande (una tarjeta) nunca recibe una luz más ancha' },
  { key: 'rise', min: 0.05, max: 1, step: 0.01, label: 'Encendido al presionar (s)', hint: 'Cuánto tarda en encenderse la luz al presionar' },
  { key: 'riseBounce', min: 0, max: 0.9, step: 0.01, label: 'Rebote al presionar', hint: '0: sube parejo. Más alto: se pasa con un destello y luego se asienta' },
  { key: 'fade', min: 0.05, max: 2, step: 0.01, label: 'Apagado (s)', hint: 'Cuánto tarda la luz en apagarse' },
]

const T = {
  title: 'Luz del puntero',
  note: 'Presiona cualquier vidrio: se ilumina donde cayó el clic y ahí se queda encendido mientras lo sostengas. Los cambios se aplican al momento.',
  on: 'Luz encendida',
  copy: 'Copiar valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  button: 'Button',
  tinted: 'Button, teñido',
  action: 'Action Button',
  group: 'Button Group',
  tabs: 'Tabs',
  tabsIcons: 'Tabs, con íconos',
  badge: 'Badge',
  slide: 'Slide to Confirm',
  card: 'Card',
  slider: 'Slider',
  switch: 'Switch',
  checkbox: 'Checkbox',
}

// Cada componente una vez, en la demo que muestra su página. Los que se abren se dejan fuera a propósito.
const TILES: { name: 'button' | 'tinted' | 'action' | 'group' | 'tabs' | 'tabsIcons' | 'badge' | 'slide' | 'card' | 'slider' | 'switch' | 'checkbox'; Demo: ComponentType; wide?: boolean }[] = [
  { name: 'button', Demo: ButtonClearDemo },
  { name: 'tinted', Demo: ButtonTintedDemo },
  { name: 'action', Demo: ActionButtonDemo },
  { name: 'group', Demo: ButtonGroupDemo },
  { name: 'tabs', Demo: TabsDemo },
  { name: 'tabsIcons', Demo: TabsIconsDemo },
  { name: 'slide', Demo: SlideDemo },
  { name: 'badge', Demo: BadgeDemo },
  { name: 'slider', Demo: SliderDemo },
  { name: 'switch', Demo: SwitchDemo },
  { name: 'checkbox', Demo: CheckboxDemo },
  { name: 'card', Demo: CardDemo, wide: true },
]

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-light-tuning-2'

function Tuner() {
  const [values, setValues] = useState({ ...LIGHT_DEFAULTS })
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
  // El motor lee LIGHT en cada cuadro que dibuja; un resize hace que cada vidrio se dibuje otra vez.
  useEffect(() => {
    Object.assign(LIGHT, values)
    window.dispatchEvent(new Event('resize'))
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(LIGHT, LIGHT_DEFAULTS)
    },
    [],
  )

  const { on, ...numbers } = values
  const text = JSON.stringify({ LIGHT: numbers }, null, 2)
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
    // A la derecha en pantalla ancha, debajo de las demos en una angosta.
    <aside data-glass-skip="" aria-label="Perillas" className="flex flex-col lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:shrink-0 lg:self-start lg:py-6 xl:w-72">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-body-sm font-semibold">{T.title}</h2>
          <button type="button" onClick={() => setValues({ ...LIGHT_DEFAULTS })} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
            {T.reset}
          </button>
        </div>
        <p className="text-caption text-muted-foreground">{T.note}</p>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={on} onChange={(e) => setValues((v) => ({ ...v, on: e.target.checked }))} className="accent-brand" />
          <span>{T.on}</span>
        </label>
        <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
          {copied ? T.copied : T.copy}
        </button>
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
          rows={8}
          onFocus={(e) => e.currentTarget.select()}
          className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
        />
      </div>
    </aside>
  )
}

export default function LightLab() {
  return (
    <div className={`${column} flex flex-col gap-6 px-4 pb-10 sm:px-6 lg:flex-row lg:gap-8 lg:pb-0`}>
      <div className="flex min-w-0 flex-1 flex-col gap-5 pt-6 lg:pb-6">
        <LabHead lab="light-lab" />
        <div className="grid gap-4 md:grid-cols-2">
          {TILES.map(({ name, Demo, wide }) => (
            <section key={name} className={`flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl bg-stage p-4 ${wide ? 'md:col-span-2' : ''}`}>
              <h2 className="text-caption text-muted-foreground">{T[name]}</h2>
              <div className="flex min-h-56 flex-1 items-center justify-center">
                <Demo />
              </div>
            </section>
          ))}
        </div>
      </div>
      <Tuner />
    </div>
  )
}

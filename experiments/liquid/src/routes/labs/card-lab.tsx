import { HugeiconsIcon } from '@hugeicons/react'
import { CloudIcon, NavigationIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import type { GlassOptics } from '@/components/liquid-glass/glass-layer'
import { column } from '@/site/chrome'

import { LabHead } from './lab-head'

// El tinte de GlassCard y sus líneas, sobre un escenario claro y uno oscuro lado a lado. Aquí no cambia nada del
// kit: las perillas llegan a las tarjetas por `tint`, `blur` y `optics`. «Copiar valores» da los números con los
// nombres que tienen en glass-card.tsx (TINT, BLUR, CARD_OPTICS, DARK), para pegarlos de vuelta como los del kit.
// Del sitio original (src/routes/{-$locale}/card-lab.tsx), en español. Allá sólo existía en desarrollo.

type Tone = 'light' | 'dark'
type Look = { tint: number; tintColor: string; borderColor: string; borderAlpha: number; outlineColor: string; outlineAlpha: number }
type Values = { light: Look; dark: Look; borderWidth: number; outlineWidth: number; blur: number; saturation: number }

// Los valores propios del kit (glass-card.tsx): TINT, DARK, CARD_OPTICS, BLUR.
const DEFAULTS: Values = {
  light: { tint: 0.85, tintColor: '#ffffff', borderColor: '#000000', borderAlpha: 0, outlineColor: '#000000', outlineAlpha: 0 },
  dark: { tint: 0.62, tintColor: '#282828', borderColor: '#ffffff', borderAlpha: 0.45, outlineColor: '#000000', outlineAlpha: 0.17 },
  borderWidth: 0.95,
  outlineWidth: 0.1,
  blur: 3,
  saturation: 1.5,
}

// Los escenarios sobre los que se ven las vistas previas de este sitio (--stage en app.css), uno por tema, con
// el color de la letra de ese tema.
const STAGE: Record<Tone, { bg: string; ink: string }> = {
  light: { bg: '#e7e9f0', ink: '#0a0f1d' },
  dark: { bg: '#0a0f1c', ink: '#e9eefb' },
}

type Slide = { key: 'tint' | 'borderAlpha' | 'outlineAlpha'; colour: 'tintColor' | 'borderColor' | 'outlineColor'; max: number; step: number }
// Cada tono: una cobertura y un color para el tinte, la línea dentro del borde y el contorno en la orilla.
const LOOK: Slide[] = [
  { key: 'tint', colour: 'tintColor', max: 1, step: 0.01 },
  { key: 'borderAlpha', colour: 'borderColor', max: 1, step: 0.005 },
  { key: 'outlineAlpha', colour: 'outlineColor', max: 1, step: 0.005 },
]
const SHARED: { key: 'borderWidth' | 'outlineWidth' | 'blur' | 'saturation'; max: number; step: number }[] = [
  { key: 'borderWidth', max: 4, step: 0.05 },
  { key: 'outlineWidth', max: 4, step: 0.05 },
  { key: 'blur', max: 20, step: 0.5 },
  { key: 'saturation', max: 3, step: 0.05 },
]

const T = {
  title: 'Card: tinte y líneas',
  note: 'Los cambios se aplican al momento y sobreviven a una recarga. La línea va justo por dentro del borde; el contorno, en la orilla misma, por fuera de ella.',
  reset: 'Restablecer',
  copy: 'Copiar valores',
  copied: 'Copiado',
  tones: { light: 'Vidrio claro', dark: 'Vidrio oscuro' },
  stages: { light: 'Página clara', dark: 'Página oscura' },
  both: 'Los dos',
  backdrop: 'Detrás de las tarjetas',
  backdrops: { colour: 'Color', plain: 'Liso' },
  tint: 'Tinte',
  borderAlpha: 'Línea',
  outlineAlpha: 'Contorno',
  borderWidth: 'Grosor de la línea (px)',
  outlineWidth: 'Grosor del contorno (px)',
  blur: 'Esmerilado (px)',
  saturation: 'Saturación',
  colours: { tintColor: 'Color del tinte', borderColor: 'Color de la línea', outlineColor: 'Color del contorno' },
  words: ['Atlas', 'Puerto', 'Bitácora'],
  city: 'Ciudad de México',
  sky: 'Nublado',
  range: 'Máx. 19° Mín. 15°',
  heading: 'Se lee sobre lo que sea',
  body: 'El tinte es lo que mantiene legible este texto mientras los colores pasan detrás de la tarjeta.',
  small: 'Texto secundario al 60%',
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-card-tuning-1'

const HEX = /^#[0-9a-f]{6}$/i

/** Un deslizador con su número al lado, que se puede escribir para un paso más fino que el que da arrastrar. */
function Knob({ label, value, max, step, onChange }: { label: string; value: number; max: number; step: number; onChange: (v: number) => void }) {
  const set = (raw: string) => {
    const n = Number(raw)
    if (raw !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(0, n)))
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <input
          type="number"
          aria-label={label}
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(e.target.value)}
          className="w-16 shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-right font-mono text-caption tabular-nums"
        />
      </span>
      <input type="range" aria-label={label} min={0} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} className="w-full accent-brand" />
    </div>
  )
}

/** Un color: el selector, y el valor como texto para cualquier color de CSS. */
function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5">
        <input
          type="color"
          aria-label={label}
          value={HEX.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          className="size-6 shrink-0 cursor-pointer rounded border border-border bg-background p-0"
        />
        <input
          type="text"
          aria-label={label}
          value={value}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="w-20 rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-caption"
        />
      </span>
    </div>
  )
}

/** Una página donde se para el vidrio, en el color del escenario claro o del oscuro, con dos tarjetas. */
function Stage({ tone, values, colourful }: { tone: Tone; values: Values; colourful: boolean }) {
  const look = values[tone]
  // Cada valor se entrega en el nivel superior, donde la tarjeta lo lee para el vidrio claro y el oscuro por
  // igual, para que cada escenario muestre los números de su tono hacia donde caiga el color del tinte.
  const optics = useMemo<GlassOptics>(
    () => ({
      tintColor: look.tintColor,
      borderColor: look.borderColor,
      borderAlpha: look.borderAlpha,
      borderWidth: values.borderWidth,
      outlineColor: look.outlineColor,
      outlineAlpha: look.outlineAlpha,
      outlineWidth: values.outlineWidth,
      saturation: values.saturation,
      dark: { tint: look.tint, tintColor: look.tintColor, borderColor: look.borderColor, borderAlpha: look.borderAlpha, outlineColor: look.outlineColor, outlineAlpha: look.outlineAlpha },
    }),
    [look, values.borderWidth, values.outlineWidth, values.saturation],
  )
  return (
    <section
      className="relative isolate flex min-h-[34rem] flex-col items-center justify-center gap-6 overflow-hidden rounded-2xl px-4 py-14 sm:min-h-[38rem]"
      style={{ background: STAGE[tone].bg, color: STAGE[tone].ink }}
    >
      <h2 className="absolute top-4 left-4 text-caption opacity-60">{T.stages[tone]}</h2>
      {/* Lo que el vidrio dobla: color plano y figuras simples, como en las demos. */}
      {colourful && (
        <div aria-hidden className="absolute inset-0 -z-10">
          <span className="absolute top-[12%] left-[8%] size-56 rounded-full bg-[#ff5a36]" />
          <span className="absolute top-[30%] right-[6%] size-64 rounded-full bg-[#2f6bff]" />
          <span className="absolute bottom-[12%] left-[14%] h-32 w-72 rounded-full bg-[#ffc233]" />
          <span className="absolute right-[18%] bottom-[8%] size-28 rounded-full bg-[#30d158]" />
          <div className="absolute top-[26%] left-[12%] flex flex-col gap-1 text-6xl font-semibold tracking-tight">
            {T.words.map((word) => (
              <span key={word}>{word}</span>
            ))}
          </div>
        </div>
      )}
      <GlassCard tint={look.tint} blur={values.blur} optics={optics} className="flex size-44 flex-col justify-between p-4">
        <div>
          <p className="flex items-center gap-1 text-[13px] font-semibold">
            {T.city}
            <HugeiconsIcon icon={NavigationIcon} className="size-2.5 shrink-0 fill-current" />
          </p>
          <p className="mt-0.5 text-[44px] leading-none font-light tracking-[-0.04em]">16°</p>
        </div>
        <div className="text-[12px] leading-snug font-semibold">
          <HugeiconsIcon icon={CloudIcon} className="mb-1 size-4 fill-current" />
          <p>{T.sky}</p>
          <p className="opacity-60">{T.range}</p>
        </div>
      </GlassCard>
      <GlassCard tint={look.tint} blur={values.blur} optics={optics} className="flex w-72 max-w-full flex-col gap-1.5 p-5">
        <p className="text-[15px] font-semibold">{T.heading}</p>
        <p className="text-[13px] leading-snug">{T.body}</p>
        <p className="text-[12px] font-medium opacity-60">{T.small}</p>
      </GlassCard>
    </section>
  )
}

export default function CardLab() {
  const [values, setValues] = useState<Values>(DEFAULTS)
  const [colourful, setColourful] = useState(true)
  const [copied, setCopied] = useState(false)
  const [loaded, setLoaded] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved, light: { ...v.light, ...saved.light }, dark: { ...v.dark, ...saved.dark } }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values, loaded])

  const setLook = (tone: Tone, patch: Partial<Look>) => setValues((v) => ({ ...v, [tone]: { ...v[tone], ...patch } }))

  // Con los nombres que tienen los valores en glass-card.tsx.
  const { light, dark } = values
  const text = JSON.stringify(
    {
      TINT: light.tint,
      BLUR: values.blur,
      CARD_OPTICS: {
        tintColor: light.tintColor,
        borderColor: light.borderColor,
        borderAlpha: light.borderAlpha,
        borderWidth: values.borderWidth,
        outlineColor: light.outlineColor,
        outlineAlpha: light.outlineAlpha,
        outlineWidth: values.outlineWidth,
        saturation: values.saturation,
      },
      DARK: { tintColor: dark.tintColor, tint: dark.tint, borderColor: dark.borderColor, borderAlpha: dark.borderAlpha, outlineColor: dark.outlineColor, outlineAlpha: dark.outlineAlpha },
    },
    null,
    2,
  )
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }

  const choice = (on: boolean) => `press rounded-md px-2 py-1 text-caption ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`

  return (
    <div className={`${column} flex flex-col gap-6 px-4 pb-10 sm:px-6 lg:flex-row lg:gap-8 lg:pb-0`}>
      <div className="flex min-w-0 flex-1 flex-col gap-5 pt-6 lg:pb-6">
        <LabHead lab="card-lab" />
        <div className="grid gap-4 md:grid-cols-2">
          <Stage tone="light" values={values} colourful={colourful} />
          <Stage tone="dark" values={values} colourful={colourful} />
        </div>
      </div>
      {/* Las perillas: a la derecha en pantalla ancha, debajo de los escenarios en una angosta. */}
      <aside data-glass-skip="" aria-label="Perillas" className="flex flex-col lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:shrink-0 lg:self-start lg:py-6 xl:w-72">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-body-sm font-semibold">{T.title}</h2>
            <button type="button" onClick={() => setValues(DEFAULTS)} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.note}</p>
          <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
            {copied ? T.copied : T.copy}
          </button>
          <div className="flex items-center justify-between gap-2">
            <span>{T.backdrop}</span>
            <span className="flex gap-1">
              {([true, false] as const).map((on) => (
                <button key={String(on)} type="button" aria-pressed={colourful === on} onClick={() => setColourful(on)} className={choice(colourful === on)}>
                  {on ? T.backdrops.colour : T.backdrops.plain}
                </button>
              ))}
            </span>
          </div>
          {(['light', 'dark'] as const).map((tone) => (
            <div key={tone} className="flex flex-col gap-3">
              <hr className="border-border" />
              <h3 className="font-semibold">{T.tones[tone]}</h3>
              {LOOK.map((k) => (
                <div key={k.key} className="flex flex-col gap-1.5">
                  <Knob label={T[k.key]} value={values[tone][k.key]} max={k.max} step={k.step} onChange={(n) => setLook(tone, { [k.key]: n })} />
                  <Colour label={T.colours[k.colour]} value={values[tone][k.colour]} onChange={(c) => setLook(tone, { [k.colour]: c })} />
                </div>
              ))}
            </div>
          ))}
          <hr className="border-border" />
          <h3 className="font-semibold">{T.both}</h3>
          {SHARED.map((k) => (
            <Knob key={k.key} label={T[k.key]} value={values[k.key]} max={k.max} step={k.step} onChange={(n) => setValues((v) => ({ ...v, [k.key]: n }))} />
          ))}
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={10}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </div>
      </aside>
    </div>
  )
}

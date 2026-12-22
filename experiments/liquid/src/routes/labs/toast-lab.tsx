import { useEffect, useMemo, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { GATHER } from '@/components/liquid-glass/glass-gather'
import { ARRIVE, createToaster, GlassToaster, HAZE, LEAVE } from '@/components/liquid-glass/glass-toast'
import { column } from '@/site/chrome'

import { LabHead } from './lab-head'

// La llegada de un aviso, afinada a mano. Las perillas escriben en los objetos del propio kit: GATHER en
// glass-gather.ts (la página que se inclina y la onda) y ARRIVE en glass-toast.tsx (cuándo sube el aviso,
// con qué resorte, y su propio anillo de desenfoque en la inclinación, que la inclinación de Sweep no
// comparte), LEAVE junto a él (cómo se va un aviso: cuánto tarda, cuánto se desenfoca y cuánto crece) y
// HAZE (el esmerilado detrás del encabezado de la lista abierta: hasta dónde llega y qué tan gradual
// aparece); el vidrio entra por `tint` y `blur` de GlassToaster. «Copiar valores» los da con esos nombres,
// para pegarlos de vuelta como valores por defecto del kit. La velocidad y «Sostener la inclinación» son del
// laboratorio: frenan el movimiento o lo detienen en su punto más hondo, para mirarlo, y no se copian.
// Portado de src/routes/{-$locale}/toast-lab.tsx del sitio de Liquid Glass UI (MIT); allá sólo existía en
// desarrollo, aquí es público.

type Gather = Pick<typeof GATHER, 'pull' | 'falloff' | 'span' | 'in' | 'release' | 'crest' | 'trough' | 'run' | 'tight' | 'wake' | 'split'>
type Values = { gather: Gather; arrive: typeof ARRIVE; leave: typeof LEAVE; haze: typeof HAZE; tint: number; blur: number }

// Los valores del propio kit, tal como estaban al cargar la página.
const KIT_GATHER = { ...GATHER }
const KIT_ARRIVE = { ...ARRIVE }
const KIT_LEAVE = { ...LEAVE }
const KIT_HAZE = { ...HAZE }
const pick = ({ pull, falloff, span, in: lean, release, crest, trough, run, tight, wake, split }: typeof GATHER): Gather => ({ pull, falloff, span, in: lean, release, crest, trough, run, tight, wake, split })
const DEFAULTS: Values = { gather: pick(KIT_GATHER), arrive: { ...KIT_ARRIVE }, leave: { ...KIT_LEAVE }, haze: { ...KIT_HAZE }, tint: 0.6, blur: 10.25 }

type Knob<K extends string> = { key: K; min: number; max: number; step: number }
const LEAN: Knob<keyof Gather>[] = [
  { key: 'pull', min: 0, max: 0.6, step: 0.01 },
  { key: 'falloff', min: 0.1, max: 1, step: 0.01 },
  { key: 'span', min: 150, max: 900, step: 10 },
  { key: 'in', min: 60, max: 1500, step: 10 },
  { key: 'release', min: 40, max: 1200, step: 10 },
]
const RIPPLE: Knob<keyof Gather>[] = [
  { key: 'crest', min: 0, max: 80, step: 1 },
  { key: 'trough', min: 0, max: 40, step: 1 },
  { key: 'run', min: 200, max: 4000, step: 20 },
  { key: 'tight', min: 4, max: 80, step: 1 },
  { key: 'wake', min: 0, max: 40, step: 0.5 },
  { key: 'split', min: 0, max: 10, step: 0.1 },
]
const COMING: Knob<keyof typeof ARRIVE>[] = [
  { key: 'wait', min: 0, max: 1.5, step: 0.05 },
  { key: 'from', min: 0.2, max: 1, step: 0.01 },
  { key: 'mass', min: 0.2, max: 10, step: 0.1 },
  { key: 'stiffness', min: 20, max: 800, step: 2 },
  { key: 'damping', min: 2, max: 80, step: 0.2 },
]
const GOING: Knob<keyof typeof LEAVE>[] = [
  { key: 'time', min: 0.05, max: 0.8, step: 0.01 },
  { key: 'blur', min: 0, max: 24, step: 0.5 },
  { key: 'scale', min: 0.9, max: 1.12, step: 0.005 },
]
// (Donde termina la pantalla el kit corta el esmerilado, y deja sus máscaras donde estarían.)
const FROST: Knob<keyof typeof HAZE>[] = [
  { key: 'x', min: 0, max: 120, step: 1 },
  { key: 'top', min: 0, max: 160, step: 1 },
  { key: 'bottom', min: 0, max: 120, step: 1 },
  { key: 'rampX', min: 0, max: 300, step: 1 },
  { key: 'rampTop', min: 0, max: 240, step: 1 },
  { key: 'rampBottom', min: 0, max: 120, step: 1 },
  { key: 'layers', min: 1, max: 8, step: 1 },
  { key: 'peak', min: 0, max: 4, step: 0.05 },
]
const SPEEDS = [1, 0.5, 0.25, 0.1]
const SIDES = ['top', 'bottom'] as const
const ALIGNS = ['start', 'center', 'end'] as const

const T = {
  knobsTitle: 'Perillas',
  note: 'Los cambios se aplican al siguiente aviso y se conservan al recargar. La velocidad y sostener la inclinación son para observar: no se copian.',
  reset: 'Restablecer',
  copy: 'Copiar valores',
  copied: 'Copiado',
  notify: 'Notificar',
  three: 'Tres a la vez',
  clear: 'Borrar',
  repeat: 'Enviar sin parar',
  hold: 'Sostener la inclinación',
  keep: 'Mantener la lista abierta',
  lean: 'La página se inclina',
  speed: 'Velocidad',
  place: 'Lugar',
  backdrop: 'Página',
  backdrops: { colour: 'Color', plain: 'Texto' },
  sections: { lean: 'La inclinación de la página', ripple: 'La onda', coming: 'El aviso que sube', going: 'El aviso que se va', head: 'Esmerilado tras el encabezado de la lista', glass: 'Vidrio' },
  on: 'Sí',
  off: 'No',
  sides: { top: 'Arriba', bottom: 'Abajo' },
  aligns: { start: 'Inicio', center: 'Centro', end: 'Final' },
  knobs: {
    pull: 'Atracción',
    falloff: 'Alcance (fracción del campo)',
    span: 'Campo (px)',
    in: 'Tiempo de inclinación (ms)',
    release: 'Al soltarse (ms)',
    haze: 'Anillo de desenfoque (px)',
    crest: 'Cresta (px)',
    trough: 'Valle (px)',
    run: 'Duración de la onda (ms)',
    tight: 'Estrechez de la onda',
    wake: 'Desenfoque tras la cresta (px)',
    split: 'Separación de color (px)',
    wait: 'Espera (fracción de la inclinación)',
    from: 'Tamaño con que empieza',
    mass: 'Masa',
    stiffness: 'Rigidez',
    damping: 'Amortiguación',
    tint: 'Tinte',
    blur: 'Esmerilado (px)',
  },
  going: { time: 'Duración (s)', blur: 'Desenfoque de lo que dice (px)', scale: 'Tamaño al que crece' },
  frost: {
    x: 'Más allá de los lados (px)',
    top: 'Por encima (px)',
    bottom: 'Por debajo (px)',
    rampX: 'Entrada desde los lados (px)',
    rampTop: 'Entrada desde arriba (px)',
    rampBottom: 'Entrada desde abajo (px)',
    layers: 'Capas',
    peak: 'Fuerza al centro (× esmerilado)',
  },
  heading: 'Notificaciones',
  less: 'Mostrar menos',
  words: ['Puerto', 'Atlas', 'Notas de campo', 'Huerto'],
  lines: [
    'La página alrededor de la esquina se inclina hacia el lugar donde está por aparecer un aviso.',
    'A medio camino, el aviso surge de ahí, un poco más grande que su tamaño final, y luego se asienta.',
    'Después la página se suelta, y una sola cresta corre hacia afuera y la deja plana otra vez.',
    'Las filas de texto simple muestran mejor la inclinación: fíjate en los extremos de las líneas más cercanas a la esquina.',
  ],
  news: [
    { title: 'Evento creado', description: 'Viernes 12 de junio, 10:00', action: 'Deshacer' },
    { title: 'Mensaje enviado', description: 'A todo el equipo de diseño', action: 'Deshacer' },
    { title: 'Cambios guardados', description: '', action: '' },
    { title: 'Factura enviada', description: 'Inés Moreno · $240.00', action: 'Ver' },
  ],
}

// Sube cuando cambia el conjunto de valores, para que unos guardados y viejos no pisen los del kit.
const STORE = 'glass-toast-tuning-1'

/** Un deslizador con su número al lado, que se puede escribir para un paso más fino que el del arrastre. */
function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const set = (raw: string) => {
    const n = Number(raw)
    if (raw !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(e.target.value)}
          className="w-[4.5rem] shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-right font-mono text-caption text-foreground tabular-nums"
        />
      </span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} className="w-full accent-brand" />
    </div>
  )
}

export default function ToastLab() {
  const [toast] = useState(() => createToaster())
  const [values, setValues] = useState<Values>(DEFAULTS)
  const [speed, setSpeed] = useState(1)
  const [hold, setHold] = useState(false)
  const [lean, setLean] = useState(true)
  const [repeat, setRepeat] = useState(false)
  const [keep, setKeep] = useState(false)
  const [colourful, setColourful] = useState(true)
  const [side, setSide] = useState<(typeof SIDES)[number]>('top')
  const [align, setAlign] = useState<(typeof ALIGNS)[number]>('end')
  const [copied, setCopied] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const sent = useRef(0)

  // Los valores sobreviven a una recarga, para seguir afinando de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved, gather: pick({ ...KIT_GATHER, ...v.gather, ...saved.gather }), arrive: { ...v.arrive, ...saved.arrive }, leave: { ...v.leave, ...saved.leave }, haze: { ...v.haze, ...saved.haze } }))
    } catch {
      // Nada guardado, o el almacenamiento no está disponible: quedan los valores por defecto.
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // Sin almacenamiento: los valores siguen valiendo durante esta visita.
    }
  }, [values, loaded])

  // Los objetos del propio kit toman los valores, a la velocidad del laboratorio: los tiempos se estiran por
  // ella, y el resorte es el mismo resorte corriendo así de lento (la rigidez por su cuadrado, la
  // amortiguación por ella). Sostener la inclinación nunca la suelta. Salir del laboratorio le devuelve al
  // kit sus valores.
  useEffect(() => {
    const g = values.gather
    const never = 1e9
    Object.assign(GATHER, g, { in: g.in / speed, release: hold ? never : g.release / speed, run: hold ? never : g.run / speed, ramp: hold ? never : KIT_GATHER.ramp / speed, ringIn: KIT_GATHER.ringIn / speed })
    Object.assign(ARRIVE, values.arrive, { stiffness: values.arrive.stiffness * speed * speed, damping: values.arrive.damping * speed })
    Object.assign(LEAVE, values.leave, { time: values.leave.time / speed })
  }, [values, speed, hold])
  // El encabezado lee HAZE al pintarse, así que toma los valores antes de que se pinten los hijos del laboratorio.
  useMemo(() => Object.assign(HAZE, values.haze), [values.haze])
  useEffect(
    () => () => {
      Object.assign(GATHER, KIT_GATHER)
      Object.assign(ARRIVE, KIT_ARRIVE)
      Object.assign(LEAVE, KIT_LEAVE)
      Object.assign(HAZE, KIT_HAZE)
      toast.dismiss()
    },
    [toast],
  )

  const notify = () => {
    const news = T.news[sent.current++ % T.news.length]
    toast(news.title, { description: news.description || undefined, action: news.action ? { label: news.action } : undefined, type: news.action ? 'default' : 'success', duration: keep ? Infinity : 6000 / speed })
  }
  // Uno tras otro mientras esté encendido, cada uno cuando el anterior ya llegó.
  const send = useRef(notify)
  send.current = notify
  useEffect(() => {
    if (!repeat) return
    const timer = window.setInterval(() => send.current(), 2800 / speed)
    return () => clearInterval(timer)
  }, [repeat, speed])

  // Con los nombres que los valores tienen en el kit.
  const text = JSON.stringify({ GATHER: values.gather, ARRIVE: values.arrive, LEAVE: values.leave, HAZE: values.haze, TINT: values.tint, BLUR: values.blur }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el cuadro de abajo, listos para seleccionar.
    }
  }

  const choice = (on: boolean) => `press rounded-md px-2 py-1 text-caption ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`
  const setGather = (key: keyof Gather, n: number) => setValues((v) => ({ ...v, gather: { ...v.gather, [key]: n } }))
  const setArrive = (key: keyof typeof ARRIVE, n: number) => setValues((v) => ({ ...v, arrive: { ...v.arrive, [key]: n } }))
  const setLeave = (key: keyof typeof LEAVE, n: number) => setValues((v) => ({ ...v, leave: { ...v.leave, [key]: n } }))
  const setHaze = (key: keyof typeof HAZE, n: number) => setValues((v) => ({ ...v, haze: { ...v.haze, [key]: n } }))
  const row = 'flex items-center justify-between gap-2'
  const section = 'text-caption font-semibold tracking-[0.08em] text-foreground uppercase'

  return (
    <div className={`${column} flex flex-col gap-5 px-4 pt-6 pb-10 sm:px-6`}>
      <LabHead lab="toast-lab" />

      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
        {/* Una página a la que llegue el aviso, llena de cosas que doblar: color plano, formas simples, filas de texto. */}
        <section
          aria-label="Escenario"
          className="relative isolate flex min-h-[560px] flex-col justify-between gap-10 overflow-hidden rounded-xl bg-stage p-5 text-foreground sm:p-8 lg:col-start-2 lg:row-start-1 lg:min-h-[max(560px,calc(100dvh-13.5rem))]"
        >
          {colourful && (
            <div aria-hidden className="absolute inset-0 -z-10">
              <span className="absolute -top-10 right-[6%] size-64 rounded-full bg-[#2f6bff]" />
              <span className="absolute top-[18%] right-[30%] size-40 rounded-full bg-[#ff5a36]" />
              <span className="absolute right-[10%] bottom-[14%] h-36 w-80 rounded-full bg-[#ffc233]" />
              <span className="absolute bottom-[-8%] left-[12%] size-72 rounded-full bg-[#30d158]" />
              <span className="absolute top-[40%] left-[4%] h-24 w-64 rounded-full bg-[#b45cff]" />
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-x-10 gap-y-2 text-4xl font-semibold tracking-tight sm:text-6xl">
            {T.words.map((word) => (
              <span key={word}>{word}</span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <GlassButton size="lg" onClick={notify}>
              {T.notify}
            </GlassButton>
            <GlassButton
              onClick={() => {
                notify()
                setTimeout(notify, 140)
                setTimeout(notify, 280)
              }}
            >
              {T.three}
            </GlassButton>
            <GlassButton onClick={() => toast.dismiss()}>{T.clear}</GlassButton>
          </div>
          <div className="grid gap-x-10 gap-y-3 text-body leading-relaxed md:grid-cols-2">
            {[...T.lines, ...T.lines].map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        </section>

        {/* A la izquierda, y parte de la página: los avisos llegan a la derecha, y el panel se dobla con lo demás. */}
        {/* Escenario y panel caben juntos en la ventana en escritorio; en móvil se apilan. */}
        <aside
          aria-label={T.knobsTitle}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-ui text-foreground lg:sticky lg:top-20 lg:col-start-1 lg:row-start-1 lg:h-[max(560px,calc(100dvh-13.5rem))] lg:overflow-y-auto lg:overscroll-contain"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.knobsTitle}</h2>
            <button type="button" onClick={() => setValues(DEFAULTS)} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-pretty text-muted-foreground">{T.note}</p>
          <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
            {copied ? T.copied : T.copy}
          </button>
          <div className={row}>
            <span>{T.speed}</span>
            <span className="flex gap-1">
              {SPEEDS.map((s) => (
                <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className={choice(speed === s)}>
                  {s}×
                </button>
              ))}
            </span>
          </div>
          {(
            [
              [T.lean, lean, setLean],
              [T.hold, hold, setHold],
              [T.repeat, repeat, setRepeat],
              [T.keep, keep, setKeep],
            ] as const
          ).map(([label, on, set]) => (
            <div key={label} className={row}>
              <span>{label}</span>
              <span className="flex shrink-0 gap-1">
                {[true, false].map((to) => (
                  <button key={String(to)} type="button" aria-pressed={on === to} onClick={() => set(to)} className={choice(on === to)}>
                    {to ? T.on : T.off}
                  </button>
                ))}
              </span>
            </div>
          ))}
          <div className="flex items-start justify-between gap-2">
            <span className="pt-1">{T.place}</span>
            {/* El lado de la pantalla y, debajo, el extremo de ese lado. */}
            <span className="flex flex-col items-end gap-1">
              <span className="flex gap-1">
                {SIDES.map((s) => (
                  <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={choice(side === s)}>
                    {T.sides[s]}
                  </button>
                ))}
              </span>
              <span className="flex gap-1">
                {ALIGNS.map((a) => (
                  <button key={a} type="button" aria-pressed={align === a} onClick={() => setAlign(a)} className={choice(align === a)}>
                    {T.aligns[a]}
                  </button>
                ))}
              </span>
            </span>
          </div>
          <div className={row}>
            <span>{T.backdrop}</span>
            <span className="flex gap-1">
              {[true, false].map((on) => (
                <button key={String(on)} type="button" aria-pressed={colourful === on} onClick={() => setColourful(on)} className={choice(colourful === on)}>
                  {on ? T.backdrops.colour : T.backdrops.plain}
                </button>
              ))}
            </span>
          </div>
          <hr className="border-border" />
          <h3 className={section}>{T.sections.lean}</h3>
          {LEAN.map((k) => (
            <Slider key={k.key} label={T.knobs[k.key]} value={values.gather[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setGather(k.key, n)} />
          ))}
          {/* El del propio aviso (ARRIVE.haze): la inclinación de Sweep conserva el de GATHER. */}
          <Slider label={T.knobs.haze} value={values.arrive.haze} min={0} max={80} step={0.5} onChange={(n) => setArrive('haze', n)} />
          <hr className="border-border" />
          <h3 className={section}>{T.sections.ripple}</h3>
          {RIPPLE.map((k) => (
            <Slider key={k.key} label={T.knobs[k.key]} value={values.gather[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setGather(k.key, n)} />
          ))}
          <hr className="border-border" />
          <h3 className={section}>{T.sections.coming}</h3>
          {COMING.map((k) => (
            <Slider key={k.key} label={T.knobs[k.key]} value={values.arrive[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setArrive(k.key, n)} />
          ))}
          <hr className="border-border" />
          <h3 className={section}>{T.sections.going}</h3>
          {GOING.map((k) => (
            <Slider key={k.key} label={T.going[k.key]} value={values.leave[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setLeave(k.key, n)} />
          ))}
          <hr className="border-border" />
          <h3 className={section}>{T.sections.head}</h3>
          {FROST.map((k) => (
            <Slider key={k.key} label={T.frost[k.key]} value={values.haze[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setHaze(k.key, n)} />
          ))}
          <hr className="border-border" />
          <h3 className={section}>{T.sections.glass}</h3>
          <Slider label={T.knobs.tint} value={values.tint} min={0} max={1} step={0.01} onChange={(n) => setValues((v) => ({ ...v, tint: n }))} />
          <Slider label={T.knobs.blur} value={values.blur} min={0} max={24} step={0.25} onChange={(n) => setValues((v) => ({ ...v, blur: n }))} />
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={12}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </aside>
      </div>

      <GlassToaster toaster={toast} side={side} align={align} gather={lean} expanded={keep} tint={values.tint} blur={values.blur} title={T.heading} labels={{ less: T.less, clear: T.clear }} aria-label={T.heading} />
    </div>
  )
}

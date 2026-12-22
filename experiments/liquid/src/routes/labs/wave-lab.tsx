import { useEffect, useRef, useState } from 'react'

import { column } from '@/site/chrome'
import { createWave, defaultStyle, PALETTES } from '@/site/wave/wave'
import type { PaletteName, Wave, WaveStyle, WaveType } from '@/site/wave/wave'

import { LabHead } from './lab-head'

// La ola de libraries.dev/waves, probada en este sitio. La línea de tiempo y el shader son los archivos de
// ese paquete (glass-wave-model.ts y glass-wave-renderer.ts en el kit, MIT); las imágenes de las dos vistas
// se toman con el `drawDom` del kit (src/site/wave/wave.ts). La tarjeta es la del ejemplo «Center» de esa
// página, caja por caja, para que una grabación de esta página se pueda encimar sobre una grabación de
// aquélla, cuadro por cuadro (en pantallas más angostas que la tarjeta, sólo se encoge a lo ancho).
// «Copiar valores» da el tipo, la paleta y cada número que difiere de los valores por defecto del tipo.
// Portado de src/routes/{-$locale}/wave-lab.tsx del sitio de Liquid Glass UI (MIT); allá sólo existía en
// desarrollo, aquí es público.

type Key = Exclude<keyof WaveStyle, 'type' | 'palette' | 'cornerRadius' | 'easeX1' | 'easeY1' | 'easeX2' | 'easeY2' | 'returnSpeed' | 'launchGap' | 'orientation' | 'gatherGlow' | 'gatherDots'>
type Tune = Record<Key, number>
type Values = { type: WaveType; palette: PaletteName; tune: Tune }

type Knob = { key: Key; min: number; max: number; step: number }
const GROUPS: { id: 'time' | 'pull' | 'swell' | 'blur' | 'front' | 'edges' | 'dots'; knobs: Knob[] }[] = [
  {
    id: 'time',
    knobs: [
      { key: 'anticipation', min: 0, max: 1.5, step: 0.01 },
      { key: 'travel', min: 0.5, max: 8, step: 0.01 },
      { key: 'linger', min: -1, max: 1, step: 0.01 },
      { key: 'rimFade', min: 0.2, max: 6, step: 0.01 },
      { key: 'hairlineLinger', min: 0, max: 3, step: 0.01 },
      { key: 'hairlineFade', min: 0.2, max: 6, step: 0.01 },
    ],
  },
  {
    id: 'pull',
    knobs: [
      { key: 'pull', min: 0, max: 60, step: 0.2 },
      { key: 'inhale', min: 0, max: 120, step: 0.2 },
    ],
  },
  {
    id: 'swell',
    knobs: [
      { key: 'amplitude', min: 0, max: 80, step: 0.2 },
      { key: 'lensWidth', min: 20, max: 300, step: 1 },
      { key: 'swell', min: 0, max: 60, step: 0.2 },
      { key: 'aberration', min: 0, max: 2, step: 0.01 },
    ],
  },
  {
    id: 'blur',
    knobs: [
      { key: 'blur', min: 0, max: 40, step: 0.2 },
      { key: 'blurAhead', min: 10, max: 300, step: 1 },
      { key: 'blurBehind', min: 10, max: 500, step: 1 },
    ],
  },
  {
    id: 'front',
    knobs: [
      { key: 'lead', min: 10, max: 300, step: 1 },
      { key: 'tail', min: 20, max: 600, step: 1 },
      { key: 'strength', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'edges',
    knobs: [
      { key: 'rimWidth', min: 0, max: 60, step: 0.5 },
      { key: 'rimUnevenness', min: 0, max: 2, step: 0.01 },
      { key: 'rimStrength', min: 0, max: 1, step: 0.01 },
      { key: 'rimSoftness', min: 20, max: 600, step: 1 },
      { key: 'rimPulse', min: 0, max: 1, step: 0.01 },
      { key: 'hairlineWidth', min: 0, max: 4, step: 0.1 },
      { key: 'hairlineOpacity', min: 0, max: 1, step: 0.01 },
      { key: 'hairlineWhite', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'dots',
    knobs: [
      { key: 'particleCount', min: 0, max: 200, step: 1 },
      { key: 'particleSize', min: 0.5, max: 5, step: 0.1 },
      { key: 'particleReach', min: 20, max: 300, step: 1 },
      { key: 'particleFlight', min: 0, max: 80, step: 1 },
      { key: 'particleGap', min: 0, max: 60, step: 1 },
      { key: 'particleLife', min: 0.5, max: 8, step: 0.01 },
      { key: 'particleSpread', min: 0, max: 1, step: 0.01 },
    ],
  },
]
const KEYS = GROUPS.flatMap((g) => g.knobs.map((k) => k.key))
const tuneOf = (type: WaveType): Tune => {
  const s = defaultStyle(type)
  return Object.fromEntries(KEYS.map((k) => [k, s[k]])) as Tune
}
const TYPES: WaveType[] = ['center', 'vertical', 'horizontal']
const NAMES = Object.keys(PALETTES) as PaletteName[]
const SPEEDS = [1, 0.5, 0.25, 0.1]
const DEFAULTS: Values = { type: 'center', palette: 'green', tune: tuneOf('center') }
/** Segundos que el botón dice estar trabajando antes de que salga la ola, como en la página de donde se toma. */
const BUSY = 1.2
/** Segundos que se queda la segunda vista antes de que la tarjeta vuelva. */
const REST = 2

const T = {
  note: 'Presiona el botón de la tarjeta. Los cambios se aplican a la siguiente ola y se conservan al recargar. La velocidad y el cuadro fijo son para observar: no se copian.',
  reset: 'Restablecer',
  copy: 'Copiar valores',
  copied: 'Copiado',
  type: 'Tipo',
  types: { center: 'Centro', vertical: 'Vertical', horizontal: 'Horizontal' } satisfies Record<WaveType, string>,
  palette: 'Color',
  palettes: { colorful: 'Multicolor', green: 'Verde', ocean: 'Océano', sunset: 'Atardecer', mono: 'Monocromo' } satisfies Record<PaletteName, string>,
  speed: 'Velocidad',
  still: 'Cuadro fijo',
  groups: { time: 'Tiempos (s)', pull: 'El tirón antes de salir', swell: 'El oleaje', blur: 'Desenfoque progresivo', front: 'Color en el frente', edges: 'Color en los bordes', dots: 'Partículas' },
  knobs: {
    anticipation: 'Espera antes de salir',
    travel: 'Recorrido',
    linger: 'Permanencia de los bordes',
    rimFade: 'Desvanecido de los bordes',
    hairlineLinger: 'Permanencia de la línea fina',
    hairlineFade: 'Desvanecido de la línea fina',
    pull: 'Tirón (pt)',
    inhale: 'Inhalación (pt)',
    amplitude: 'Curvatura (pt)',
    lensWidth: 'Ancho de la curvatura (pt)',
    swell: 'Irregularidad del frente (pt)',
    aberration: 'Separación de color',
    blur: 'Desenfoque (pt)',
    blurAhead: 'Alcance por delante (pt)',
    blurBehind: 'Alcance por detrás (pt)',
    lead: 'Por delante del frente (pt)',
    tail: 'Por detrás del frente (pt)',
    strength: 'Intensidad',
    rimWidth: 'Ancho (pt)',
    rimUnevenness: 'Irregularidad',
    rimStrength: 'Intensidad',
    rimSoftness: 'Suavidad (pt)',
    rimPulse: 'Pulso',
    hairlineWidth: 'Línea fina (pt)',
    hairlineOpacity: 'Intensidad de la línea fina',
    hairlineWhite: 'Blanco de la línea fina',
    particleCount: 'Cantidad',
    particleSize: 'Tamaño (pt)',
    particleReach: 'Alcance (pt)',
    particleFlight: 'Vuelo (pt)',
    particleGap: 'Separación (pt)',
    particleLife: 'Vida (s)',
    particleSpread: 'Dispersión',
  } satisfies Record<Key, string>,
  card: {
    title: ['Agregar créditos', 'Créditos agregados'],
    balance: ['Saldo actual: $65.73', 'Saldo actual: $85.73'],
    features: ['Tu saldo sube a $85.73 al instante', 'Úsalos para reescribir documentos', 'Los créditos no vencen'],
    button: { rest: 'Comprar $20 en créditos', busy: 'Procesando…', done: 'Listo' },
  },
}

// Sube cuando cambia el conjunto de valores, para que unos guardados y viejos no pisen los por defecto.
const STORE = 'wave-tuning-1'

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

type CardCopy = (typeof T)['card']

/** Una vista de la tarjeta: lo que dice antes, o después. */
function View({ t, done }: { t: CardCopy; done: boolean }) {
  return (
    <div className="flex h-full flex-col gap-5 bg-[#202020] px-[21px] pt-[31px] pb-[21px]">
      <div className="flex flex-col items-center gap-0.5">
        <div className="flex flex-col items-center gap-3">
          {/* El lugar de la ficha: la ficha misma está sobre el canvas (ver la tarjeta), donde puede cambiar por su cuenta. */}
          <span className="block size-[46px]" />
          <span className="text-[28px] leading-[34px] font-medium tracking-[-0.7px] text-white">{t.title[done ? 1 : 0]}</span>
        </div>
        <span className="text-[14px] leading-[17px] text-[#8f8f8f]">{t.balance[done ? 1 : 0]}</span>
      </div>
      <div className="flex flex-col gap-4">
        <div className="rounded-[24px] border border-[#ebebeb1a] bg-[#30303080] px-[14px] py-px">
          {t.features.map((feature, i) => (
            <div key={feature}>
              <div className="flex h-11 items-center gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#3a3a3a] text-[11px] leading-none text-white">✓</span>
                <span className="text-[14px] leading-[17px] text-white">{feature}</span>
              </div>
              <span className={`block h-px ${i < t.features.length - 1 ? 'bg-[#ebebeb0d]' : ''}`} />
            </div>
          ))}
        </div>
        <span className="block h-12" />
      </div>
    </div>
  )
}

export default function WaveLab() {
  const [values, setValues] = useState<Values>(DEFAULTS)
  const [speed, setSpeed] = useState(1)
  const [still, setStill] = useState<number | null>(null)
  const [phase, setPhase] = useState<'rest' | 'busy' | 'done'>('rest')
  const [copied, setCopied] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const revealed = useRef<HTMLDivElement>(null)
  const wave = useRef<Wave | null>(null)
  const timers = useRef<number[]>([])
  const running = useRef(false)

  // Los valores sobreviven a una recarga, para seguir afinando de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved, tune: { ...v.tune, ...saved.tune } }))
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

  useEffect(() => {
    if (!root.current || !content.current || !revealed.current) return
    const made = createWave(root.current, { content: content.current, revealed: revealed.current })
    wave.current = made
    return () => {
      timers.current.forEach(clearTimeout)
      made.destroy()
      wave.current = null
    }
  }, [])

  const options = () => ({
    source: values.type === 'center' ? root.current?.querySelector('[data-wave-token]') : root.current?.querySelector('[data-wave-cta]'),
    type: values.type,
    palette: values.palette,
    tune: values.tune,
  })
  const later = (seconds: number, run: () => void) => timers.current.push(window.setTimeout(run, (seconds * 1000) / speed))
  const rest = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    running.current = false
    wave.current?.reset()
    setPhase('rest')
  }
  // Como en la página de donde se toma la tarjeta: el botón trabaja un momento, la ola sale de la ficha, y la
  // tarjeta vuelve un rato después de que la ola aterrizó.
  const buy = () => {
    if (running.current) return
    if (phase === 'done') return rest()
    running.current = true
    setStill(null)
    setPhase('busy')
    later(BUSY, () => {
      wave.current?.play({ ...options(), speed, onFinish: () => later(REST, rest) })
      later(values.tune.anticipation + values.tune.travel * 0.03, () => {
        setPhase('done')
        running.current = false
      })
    })
  }

  // Un cuadro fijo de la ola, para mirar un solo momento de ella.
  useEffect(() => {
    if (still === null) return
    timers.current.forEach(clearTimeout)
    timers.current = []
    running.current = false
    setPhase('rest')
    wave.current?.scrub(still, options())
    // Los valores se leen cuando se dibuja el cuadro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, values])

  // Sólo lo que difiere de los valores por defecto del tipo: eso es lo que pasaría quien la llame.
  const base = tuneOf(values.type)
  const changed = Object.fromEntries(KEYS.filter((k) => values.tune[k] !== base[k]).map((k) => [k, values.tune[k]]))
  const text = JSON.stringify({ WAVE: { type: values.type, palette: values.palette, tune: changed } }, null, 2)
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
  const row = 'flex items-center justify-between gap-2'
  const label = phase === 'rest' ? T.card.button.rest : phase === 'busy' ? T.card.button.busy : T.card.button.done

  return (
    <div className={`${column} flex flex-col gap-5 px-4 pt-6 pb-10 sm:px-6`}>
      <LabHead lab="wave-lab" />

      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
        <section aria-label="Escenario" className="flex min-h-[460px] items-center justify-center rounded-xl bg-stage p-4 sm:p-8 lg:col-start-2 lg:row-start-1 lg:min-h-[max(560px,calc(100dvh-13.5rem))]">
          {/* La tarjeta del ejemplo «Center», caja por caja: 380 × 386, esquinas de 38. */}
          <div ref={root} data-wave-card="" className="relative isolate grid h-[386px] w-full max-w-[380px] overflow-hidden rounded-[38px] bg-[#202020] font-sans">
            <div ref={content} className="col-start-1 row-start-1 min-h-0 min-w-0">
              <View t={T.card} done={false} />
            </div>
            <div ref={revealed} className="col-start-1 row-start-1 min-h-0 min-w-0">
              <View t={T.card} done />
            </div>
            {/* Sobre el canvas, y fuera de sus imágenes: el botón y la ficha nunca se doblan. La ola sale de la
                ficha, que ella mantiene quieta, y se vuelve la palomita cuando pasa el frente. */}
            <div data-wave-skip="" className="pointer-events-none relative z-2 col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col justify-end p-[21px]">
              {/* La caja de donde sale la ola conserva su tamaño; lo que se encoge mientras el botón trabaja es el disco dentro de ella. */}
              <span data-wave-token="" className="absolute top-[31px] left-[calc(50%-23px)] size-[46px]">
                <span
                  className={`flex size-full items-center justify-center rounded-full text-[20px] leading-none font-semibold transition-[background-color,scale] duration-200 ${
                    phase === 'done' ? 'bg-[#35ba00]' : 'bg-[#2d2d2d]'
                  } ${phase === 'busy' ? 'motion-safe:scale-[0.94]' : ''}`}
                >
                  <span className={`absolute text-[#9a9a9a] transition-opacity duration-150 ${phase === 'done' ? 'opacity-0' : ''}`}>$</span>
                  <span className={`absolute text-white transition-opacity duration-200 ${phase === 'done' ? 'delay-150' : 'opacity-0'}`}>✓</span>
                </span>
              </span>
              <button
                type="button"
                data-wave-cta=""
                onClick={buy}
                className="press pointer-events-auto h-12 w-full rounded-full text-[14px] font-medium text-[#161616] transition-[background-color] duration-200"
                style={{ backgroundColor: phase === 'busy' ? '#bcbcbc' : phase === 'done' ? '#e4e4e4' : '#f8f8f8' }}
              >
                {label}
              </button>
            </div>
          </div>
        </section>

        <aside
          aria-label="Perillas"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-ui text-foreground lg:sticky lg:top-20 lg:col-start-1 lg:row-start-1 lg:h-[max(560px,calc(100dvh-13.5rem))] lg:overflow-y-auto lg:overscroll-contain"
        >
          <h2 className="text-body-sm font-semibold">Perillas</h2>
          <p className="text-caption text-pretty text-muted-foreground">{T.note}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setValues(DEFAULTS)
                setStill(null)
                rest()
              }}
              className="press shrink-0 rounded-md border border-border-strong px-3 py-2 text-ui font-medium hover:bg-muted"
            >
              {T.reset}
            </button>
            <button type="button" onClick={copy} className="press shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
              {copied ? T.copied : T.copy}
            </button>
          </div>
          <div className={row}>
            <span>{T.type}</span>
            <span className="flex flex-wrap justify-end gap-1">
              {TYPES.map((type) => (
                <button key={type} type="button" aria-pressed={values.type === type} onClick={() => setValues((v) => ({ ...v, type, tune: tuneOf(type), palette: type === 'center' ? 'green' : 'colorful' }))} className={choice(values.type === type)}>
                  {T.types[type]}
                </button>
              ))}
            </span>
          </div>
          <div className={row}>
            <span>{T.palette}</span>
            <span className="flex flex-wrap justify-end gap-1">
              {NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={T.palettes[name]}
                  title={T.palettes[name]}
                  aria-pressed={values.palette === name}
                  onClick={() => setValues((v) => ({ ...v, palette: name }))}
                  className={`press size-6 rounded-full border-2 ring-1 ring-border-strong ${values.palette === name ? 'border-foreground' : 'border-transparent'}`}
                  style={{ backgroundColor: `rgb(${PALETTES[name].colors[0].join(' ')})` }}
                />
              ))}
            </span>
          </div>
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
          <Slider label={T.still} value={still ?? 0} min={0} max={1} step={0.001} onChange={setStill} />
          {GROUPS.map((group) => (
            <div key={group.id} className="flex flex-col gap-3">
              <hr className="border-border" />
              <h3 className="text-caption font-semibold tracking-[0.08em] text-foreground uppercase">{T.groups[group.id]}</h3>
              {group.knobs.map((k) => (
                <Slider key={k.key} label={T.knobs[k.key]} value={values.tune[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setValues((v) => ({ ...v, tune: { ...v.tune, [k.key]: n } }))} />
              ))}
            </div>
          ))}
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={8}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </aside>
      </div>
    </div>
  )
}

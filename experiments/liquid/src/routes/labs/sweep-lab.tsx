import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

import { GlassActionButton, GlassButton, GlassSlideToConfirm } from '@/components/liquid-glass'
import { SWEEP, pullPage, sweepFrom, sweepPage, type SweepFrom, type SweepLook } from '@/components/liquid-glass/glass-sweep'
import { column } from '@/site/chrome'
import { LANDING_TURN } from '@/site/landing-turn'
import { Link, hrefOf } from '@/site/router'

import { LabHead } from './lab-head'

// El giro de la portada, afinado a mano. Las perillas escriben el propio objeto del kit, SWEEP en
// glass-sweep.ts: de dónde viene la banda, sus colores, sus tiempos y su forma, cuánto se inclina la página
// mientras se jala el deslizador, y el golpe en que termina. Abre con los valores de la portada (los del kit,
// con lo que src/site/landing-turn.ts pone encima). Dos páginas hacen de portada y de documentación; el
// deslizador de la primera y el botón de la segunda convierten una en la otra, igual que Reproducir.
// «Copiar valores» da los valores con el nombre SWEEP, para pegarlos de vuelta: lo que difiere del SWEEP del
// kit va al giro de la portada; lo demás es del kit.
// La velocidad es del laboratorio: frena el giro para verlo, y no se copia.
// `?for=action` afina en cambio el giro del Action Button (`sweep` en GlassActionButton): abre con el SWEEP
// propio del kit, el control de la primera página es un Action Button, y lo que se copia es todo del kit.
// Del sitio original (src/routes/{-$locale}/sweep-lab.tsx), en español. Allá sólo existía en desarrollo.
type For = 'landing' | 'action'

/** El modo, de la URL: `?for=action` afina el giro del Action Button. */
const modeOf = (): For => (typeof location !== 'undefined' && new URLSearchParams(location.search).get('for') === 'action' ? 'action' : 'landing')

type Numbers = Pick<typeof SWEEP, 'gather' | 'hold' | 'strike' | 'snap' | 'ripple' | 'rippleRun' | 'release' | 'run' | 'ramp' | 'peek' | 'tight' | 'curve' | 'alpha' | 'brightness' | 'dim' | 'swell' | 'edge' | 'tones' | 'wake' | 'line' | 'dots' | 'linger' | 'drag' | 'dragCurve' | 'dragHaze'>
type Values = Numbers & { from: SweepFrom; colors: string[] | null }

// Los valores propios del kit, como estaban al cargar la página.
const KIT = { ...SWEEP }
const pick = ({ gather, hold, strike, snap, ripple, rippleRun, release, run, ramp, peek, tight, curve, alpha, brightness, dim, swell, edge, tones, wake, line, dots, linger, drag, dragCurve, dragHaze, from, colors }: typeof SWEEP): Values => ({
  from,
  colors: colors ? [...colors] : null,
  gather,
  hold,
  strike,
  snap,
  ripple,
  rippleRun,
  release,
  run,
  ramp,
  peek,
  tight,
  curve,
  alpha,
  brightness,
  dim,
  swell,
  edge,
  tones,
  wake,
  line,
  dots,
  linger,
  drag,
  dragCurve,
  dragHaze,
})
// Con lo que abre el laboratorio y a lo que vuelve Restablecer: el giro de la portada.
const DEFAULTS: Values = { ...pick(KIT), ...LANDING_TURN.tune, from: LANDING_TURN.from, colors: LANDING_TURN.colors && [...LANDING_TURN.colors] }
// Los del Action Button: el SWEEP propio del kit, que reproduce un `sweep` en él.
const ACTION_DEFAULTS: Values = pick(KIT)
// De la cola de la estela a su frente: profundo, vivo, claro, pálido.
const GREEN = ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc']
const ORANGE = ['#7a2400', '#ff6a00', '#ffa43d', '#ffe6c7']

type Knob = { key: keyof Numbers; min: number; max: number; step: number }
// Mientras se jala el deslizador, antes del giro.
const PULL: Knob[] = [
  { key: 'drag', min: 0, max: 1, step: 0.01 },
  { key: 'dragCurve', min: 0.2, max: 4, step: 0.05 },
  { key: 'dragHaze', min: 0, max: 1, step: 0.01 },
]
const TIMES: Knob[] = [
  { key: 'gather', min: 100, max: 2000, step: 10 },
  { key: 'hold', min: 0, max: 2, step: 0.01 },
  { key: 'strike', min: 0, max: 2, step: 0.01 },
  { key: 'snap', min: 60, max: 1500, step: 10 },
  { key: 'ripple', min: 0, max: 2, step: 0.05 },
  { key: 'rippleRun', min: 200, max: 3000, step: 20 },
  { key: 'release', min: 40, max: 1200, step: 10 },
  { key: 'run', min: 600, max: 6000, step: 20 },
  { key: 'ramp', min: 0, max: 600, step: 10 },
  { key: 'peek', min: 0, max: 0.4, step: 0.01 },
]
const SHAPE: Knob[] = [
  { key: 'tight', min: 4, max: 120, step: 1 },
  { key: 'curve', min: 0, max: 0.4, step: 0.01 },
  { key: 'alpha', min: 0.2, max: 1.5, step: 0.01 },
  { key: 'brightness', min: 0.4, max: 1.8, step: 0.01 },
  { key: 'dim', min: 0.4, max: 1.8, step: 0.01 },
  { key: 'swell', min: 0, max: 1, step: 0.01 },
  { key: 'edge', min: 0, max: 240, step: 2 },
  { key: 'tones', min: 0, max: 3, step: 0.05 },
  { key: 'wake', min: 0, max: 600, step: 5 },
  { key: 'line', min: 0, max: 30, step: 0.5 },
  { key: 'dots', min: 0, max: 1, step: 0.05 },
  { key: 'linger', min: 0.2, max: 3, step: 0.05 },
]
const SPEEDS = [1, 0.5, 0.25, 0.1]
const FROMS: SweepFrom[] = ['top', 'bottom', 'left', 'right', 'center']
// Juegos de cuatro para empezar; el primero es la paleta del propio sitio.
const SETS: { key: 'kit' | 'green' | 'orange' | 'ocean' | 'sunset' | 'candy' | 'mono'; colors: string[] | null }[] = [
  { key: 'kit', colors: null },
  { key: 'green', colors: GREEN },
  { key: 'orange', colors: ORANGE },
  { key: 'ocean', colors: ['#18c8ff', '#2f6bff', '#5b3dff', '#19e0c4'] },
  { key: 'sunset', colors: ['#ffc233', '#ff7a2f', '#ff3d6e', '#b45cff'] },
  { key: 'candy', colors: ['#ff5ac8', '#ffc233', '#30d5ff', '#8a5cff'] },
  { key: 'mono', colors: ['#f0f0f5', '#b9bcc8', '#f0f0f5', '#8f93a3'] },
]
/** Lo que muestran los campos de color mientras está la paleta: sus propios colores, más o menos. */
const KIT_LIKE = ['#35d6f2', '#2f7dff', '#5a4bff', '#9a4dff']

const T = {
  title: 'El giro',
  note: 'Los cambios se aplican al siguiente giro y se conservan al recargar. La velocidad es sólo para observar: no se copia.',
  reset: 'Restablecer',
  copy: 'Copiar valores',
  copied: 'Copiado',
  play: 'Reproducir',
  speed: 'Velocidad',
  look: 'Lo que cruza la pantalla',
  looks: { wave: 'Ola', band: 'Banda' },
  from: 'De dónde viene',
  froms: { top: 'Arriba', bottom: 'Abajo', left: 'Izquierda', right: 'Derecha', center: 'Donde termina el deslizador' },
  colour: 'Color',
  sets: { kit: 'Sitio', green: 'Verde', orange: 'Naranja', ocean: 'Océano', sunset: 'Atardecer', candy: 'Dulce', mono: 'Monocromo' },
  stop: 'Color',
  sections: { pull: 'Mientras deslizas', times: 'Tiempos', shape: 'La banda' },
  knobs: {
    drag: 'Inclinación al final del deslizador (0: ninguna)',
    dragCurve: 'Cómo sigue al deslizador (1: a la par; más alto: tarde)',
    dragHaze: 'Suavidad al final del deslizador',
    gather: 'Tiempo de inclinación (ms)',
    hold: 'Inclinación mientras espera (más de 1: más adentro que el deslizador)',
    strike: 'El golpe: inclinación a la que llega',
    snap: 'El golpe: tiempo del recorrido completo (ms)',
    ripple: 'Onda que sale del deslizador (0: ninguna)',
    rippleRun: 'Recorrido de la onda (ms)',
    release: 'Al soltar (ms)',
    run: 'Recorrido (ms)',
    ramp: 'Toma fuerza (ms)',
    peek: 'Se asoma',
    tight: 'Estrechez',
    curve: 'Curva',
    alpha: 'Fuerza',
    brightness: 'Brillo (página clara)',
    dim: 'Brillo (página oscura)',
    swell: 'Destellos',
    edge: 'Color que queda en los bordes (px)',
    tones: 'Tonos intermedios',
    wake: 'Estela (px; 0: una cresta)',
    line: 'Línea al frente (px)',
    dots: 'Motas de luz',
    linger: 'Cuánto se queda el color en los bordes (pantallas)',
  } satisfies Record<keyof Numbers, string>,
  first: {
    heading: 'La página gira detrás de una banda.',
    body: 'Deslízalo: la página se inclina mientras jalas, la banda cruza y la siguiente página ya está ahí. «Reproducir» hace el giro sin el deslizador.',
    slide: 'Desliza para girar',
    turning: 'Girando',
  },
  action: {
    body: 'Presiónalo: la página se inclina mientras corre su acción, la banda cruza y la siguiente página ya está ahí. «Reproducir» lo presiona por ti.',
    label: 'Publicar',
    pending: 'Publicando',
    done: 'Publicado',
    center: 'Desde el botón',
  },
  modes: { landing: 'Portada', action: 'Action Button' },
  second: {
    heading: 'La página siguiente',
    body: 'Lo que había aquí se fue detrás de la banda. Presiona para volver por el mismo camino.',
    back: 'Regresar',
    rows: ['Primeros pasos', 'Button', 'Tabs', 'Card', 'Dialog', 'Toast'],
  },
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del sitio.
const STORE = 'sweep-tuning-7'
const ACTION_STORE = 'sweep-tuning-action-1'

/** Un deslizador con su número al lado, que se puede escribir para un paso más fino que el que da arrastrar. */
function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const set = (raw: string) => {
    const n = Number(raw)
    if (raw !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(e.target.value)}
          className="w-16 shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-right font-mono text-caption tabular-nums"
        />
      </span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} className="w-full accent-brand" />
    </div>
  )
}

export default function SweepLab() {
  // El modo vive en la URL (`?for=action`). El router sólo sigue la ruta, no su búsqueda: el modo se lee al
  // abrir, cambia con sus dos enlaces y sigue a Atrás y Adelante del navegador.
  const [mode, setMode] = useState<For>(modeOf)
  useEffect(() => {
    const sync = () => setMode(modeOf())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  return <Bench key={mode} mode={mode} onMode={setMode} />
}

function Bench({ mode, onMode }: { mode: For; onMode: (m: For) => void }) {
  const action = mode === 'action'
  const defaults = action ? ACTION_DEFAULTS : DEFAULTS
  const store = action ? ACTION_STORE : STORE
  const [values, setValues] = useState<Values>(defaults)
  const [speed, setSpeed] = useState(1)
  const [look, setLook] = useState<SweepLook>(SWEEP.look)
  const [second, setSecond] = useState(false)
  const [copied, setCopied] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const control = useRef<HTMLDivElement>(null)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(store) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(store, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values, loaded])

  // El propio objeto del sitio toma los valores, con sus tiempos estirados por la velocidad del laboratorio.
  // Al salir del laboratorio, el sitio recupera sus valores.
  useEffect(() => {
    const { gather, snap, rippleRun, release, run, ramp } = values
    Object.assign(SWEEP, values, { look, gather: gather / speed, snap: snap / speed, rippleRun: rippleRun / speed, release: release / speed, run: run / speed, ramp: ramp / speed })
  }, [values, speed, look])
  useEffect(() => () => void Object.assign(SWEEP, KIT), [])

  // La página se inclina mientras se jala el deslizador, como en la portada (el deslizador sólo está en la
  // primera página). También al cambiar de dónde viene: la inclinación va hacia ahí.
  useEffect(() => {
    const pill = control.current?.querySelector('[role="slider"]')
    if (pill) return pullPage(pill, values.from)
  }, [second, values.from])

  /** Gira la página desde su propio control (el deslizador, o el botón de la segunda página), como lo hace la portada. */
  const turn = () => {
    const flip = () => flushSync(() => setSecond((s) => !s))
    const work = new Promise<void>((leaned) => window.setTimeout(leaned, SWEEP.gather))
    const pressed = control.current?.querySelector('[role="slider"], button')
    // Un anillo se abre desde donde terminó el deslizador, el extremo lejano de su riel; una banda inclina la página hacia su centro.
    if (pressed && sweepPage({ ...sweepFrom(pressed), work, change: flip })) return work
    // Sin giro (movimiento reducido, sin WebGL, sin view transitions, o uno ya en curso): la página sólo cambia.
    flip()
    return work
  }

  // Reproducir presiona el Action Button donde lo hay, para que corra su propio giro.
  const play = () => {
    const button = action && !second ? control.current?.querySelector('button') : null
    if (button) button.click()
    else turn()
  }

  const text = JSON.stringify({ SWEEP: values }, null, 2)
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
  const setNumber = (key: keyof Numbers, n: number) => setValues((v) => ({ ...v, [key]: n }))
  const same = (a: string[] | null, b: string[] | null) => (a && b ? a.join() === b.join() : a === b)
  const shown = values.colors ?? KIT_LIKE
  const setStop = (i: number, hex: string) => setValues((v) => ({ ...v, colors: (v.colors ?? KIT_LIKE).map((c, j) => (j === i ? hex : c)) }))
  const row = 'flex items-center justify-between gap-2'
  /** Un clic normal cambia el modo aquí mismo; uno con tecla (pestaña nueva) se deja al navegador. */
  const pickMode = (m: For) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) onMode(m)
  }

  return (
    <div className={`${column} flex flex-col gap-6 px-4 pb-10 sm:px-6 lg:flex-row lg:gap-8 lg:pb-0`}>
      <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-1 flex-col gap-5 overflow-x-clip pt-6 lg:pb-6">
        <LabHead lab="sweep-lab" />
        {/* Dos páginas que no se parecen en nada, para que el giro se vea claro. */}
        {second ? (
          <section className="flex flex-1 flex-col gap-8 rounded-2xl bg-stage p-5 text-foreground sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className="font-display text-[28px] leading-none tracking-[-0.01em] sm:text-[40px]">{T.second.heading}</h2>
                <p className="mt-3 max-w-[44ch] text-body text-muted-foreground">{T.second.body}</p>
              </div>
              <div ref={control}>
                <GlassButton size="lg" onClick={turn}>
                  {T.second.back}
                </GlassButton>
              </div>
            </div>
            <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {T.second.rows.map((name) => (
                <div key={name} className="flex min-h-32 items-end rounded-xl border border-border bg-background p-4 text-body-sm font-medium">
                  {name}
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="flex flex-1 flex-col items-center justify-center gap-6 rounded-2xl bg-background px-5 py-12 text-center text-foreground sm:p-8">
            <h2 className="max-w-[16ch] font-display text-[30px] leading-[1.08] tracking-[-0.015em] text-balance sm:text-[42px] xl:text-[50px]">{T.first.heading}</h2>
            <p className="max-w-[44ch] text-lead text-balance text-muted-foreground">{action ? T.action.body : T.first.body}</p>
            <div ref={control} className="mt-6 flex w-full justify-center">
              {action ? (
                // El giro propio del kit, como lo tiene la app de alguien: la acción es el trabajo y el cambio gira la página.
                <GlassActionButton
                  size="lg"
                  pendingLabel={T.action.pending}
                  successLabel={T.action.done}
                  sweep={{ change: () => setSecond(true) }}
                  onAction={() => new Promise<void>((done) => window.setTimeout(done, 600))}
                >
                  {T.action.label}
                </GlassActionButton>
              ) : (
                // Espacio para la sombra de la perilla, como en la portada: la página se inclina alrededor de esta caja.
                <div data-sweep-keep="" className="-mx-20 -mt-12 -mb-28 box-content w-full max-w-sm rounded-[80px] px-20 pt-12 pb-28">
                  <GlassSlideToConfirm size="xl" pendingLabel={T.first.turning} successLabel={T.first.turning} onConfirm={turn}>
                    {T.first.slide}
                  </GlassSlideToConfirm>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      {/* Las perillas: a la izquierda en pantalla ancha, debajo del escenario en una angosta. */}
      <aside className="flex flex-col lg:sticky lg:top-16 lg:order-first lg:h-[calc(100dvh-4rem)] lg:w-72 lg:shrink-0 lg:self-start lg:py-6">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.title}</h2>
            <button type="button" onClick={() => setValues(defaults)} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.note}</p>
          <div className="flex gap-1">
            {(['landing', 'action'] as const).map((m) => (
              <Link
                key={m}
                to={m === 'action' ? `${hrefOf('sweep-lab')}?for=action` : hrefOf('sweep-lab')}
                aria-current={mode === m ? 'page' : undefined}
                onClick={pickMode(m)}
                className={`${choice(mode === m)} flex-1 text-center`}
              >
                {T.modes[m]}
              </Link>
            ))}
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={play} className="press flex-1 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
              {T.play}
            </button>
            <button type="button" onClick={copy} className="press flex-1 rounded-md border border-border px-3 py-2 text-ui font-medium hover:bg-muted">
              {copied ? T.copied : T.copy}
            </button>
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
          <hr className="border-border" />
          <h3 className="font-semibold">{T.look}</h3>
          <div className="flex flex-wrap gap-1">
            {(['wave', 'band'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={look === l} onClick={() => setLook(l)} className={choice(look === l)}>
                {T.looks[l]}
              </button>
            ))}
          </div>
          <p className="text-caption text-muted-foreground">
            La ola tiene números propios: se afinan en el{' '}
            <Link to={hrefOf('wave-lab')} className="text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
              laboratorio de Wave
            </Link>{' '}
            (<code className="font-mono text-[0.92em] text-foreground">SWEEP.wave</code>). Los números de la banda, abajo, sólo los lee la banda; la inclinación y el golpe son de las dos.
          </p>
          <hr className="border-border" />
          <h3 className="font-semibold">{T.from}</h3>
          <div className="flex flex-wrap gap-1">
            {FROMS.map((f) => (
              <button key={f} type="button" aria-pressed={values.from === f} onClick={() => setValues((v) => ({ ...v, from: f }))} className={choice(values.from === f)}>
                {f === 'center' && action ? T.action.center : T.froms[f]}
              </button>
            ))}
          </div>
          <hr className="border-border" />
          <h3 className="font-semibold">{T.colour}</h3>
          <div className="flex flex-wrap gap-1">
            {SETS.map((set) => (
              <button key={set.key} type="button" aria-pressed={same(values.colors, set.colors)} onClick={() => setValues((v) => ({ ...v, colors: set.colors && [...set.colors] }))} className={choice(same(values.colors, set.colors))}>
                {T.sets[set.key]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {shown.map((hex, i) => (
              <input key={i} type="color" aria-label={`${T.stop} ${i + 1}`} value={hex} onChange={(e) => setStop(i, e.target.value)} className="h-8 min-w-0 flex-1 cursor-pointer rounded-md border border-border bg-background p-0.5" />
            ))}
          </div>
          <hr className="border-border" />
          {!action && (
            <>
              <h3 className="font-semibold">{T.sections.pull}</h3>
              {PULL.map((k) => (
                <Slider key={k.key} label={T.knobs[k.key]} value={values[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setNumber(k.key, n)} />
              ))}
              <hr className="border-border" />
            </>
          )}
          <h3 className="font-semibold">{T.sections.times}</h3>
          {TIMES.map((k) => (
            <Slider key={k.key} label={T.knobs[k.key]} value={values[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setNumber(k.key, n)} />
          ))}
          <hr className="border-border" />
          <h3 className="font-semibold">{T.sections.shape}</h3>
          {SHAPE.map((k) => (
            <Slider key={k.key} label={T.knobs[k.key]} value={values[k.key]} min={k.min} max={k.max} step={k.step} onChange={(n) => setNumber(k.key, n)} />
          ))}
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={12}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </div>
      </aside>
    </div>
  )
}

import { HugeiconsIcon } from '@hugeicons/react'
import { AlarmClockIcon, ChevronDownIcon, CopyIcon, Delete02Icon, MoonIcon, PencilIcon, Share08Icon, SunriseIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { MORPH, MORPH_GLOW as GLOW } from '@/components/liquid-glass/engine'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { Inline, column } from '@/site/chrome'
import { Link, hrefOf, keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const MORPH_DEFAULTS = { ...MORPH }
const GLOW_DEFAULTS = { ...GLOW }

// La llegada de una superficie que se transforma (GlassPopup con `opening: 'morph'`), en un Popover. El botón y la
// tarjeta son los de Select y se afinan en /liquid/select-lab; aquí, el movimiento y la luz de la presión. Del sitio
// original (src/routes/{-$locale}/popover-lab.tsx), en español; allá sólo existía en desarrollo.

// Cámara lenta: los cuadros llegan tan seguido como siempre, pero el reloj que traen corre a `rate`, así que los
// resortes del motor (y nada más de la página) se mueven así de lento.
const clock = { rate: 1, real: 0, shown: 0 }

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con abrir este laboratorio con `?pump` en la URL.
const pumped = typeof window !== 'undefined' && keyOf(window.location.pathname) === 'popover-lab' && window.location.search.includes('pump')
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

// Lo que dice el escenario.
const STAGE = {
  trigger: 'Recordarme',
  title: 'Recordarme',
  description: 'Te enviaremos una notificación y luego te dejaremos en paz.',
  times: ['En una hora', 'Esta noche a las 8', 'Mañana en la mañana'],
  menu: 'Opciones',
  actions: ['Cambiar nombre', 'Duplicar', 'Compartir'],
  remove: 'Eliminar',
}

const ICONS = [AlarmClockIcon, MoonIcon, SunriseIcon]
const ACTION_ICONS = [PencilIcon, CopyIcon, Share08Icon]

type Key = keyof typeof MORPH

// Cada perilla: su rango y qué hace.
type Knob<K extends string> = { key: K; min: number; max: number; step: number; label: string; hint: string }

// La luz que deja entrar una presión en un control que se transforma (MORPH_GLOW). Se guarda aparte de la del
// laboratorio de Select: afinarla aquí no cambia la luz de Select.
const GLOW_KNOBS: Knob<keyof typeof GLOW>[] = [
  { key: 'amount', min: 0, max: 6, step: 0.05, label: 'Fuerza', hint: 'Cuánto ilumina el vidrio una sola presión' },
  { key: 'stack', min: 1, max: 6, step: 0.5, label: 'Presiones que se suman', hint: 'Las presiones rápidas se suman, hasta este número como máximo' },
  { key: 'reach', min: 0.1, max: 3, step: 0.05, label: 'Alcance', hint: 'Tamaño de la luz al principio (× el alto del botón)' },
  { key: 'spread', min: 0, max: 3, step: 0.05, label: 'Expansión', hint: 'Cuánto se ensancha mientras se apaga (× el alto)' },
  { key: 'spreadSpeed', min: 1, max: 30, step: 0.5, label: 'Velocidad de expansión', hint: 'Qué tan rápido se ensancha' },
  { key: 'hold', min: 0, max: 1, step: 0.01, label: 'Sostener (s)', hint: 'Un toque rápido se queda encendido al menos este tiempo' },
  { key: 'riseSpeed', min: 2, max: 60, step: 1, label: 'Velocidad de encendido', hint: 'Qué tan rápido sube la luz' },
  { key: 'fadeSpeed', min: 1, max: 30, step: 0.5, label: 'Velocidad de apagado', hint: 'Qué tan rápido se apaga una presión (más bajo = una cola más larga)' },
  { key: 'cover', min: 0, max: 2, step: 0.05, label: 'Apertura: cobertura', hint: 'La luz de la apertura termina así de ancha (× la diagonal de la tarjeta); 0 la deja donde se presionó' },
  { key: 'coverUntil', min: 0, max: 1, step: 0.01, label: 'Apertura: se suelta en', hint: 'La luz sigue encendida hasta que la tarjeta está así de abierta' },
  { key: 'coverFadeSpeed', min: 1, max: 40, step: 0.5, label: 'Apertura: velocidad de apagado', hint: 'Qué tan rápido se apaga la luz de la apertura (más alto = un destello más corto)' },
  { key: 'halo', min: 0, max: 1, step: 0.05, label: 'Derrame fuera de la tarjeta', hint: 'Cuánta luz se ve fuera del borde de la tarjeta (0 = nada)' },
]

// Su peso: cómo sale lanzado.
const WEIGHT_KNOBS: Knob<Key>[] = [
  { key: 'weight', min: 0.3, max: 8, step: 0.1, label: 'Peso', hint: 'Más pesado: sale menos lanzado y se balancea más lento' },
  { key: 'throw', min: 0, max: 80, step: 1, label: 'Lanzamiento hacia abajo (px)', hint: 'Qué tan lejos sale lanzado el botón hacia abajo al presionarlo (0 = nada)' },
  { key: 'kick', min: 0, max: 40, step: 0.5, label: 'Fuerza del lanzamiento', hint: 'Qué tan fuerte sale lanzado' },
  { key: 'openDelay', min: 0, max: 0.6, step: 0.01, label: 'Se abre después de (s)', hint: 'Primero sale lanzado el botón; la superficie sale este tiempo después de la presión' },
  { key: 'swingSpeed', min: 2, max: 40, step: 0.5, label: 'Velocidad del balanceo', hint: 'Qué tan rápido regresa' },
  { key: 'swingDamping', min: 0.05, max: 1, step: 0.01, label: 'Asentamiento', hint: 'Por debajo de 1 va y viene antes de quedarse quieto; más alto se apaga antes' },
]

// Su forma mientras crece.
const SHAPE_KNOBS: Knob<Key>[] = [
  { key: 'seed', min: 0, max: 1, step: 0.05, label: 'Empieza como', hint: '0: un círculo en el centro del botón. 1: la forma del propio botón' },
  { key: 'cornersFrom', min: 0, max: 0.95, step: 0.01, label: 'Redondo hasta', hint: 'Se mantiene redondo por completo hasta que el seguimiento llega aquí; sus propias esquinas vienen después' },
  { key: 'pinch', min: 0, max: 1.5, step: 0.05, label: 'Estrechamiento', hint: 'Cuánto más delgado se vuelve el vidrio mientras el lado largo va adelante (0 = nada)' },
]

// El camino de la tarjeta a su lugar.
const DROP_KNOBS: Knob<Key>[] = [
  { key: 'drop', min: -200, max: 200, step: 5, label: 'Cae desde (px)', hint: 'Mientras crece, la tarjeta va así de arriba de su lugar y luego baja a él (negativo: desde abajo; 0 = no cae)' },
  { key: 'dropDelay', min: 0, max: 0.8, step: 0.01, label: 'Cae después de (s)', hint: 'Cuánto después de la presión empieza a bajar' },
  { key: 'dropSpeed', min: 2, max: 40, step: 0.5, label: 'Velocidad de la caída', hint: 'Qué tan rápido baja' },
  { key: 'dropDamping', min: 0.3, max: 1, step: 0.01, label: 'Asentamiento de la caída', hint: 'Por debajo de 1 se pasa de su lugar y regresa' },
]

// El cierre como un movimiento propio (MORPH.closeSoft).
const CLOSE_SOFT_KNOB: Knob<Key> = { key: 'closeSpeed', min: 4, max: 40, step: 0.5, label: 'Cierre suave: velocidad', hint: 'Qué tan rápido regresa la superficie; frena al llegar' }
const CLOSE_FADE_KNOB: Knob<Key> = { key: 'closeFade', min: 0.02, max: 0.6, step: 0.01, label: 'Cierre suave: el contenido se va en (s)', hint: 'El contenido se desvanece así de rápido, antes que el vidrio (más bajo = antes)' }
const CLOSE_GLOW_KNOB: Knob<Key> = { key: 'closeGlowReach', min: 0.3, max: 3, step: 0.05, label: 'Cierre suave: luz sobre el botón', hint: 'Qué tan ancha es la luz de una elección una vez que llega al botón (× el alto del botón)' }
const CLOSE_KICK_KNOB: Knob<Key> = { key: 'closeKick', min: 0, max: 1.5, step: 0.05, label: 'Respuesta del botón', hint: 'Qué tan fuerte sale lanzado el botón una vez que la superficie regresó (0 = se queda quieto)' }

const GOOEY_KNOB: Knob<Key> = { key: 'softness', min: 0, max: 40, step: 1, label: 'Gooey: suavidad (px)', hint: 'Cuánto se funden la superficie y el botón donde se tocan' }

const KNOBS: Knob<Key>[] = [
  { key: 'openSpeed', min: 4, max: 40, step: 0.5, label: 'Velocidad de crecimiento', hint: 'Qué tan rápido crece el lado largo' },
  { key: 'openDamping', min: 0.3, max: 1, step: 0.01, label: 'Asentamiento del crecimiento', hint: 'Por debajo de 1 se pasa de la superficie y regresa' },
  { key: 'crossSpeed', min: 4, max: 40, step: 0.5, label: 'Otro lado: velocidad', hint: 'Qué tan rápido lo sigue el otro lado' },
  { key: 'crossDamping', min: 0.3, max: 1, step: 0.01, label: 'Otro lado: asentamiento', hint: 'Más bajo: se abre más antes de quedarse quieto' },
  { key: 'calmSpeed', min: 2, max: 30, step: 0.5, label: 'Velocidad del seguimiento', hint: 'Las esquinas, el esmerilado y el enfoque siguen a esta velocidad, sin rebote' },
  { key: 'frostFrom', min: 0, max: 0.95, step: 0.01, label: 'El botón cede: desde', hint: 'El vidrio transparente del botón empieza a volverse tarjeta aquí (0–1 del seguimiento)' },
  { key: 'frostTo', min: 0.05, max: 1, step: 0.01, label: 'El botón cede: hasta', hint: '…y ya es tarjeta por completo aquí' },
  { key: 'labelOut', min: 0.02, max: 1, step: 0.01, label: 'La etiqueta ya se fue en', hint: 'La etiqueta del botón ya se fue cuando la superficie salió así de lejos' },
  { key: 'labelBlur', min: 0, max: 12, step: 0.5, label: 'Desenfoque de la etiqueta (px)', hint: 'Qué tan suave se vuelve la etiqueta al irse' },
  { key: 'contentFade', min: 0.02, max: 1, step: 0.01, label: 'Aparición del contenido', hint: 'El contenido aparece con el seguimiento y se ve por completo en este punto (más bajo = antes)' },
  { key: 'contentBlur', min: 0, max: 16, step: 0.5, label: 'Desenfoque del contenido (px)', hint: 'Qué tan suave empieza el contenido; se enfoca con el seguimiento' },
  { key: 'zoom', min: 0, max: 1, step: 0.05, label: 'Escala del contenido', hint: '1: el contenido es tan pequeño como el vidrio. 0: de tamaño completo desde el principio, sólo recortado al vidrio' },
  { key: 'closeDelay', min: 0, max: 0.6, step: 0.01, label: 'Se cierra después de (s)', hint: 'Cuando se pide cerrar, la superficie se queda como está este tiempo antes de regresar' },
  { key: 'closePace', min: 0.5, max: 6, step: 0.1, label: 'Ritmo del cierre', hint: 'El cierre reproduce la apertura al revés, así de veces más rápido' },
]

const RATES = [1, 0.5, 0.25, 0.1]

const PANEL = {
  play: 'Reproducción',
  playNote: 'Frena el vidrio para ver la llegada cuadro por cuadro, o deja que se abra y se cierre solo mientras mueves las perillas.',
  speed: 'Velocidad',
  loop: 'Abrir y cerrar solo',
  options: 'Cómo se abre',
  subject: 'Componente',
  subjects: { popover: 'Popover', menu: 'Opciones' },
  from: 'Viene de',
  froms: { top: 'Arriba', bottom: 'Abajo' },
  fromNote: 'La prop `from`. Arriba: el botón sale lanzado hacia abajo y la tarjeta baja a su lugar. Abajo: al revés, la tarjeta sube a su lugar. Popover empieza desde abajo; el menú, desde arriba.',
  place: 'Se abre',
  places: { center: 'En el centro', edge: 'Desde el borde' },
  gooey: 'Que se fundan',
  gooeyNote: 'Apagado: la superficie y el botón son dos formas limpias. Encendido: se funden donde se tocan.',
  weight: 'Peso',
  weightNote: 'La presión lanza el botón un poco hacia abajo; luego la superficie sale de él, hacia su centro.',
  shape: 'Forma',
  content: 'Caída de la tarjeta',
  contentNote: 'La tarjeta baja a su lugar desde arriba, con suavidad, un momento después de la presión.',
  glow: 'Luz de la presión',
  glowNote: 'La luz que deja entrar una presión: crece con la tarjeta hasta cubrirla y luego se apaga. Es la de un control que se transforma (MORPH_GLOW) y se guarda aparte: afinarla aquí no cambia la del laboratorio de Select.',
  close: 'Cierre',
  closeNote: 'Apagado: la apertura se reproduce al revés, así que empieza lento y llega al botón a toda velocidad. Encendido: la superficie regresa con un resorte propio y frena al llegar; el botón no sale lanzado ni se ilumina.',
  closeSoft: 'Cierre suave',
  title: 'Llegada',
  copy: 'Copiar valores',
  copied: 'Copiado',
  reset: 'Restablecer',
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-morph-tuning-5'
const PLACE_STORE = 'glass-morph-place-2'
/** La luz, guardada como `{ wide, small }` (la forma de la del laboratorio de Select, en su propia clave). Aquí se afina `wide`, el juego que toma un botón de este tamaño. */
const GLOW_STORE = 'glass-morph-glow-1'

const FROM_STORE = 'glass-morph-from-2'
const SUBJECT_STORE = 'glass-morph-subject-1'

type Place = 'center' | 'edge'
const PLACES: Place[] = ['center', 'edge']
/** Por dónde llega la superficie a su lugar: la prop `from` de los componentes. */
type From = 'top' | 'bottom'
const FROMS: From[] = ['top', 'bottom']
/** Lo que hace cada componente cuando no se le pasa nada (el lugar del menú: el de su ejemplo de la documentación). */
const DEFAULTS: Record<'popover' | 'menu', { from: From; place: Place }> = { popover: { from: 'bottom', place: 'center' }, menu: { from: 'top', place: 'center' } }
/** Lo que se abre en el escenario: el Popover, o el Dropdown Menu de la documentación (su botón «Opciones»). */
type Subject = 'popover' | 'menu'
const SUBJECTS: Subject[] = ['popover', 'menu']

/** Una elección que sobrevive a una recarga. */
function useSaved<T extends string>(key: string, choices: readonly T[], initial: T) {
  const [value, setValue] = useState<T>(initial)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key) as T | null
      setValue(saved && choices.includes(saved) ? saved : initial)
    } catch {
      // No hay almacenamiento: queda la primera elección.
      setValue(initial)
    }
  }, [key, choices, initial])
  const choose = (next: T) => {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // No hay almacenamiento: la elección se aplica igual durante esta visita.
    }
  }
  return [value, choose] as const
}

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

/** Una fila de opciones, una presionada. */
function Choice<V extends string>({ label, options, names, value, onChange, wide = false }: { label: string; options: readonly V[]; names: Record<V, string>; value: V; onChange: (value: V) => void; wide?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span>{label}</span>
      <div className={wide ? 'grid grid-cols-2 gap-1' : 'flex flex-wrap gap-1'}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className="press rounded-md border border-border px-2 py-1 text-caption text-muted-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {names[option]}
          </button>
        ))}
      </div>
    </div>
  )
}

const link = 'text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground'

type TunerProps = {
  rate: number
  setRate: (rate: number) => void
  loop: boolean
  setLoop: (loop: boolean) => void
  place: Place
  setPlace: (place: Place) => void
  from: From
  setFrom: (from: From) => void
  subject: Subject
  setSubject: (subject: Subject) => void
}

function Tuner({ rate, setRate, loop, setLoop, place, setPlace, from, setFrom, subject, setSubject }: TunerProps) {
  const t = PANEL
  const [values, setValues] = useState({ ...MORPH_DEFAULTS })
  const [glow, setGlow] = useState({ ...GLOW_DEFAULTS })
  const [copied, setCopied] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
      const light = JSON.parse(localStorage.getItem(GLOW_STORE) ?? 'null')
      if (light?.wide) setGlow((v) => ({ ...v, ...light.wide }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])
  useEffect(() => {
    Object.assign(MORPH, values)
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  useEffect(() => {
    Object.assign(GLOW, glow)
    try {
      const light = JSON.parse(localStorage.getItem(GLOW_STORE) ?? 'null') ?? {}
      localStorage.setItem(GLOW_STORE, JSON.stringify({ ...light, wide: glow }))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [glow])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(MORPH, MORPH_DEFAULTS)
      Object.assign(GLOW, GLOW_DEFAULTS)
    },
    [],
  )

  const text = JSON.stringify({ component: subject, over: place, from, MORPH: values, GLOW: glow }, null, 2)
  const set = (key: Key, value: number) => setValues((v) => ({ ...v, [key]: value }))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }
  const heading = 'text-body-sm font-semibold'
  const note = 'text-caption text-muted-foreground'
  const resetButton = 'press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground'

  return (
    <aside data-glass-skip="" className="flex flex-col lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
        <h2 className={heading}>{t.play}</h2>
        <p className={note}>{t.playNote}</p>
        <div className="flex flex-col gap-1.5">
          <span>{t.speed}</span>
          <div className="flex flex-wrap gap-1">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={rate === r}
                onClick={() => setRate(r)}
                className="press rounded-md border border-border px-2 py-1 font-mono text-caption text-muted-foreground tabular-nums hover:text-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
              >
                {r}×
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center justify-between gap-2">
          <span>{t.loop}</span>
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} className="accent-brand" />
        </label>
        <hr className="border-border" />
        <div className="flex items-center justify-between">
          <h2 className={heading}>{t.options}</h2>
          <button
            type="button"
            onClick={() => {
              setValues({ ...MORPH_DEFAULTS })
              setPlace(DEFAULTS[subject].place)
              setFrom(DEFAULTS[subject].from)
            }}
            className={resetButton}
          >
            {t.reset}
          </button>
        </div>
        <Choice label={t.subject} options={SUBJECTS} names={t.subjects} value={subject} onChange={setSubject} wide />
        <Choice label={t.from} options={FROMS} names={t.froms} value={from} onChange={setFrom} wide />
        <p className="text-micro text-muted-foreground">
          <Inline text={t.fromNote} />
        </p>
        <Choice label={t.place} options={PLACES} names={t.places} value={place} onChange={setPlace} wide />
        <label className="flex items-center justify-between gap-2">
          <span>{t.gooey}</span>
          <input type="checkbox" checked={values.gooey > 0.5} onChange={(e) => set('gooey', e.target.checked ? 1 : 0)} className="accent-brand" />
        </label>
        <p className="text-micro text-muted-foreground">{t.gooeyNote}</p>
        {values.gooey > 0.5 && <Knobs knobs={[GOOEY_KNOB]} values={values} onChange={set} />}
        <hr className="border-border" />
        <div className="flex items-center justify-between">
          <h2 className={heading}>{t.glow}</h2>
          <button type="button" onClick={() => setGlow({ ...GLOW_DEFAULTS })} className={resetButton}>
            {t.reset}
          </button>
        </div>
        <p className={note}>{t.glowNote}</p>
        <Knobs knobs={GLOW_KNOBS} values={glow} onChange={(key, value) => setGlow((v) => ({ ...v, [key]: value }))} />
        <hr className="border-border" />
        <h2 className={heading}>{t.weight}</h2>
        <p className={note}>{t.weightNote}</p>
        <Knobs knobs={WEIGHT_KNOBS} values={values} onChange={set} />
        <hr className="border-border" />
        <h2 className={heading}>{t.shape}</h2>
        <Knobs knobs={SHAPE_KNOBS} values={values} onChange={set} />
        <hr className="border-border" />
        <h2 className={heading}>{t.content}</h2>
        <p className={note}>{t.contentNote}</p>
        <Knobs knobs={DROP_KNOBS} values={values} onChange={set} />
        <hr className="border-border" />
        <h2 className={heading}>{t.title}</h2>
        <p className={note}>
          Los cambios se aplican al momento: abre el popover para verlos. El botón y la tarjeta son los de Select; ésos se afinan en el{' '}
          <Link to={hrefOf('select-lab')} className={link}>
            laboratorio de Select
          </Link>
          .
        </p>
        <Knobs knobs={KNOBS} values={values} onChange={set} />
        <hr className="border-border" />
        <h2 className={heading}>{t.close}</h2>
        <label className="flex items-center justify-between gap-2">
          <span>{t.closeSoft}</span>
          <input type="checkbox" checked={values.closeSoft > 0.5} onChange={(e) => set('closeSoft', e.target.checked ? 1 : 0)} className="accent-brand" />
        </label>
        <p className="text-micro text-muted-foreground">{t.closeNote}</p>
        <Knobs knobs={values.closeSoft > 0.5 ? [CLOSE_SOFT_KNOB, CLOSE_FADE_KNOB, CLOSE_GLOW_KNOB] : [CLOSE_KICK_KNOB]} values={values} onChange={set} />
        <button type="button" onClick={copy} className="press mt-1 shrink-0 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
          {copied ? t.copied : t.copy}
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
  )
}

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando a 0 en su orilla. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

export default function PopoverLab() {
  const [open, setOpen] = useState(false)
  const [rate, setRate] = useState(1)
  const [loop, setLoop] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [subject, setSubject] = useSaved<Subject>(SUBJECT_STORE, SUBJECTS, 'popover')
  // Cada componente guarda sus propias elecciones y empieza desde las suyas.
  const [place, choosePlace] = useSaved<Place>(`${PLACE_STORE}-${subject}`, PLACES, DEFAULTS[subject].place)
  const [from, setFrom] = useSaved<From>(`${FROM_STORE}-${subject}`, FROMS, DEFAULTS[subject].from)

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
    const id = setInterval(() => setOpen((o) => !o), 1500 / rate)
    return () => clearInterval(id)
  }, [loop, rate])

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[minmax(0,1fr)_18rem]`}>
      <div className="flex min-w-0 flex-col gap-5 pt-6 lg:min-h-[calc(100dvh-4rem)] lg:pb-6">
        <LabHead lab="popover-lab" />
        {/* El escenario: lo único que el vidrio dobla. El botón a 256 px de arriba, con lugar para un popover que se abre a su alrededor. */}
        <section aria-label="Escenario" className="relative isolate flex min-h-[600px] flex-1 items-start justify-center overflow-hidden rounded-2xl bg-stage px-4 pt-64">
          {/* La cuadrícula fina de la demo Press, centrada en el botón (24 px hasta su centro). */}
          <div aria-hidden className="absolute top-[280px] left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
            {Array.from({ length: COLS * ROWS }, (_, i) => (
              <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
                <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
                <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
              </span>
            ))}
          </div>
          {/* Mientras se abre y se cierra solo, presionar una perilla no debe cerrarlo. */}
          {subject === 'menu' ? (
            <GlassDropdownMenu over={place} from={from} open={open} onOpenChange={(next: boolean) => !loop && setOpen(next)}>
              <GlassDropdownMenuTrigger className="h-12 px-6 text-[15px]">
                {STAGE.menu}
                <HugeiconsIcon icon={ChevronDownIcon} className="opacity-60" />
              </GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent>
                {STAGE.actions.map((label, i) => (
                  <GlassDropdownMenuItem key={label}>
                    <HugeiconsIcon icon={ACTION_ICONS[i]} />
                    {label}
                  </GlassDropdownMenuItem>
                ))}
                <GlassDropdownMenuSeparator />
                <GlassDropdownMenuItem destructive>
                  <HugeiconsIcon icon={Delete02Icon} />
                  {STAGE.remove}
                </GlassDropdownMenuItem>
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          ) : (
            <GlassPopover from={from} open={open} onOpenChange={(next: boolean) => !loop && setOpen(next)} dismissible={!loop}>
              <GlassPopoverTrigger>
                <HugeiconsIcon icon={AlarmClockIcon} />
                {picked === null ? STAGE.trigger : STAGE.times[picked]}
              </GlassPopoverTrigger>
              <GlassPopoverContent over={place}>
                <GlassPopoverTitle>{STAGE.title}</GlassPopoverTitle>
                <GlassPopoverDescription>{STAGE.description}</GlassPopoverDescription>
                <div className="flex flex-col gap-1.5">
                  {STAGE.times.map((label, i) => (
                    <GlassPopoverClose key={label} className="justify-start px-4" onClick={() => setPicked(i)}>
                      <HugeiconsIcon icon={ICONS[i]} />
                      {label}
                    </GlassPopoverClose>
                  ))}
                </div>
              </GlassPopoverContent>
            </GlassPopover>
          )}
        </section>
      </div>
      <Tuner
        rate={rate}
        setRate={setRate}
        loop={loop}
        setLoop={setLoop}
        place={place}
        setPlace={choosePlace}
        from={from}
        setFrom={setFrom}
        subject={subject}
        setSubject={(next) => {
          setOpen(false)
          setSubject(next)
        }}
      />
    </div>
  )
}

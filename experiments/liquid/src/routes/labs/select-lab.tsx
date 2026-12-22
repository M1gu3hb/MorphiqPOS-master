import { HugeiconsIcon } from '@hugeicons/react'
import { EllipsisIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { GLOW, GLOW_SMALL, GOOEY } from '@/components/liquid-glass/engine'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { column } from '@/site/chrome'
import { keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// Los valores propios del kit, aparte de lo que cambian las perillas.
const GLASS_SELECT_TUNING = GOOEY
const GLASS_SELECT_DEFAULTS = { ...GOOEY }
const GLOW_DEFAULTS = { ...GLOW }
const GLOW_SMALL_DEFAULTS = { ...GLOW_SMALL }

// El prototipo de GlassSelect sobre UI SDK: el popup pegajoso (GOOEY en engine.ts) y la luz que deja entrar una
// presión (GLOW y GLOW_SMALL). Del sitio original (src/routes/{-$locale}/select-lab.tsx), en español; allá sólo
// existía en desarrollo. A diferencia de allá, al salir del laboratorio vuelven los valores propios del kit (como
// en los demás laboratorios): aquí todo el sitio es una sola página, y la luz afinada no debe seguir en las otras.

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con abrir este laboratorio con `?pump` en la URL.
if (typeof window !== 'undefined' && keyOf(window.location.pathname) === 'select-lab' && window.location.search.includes('pump')) {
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

const T = {
  label: 'Tueste',
  placeholder: 'Elige un tueste',
  selected: 'Seleccionado',
  none: 'nada todavía',
  options: ['Claro', 'Medio', 'Oscuro', 'Espresso', 'Descafeinado (agotado)'],
  dots: { tinted: 'Más opciones (vidrio teñido)', clear: 'Más opciones (vidrio transparente)' },
}

const VALUES = ['light', 'medium', 'dark', 'espresso', 'decaf']

type Key = keyof typeof GLASS_SELECT_TUNING
type Knob<K extends string> = { key: K; min: number; max: number; step: number; label: string; hint: string }

// Cada perilla: su rango y qué hace.
const KNOBS: Knob<Key>[] = [
  { key: 'weight', min: 0.3, max: 6, step: 0.1, label: 'Peso', hint: 'Más pesado: sale menos lanzado y se balancea más lento' },
  { key: 'kick', min: 0, max: 80, step: 1, label: 'Sacudida al romperse', hint: 'La fuerza de la sacudida cuando se rompe el cuello' },
  { key: 'recoilDamping', min: 0.05, max: 1, step: 0.01, label: 'Asentamiento', hint: 'Más alto: el bamboleo se apaga antes' },
  { key: 'recoilSpeed', min: 4, max: 40, step: 0.5, label: 'Velocidad del bamboleo', hint: 'Qué tan rápido va y viene' },
  { key: 'panelJolt', min: 0, max: 16, step: 0.5, label: 'Lanzamiento de la lista (px)', hint: 'Qué tan lejos sale lanzada la lista' },
  { key: 'triggerJolt', min: 0, max: 12, step: 0.5, label: 'Lanzamiento del botón (px)', hint: 'Qué tan lejos sale lanzado el botón' },
  { key: 'snapSpeed', min: 1, max: 12, step: 0.1, label: 'Velocidad del corte', hint: 'Más bajo: el cuello se adelgaza más despacio' },
  { key: 'detachAt', min: 0.1, max: 0.95, step: 0.01, label: 'Se suelta en', hint: 'Qué tan abierta está la lista antes de que el cuello empiece a adelgazarse' },
  { key: 'neckSoftness', min: 14, max: 90, step: 1, label: 'Suavidad del cuello (px)', hint: 'Qué tan grueso y pegajoso es el puente' },
  { key: 'neckPull', min: 0, max: 11, step: 0.5, label: 'Tirón del cuello (px)', hint: 'Cuánto se inclina la lista de vuelta hacia el botón' },
  { key: 'triggerSag', min: 0, max: 6, step: 0.1, label: 'Caída del botón (px)', hint: 'Cuánto se hunde el botón mientras siguen unidos' },
  { key: 'openSpeed', min: 3, max: 24, step: 0.5, label: 'Velocidad de apertura', hint: 'Qué tan rápido se abre la lista' },
  { key: 'openDamping', min: 0.3, max: 1, step: 0.01, label: 'Asentamiento al abrir', hint: 'Por debajo de 1 la lista se pasa al llegar' },
  { key: 'closeSpeed', min: 4, max: 30, step: 0.5, label: 'Velocidad de cierre', hint: 'La apertura se reproduce al revés; igual a «Velocidad de apertura» = el mismo ritmo' },
  { key: 'itemsAt', min: 0.3, max: 0.99, step: 0.01, label: 'La lista empieza en', hint: 'Qué tan abierto está el panel cuando aparece la primera opción' },
  { key: 'itemsGap', min: 0, max: 0.25, step: 0.005, label: 'Retraso entre opciones (s)', hint: 'La espera antes de cada opción siguiente' },
  { key: 'itemsFade', min: 0.02, max: 0.6, step: 0.01, label: 'Aparición de una opción (s)', hint: 'Lo que tarda una opción en aparecer' },
]

// La luz que deja entrar una presión.
const GLOW_KNOBS: Knob<keyof typeof GLOW>[] = [
  { key: 'amount', min: 0, max: 6, step: 0.05, label: 'Fuerza', hint: 'Cuánto ilumina el vidrio una sola presión' },
  { key: 'stack', min: 1, max: 6, step: 0.5, label: 'Presiones que se suman', hint: 'Las presiones rápidas se suman, hasta este número como máximo' },
  { key: 'select', min: 0, max: 1.5, step: 0.05, label: 'Elección en la lista', hint: 'Una elección ilumina la lista con esta parte de una presión (0 = nada)' },
  { key: 'selectReach', min: 0.1, max: 3, step: 0.05, label: 'Elección: alcance', hint: 'Tamaño de la luz de una elección al principio (× el alto del botón)' },
  { key: 'selectSpread', min: 0, max: 3, step: 0.05, label: 'Elección: expansión', hint: 'Cuánto se ensancha la luz de una elección mientras se apaga (× el alto)' },
  { key: 'selectLeave', min: 0, max: 0.95, step: 0.05, label: 'Elección: se va en', hint: 'La luz ya se fue cuando la lista ha vuelto hasta aquí (más alto = antes)' },
  { key: 'reach', min: 0.1, max: 3, step: 0.05, label: 'Alcance', hint: 'Tamaño de la luz al principio (× el alto del botón)' },
  { key: 'spread', min: 0, max: 3, step: 0.05, label: 'Expansión', hint: 'Cuánto se ensancha mientras se apaga (× el alto)' },
  { key: 'spreadSpeed', min: 1, max: 30, step: 0.5, label: 'Velocidad de expansión', hint: 'Qué tan rápido se ensancha' },
  { key: 'hold', min: 0, max: 1, step: 0.01, label: 'Sostener (s)', hint: 'Un toque rápido se queda encendido al menos este tiempo' },
  { key: 'riseSpeed', min: 2, max: 60, step: 1, label: 'Velocidad de encendido', hint: 'Qué tan rápido sube la luz' },
  { key: 'fadeSpeed', min: 1, max: 30, step: 0.5, label: 'Velocidad de apagado', hint: 'Qué tan rápido se apaga una presión (más bajo = una cola más larga)' },
  { key: 'cover', min: 0, max: 2, step: 0.05, label: 'Apertura: cobertura', hint: 'La luz de la apertura termina así de ancha (× la diagonal de la lista); 0 la deja donde se presionó' },
  { key: 'coverUntil', min: 0, max: 1, step: 0.01, label: 'Apertura: se suelta en', hint: 'La luz sigue encendida hasta que la lista está así de abierta' },
  { key: 'coverFadeSpeed', min: 1, max: 40, step: 0.5, label: 'Apertura: velocidad de apagado', hint: 'Qué tan rápido se apaga la luz de la apertura (más alto = un destello más corto)' },
  { key: 'halo', min: 0, max: 1, step: 0.05, label: 'Derrame fuera de la lista', hint: 'Cuánta luz se ve fuera del borde de la lista (0 = nada)' },
]

// Sólo para controles pequeños (un botón de ícono): ahí, el puente hacia la lista.
const SMALL_KNOBS: Knob<Key>[] = [
  { key: 'smallNeckSoftness', min: 4, max: 90, step: 1, label: 'Suavidad del cuello (px)', hint: 'Qué tan grueso y pegajoso es el puente, en botones pequeños' },
  { key: 'smallEdgeFade', min: 0, max: 1, step: 0.01, label: 'Desvanecido del borde lejano', hint: '0: el borde lejano se hincha con el puente (una cresta). 1: conserva su propia línea' },
  { key: 'smallEdgeReach', min: 0.05, max: 1, step: 0.01, label: 'Alcance del desvanecido', hint: 'Qué tan adentro del borde lejano vuelve la suavidad (× el alto)' },
  { key: 'smallNeck', min: 0, max: 2, step: 0.05, label: 'Ancho del cuello, al principio', hint: 'El cuello nunca es más delgado que esto × el alto' },
  { key: 'smallNeckWide', min: 0, max: 3, step: 0.05, label: 'Ancho del cuello, ya reunido', hint: 'El mismo mínimo, una vez que el puente se ha reunido' },
]

const PANEL = {
  title: 'Movimiento',
  glow: 'Luz · botones anchos',
  glowNote: 'La luz que deja entrar una presión, en el Select. Presiona el botón, elige una opción y vuelve a presionar rápido.',
  glowSmall: 'Luz · botones pequeños',
  glowSmallNote: 'La misma luz en un solo ícono o en una etiqueta de unas cinco letras: los tres puntos.',
  fromWide: 'Copiar la luz de los botones anchos',
  small: 'Botones pequeños',
  smallNote: 'Sólo para un solo ícono o una etiqueta de unas cinco letras. Abre los tres puntos para verlos.',
  copy: 'Copiar valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  note: 'Los cambios se aplican al momento. Abre el Select para verlos.',
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-select-tuning-2'
const GLOW_STORE = 'glass-glow-tuning-7'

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

function Tuner() {
  const t = PANEL
  const [values, setValues] = useState({ ...GLASS_SELECT_DEFAULTS })
  const [glow, setGlow] = useState({ ...GLOW_DEFAULTS })
  const [glowSmall, setGlowSmall] = useState({ ...GLOW_SMALL_DEFAULTS })
  const [copied, setCopied] = useState(false)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
      const light = JSON.parse(localStorage.getItem(GLOW_STORE) ?? 'null')
      if (light?.wide) setGlow((v) => ({ ...v, ...light.wide }))
      if (light?.small) setGlowSmall((v) => ({ ...v, ...light.small }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])
  useEffect(() => {
    Object.assign(GLASS_SELECT_TUNING, values)
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  useEffect(() => {
    Object.assign(GLOW, glow)
    Object.assign(GLOW_SMALL, glowSmall)
    try {
      localStorage.setItem(GLOW_STORE, JSON.stringify({ wide: glow, small: glowSmall }))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [glow, glowSmall])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(GLASS_SELECT_TUNING, GLASS_SELECT_DEFAULTS)
      Object.assign(GLOW, GLOW_DEFAULTS)
      Object.assign(GLOW_SMALL, GLOW_SMALL_DEFAULTS)
    },
    [],
  )

  const text = JSON.stringify({ GOOEY: values, GLOW: glow, GLOW_SMALL: glowSmall }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }
  // Cada panel restablece sus propios grupos.
  const pick = (keys: Key[]) => Object.fromEntries(keys.map((k) => [k, GLASS_SELECT_DEFAULTS[k]]))
  const resetSmall = () => {
    setGlowSmall({ ...GLOW_SMALL_DEFAULTS })
    setValues((v) => ({ ...v, ...pick(SMALL_KNOBS.map((k) => k.key)) }))
  }
  const resetWide = () => {
    setGlow({ ...GLOW_DEFAULTS })
    setValues((v) => ({ ...v, ...pick(KNOBS.map((k) => k.key)) }))
  }
  // En pantalla ancha, uno a cada lado del escenario (más angostos por debajo de xl, para que el select quepa
  // entre los dos); en tableta, lado a lado bajo el escenario; en un teléfono, uno debajo del otro.
  const aside = 'flex flex-col lg:sticky lg:top-16 lg:row-start-1 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6'
  const panel = 'flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain'
  const resetButton = 'press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground'

  return (
    <>
      {/* Los botones pequeños, a la izquierda: su luz y su puente. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-1`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{t.glowSmall}</h2>
            <button type="button" onClick={resetSmall} className={resetButton}>
              {t.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{t.glowSmallNote}</p>
          {/* La luz de los botones anchos, como está en el otro panel, pasada a los pequeños. */}
          <button type="button" onClick={() => setGlowSmall({ ...glow })} className="press shrink-0 rounded-md border border-border px-3 py-1.5 text-caption hover:bg-muted">
            {t.fromWide}
          </button>
          <Knobs knobs={GLOW_KNOBS} values={glowSmall} onChange={(key, value) => setGlowSmall((v) => ({ ...v, [key]: value }))} />
          <hr className="border-border" />
          <h2 className="text-body-sm font-semibold">{t.small}</h2>
          <p className="text-caption text-muted-foreground">{t.smallNote}</p>
          <Knobs knobs={SMALL_KNOBS} values={values} onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))} />
        </div>
      </aside>
      {/* Los botones anchos y el movimiento que comparten todos los tamaños, a la derecha. */}
      <aside data-glass-skip="" className={`${aside} lg:col-start-3`}>
        <div className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{t.glow}</h2>
            <button type="button" onClick={resetWide} className={resetButton}>
              {t.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{t.glowNote}</p>
          <Knobs knobs={GLOW_KNOBS} values={glow} onChange={(key, value) => setGlow((v) => ({ ...v, [key]: value }))} />
          <hr className="border-border" />
          <h2 className="text-body-sm font-semibold">{t.title}</h2>
          <p className="text-caption text-muted-foreground">{t.note}</p>
          <Knobs knobs={KNOBS} values={values} onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))} />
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
    </>
  )
}

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando a 0 en su orilla. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

export default function SelectLab() {
  const [value, setValue] = useState<string | null>(null)
  const options = VALUES.map((v, i) => ({ value: v, label: T.options[i], disabled: v === 'decaf' }))
  const picked = options.find((o) => o.value === value)?.label ?? T.none

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[14rem_minmax(0,1fr)_14rem] lg:pb-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]`}>
      <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-col gap-5 pt-6 md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pb-6">
        <LabHead lab="select-lab" />
        {/* El escenario: lo único que el vidrio dobla. */}
        <section aria-label="Escenario" className="@container relative isolate flex min-h-[560px] flex-1 flex-col items-center overflow-hidden rounded-2xl bg-stage px-4 pt-36 pb-16">
          {/* Con los tres puntos a su lado, el par queda centrado (el select, 80 px a la derecha), para que sus
              menús no se salgan del escenario. */}
          <div className="relative flex flex-col gap-4 @xl:ml-40">
            {/* La cuadrícula fina de la demo Press, centrada en el botón (28 px de etiqueta arriba, 24 px hasta su centro). */}
            <div aria-hidden className="absolute top-[52px] left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
              {Array.from({ length: COLS * ROWS }, (_, i) => (
                <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
                  <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
                  <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
                </span>
              ))}
            </div>
            {/* Un control pequeño: los tres puntos de una barra de herramientas, en blanco y transparente. Junto al
                select cuando el escenario es ancho; arriba de él donde no hay lugar a su lado. */}
            <div className="absolute bottom-[calc(100%+1.5rem)] left-1/2 flex -translate-x-1/2 gap-3 @xl:top-7 @xl:right-[calc(100%+1.5rem)] @xl:bottom-auto @xl:left-auto @xl:translate-x-0">
              {(['tinted', 'clear'] as const).map((material) => (
                <GlassDropdownMenu key={material}>
                  <GlassButtonGroup material={material} size="lg">
                    <GlassDropdownMenuTrigger asChild>
                      <GlassButtonGroupItem aria-label={T.dots[material]} className="px-0">
                        <HugeiconsIcon icon={EllipsisIcon} />
                      </GlassButtonGroupItem>
                    </GlassDropdownMenuTrigger>
                  </GlassButtonGroup>
                  <GlassDropdownMenuContent>
                    {T.options.slice(0, 4).map((label) => (
                      <GlassDropdownMenuItem key={label}>{label}</GlassDropdownMenuItem>
                    ))}
                  </GlassDropdownMenuContent>
                </GlassDropdownMenu>
              ))}
            </div>
            <GlassSelect label={T.label} placeholder={T.placeholder} options={options} value={value} onValueChange={setValue} name="roast" />
            <p className="text-sm text-muted-foreground" data-testid="picked">
              {T.selected}: {picked}
            </p>
          </div>
        </section>
      </div>
      <Tuner />
    </div>
  )
}

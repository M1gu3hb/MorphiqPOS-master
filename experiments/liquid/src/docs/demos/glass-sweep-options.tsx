import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { sweepFrom, sweepPage, type SweepFrom } from '@/components/liquid-glass/glass-sweep'

// Juegos de cuatro para empezar, cada uno leído de la parte trasera de la ola a su frente.
// `null` es la paleta propia del kit.
const SETS: { name: string; colors: string[] | null }[] = [
  { name: 'Kit', colors: null },
  { name: 'Verde', colors: ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc'] },
  { name: 'Océano', colors: ['#18c8ff', '#2f6bff', '#5b3dff', '#19e0c4'] },
  { name: 'Atardecer', colors: ['#ffc233', '#ff7a2f', '#ff3d6e', '#b45cff'] },
  { name: 'Caramelo', colors: ['#ff5ac8', '#ffc233', '#30d5ff', '#8a5cff'] },
  { name: 'Monocromo', colors: ['#f0f0f5', '#b9bcc8', '#f0f0f5', '#8f93a3'] },
]
/** Lo que muestran los cuatro campos mientras está activa la paleta del kit: sus propios colores, aproximados. */
const KIT = ['#35d6f2', '#2f7dff', '#5a4bff', '#9a4dff']
const same = (a: string[] | null, b: string[] | null) => (a && b ? a.join() === b.join() : a === b)

const COLS = 13
const ROWS = 9

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Elige de dónde viene la ola y de qué color es, y luego reprodúcela: lo que ves es lo que te dan
// `from` y `colors`. La ola dobla y desenfoca la página a su paso y deja su color en los bordes.
// Un lado de la pantalla manda un frente a través de ella; Botón (`center`) abre un anillo desde
// debajo del botón, y la página se inclina hacia el mismo lugar de donde viene la ola.
// Un juego llena los cuatro colores, y cada uno de los cuatro se puede cambiar: se leen de la
// parte trasera de la ola a su frente (profundo, vivo, claro, pálido). Kit es la paleta propia del
// kit (`colors: null`).
// La línea bajo el botón es la llamada tal como queda, lista para copiar.
// Detrás del botón, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en él: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [from, setFrom] = useState<SweepFrom>('top')
  const [colors, setColors] = useState(SETS[2].colors)
  const [turned, setTurned] = useState(false)
  const turning = useRef(false)

  const play = (button: Element) => {
    if (turning.current) return
    turning.current = true
    const work = new Promise((done) => setTimeout(done, 300))
    const change = () => {
      turning.current = false
      flushSync(() => setTurned((was) => !was))
    }
    if (!sweepPage({ ...sweepFrom(button, from), colors, work, change })) work.then(change)
  }

  return (
    // Tres filas, las dos de afuera igual de altas: el botón queda en el centro de la cuadrícula.
    <div className="relative isolate grid h-[27rem] w-full max-w-xl grid-rows-[1fr_auto_1fr] justify-items-center text-neutral-900 dark:text-white">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <div className="flex flex-col items-center justify-end gap-3 pb-6">
        <GlassTabs
          aria-label="De dónde viene la ola"
          size="sm"
          value={from}
          onValueChange={setFrom}
          options={[
            { value: 'top', label: 'Arriba' },
            { value: 'bottom', label: 'Abajo' },
            { value: 'left', label: 'Izquierda' },
            { value: 'right', label: 'Derecha' },
            { value: 'center', label: 'Botón' },
          ]}
        />
        <div role="group" aria-label="Colores" className="flex max-w-[13rem] flex-wrap justify-center gap-1 sm:max-w-none">
          {SETS.map((set) => {
            const on = same(colors, set.colors)
            return (
              <button
                key={set.name}
                type="button"
                aria-pressed={on}
                onClick={() => setColors(set.colors)}
                className={`h-7 rounded-full px-3 text-xs font-medium transition-colors ${on ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-black/[0.05] text-neutral-600 hover:text-neutral-900 dark:bg-white/[0.08] dark:text-neutral-400 dark:hover:text-white'}`}
              >
                {set.name}
              </button>
            )
          })}
        </div>
        {/* Los cuatro colores de la ola, de su parte trasera a su frente. Cada uno se puede cambiar. */}
        <div className="flex h-9 items-center gap-2">
          {(colors ?? KIT).map((color, i) => (
            <input
              key={i}
              type="color"
              aria-label={`Color ${i + 1}`}
              value={color}
              onChange={(event) => setColors((colors ?? KIT).map((was, j) => (j === i ? event.target.value : was)))}
              className="size-9 cursor-pointer rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
            />
          ))}
        </div>
      </div>
      <GlassButton size="lg" onClick={(event) => play(event.currentTarget)}>
        {turned ? 'Regresar' : 'Reproducir'}
      </GlassButton>
      <div className="flex flex-col items-center gap-3 px-4 pt-6 text-center">
        <p className="text-sm font-medium">{turned ? 'Página dos' : 'Página uno'}</p>
        <code className="max-w-full font-mono text-xs break-words text-neutral-600 dark:text-neutral-400">
          sweepPage({'{'} ...sweepFrom(button, '{from}'), colors: {colors ? `['${colors.join("', '")}']` : 'null'}, work, change {'}'})
        </code>
      </div>
    </div>
  )
}

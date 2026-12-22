import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { CheckIcon, CloudIcon, CopyIcon, NavigationIcon, RotateCcwIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { GlassCard, GlassLayer, type GlassOptics } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog'

import { Inline, column } from './chrome'
import { setTheme, useTheme, type Theme } from './theme'

// El vidrio de GlassCard en perillas, como el panel del shader de referencia (/liquid/tune). Se afina a ojo
// sobre la demo de la tarjeta, se copian los valores y se vuelven los valores fijos de la tarjeta. Los colores
// se guardan por tema; todo lo demás es compartido. Del sitio original (src/site/glass-tuner.tsx), en español;
// allá sólo existía en desarrollo.
// Tres vistas. Lente: el «As a lens» de Glisse (github.com/0kzh/glisse, MIT), un vidrio redondo que se arrastra
// sobre una imagen con las mismas seis perillas, dibujado por el motor del kit con su curvatura de bisel
// (`bendMode: 'bezel'`, la fórmula de Glisse). Card: dos escenarios sobre el mismo fondo, la tarjeta de hoy
// arriba (antes) y la afinación abajo (después), con el vidrio de Glisse como preajustes. Dialog: el GlassDialog
// de verdad, abierto dentro de un marco sobre una página de texto, con una afinación propia y su oscurecido.

type Tone = { tint: string; tintAlpha: number; border: string; borderAlpha: number; shine: number }
type Tuning = {
  light: Tone
  dark: Tone
  borderWidth: number
  frostedRadius: number
  frostedOverlay: number
  frostEdge: number
  saturation: number
  clearBlur: number
  clearBlurEdge: number
  /** Cómo se dobla el borde: hacia el centro (el de la tarjeta), a lo largo del borde (el de un botón) o como el bisel de Glisse. */
  bendMode: 'radial' | 'edge' | 'bezel'
  zoom: number
  refract: number
  bendDepth: number
  bendCurve: number
  dispersion: number
  magnify: number
  lighting: number
  rim: number
  rimWidth: number
  bevel: number
  fresnel: number
  inner: number
  reflection: number
  caustic: number
  cursorLight: boolean
  shadow: number
  shadowSoftness: number
  shadowOffset: number
}
type Num = Exclude<keyof Tuning, 'light' | 'dark' | 'cursorLight' | 'bendMode'>

/** El aspecto de hoy: lo que dibuja GlassCard sin afinar nada. */
const DEFAULTS: Tuning = {
  light: { tint: '#ffffff', tintAlpha: 0.85, border: '#000000', borderAlpha: 0.08, shine: 0 },
  dark: { tint: '#282828', tintAlpha: 0.62, border: '#ffffff', borderAlpha: 0.08, shine: 0 },
  borderWidth: 0.5,
  frostedRadius: 6,
  frostedOverlay: 1,
  frostEdge: 1,
  saturation: 1.5,
  clearBlur: 0.35,
  clearBlurEdge: 2.2,
  bendMode: 'radial',
  zoom: 1,
  refract: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
  magnify: 0,
  lighting: 0,
  rim: 1,
  rimWidth: 1,
  bevel: 1,
  fresnel: 1,
  inner: 1,
  reflection: 1,
  caustic: 1,
  cursorLight: false,
  shadow: 1,
  shadowSoftness: 1,
  shadowOffset: 1,
}

// El vidrio de Glisse sobre una imagen (allá, src/styles.css y src/internal/optics.ts), tal como lee sus propios
// ajustes, para las tarjetas del escenario (176 px de alto):
// - Tinte: `--lg-glass`, blanco a 0.6 en una página clara y rgb(40 40 40) a 0.62 en una oscura.
// - Esmerilado: `blur(16px) saturate(1.5)` en el vidrio normal, 3 px en el vidrio de los controles.
// - Curvatura: un bisel de 0.3 del lado corto, 36 px como máximo (0.41 de la mitad de una tarjeta de 176 px),
//   doblado por 2 (el tirón en la orilla misma es la mitad de eso, 36 px), con los colores separados por 0.6.
// - Borde: una luz blanca a 0.3 (0.13 en oscuro) sobre una línea de 0.5 px a 0.08, negra o blanca.
const GLISSE: Partial<Tuning> = {
  light: { tint: '#ffffff', tintAlpha: 0.6, border: '#000000', borderAlpha: 0.08, shine: 0.3 },
  dark: { tint: '#282828', tintAlpha: 0.62, border: '#ffffff', borderAlpha: 0.08, shine: 0.13 },
  borderWidth: 0.5,
  frostedOverlay: 1,
  frostEdge: 1,
  saturation: 1.5,
  bendMode: 'bezel',
  refract: 2,
  bendDepth: 0.41,
  dispersion: 0.6,
  zoom: 1,
  magnify: 0,
}
/** El vidrio de la tarjeta antes de 2.2.1: un tinte y un esmerilado más pesados, una curvatura ancha y honda, una línea blanca. */
const PREVIOUS: Tuning = {
  ...DEFAULTS,
  light: { tint: '#ffffff', tintAlpha: 0.7, border: '#ffffff', borderAlpha: 0.6, shine: 0 },
  dark: { tint: '#000000', tintAlpha: 0.7, border: '#ffffff', borderAlpha: 0.25, shine: 0 },
  borderWidth: 1.3,
  frostedRadius: 10,
  saturation: 1,
  bendDepth: 1.35,
  bendCurve: 9.75,
}
type PresetId = 'today' | 'previous' | 'regular' | 'control'
const PRESETS: { id: PresetId; label: string; tuning: Tuning }[] = [
  { id: 'today', label: 'Actual', tuning: DEFAULTS },
  { id: 'previous', label: 'Antes de 2.2.1', tuning: PREVIOUS },
  { id: 'regular', label: 'Glisse · Regular', tuning: { ...DEFAULTS, ...GLISSE, frostedRadius: 32 } },
  { id: 'control', label: 'Glisse · Predeterminado', tuning: { ...DEFAULTS, ...GLISSE, frostedRadius: 6 } },
]

// Cambia de nombre cuando cambian los valores de fábrica, para que no regresen valores guardados para el aspecto viejo.
const STORE = 'liquid-glass-tuner-card-7'

// El «As a lens» de Glisse (allá, site/src/pages/pages.tsx y site/src/examples/lens.tsx): los mismos seis
// ajustes, con sus rangos, pasos y valores iniciales.
type LensKey = 'size' | 'depth' | 'bend' | 'dispersion' | 'zoom' | 'blur'
type LensTuning = Record<LensKey, number>
const LENS: { key: LensKey; label: string; min: number; max: number; step: number; from: number; digits: number }[] = [
  { key: 'size', label: 'Tamaño', min: 80, max: 240, step: 2, from: 150, digits: 0 },
  { key: 'depth', label: 'Profundidad', min: 0.05, max: 1, step: 0.01, from: 0.55, digits: 2 },
  { key: 'bend', label: 'Curvatura', min: -1, max: 3, step: 0.05, from: 1.7, digits: 2 },
  { key: 'dispersion', label: 'Dispersión', min: 0, max: 3, step: 0.05, from: 1.4, digits: 2 },
  { key: 'zoom', label: 'Aumento', min: 1, max: 2, step: 0.01, from: 1.29, digits: 2 },
  { key: 'blur', label: 'Esmerilado', min: 0, max: 12, step: 0.5, from: 0, digits: 1 },
]
const LENS_DEFAULTS = Object.fromEntries(LENS.map((l) => [l.key, l.from])) as LensTuning
const LENS_STORE = 'liquid-glass-tuner-lens'
const VIEW_STORE = 'liquid-glass-tuner-view'
type View = 'lens' | 'card' | 'dialog'
const VIEWS: View[] = ['lens', 'card', 'dialog']
// La afinación propia del diálogo. El panel de hoy: el vidrio de cada superficie que se abre sobre la página
// (PANE en glass-dialog.tsx, CARD en glass-popup.tsx): un esmerilado más pesado y una curvatura pegada al borde.
const DIALOG_DEFAULTS: Tuning = {
  ...DEFAULTS,
  light: { tint: '#ffffff', tintAlpha: 0.6, border: '#000000', borderAlpha: 0.08, shine: 0 },
  dark: { tint: '#000000', tintAlpha: 0.6, border: '#ffffff', borderAlpha: 0.79, shine: 0 },
  borderWidth: 0.3,
  frostedRadius: 20.5,
  frostedOverlay: 0.89,
  frostEdge: 1.15,
  bendDepth: 0.7,
  bendCurve: 12,
}
const DIALOG_PRESETS: typeof PRESETS = [
  { id: 'today', label: 'Actual', tuning: DIALOG_DEFAULTS },
  { id: 'control', label: 'Card', tuning: DEFAULTS },
  { id: 'previous', label: 'Card antes de 2.2.1', tuning: PREVIOUS },
]
const DIALOG_STORE = 'liquid-glass-tuner-dialog-3'
const DIM = 0.3

type Control = { key: Num; label: string; min: number; max: number; step: number; digits?: number; hint?: string | ((t: Tuning) => string) }
type Section = { id: 'frost' | 'refraction' | 'light' | 'shadow'; title: string; note?: string; controls: Control[] }

// Las etiquetas siguen los nombres del panel de referencia; las notas dicen qué hace cada grupo.
const SECTIONS: Section[] = [
  {
    id: 'frost',
    title: 'Esmerilado',
    note: 'El radio es el de la referencia: el desenfoque es la mitad. El desenfoque claro sólo se ve donde el esmerilado no cubre (cobertura menor que 1, o radio 0).',
    controls: [
      { key: 'frostedRadius', label: 'Radio del esmerilado', min: 0, max: 40, step: 0.5, digits: 1, hint: (t) => `desenfoque ${(t.frostedRadius / 2).toFixed(1)} px` },
      { key: 'frostedOverlay', label: 'Cobertura del esmerilado', min: 0, max: 1, step: 0.01 },
      { key: 'frostEdge', label: 'Esmerilado del borde', min: 0.1, max: 3, step: 0.05, hint: '×' },
      { key: 'saturation', label: 'Saturación', min: 0, max: 2.5, step: 0.05 },
      { key: 'clearBlur', label: 'Desenfoque claro · centro', min: 0, max: 6, step: 0.05, hint: 'mip' },
      { key: 'clearBlurEdge', label: 'Desenfoque claro · borde', min: 0, max: 6, step: 0.05, hint: 'mip' },
    ],
  },
  {
    id: 'refraction',
    title: 'Refracción',
    note: 'Radial (la de la tarjeta): el borde jala lo que hay detrás hacia el centro; fuerza × 6.5% de la ventana, profundidad × la mitad de la tarjeta; la caída es qué tan rápido se desvanece. Borde (la de un botón): a lo largo del borde, en una franja de 0.15 de la altura × profundidad. Bisel (la de Glisse): derecho hacia adentro desde el borde; la profundidad es el ancho del bisel como fracción de la mitad del lado corto de la tarjeta (0–1), la fuerza es el `bend` de Glisse (su mitad × el bisel es el tirón en la orilla misma), y la dispersión y el aumento son los de Glisse. Ahí la caída y la magnificación no hacen nada.',
    controls: [
      { key: 'refract', label: 'Fuerza de refracción', min: 0, max: 3, step: 0.05, hint: '×' },
      { key: 'bendDepth', label: 'Profundidad de la curvatura', min: 0.05, max: 3, step: 0.01, hint: '×' },
      { key: 'bendCurve', label: 'Caída de la curvatura', min: 0.3, max: 12, step: 0.05, hint: 'exp' },
      { key: 'dispersion', label: 'Dispersión', min: 0, max: 3, step: 0.01 },
      { key: 'magnify', label: 'Magnificación', min: 0, max: 1, step: 0.01 },
      { key: 'zoom', label: 'Aumento', min: 1, max: 2, step: 0.01, hint: 'bisel' },
    ],
  },
  {
    id: 'light',
    title: 'Luz',
    note: 'El ancho del borde es el grosor de la luz a lo largo de la orilla; el bisel ensancha todo el borde sombreado.',
    controls: [
      { key: 'lighting', label: 'Luz del vidrio', min: 0, max: 2, step: 0.05 },
      { key: 'rim', label: 'Luz del borde', min: 0, max: 3, step: 0.05, hint: '×' },
      { key: 'rimWidth', label: 'Ancho del borde', min: 0.25, max: 4, step: 0.05, hint: '×' },
      { key: 'bevel', label: 'Bisel', min: 0.25, max: 3, step: 0.05, hint: '×' },
      { key: 'fresnel', label: 'Fresnel', min: 0, max: 5, step: 0.05, hint: '×' },
      { key: 'inner', label: 'Sombra interior', min: 0, max: 3, step: 0.05, hint: '×' },
      { key: 'reflection', label: 'Reflejo superior', min: 0, max: 3, step: 0.05, hint: '×' },
      { key: 'caustic', label: 'Cáustica', min: 0, max: 3, step: 0.05, hint: '×' },
    ],
  },
  {
    id: 'shadow',
    title: 'Sombra',
    controls: [
      { key: 'shadow', label: 'Sombra', min: 0, max: 3, step: 0.05, hint: '×' },
      { key: 'shadowSoftness', label: 'Suavidad', min: 0.2, max: 3, step: 0.05, hint: '×' },
      { key: 'shadowOffset', label: 'Desplazamiento', min: 0, max: 3, step: 0.05, hint: '×' },
    ],
  },
]

/** Los tres modos de curvatura, con su nombre en el panel (el valor de `bendMode` va en el JSON). */
const BEND_MODES: { value: Tuning['bendMode']; label: string }[] = [
  { value: 'radial', label: 'Radial' },
  { value: 'edge', label: 'Borde' },
  { value: 'bezel', label: 'Bisel' },
]
const MODES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
]

const T = {
  note: 'Los colores se guardan por tema: cambia el modo para afinar el otro. Todo lo demás es compartido. Cuando se vea bien, copia los valores: son los que se vuelven los de fábrica de la tarjeta.',
  mode: 'Modo',
  view: 'Vista',
  views: { lens: 'Lente', card: 'Card', dialog: 'Dialog' } satisfies Record<View, string>,
  dialog: 'Dialog',
  dialogStage: 'Dialog · sobre una página de texto',
  dialogNote:
    'El GlassDialog de verdad, contenido en el marco (`inline`), con una afinación propia: el vidrio del panel es el de la tarjeta bajo un esmerilado más pesado. Ciérralo con sus botones o con Escape y vuelve a abrirlo con el botón de abajo.',
  dim: 'Oscurecido',
  open: 'Abrir el diálogo',
  dialogTitle: '¿Publicar este artículo?',
  dialogText: 'Se envía de una vez a 1,240 suscriptores. Podrás editarlo después, pero el correo ya no se puede retirar.',
  cancel: 'Todavía no',
  confirm: 'Publicar',
  kicker: 'Notas de campo · 12 min de lectura',
  headline: 'Lo que un panel de vidrio le hace a la página que tiene detrás',
  paragraphs: [
    'Un diálogo le pide a la página que espere. La página no se va: se oscurece, deja de responder y se queda donde estaba, para que al irse el diálogo estés justo donde lo dejaste. Lo que ves a través del panel es la medida de qué tan bien funciona eso.',
    'Si es demasiado claro, las palabras de atrás compiten con las de encima. Cada línea del artículo se asoma a través de la pregunta que te están haciendo, y no se puede leer ni una ni otra. Si es demasiado esmerilado, el panel es una caja gris que podría estar en cualquier lado: nada lo liga a la página que interrumpió.',
    'Entre los dos hay un margen estrecho donde el texto de atrás sigue siendo texto: lo bastante suave para quedarse atrás, lo bastante nítido para decirte qué es. El tinte decide cuánto sobrevive, el esmerilado qué tan suave se ve, y la curvatura del borde si la orilla del panel se lee como vidrio o como una línea.',
    'El color se comporta distinto que la letra. Un título en el color de la marca, una frase resaltada, una advertencia en rojo: cada uno atraviesa un panel teñido como una mancha de su propio tono, más grande que lo que la produjo. Más saturación la vuelve más viva, y más difícil de ignorar.',
    'Por eso los números se afinan sobre una página de verdad, no sobre una lisa. Abre el diálogo encima del párrafo más denso que tengas, en los dos temas, y lee la pregunta en voz alta. Si te trabas, el vidrio está demasiado claro.',
  ],
  highlight: 'el texto de atrás sigue siendo texto',
  lensTitle: 'Como lente',
  lensNote:
    'La lente de Glisse: los mismos seis ajustes, con sus rangos y valores iniciales, dibujada por el motor del kit con la curvatura propia de Glisse. Arrastra la lente o muévela con las flechas del teclado; mientras la sostienes, crece y aumenta un poco más.',
  lensLabel: 'Lente. Muévela con las flechas del teclado.',
  lensHeading: 'Liquid Glass',
  lensText: 'La luz se dobla en el borde del vidrio, más en la orilla misma, y cada color un poco más que el anterior.',
  shine: 'Brillo del borde (bisel)',
  preset: 'Preajuste',
  presetNote: 'Fija todas las perillas de abajo, y los colores de los dos temas.',
  before: 'Antes · la tarjeta actual',
  after: 'Después · tu afinación',
  bend: 'Modo de curvatura',
  colour: 'Color',
  tintColour: 'Color del tinte (RGB + alfa)',
  borderColour: 'Color de la línea (RGB + alfa)',
  borderWidth: 'Grosor de la línea',
  reset: 'Restablecer todo',
  resetOne: 'Volver al valor de fábrica',
  copy: 'Copiar valores',
  copied: 'Copiado',
  cursor: 'La luz del borde sigue al cursor',
  // Las tarjetas de la vista Card.
  city: 'Ciudad de México',
  sky: 'Nublado',
  range: 'Máx. 19° Mín. 15°',
  today: 'Hoy',
  events: [
    { title: 'Revisión de diseño', note: '10:00 · Estudio', colour: '#0a84ff' },
    { title: 'Junta del equipo', note: '14:30 · Sala 4', colour: '#ff6b3d' },
  ],
}

const label = 'text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase'
const number = 'font-mono text-[13px] text-foreground tabular-nums'
const range = 'h-5 w-full cursor-pointer accent-brand'

/** Un botoncito de «volver al valor de fábrica», que sólo aparece cuando el valor se movió. */
function ResetOne({ show, title, onClick }: { show: boolean; title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`press flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground ${show ? '' : 'pointer-events-none opacity-0'}`}
      tabIndex={show ? 0 : -1}
    >
      <HugeiconsIcon icon={RotateCcwIcon} className="size-3" />
    </button>
  )
}

function Slider(props: { label: string; value: number; def: number; min: number; max: number; step: number; digits?: number; hint?: string; resetTitle: string; onChange: (v: number) => void }) {
  const { digits = 2 } = props
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-3">
        <span className={label}>
          {props.label}
          {props.hint && <span className="ml-1.5 tracking-normal normal-case opacity-70">{props.hint}</span>}
        </span>
        <span className="flex items-center gap-1">
          <ResetOne show={props.value !== props.def} title={`${props.resetTitle}: ${props.def}`} onClick={() => props.onChange(props.def)} />
          <NumberFlow value={props.value} locales="es-MX" format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }} className={number} />
        </span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        aria-label={props.label}
        className={range}
      />
    </div>
  )
}

function ColorAlpha(props: { label: string; color: string; alpha: number; def: { color: string; alpha: number }; resetTitle: string; onColor: (c: string) => void; onAlpha: (a: number) => void }) {
  const changed = props.alpha !== props.def.alpha || props.color.toLowerCase() !== props.def.color
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-3">
        <span className={label}>{props.label}</span>
        <span className="flex items-center gap-1">
          <ResetOne
            show={changed}
            title={`${props.resetTitle}: ${props.def.color} ${props.def.alpha}`}
            onClick={() => {
              props.onColor(props.def.color)
              props.onAlpha(props.def.alpha)
            }}
          />
          <NumberFlow value={props.alpha} locales="es-MX" format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} className={number} />
        </span>
      </span>
      <span className="flex items-center gap-3">
        <input
          type="color"
          value={props.color}
          onChange={(e) => props.onColor(e.target.value)}
          aria-label={`${props.label}: color`}
          className="size-8 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
        />
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={props.alpha}
          onChange={(e) => props.onAlpha(Number(e.target.value))}
          aria-label={`${props.label}: alfa`}
          className={range}
        />
      </span>
    </div>
  )
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-[13px] font-semibold text-foreground">{title}</h2>
        {note && (
          <p className="text-[12px] leading-snug text-muted-foreground">
            <Inline text={note} />
          </p>
        )}
      </div>
      {children}
    </section>
  )
}

/** Pastillas de opciones (vista, modo, curvatura): la elegida, resaltada. */
function Pills<V extends string>({ label: name, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div role="group" aria-label={name} className="flex rounded-full border border-border p-0.5 text-[12px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`press h-7 cursor-pointer rounded-full px-3 whitespace-nowrap ${value === o.value ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// El fondo de la demo de la tarjeta: dos filas de color que se deslizan detrás de las tarjetas.
const colours = ['#0a84ff', '#ff6b3d', '#30d158', '#ff375f', '#ffd60a', '#bf5af2']

function Row({ shift, seconds, reverse = false }: { shift: number; seconds: number; reverse?: boolean }) {
  const pills = [...colours, ...colours].map((_, i) => colours[(i + shift) % colours.length])
  return (
    // Dos mitades iguales que se deslizan exactamente una mitad, en la marquesina del kit (se detiene con movimiento reducido).
    <div
      data-glass-marquee
      className="flex w-max"
      style={{ '--glass-marquee-duration': `${seconds}s`, animationDirection: reverse ? 'reverse' : undefined } as CSSProperties}
    >
      {[0, 1].map((half) => (
        <div key={half} className="flex gap-3 pr-3">
          {pills.map((colour, i) => (
            <span key={i} className="h-12 w-24 shrink-0 rounded-full" style={{ background: colour }} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Una afinación como las `optics` que toma una GlassCard (o el panel de un diálogo). */
const opticsOf = (tone: Tone, tuning: Tuning): GlassOptics => ({
  tintColor: tone.tint,
  borderColor: tone.border,
  borderAlpha: tone.borderAlpha,
  borderWidth: tuning.borderWidth,
  frostMix: tuning.frostedOverlay,
  frostEdge: tuning.frostEdge,
  saturation: tuning.saturation,
  clearBlur: tuning.clearBlur,
  clearBlurEdge: tuning.clearBlurEdge,
  bendMode: tuning.bendMode,
  zoom: tuning.zoom,
  rimShine: tone.shine,
  refraction: tuning.refract,
  bendDepth: tuning.bendDepth,
  bendCurve: tuning.bendCurve,
  dispersion: tuning.dispersion,
  magnify: tuning.magnify,
  light: tuning.lighting,
  rim: tuning.rim,
  rimWidth: tuning.rimWidth,
  bevel: tuning.bevel,
  fresnel: tuning.fresnel,
  inner: tuning.inner,
  reflection: tuning.reflection,
  caustic: tuning.caustic,
  cursorLight: tuning.cursorLight,
  shadow: tuning.shadow,
  shadowSoftness: tuning.shadowSoftness,
  shadowOffset: tuning.shadowOffset,
})

/** El nombre del día, con mayúscula inicial: «Miércoles». */
const weekday = (d: Date) => {
  const name = d.toLocaleDateString('es-MX', { weekday: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

function Stage({ tone, tuning }: { tone: Tone; tuning: Tuning }) {
  // Hoy, leído al montar: así una página ya generada no congela el día en que se construyó.
  const [today, setToday] = useState<Date | null>(null)
  useEffect(() => setToday(new Date()), [])
  const optics = opticsOf(tone, tuning)
  const glass = { live: true, tint: tone.tintAlpha, blur: tuning.frostedRadius / 2, optics }
  return (
    <div className="relative flex min-h-[272px] flex-wrap items-center justify-center gap-5 overflow-hidden rounded-[28px] bg-stage px-4 py-12">
      {/* Sin máscara que las desvanezca en los lados (la foto del motor no ve máscaras): las filas se cortan en el borde del escenario. */}
      <div aria-hidden className="absolute inset-0 flex flex-col justify-center gap-3 overflow-hidden">
        <Row shift={0} seconds={40} />
        <Row shift={3} seconds={48} reverse />
      </div>
      <GlassCard {...glass} className="flex size-44 flex-col justify-between p-4">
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
      <GlassCard {...glass} className="flex h-44 w-64 max-w-full flex-col justify-between p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[14px] font-semibold">{today ? weekday(today) : T.today}</p>
          <p className="text-[34px] leading-none font-semibold tracking-[-0.05em] tabular-nums">{today?.getDate()}</p>
        </div>
        <ul className="flex flex-col gap-2">
          {T.events.map((e) => (
            <li key={e.title} className="flex items-stretch gap-2.5">
              <span className="w-1 shrink-0 rounded-full" style={{ background: e.colour }} />
              <span>
                <span className="block text-[13px] leading-tight font-semibold">{e.title}</span>
                <span className="block text-[11px] font-medium opacity-60">{e.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </GlassCard>
    </div>
  )
}

/** Qué tan levantada está la lente, de 0 en reposo a 1 sostenida, suavizado cuadro a cuadro (la suavización de Glisse). */
function useLift(held: boolean) {
  const [lift, setLift] = useState(0)
  const now = useRef(0)
  useEffect(() => {
    const to = held ? 1 : 0
    let frame = requestAnimationFrame(function step() {
      now.current = Math.abs(to - now.current) < 0.01 ? to : now.current + (to - now.current) * 0.18
      setLift(now.current)
      if (now.current !== to) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [held])
  return lift
}

/**
 * La lente de Glisse sobre el motor del kit: un vidrio claro y redondo cuyo bisel se dobla hasta su centro.
 * Su tinte es blanco a 0.03, no satura, y su borde brilla a 0.8 (1 mientras se sostiene). Sostenida es 6% más
 * grande y aumenta 0.16 más, como la de Glisse.
 */
function Lens({ lens, label }: { lens: LensTuning; label: string }) {
  const [held, setHeld] = useState(false)
  const [at, setAt] = useState({ x: 0, y: 0 })
  const grab = useRef({ x: 0, y: 0 })
  const lift = useLift(held)
  const size = lens.size * (1 + 0.06 * lift)
  const zoom = lens.zoom + 0.16 * lift
  const optics = useMemo<GlassOptics>(
    () => ({
      bendMode: 'bezel',
      bendDepth: lens.depth,
      refraction: lens.bend,
      dispersion: lens.dispersion,
      zoom,
      rimShine: held ? 1 : 0.8,
      saturation: 1,
      tintColor: '#ffffff',
      // La línea de 0.5 px de la orilla de Glisse, debajo de la luz.
      borderColor: '#000000',
      borderAlpha: 0.08,
      borderWidth: 0.5,
      light: 0,
      mirror: 0,
      cursorLight: false,
      shadow: 0,
    }),
    [lens.depth, lens.bend, lens.dispersion, zoom, held],
  )
  /** No más allá de la orilla de la imagen: pasándola, ya no queda nada de ella que doblar. */
  const kept = (el: HTMLElement, to: { x: number; y: number }, now: { x: number; y: number }) => {
    const stage = el.offsetParent
    if (!stage) return to
    const [box, room] = [el.getBoundingClientRect(), stage.getBoundingClientRect()]
    const spare = 2 + 0.04 * el.offsetWidth
    const within = (by: number, least: number, most: number) => Math.min(Math.max(by, Math.min(least, most)), Math.max(least, most))
    return {
      x: now.x + within(to.x - now.x, room.left + spare - box.left, room.right - spare - box.right),
      y: now.y + within(to.y - now.y, room.top + spare - box.top, room.bottom - spare - box.bottom),
    }
  }
  return (
    <div
      data-glass-host=""
      role="img"
      tabIndex={0}
      aria-label={label}
      className="absolute top-1/2 left-1/2 touch-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, translate: `${at.x}px ${at.y}px`, cursor: held ? 'grabbing' : 'grab' }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        grab.current = { x: event.clientX - at.x, y: event.clientY - at.y }
        setHeld(true)
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        const to = { x: event.clientX - grab.current.x, y: event.clientY - grab.current.y }
        const el = event.currentTarget
        setAt((now) => kept(el, to, now))
      }}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 40 : 10
        const move = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[event.key]
        if (!move) return
        event.preventDefault()
        const el = event.currentTarget
        setAt((now) => kept(el, { x: now.x + move[0], y: now.y + move[1] }, now))
      }}
    >
      {/* `live`: la lente se mueve sobre la imagen, así que lo que tiene detrás se vuelve a leer en cada cuadro. */}
      <GlassLayer material="clear" tint={0.03} blur={lens.blur} live swell={false} optics={optics} />
    </div>
  )
}

// La imagen bajo la lente: DOM simple que la foto del motor puede leer, con orillas, color y letra que doblar.
const hills = [
  { colour: '#1f7a4d', left: '-12%', width: '62%', bottom: '-46%' },
  { colour: '#2f9e5b', left: '30%', width: '70%', bottom: '-52%' },
  { colour: '#7ccf6a', left: '64%', width: '58%', bottom: '-58%' },
]
const clouds = [
  { left: '8%', top: '16%', width: 120 },
  { left: '58%', top: '10%', width: 168 },
  { left: '74%', top: '34%', width: 96 },
]

function LensStage({ lens, label }: { lens: LensTuning; label: string }) {
  return (
    <div className="relative h-[420px] overflow-clip rounded-[28px] bg-[#1d6fd8] text-white select-none">
      <div aria-hidden className="absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-1/2 bg-[#0b3f9c]" />
        <div className="absolute inset-x-0 top-1/4 h-1/4 bg-[#1557bf]" />
        <div className="absolute top-[12%] left-[38%] size-24 rounded-full bg-[#ffd60a]" />
        {clouds.map((c) => (
          <span key={c.left} className="absolute h-9 rounded-full bg-white/90" style={{ left: c.left, top: c.top, width: c.width }} />
        ))}
        {hills.map((h) => (
          <span key={h.left} className="absolute aspect-square rounded-full" style={{ background: h.colour, left: h.left, width: h.width, bottom: h.bottom }} />
        ))}
        {/* Líneas finas: una línea recta delata la curvatura al instante. */}
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-white/25" style={{ left: `${(i + 1) * 7.14}%` }} />
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="absolute inset-x-0 h-px bg-white/25" style={{ top: `${(i + 1) * 12.5}%` }} />
        ))}
        <p className="absolute top-[44%] left-[7%] text-[40px] leading-none font-semibold tracking-[-0.04em] sm:text-[64px]">{T.lensHeading}</p>
        <p className="absolute top-[62%] right-[7%] left-[7%] max-w-[52ch] text-[15px] leading-snug font-medium text-white/85">{T.lensText}</p>
      </div>
      <Lens lens={lens} label={label} />
    </div>
  )
}

/**
 * El diálogo sobre una página de texto: un artículo en los colores del propio sitio, para que siga al tema,
 * con un título, una frase en el color de la marca y otra resaltada, para ver qué hacen la letra y el color
 * detrás del panel. El diálogo es el del kit, contenido en el marco y abierto desde el principio.
 */
function DialogStage({ tone, tuning, dim }: { tone: Tone; tuning: Tuning; dim: number }) {
  const optics = useMemo(() => opticsOf(tone, tuning), [tone, tuning])
  // La frase resaltada, recortada de su párrafo.
  const mark = (text: string) => {
    const at = text.indexOf(T.highlight)
    if (at < 0) return text
    return (
      <>
        {text.slice(0, at)}
        <span className="bg-[#ffd60a] text-neutral-900">{T.highlight}</span>
        {text.slice(at + T.highlight.length)}
      </>
    )
  }
  return (
    <div className="relative isolate flex h-[560px] items-end justify-center overflow-clip rounded-[28px] border border-border bg-background pb-6">
      <article aria-hidden className="absolute inset-0 -z-10 flex flex-col gap-3.5 overflow-hidden px-7 py-7 text-foreground select-none sm:px-10">
        <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">{T.kicker}</p>
        <h2 className="max-w-[26ch] font-display text-[22px] leading-[1.2] tracking-[-0.01em] sm:text-[26px]">{T.headline}</h2>
        {T.paragraphs.map((text, i) => (
          <p key={i} className={`max-w-[68ch] text-[15px] leading-[1.6] ${i === 3 ? 'font-medium text-brand' : ''}`}>
            {mark(text)}
          </p>
        ))}
      </article>
      {/* `trap-focus`: las perillas junto al marco siguen usables mientras está abierto; sólo sus propios botones y Escape lo cierran. */}
      <GlassDialog defaultOpen modal="trap-focus" closeOnOutsidePress={false}>
        <GlassDialogTrigger size="lg">{T.open}</GlassDialogTrigger>
        <GlassDialogContent inline initialFocus="none" dim={dim} tint={tone.tintAlpha} blur={tuning.frostedRadius / 2} optics={optics}>
          <GlassDialogTitle>{T.dialogTitle}</GlassDialogTitle>
          <GlassDialogDescription>{T.dialogText}</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>{T.cancel}</GlassDialogClose>
            <GlassDialogClose variant="solid">{T.confirm}</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}

/** El afinador entero. `head` va arriba, en lugar del título (el regreso a los laboratorios y su nombre). */
export function GlassTuner({ head }: { head?: ReactNode }) {
  const [theme] = useTheme()
  const [cardTuning, setCardTuning] = useState<Tuning>(DEFAULTS)
  const [dialogTuning, setDialogTuning] = useState<Tuning>(DIALOG_DEFAULTS)
  const [dim, setDim] = useState(DIM)
  const [lens, setLens] = useState<LensTuning>(LENS_DEFAULTS)
  const [view, setView] = useState<View>('lens')
  const [copied, setCopied] = useState(false)
  const loaded = useRef(false)

  // Se conservan entre recargas mientras se afina (sólo en este navegador).
  useEffect(() => {
    try {
      const merged = (saved: Partial<Tuning> | null) => (d: Tuning) => (saved ? { ...d, ...saved, light: { ...d.light, ...saved.light }, dark: { ...d.dark, ...saved.dark } } : d)
      setCardTuning(merged(JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Tuning> | null))
      const savedDialog = JSON.parse(localStorage.getItem(DIALOG_STORE) ?? 'null') as (Partial<Tuning> & { dim?: number }) | null
      setDialogTuning(merged(savedDialog))
      if (typeof savedDialog?.dim === 'number') setDim(savedDialog.dim)
      const savedLens = JSON.parse(localStorage.getItem(LENS_STORE) ?? 'null') as Partial<LensTuning> | null
      if (savedLens) setLens((d) => ({ ...d, ...savedLens }))
      const savedView = localStorage.getItem(VIEW_STORE) as View | null
      if (savedView && VIEWS.includes(savedView)) setView(savedView)
    } catch {}
    loaded.current = true
  }, [])
  useEffect(() => {
    if (!loaded.current) return
    try {
      localStorage.setItem(STORE, JSON.stringify(cardTuning))
      localStorage.setItem(DIALOG_STORE, JSON.stringify({ ...dialogTuning, dim }))
      localStorage.setItem(LENS_STORE, JSON.stringify(lens))
      localStorage.setItem(VIEW_STORE, view)
    } catch {}
  }, [cardTuning, dialogTuning, dim, lens, view])

  // Las perillas mueven el vidrio de la vista que se muestra: el de la tarjeta, o el propio del diálogo.
  const tuning = view === 'dialog' ? dialogTuning : cardTuning
  const setTuning = view === 'dialog' ? setDialogTuning : setCardTuning
  /** Cómo es hoy el vidrio de la vista: los valores a los que regresan las perillas. */
  const base = view === 'dialog' ? DIALOG_DEFAULTS : DEFAULTS
  const presets = view === 'dialog' ? DIALOG_PRESETS : PRESETS
  const tone = tuning[theme]
  const setTone = (patch: Partial<Tone>) => setTuning((s) => ({ ...s, [theme]: { ...s[theme], ...patch } }))
  const set = (patch: Partial<Tuning>) => setTuning((s) => ({ ...s, ...patch }))

  // La lente, como las `optics` que toma una GlassLayer (tinte 0.03, `blur` en px).
  const lensJson = JSON.stringify({ ...lens, optics: { bendMode: 'bezel', bendDepth: lens.depth, refraction: lens.bend, dispersion: lens.dispersion, zoom: lens.zoom, rimShine: 0.8, saturation: 1 } }, null, 2)
  const json = view === 'lens' ? lensJson : JSON.stringify({ ...tuning, blur: tuning.frostedRadius / 2, ...(view === 'dialog' ? { dim } : null) }, null, 2)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {}
  }

  const slider = (c: Control) => (
    <Slider
      key={c.key}
      label={c.label}
      hint={typeof c.hint === 'function' ? c.hint(tuning) : c.hint}
      value={tuning[c.key]}
      def={base[c.key]}
      min={c.min}
      max={c.max}
      step={c.step}
      digits={c.digits}
      resetTitle={T.resetOne}
      onChange={(v) => set({ [c.key]: v } as Partial<Tuning>)}
    />
  )

  return (
    <div className={`${column} px-4 pt-6 pb-10 sm:px-6 lg:pb-14`}>
      {head}
      <p className="mt-3 max-w-[70ch] text-[14px] leading-relaxed text-muted-foreground">{T.note}</p>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {view === 'lens' ? (
          <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20">
            <p className={label}>{T.lensTitle}</p>
            <LensStage lens={lens} label={T.lensLabel} />
          </div>
        ) : view === 'dialog' ? (
          <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20">
            <p className={label}>{T.dialogStage}</p>
            <DialogStage tone={tone} tuning={tuning} dim={dim} />
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20">
            <p className={label}>{T.before}</p>
            <Stage tone={DEFAULTS[theme]} tuning={DEFAULTS} />
            <p className={`${label} mt-3`}>{T.after}</p>
            <Stage tone={tone} tuning={tuning} />
          </div>
        )}
        <div data-glass-skip="" className="flex min-w-0 flex-col gap-5 rounded-[20px] border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={label}>{T.view}</span>
            <Pills label={T.view} value={view} options={VIEWS.map((v) => ({ value: v, label: T.views[v] }))} onChange={setView} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={label}>{T.mode}</span>
            <Pills label={T.mode} value={theme} options={MODES} onChange={setTheme} />
          </div>
          {/* En un teléfono no caben los dos en una fila: el segundo baja y ambos ocupan el ancho. */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (view === 'lens') return setLens(LENS_DEFAULTS)
                setTuning(base)
                if (view === 'dialog') setDim(DIM)
              }}
              className="press flex h-9 grow cursor-pointer items-center justify-center gap-2 rounded-full border border-border px-4 text-[13px] whitespace-nowrap text-foreground hover:bg-muted sm:grow-0"
            >
              <HugeiconsIcon icon={RotateCcwIcon} className="size-3.5" />
              {T.reset}
            </button>
            <button
              type="button"
              onClick={copy}
              className="press flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[13px] font-medium whitespace-nowrap text-background hover:opacity-90"
            >
              {copied ? <HugeiconsIcon icon={CheckIcon} className="size-3.5" /> : <HugeiconsIcon icon={CopyIcon} className="size-3.5" />}
              {copied ? T.copied : T.copy}
            </button>
          </div>

          {view === 'lens' && (
            <Group title={T.lensTitle} note={T.lensNote}>
              {LENS.map((l) => (
                <Slider
                  key={l.key}
                  label={l.label}
                  value={lens[l.key]}
                  def={l.from}
                  min={l.min}
                  max={l.max}
                  step={l.step}
                  digits={l.digits}
                  resetTitle={T.resetOne}
                  onChange={(v) => setLens((s) => ({ ...s, [l.key]: v }))}
                />
              ))}
            </Group>
          )}

          {view === 'dialog' && (
            <Group title={T.dialog} note={T.dialogNote}>
              <Slider label={T.dim} value={dim} def={DIM} min={0} max={1} step={0.01} resetTitle={T.resetOne} onChange={setDim} />
            </Group>
          )}

          {view !== 'lens' && (
            <>
              <Group title={T.preset} note={T.presetNote}>
                <div role="group" aria-label={T.preset} className="flex flex-wrap gap-1.5">
                  {presets.map((preset) => {
                    const on = JSON.stringify(preset.tuning) === JSON.stringify(tuning)
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setTuning(preset.tuning)}
                        className={`press h-8 cursor-pointer rounded-full border px-3.5 text-[12.5px] ${on ? 'border-foreground bg-foreground text-background' : 'border-border text-foreground hover:bg-muted'}`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </Group>

              <Group title={T.colour}>
                <ColorAlpha
                  label={T.tintColour}
                  color={tone.tint}
                  alpha={tone.tintAlpha}
                  def={{ color: base[theme].tint, alpha: base[theme].tintAlpha }}
                  resetTitle={T.resetOne}
                  onColor={(c) => setTone({ tint: c })}
                  onAlpha={(a) => setTone({ tintAlpha: a })}
                />
                <ColorAlpha
                  label={T.borderColour}
                  color={tone.border}
                  alpha={tone.borderAlpha}
                  def={{ color: base[theme].border, alpha: base[theme].borderAlpha }}
                  resetTitle={T.resetOne}
                  onColor={(c) => setTone({ border: c })}
                  onAlpha={(a) => setTone({ borderAlpha: a })}
                />
                {slider({ key: 'borderWidth', label: T.borderWidth, min: 0, max: 4, step: 0.1, digits: 1, hint: 'px' })}
                <Slider label={T.shine} value={tone.shine} def={base[theme].shine} min={0} max={1} step={0.01} resetTitle={T.resetOne} onChange={(v) => setTone({ shine: v })} />
              </Group>

              {SECTIONS.map((s) => (
                <Group key={s.id} title={s.title} note={s.note}>
                  {s.id === 'refraction' && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className={label}>{T.bend}</span>
                      <Pills label={T.bend} value={tuning.bendMode} options={BEND_MODES} onChange={(m) => set({ bendMode: m })} />
                    </div>
                  )}
                  {s.controls.map(slider)}
                  {s.id === 'light' && (
                    <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] text-foreground">
                      <input type="checkbox" checked={tuning.cursorLight} onChange={(e) => set({ cursorLight: e.target.checked })} className="size-4 cursor-pointer accent-brand" />
                      {T.cursor}
                    </label>
                  )}
                </Group>
              ))}
            </>
          )}

          <details className="border-t border-border pt-4">
            <summary className="cursor-pointer text-[12px] text-muted-foreground hover:text-foreground">JSON</summary>
            <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-border bg-code p-3 font-mono text-[11.5px] leading-relaxed text-muted-foreground">{json}</pre>
          </details>
        </div>
      </div>
    </div>
  )
}

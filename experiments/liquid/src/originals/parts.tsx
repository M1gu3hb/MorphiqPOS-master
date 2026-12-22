import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, CodeIcon, PlayIcon, RepeatIcon, Wifi01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { at } from '@/site/chrome'
import { CodeBlock } from '@/site/code'
import { cx } from '@/site/ui'

import { TONE_COLORS, type Tone } from './fx'

// Morphiq Originals · piezas compartidas de las páginas Originals (efectos, POS, CRM, patrones).
//
// Planas a propósito: bordes en lugar de sombras y colores opacos, porque la foto que toma el motor
// para inclinar la página no ve sombras, degradados cónicos, máscaras ni rotaciones. Se ven bien en
// tema claro y oscuro (sólo usan los tokens del sitio) y se acomodan de teléfono a escritorio.

// ─── Encabezado ─────────────────────────────────────────────────────────────

/** La marca de los Originals: un destello de cuatro puntas. */
export function OriginalMark({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={className}>
      <path d="M8 0c.55 4.3 3.7 7.45 8 8-4.3.55-7.45 3.7-8 8-.55-4.3-3.7-7.45-8-8 4.3-.55 7.45-3.7 8-8Z" fill="currentColor" />
    </svg>
  )
}

/**
 * Encabezado de una página Original: la etiqueta «Morphiq Original» (con la sección, si la das), el
 * título en display, la entradilla y, debajo, tus acciones o datos (`children`).
 *
 * En la etiqueta cada parte va entera. `short` es la forma corta de la sección para el teléfono (por
 * ejemplo «Efectos»), para que todo quepa en un renglón; sin ella, en el teléfono la sección va en su
 * propio renglón, sin la raya.
 */
export function OriginalHead({ title, lead, section, short, children, className = '' }: { title: ReactNode; lead?: ReactNode; section?: string; short?: string; children?: ReactNode; className?: string }) {
  return (
    <header className={cx('flex flex-col gap-5', className)}>
      <p className="enter flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-caption tracking-[0.16em] text-cyan uppercase" style={at(0)}>
        <OriginalMark />
        <span className="whitespace-nowrap">Morphiq Original</span>
        {section && (
          <>
            <span aria-hidden className={cx('h-3 w-px bg-border-strong', !short && 'max-sm:hidden')} />
            {short ? (
              <>
                <span className="whitespace-nowrap text-muted-foreground sm:hidden">{short}</span>
                <span className="whitespace-nowrap text-muted-foreground max-sm:hidden">{section}</span>
              </>
            ) : (
              <span className="whitespace-nowrap text-muted-foreground max-sm:basis-full">{section}</span>
            )}
          </>
        )}
      </p>
      <h1 className="enter font-display text-[30px] leading-[1.08] tracking-[-0.015em] text-balance text-foreground sm:text-[44px]" style={at(0.06)}>
        {title}
      </h1>
      {lead && (
        <p className="enter max-w-[62ch] text-lead text-pretty text-muted-foreground" style={at(0.12)}>
          {lead}
        </p>
      )}
      {children && (
        <div className="enter flex flex-wrap items-center gap-3 pt-1" style={at(0.18)}>
          {children}
        </div>
      )}
    </header>
  )
}

/** El título de un bloque dentro de una página: número en monoespaciada, título y entradilla. */
export function SectionHead({ index, title, lead, children, className = '' }: { index?: string; title: ReactNode; lead?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-8', className)}>
      <div className="flex max-w-[64ch] flex-col gap-2">
        {index && <span className="font-mono text-caption tracking-[0.14em] text-faint uppercase">{index}</span>}
        <h2 className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-balance text-foreground sm:text-[26px]">{title}</h2>
        {lead && <p className="text-body text-pretty text-muted-foreground">{lead}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

// ─── Etiquetas ──────────────────────────────────────────────────────────────

/** Dónde se usa un efecto. */
export type Use = 'POS' | 'CRM' | 'App'
const USE: Record<Use, { color: string; title: string }> = {
  POS: { color: 'var(--ok)', title: 'Punto de venta' },
  CRM: { color: 'var(--brand)', title: 'CRM' },
  App: { color: 'var(--cyan)', title: 'Apps' },
}

/** Una etiqueta de uso (POS, CRM o App) con su punto de color. */
export function UseChip({ use }: { use: Use }) {
  return (
    <span title={USE[use].title} className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2.5 font-mono text-micro font-medium tracking-[0.08em] text-muted-foreground">
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: USE[use].color }} />
      {use}
    </span>
  )
}

/** Una tecla: <Kbd>Espacio</Kbd>. */
export function Kbd({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        'inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-border-strong border-b-2 bg-surface px-1.5 font-mono text-[11px] leading-none font-medium text-muted-foreground',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

/**
 * El color de un tono en un punto plano (para elegir o nombrar un tono): el vivo y, en el tema oscuro,
 * el claro (el vivo de «noche» casi no se ve sobre negro). Plano, sin degradado, para que la foto de la
 * página que toma el motor lo vea igual.
 */
export function ToneSwatch({ tone, className = 'size-4' }: { tone: Tone; className?: string }) {
  const [, vivid, light] = TONE_COLORS[tone]
  return <span aria-hidden className={cx('inline-block shrink-0 rounded-full border border-black/10 dark:border-white/15', className)} style={{ background: `light-dark(${vivid}, ${light})` }} />
}

/** Un estado en una píldora: punto de color y texto. `tone` usa los tokens del sitio. */
export function StatusPill({ tone = 'neutral', children, className = '' }: { tone?: 'neutral' | 'ok' | 'danger' | 'warn' | 'brand'; children: ReactNode; className?: string }) {
  const dot = { neutral: 'bg-faint', ok: 'bg-ok', danger: 'bg-danger', warn: 'bg-[#e08600] dark:bg-[#ffbf3d]', brand: 'bg-brand' }[tone]
  return (
    <span className={cx('inline-flex h-6 items-center gap-1.5 rounded-full bg-muted px-2.5 text-caption font-medium text-foreground', className)}>
      <span aria-hidden className={cx('size-1.5 rounded-full', dot)} />
      {children}
    </span>
  )
}

// ─── Código plegable ────────────────────────────────────────────────────────

/** Un bloque de código que se abre y se cierra (`details.disclose`), con su botón de copiar. */
export function CodeDisclosure({ code, label = 'Ver código', title, className = '' }: { code: string; label?: string; title?: string; className?: string }) {
  return (
    <details className={cx('disclose group/code overflow-hidden rounded-xl border border-border bg-code', className)}>
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 pr-1.5 pl-3.5 text-ui font-medium text-muted-foreground select-none hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <HugeiconsIcon icon={CodeIcon} className="size-4" />
        <span>{label}</span>
        {title && <span className="font-mono text-caption text-faint">{title}</span>}
        <HugeiconsIcon icon={ArrowDown01Icon} className="ml-auto size-4 transition-transform duration-300 ease-(--ease-out) group-open/code:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-border">
        {/* El bloque trae su propio botón de copiar. */}
        <CodeBlock code={code} bare />
      </div>
    </details>
  )
}

// ─── La tarjeta de un efecto ────────────────────────────────────────────────

export type EffectCardProps = {
  /** Número en monoespaciada: «01». */
  index?: string
  title: ReactNode
  description?: ReactNode
  /** Dónde se usa: POS, CRM, App. */
  uses?: Use[]
  /** Código de ejemplo para el bloque plegable. */
  code?: string
  /** Lo que va sobre el escenario plano (el mockup). */
  stage?: ReactNode
  /** Clases del escenario (altura, relleno, alineación). */
  stageClassName?: string
  /** Estilo del escenario. */
  stageStyle?: CSSProperties
  /** Dispara el efecto. Recibe el botón (para efectos que salen de él). Si devuelve una promesa, el botón espera. */
  onPlay?: (button: HTMLButtonElement) => unknown
  /** Prepara el efecto al pasar el puntero o enfocar (p. ej. `warmTurn`). */
  onWarm?: (button: HTMLButtonElement) => void
  /** Textos del botón. */
  playLabel?: string
  replayLabel?: string
  busyLabel?: string
  /** Cuánto se queda ocupado el botón como mínimo (ms): un efecto de pantalla no se dispara en ráfaga. */
  cooldown?: number
  /** Acciones o controles extra junto al botón (tonos, direcciones). */
  controls?: ReactNode
  /** Lo que va al pie de la tarjeta, bajo el código. */
  footer?: ReactNode
  className?: string
  id?: string
}

/** El botón Probar / Repetir de una tarjeta, con su estado ocupado. */
export function PlayButton({
  onPlay,
  onWarm,
  playLabel = 'Probar',
  replayLabel = 'Repetir',
  busyLabel = 'Reproduciendo',
  cooldown = 1200,
  className = '',
}: Pick<EffectCardProps, 'onPlay' | 'onWarm' | 'playLabel' | 'replayLabel' | 'busyLabel' | 'cooldown'> & { className?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'again'>('idle')
  const ref = useRef<HTMLButtonElement>(null)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const play = async () => {
    const button = ref.current
    if (!button || state === 'busy') return
    // El estado se aplica antes de disparar el efecto: si el efecto fotografía la página para
    // inclinarla, la foto ya trae «Reproduciendo» (y no «Probar» congelado mientras dura).
    flushSync(() => setState('busy'))
    const began = performance.now()
    try {
      await onPlay?.(button)
    } catch {}
    timer.current = window.setTimeout(() => setState('again'), Math.max(0, cooldown - (performance.now() - began)))
  }
  const busy = state === 'busy'
  return (
    <button
      ref={ref}
      type="button"
      onClick={play}
      onPointerEnter={(e) => onWarm?.(e.currentTarget)}
      onFocus={(e) => onWarm?.(e.currentTarget)}
      aria-disabled={busy || undefined}
      data-state={state}
      className={cx(
        'press inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border-strong bg-surface pr-4 pl-3 text-ui font-semibold text-foreground',
        'hover:border-brand/45 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        busy && 'cursor-progress text-muted-foreground',
        className,
      )}
    >
      <span aria-hidden className={cx('grid size-5 place-items-center rounded-full text-white', busy ? 'bg-faint' : 'bg-brand')}>
        {/* Quieto a propósito: algo que se anima bajo una inclinación obliga a fotografiar la página otra vez cada 120 ms. */}
        {busy ? <span className="size-1.5 rounded-full bg-white" /> : <HugeiconsIcon icon={state === 'again' ? RepeatIcon : PlayIcon} className="size-3" strokeWidth={2.2} />}
      </span>
      <span aria-live="polite">{busy ? busyLabel : state === 'again' ? replayLabel : playLabel}</span>
    </button>
  )
}

/**
 * La tarjeta de un efecto: escenario plano arriba (para el mockup), y abajo el número, el título, la
 * descripción, las etiquetas de uso, el botón Probar/Repetir y el código plegable.
 */
export function EffectCard({
  index,
  title,
  description,
  uses = [],
  code,
  stage,
  stageClassName = '',
  stageStyle,
  onPlay,
  onWarm,
  playLabel,
  replayLabel,
  busyLabel,
  cooldown,
  controls,
  footer,
  className = '',
  id,
}: EffectCardProps) {
  return (
    <article id={id} className={cx('flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface', className)}>
      {stage !== undefined && (
        <div className={cx('relative flex min-h-[260px] items-center justify-center overflow-hidden border-b border-border bg-stage p-6', stageClassName)} style={stageStyle}>
          {stage}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            {index && <span className="font-mono text-caption text-faint">{index}</span>}
            <h3 className="text-[17px] leading-snug font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
          </div>
          {onPlay && <PlayButton onPlay={onPlay} onWarm={onWarm} playLabel={playLabel} replayLabel={replayLabel} busyLabel={busyLabel} cooldown={cooldown} />}
        </div>
        {description && <p className="text-body-sm text-pretty text-muted-foreground">{description}</p>}
        {controls && <div className="flex flex-wrap items-center gap-1.5">{controls}</div>}
        {uses.length > 0 && (
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
            {uses.map((u) => (
              <UseChip key={u} use={u} />
            ))}
          </div>
        )}
        {code && <CodeDisclosure code={code} />}
        {footer}
      </div>
    </article>
  )
}

/** Un botón pequeño para elegir una opción dentro de una tarjeta (tono, dirección). */
export function OptionChip({ selected, onClick, children, className = '', ...rest }: { selected: boolean; onClick: () => void; children: ReactNode; className?: string; 'aria-label'?: string; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      {...rest}
      className={cx(
        'press inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  )
}

// ─── Marcos de dispositivo ──────────────────────────────────────────────────

/** La barra de estado de un teléfono: hora de 24 h a la izquierda; señal, wifi y batería a la derecha. */
function StatusBar({ time, dark }: { time: string; dark?: boolean }) {
  const ink = dark ? 'text-white' : 'text-foreground'
  return (
    <div className={cx('relative z-10 flex h-11 shrink-0 items-center justify-between px-7 pt-1.5 text-[13px] font-semibold tabular-nums', ink)}>
      <span>{time}</span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="flex h-2.5 items-end gap-[2px]">
          {[4, 6, 8, 10].map((h) => (
            <i key={h} className="block w-[3px] rounded-[1px] bg-current" style={{ height: h }} />
          ))}
        </span>
        <HugeiconsIcon icon={Wifi01Icon} className="size-3.5" strokeWidth={2.4} />
        <span aria-hidden className="relative flex h-[11px] w-[22px] items-center rounded-[3.5px] border border-current/45 p-[1.5px]">
          <i className="block h-full w-[78%] rounded-[1.5px] bg-current" />
          <i className="absolute top-1/2 -right-[3px] h-1 w-[1.5px] -translate-y-1/2 rounded-r bg-current/45" />
        </span>
      </span>
    </div>
  )
}

/**
 * Un teléfono para mockups: bisel, isla, barra de estado (hora de 24 h) e indicador de inicio. La
 * pantalla es `bg-surface` (opaca y plana: el vidrio la dobla bien). `screenClassName` cambia su fondo.
 */
export function PhoneFrame({
  children,
  time = '13:24',
  label = 'Vista en teléfono',
  className = '',
  screenClassName = 'bg-surface',
  darkStatus = false,
}: {
  children: ReactNode
  time?: string
  label?: string
  className?: string
  screenClassName?: string
  darkStatus?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cx('relative mx-auto w-full max-w-[300px] rounded-[46px] border border-black/25 bg-[#0c0e13] p-[9px] dark:border-white/14', className)}>
      {/* Botones laterales. */}
      <span aria-hidden className="absolute top-[104px] -left-[3px] h-7 w-[3px] rounded-l-sm bg-[#1d2029]" />
      <span aria-hidden className="absolute top-[146px] -left-[3px] h-12 w-[3px] rounded-l-sm bg-[#1d2029]" />
      <span aria-hidden className="absolute top-[132px] -right-[3px] h-16 w-[3px] rounded-r-sm bg-[#1d2029]" />
      <div className={cx('relative flex aspect-[9/19.2] flex-col overflow-hidden rounded-[37px]', screenClassName)}>
        <StatusBar time={time} dark={darkStatus} />
        <span aria-hidden className="absolute top-[9px] left-1/2 z-20 h-[25px] w-[88px] -translate-x-1/2 rounded-full bg-black" />
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
        <span aria-hidden className={cx('mx-auto mt-1 mb-2 block h-[4px] w-[108px] shrink-0 rounded-full', darkStatus ? 'bg-white/85' : 'bg-foreground/80')} />
      </div>
    </div>
  )
}

/**
 * Una ventana de aplicación de escritorio para mockups (POS de mostrador, CRM): barra de título con
 * sus tres botones, título centrado y, a la derecha, lo que pases en `toolbar`.
 */
export function AppWindow({
  title,
  children,
  toolbar,
  className = '',
  bodyClassName = '',
}: {
  title: ReactNode
  children: ReactNode
  toolbar?: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <div className={cx('flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border-strong bg-surface', className)}>
      <div className="grid h-11 shrink-0 grid-cols-[64px_1fr_64px] items-center border-b border-border px-3.5">
        <span aria-hidden className="flex gap-[7px]">
          <i className="size-[11px] rounded-full bg-[#ff5f57]" />
          <i className="size-[11px] rounded-full bg-[#febc2e]" />
          <i className="size-[11px] rounded-full bg-[#28c840]" />
        </span>
        <span className="min-w-0 truncate text-center text-caption font-medium text-muted-foreground">{title}</span>
        <span className="flex justify-end">{toolbar}</span>
      </div>
      <div className={cx('relative min-h-0 flex-1', bodyClassName)}>{children}</div>
    </div>
  )
}

/** Una nota corta bajo un mockup: qué tocar y qué esperar. */
export function Hint({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-caption text-pretty text-faint', className)}>{children}</p>
}

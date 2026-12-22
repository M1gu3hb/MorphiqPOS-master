import { HugeiconsIcon } from '@hugeicons/react'
import { RepeatIcon } from '@hugeicons/core-free-icons'
import { forwardRef, useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { CodeDisclosure, UseChip } from '@/originals/parts'
import { CodeBlock } from '@/site/code'
import { cx } from '@/site/ui'

import type { EffectMeta, Level } from './meta'

// Morphiq Originals · Efectos de pantalla: las piezas de la página (la sección de cada efecto, el botón
// Repetir, el estado ocupado compartido y los átomos de los mini casos).
//
// Todo plano a propósito: bordes en vez de sombras y colores opacos de los tokens del sitio. La foto
// que toma el motor para inclinar la página no ve sombras, máscaras, rotaciones ni pseudo-elementos, y
// nada se anima solo (un punto que parpadea obligaría a fotografiar la página otra vez cada 120 ms).

export const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms))

/**
 * Si queda un efecto de pantalla en curso: un giro o un escáner del kit, una inclinación, una sacudida
 * o una gota. El lienzo de la ola (`data-sweep-band`) cuenta aparte: sigue en la página después de que
 * `html[data-sweep]` se va, mientras la ola termina de salir, y el kit no acepta otro giro hasta que lo
 * quita (`turn` devolvería false y el siguiente «Repetir» no se vería).
 */
function moving() {
  const root = document.documentElement
  return (
    root.hasAttribute('data-sweep') ||
    root.hasAttribute('data-fx-shake') ||
    document.querySelector('[data-glass-gather], [data-sweep-band], [data-fx-layer="droplet"]') !== null
  )
}

/** Se resuelve cuando la pantalla queda quieta (o a los `max` ms, pase lo que pase). */
export function quiet(max = 7000) {
  return new Promise<void>((done) => {
    const until = performance.now() + max
    const check = () => {
      if (!moving() || performance.now() > until) done()
      else window.setTimeout(check, 90)
    }
    check()
  })
}

/**
 * El estado ocupado de una sección: el disparador del mini caso y «Repetir» lo comparten. `run` lo
 * aplica con flushSync ANTES del efecto (la foto de la página ya trae el botón ocupado), espera lo que
 * devuelva `play` y luego a que la pantalla quede quieta: un efecto de pantalla no se dispara en ráfaga.
 */
export function useMoment({ min = 900 }: { min?: number } = {}) {
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const alive = useRef(true)
  useEffect(
    () => () => {
      alive.current = false
    },
    [],
  )
  const run = useCallback(
    async (play: () => unknown) => {
      if (lock.current) return
      lock.current = true
      flushSync(() => setBusy(true))
      const began = performance.now()
      try {
        await play()
      } catch (error) {
        reportError(error)
      }
      await wait(140)
      await quiet()
      const rest = min - (performance.now() - began)
      if (rest > 0) await wait(rest)
      lock.current = false
      if (alive.current) setBusy(false)
    },
    [min],
  )
  return { busy, run }
}

// ─── Encabezado de nivel y etiquetas ────────────────────────────────────────

const LEVELS: Record<Level, { label: string; dot: string; title: string }> = {
  Pantalla: { label: 'Pantalla completa', dot: 'bg-brand', title: 'Mueve toda la pantalla: sólo para el momento del negocio' },
  Regional: { label: 'Regional', dot: 'bg-cyan', title: 'La página se recoge hacia un punto sin cambiar de pantalla' },
  Local: { label: 'Local', dot: 'bg-faint', title: 'No mueve la página' },
}

/** Qué tanto de la pantalla mueve un efecto. */
export function LevelTag({ level, short = false, className = '' }: { level: Level; short?: boolean; className?: string }) {
  const l = LEVELS[level]
  return (
    <span title={l.title} className={cx('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 text-caption font-medium whitespace-nowrap text-foreground', className)}>
      <span aria-hidden className={cx('size-1.5 rounded-full', l.dot)} />
      {short ? level : l.label}
    </span>
  )
}

/** «En vivo», para la barra de un escenario sin opciones. Quieto a propósito. */
export function LiveTag({ children = 'En vivo' }: { children?: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center gap-2 pl-1 font-mono text-micro tracking-[0.12em] text-faint uppercase max-sm:h-auto max-sm:min-h-8 max-sm:pr-28">
      <span aria-hidden className="size-1.5 rounded-full bg-ok" />
      {children}
    </span>
  )
}

/** El nombre de un grupo de opciones en la barra del escenario. */
export function ToolbarLabel({ children }: { children: ReactNode }) {
  return <span className="mr-1 pl-1 text-caption text-faint max-sm:flex max-sm:min-h-8 max-sm:w-full max-sm:items-center max-sm:pr-28">{children}</span>
}

// ─── Repetir ────────────────────────────────────────────────────────────────

/** Vuelve a reproducir el momento de la sección. Ocupado mientras el efecto corre (y no se apila). */
export function ReplayButton({ onReplay, onWarm, busy, name, className = '' }: { onReplay: () => void; onWarm?: () => void; busy: boolean; name: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => !busy && onReplay()}
      onPointerEnter={onWarm}
      onFocus={onWarm}
      aria-disabled={busy || undefined}
      aria-label={`${busy ? 'En curso' : 'Repetir'}: ${name}`}
      className={cx(
        'press inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-border-strong bg-surface pr-3.5 pl-1.5 text-ui font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        busy ? 'cursor-progress text-muted-foreground' : 'text-foreground hover:border-brand/45 hover:bg-muted',
        className,
      )}
    >
      <span aria-hidden className={cx('grid size-5 place-items-center rounded-full', busy ? 'bg-muted' : 'bg-foreground text-background')}>
        {busy ? <span className="size-1.5 rounded-full bg-faint" /> : <HugeiconsIcon icon={RepeatIcon} className="size-3" strokeWidth={2.2} />}
      </span>
      {busy ? 'En curso' : 'Repetir'}
    </button>
  )
}

// ─── La sección de un efecto ────────────────────────────────────────────────

export type EffectSectionProps = {
  meta: EffectMeta
  /** El código para usarlo (la llamada a fx). */
  code: string
  /** El nombre del archivo del código. */
  file: string
  /** Opciones en la barra del escenario (tono, dirección, respuesta). Sin ellas: «En vivo». */
  toolbar?: ReactNode
  /** Repetir: vuelve a reproducir el momento desde el principio. */
  onReplay: () => void
  /** Prepara el efecto al acercarse a Repetir (warmTurn, warmPulse, warmFly). */
  onWarm?: () => void
  busy: boolean
  /** Qué tocar y qué esperar, bajo el escenario. */
  hint?: ReactNode
  /**
   * El resultado en palabras, para quien usa lector de pantalla. Va en una región `role="status"` que
   * siempre está montada: una región con `aria-live` que aparece junto con su texto no se anuncia.
   */
  status?: string
  /** Clases del escenario (altura, relleno). */
  stageClassName?: string
  /** El mini caso. */
  children: ReactNode
}

/**
 * Una sección por efecto: a la izquierda el verbo, qué pasa en la pantalla, los momentos de negocio y
 * dónde se usa (fijo mientras bajas en escritorio); a la derecha el escenario plano con el mini caso y
 * su barra (opciones y Repetir), una nota y el código.
 */
export function EffectSection({ meta, code, file, toolbar, onReplay, onWarm, busy, hint, status = '', stageClassName = '', children }: EffectSectionProps) {
  const title = `${meta.id}-titulo`
  return (
    <section id={meta.id} aria-labelledby={title} className="border-t border-border py-14 sm:py-20">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.55fr)] lg:gap-12 xl:gap-16">
        <header className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
          <p className="flex min-w-0 items-center gap-2.5 font-mono text-caption text-faint">
            <span className="text-foreground">{meta.index}</span>
            <span aria-hidden className="h-3 w-px shrink-0 bg-border-strong" />
            <span className="truncate">{meta.call}</span>
          </p>
          <div className="flex flex-col gap-1">
            <h2 id={title} className="text-[30px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[36px]">
              {meta.verb}
            </h2>
            <p className="text-body-sm font-medium text-muted-foreground">{meta.name}</p>
          </div>
          <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">{meta.description}</p>
          <div className="flex flex-col gap-2.5">
            <span className="font-mono text-micro tracking-[0.14em] text-faint uppercase">Momentos</span>
            <ul className="flex flex-col gap-1.5">
              {meta.moments.map((m) => (
                <li key={m} className="flex gap-2.5 text-body-sm text-foreground">
                  <span aria-hidden className="mt-[10px] h-px w-3 shrink-0 bg-border-strong" />
                  {m}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelTag level={meta.level} />
            {meta.uses.map((u) => (
              <UseChip key={u} use={u} />
            ))}
          </div>
        </header>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="overflow-hidden rounded-2xl border border-border bg-stage">
            {/* En el teléfono «Repetir» flota arriba a la derecha: la primera línea (la etiqueta) le deja su lugar y las opciones usan todo el ancho. */}
            <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border bg-surface px-2.5 py-2 sm:px-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">{toolbar ?? <LiveTag />}</div>
              <ReplayButton onReplay={onReplay} onWarm={onWarm} busy={busy} name={meta.verb} className="max-sm:absolute max-sm:top-2 max-sm:right-2.5" />
            </div>
            <div className={cx('relative flex min-h-[460px] items-center justify-center px-4 py-10 sm:px-10', stageClassName)}>{children}</div>
          </div>
          {hint && <p className="px-1 text-caption text-pretty text-faint">{hint}</p>}
          {/* En escritorio el código va abierto junto al caso; en una sola columna se pliega para no alargar la página. */}
          <CodeBlock code={code} title={file} className="mt-2 max-lg:hidden" />
          <CodeDisclosure code={code} title={file} className="mt-1 lg:hidden" />
        </div>
      </div>
      <p role="status" className="sr-only">
        {status}
      </p>
    </section>
  )
}

// ─── Átomos de los mini casos ───────────────────────────────────────────────

/** La tarjeta de un mini caso: superficie opaca con borde. */
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={cx('w-full overflow-hidden rounded-2xl border border-border bg-surface text-foreground', className)}>{children}</div>
}

/** Una línea de ticket: lo de la izquierda y el monto a la derecha. */
export function Line({ label, value, className = '', strong = false }: { label: ReactNode; value: ReactNode; className?: string; strong?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4', strong ? 'text-body font-semibold text-foreground' : 'text-ui text-muted-foreground', className)}>
      <span className="min-w-0 text-pretty">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  )
}

/** Un divisor horizontal. */
export function Rule({ dashed = false, className = '' }: { dashed?: boolean; className?: string }) {
  return <div aria-hidden className={cx('border-t', dashed ? 'border-dashed border-border-strong' : 'border-border', className)} />
}

type CaseButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'brand' | 'plain' | 'danger' | 'ok'; busy?: boolean; size?: 'md' | 'lg' }

/**
 * El botón principal de un mini caso. `busy` lo deja `aria-disabled` (no `disabled`: conserva el foco y
 * el efecto puede seguir saliendo de él) y no acepta otra pulsación.
 */
export const CaseButton = forwardRef<HTMLButtonElement, CaseButtonProps>(function CaseButton({ tone = 'brand', busy = false, size = 'lg', className = '', onClick, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-disabled={busy || undefined}
      onClick={(e) => {
        if (busy) return e.preventDefault()
        onClick?.(e)
      }}
      {...rest}
      className={cx(
        'press inline-flex w-full items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        size === 'lg' ? 'h-12 px-5 text-body-sm' : 'h-10 px-4 text-ui',
        tone === 'brand' && 'bg-brand text-white hover:brightness-110',
        tone === 'ok' && 'bg-ok text-white hover:brightness-105 dark:text-[#04150d]',
        tone === 'danger' && 'bg-danger text-white hover:brightness-105',
        tone === 'plain' && 'border border-border-strong bg-surface text-foreground hover:bg-muted',
        busy && 'cursor-progress',
        className,
      )}
    >
      {children}
    </button>
  )
})

/** La tecla de borrar un dígito de un teclado de PIN: una flecha de retroceso con su ×, dibujada aquí (Hugeicons no la trae). */
export function Retroceso({ className = 'size-[22px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.2 5h9.3A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5H9.2a2 2 0 0 1-1.5-.68L2.6 12.66a1 1 0 0 1 0-1.32L7.7 5.68A2 2 0 0 1 9.2 5Z" />
      <path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
    </svg>
  )
}

/** Desplaza a una sección (suave sólo si se permite el movimiento) y deja el ancla en la dirección. */
export function jumpTo(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(history.state, '', `#${id}`)
}

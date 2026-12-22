import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, ArrowDown01Icon, ArrowReloadHorizontalIcon, ArrowUp01Icon, CodeIcon } from '@hugeicons/core-free-icons'
import NumberFlow, { type Format } from '@number-flow/react'
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { flushSync } from 'react-dom'

import { getGlassEngine } from '@/components/liquid-glass/engine'
import { Inline } from '@/site/chrome'
import { CodeBlock, CopyButton } from '@/site/code'
import { cx } from '@/site/ui'

import { hora, iniciales } from '../mx'
import { Hint, UseChip } from '../parts'
import type { Level, PatternMeta } from './meta'

// Morphiq Originals · Patrones de app: las piezas de la página (la sección de cada receta, su código,
// el estado ocupado de una demo) y los átomos planos de los mockups.
//
// Todo plano a propósito: bordes en vez de sombras y colores opacos de los tokens del sitio. Mientras
// la página se inclina se ve una foto quieta, y esa foto no ve sombras, máscaras ni rotaciones. Nada
// se anima en bucle dentro de un mockup: obligaría a fotografiar la página otra vez cada 120 ms.

// ─── Tiempo ─────────────────────────────────────────────────────────────────

export const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms))

/**
 * El reloj de una escena: arranca en la hora que muestra el teléfono del demo (`'14:06'`) y avanza con
 * los minutos reales. Así la barra de estado y los sellos («Actualizado 14:06») dicen lo mismo a la
 * hora que visites la página. Devuelve la hora para pintar y una función para sellar un momento.
 * En tu app usa `hora()` tal cual.
 */
export function useRelojEscena(inicio: string) {
  const [base] = useState(() => {
    const [h = 0, m = 0] = inicio.split(':').map(Number)
    const escena = new Date()
    escena.setHours(h, m, 0, 0)
    return { escena: escena.getTime(), real: Date.now() }
  })
  const sello = useCallback(() => hora(new Date(base.escena + Date.now() - base.real)), [base])
  const [texto, setTexto] = useState(sello)
  useEffect(() => {
    let id = 0
    // Cambia justo al pasar el minuto de la escena (arrancó en el segundo 0).
    const sigue = () => {
      id = window.setTimeout(() => {
        setTexto(sello())
        sigue()
      }, 60_000 - ((Date.now() - base.real) % 60_000) + 30)
    }
    sigue()
    return () => window.clearTimeout(id)
  }, [base, sello])
  return [texto, sello] as const
}

/**
 * Si queda un efecto de pantalla en curso: un giro o escáner del kit (también su banda, que termina
 * después de quitar `data-sweep`: mientras siga, un giro nuevo no arranca), una inclinación, una
 * sacudida o una gota.
 */
export function screenMoving() {
  const root = document.documentElement
  return (
    root.hasAttribute('data-sweep') ||
    root.hasAttribute('data-fx-shake') ||
    document.querySelector('[data-sweep-band], [data-glass-gather], [data-fx-layer="droplet"]') !== null
  )
}

/** Se resuelve cuando la pantalla queda quieta (o a los `max` ms, pase lo que pase). */
export function quiet(max = 7000) {
  return new Promise<void>((done) => {
    const until = performance.now() + max
    const check = () => {
      if (!screenMoving() || performance.now() > until) done()
      // Corto: la demo se libera casi en cuanto la pantalla queda quieta (repetir al terminar no se pierde).
      else window.setTimeout(check, 40)
    }
    check()
  })
}

/**
 * Si la página ya se inclina o gira por algo ajeno (un giro, un aviso que llega, un latido): una
 * inclinación nueva le quitaría el lugar. `own` es un lienzo propio, que no cuenta.
 */
export function pageBusy(own?: Element | null) {
  const root = document.documentElement
  if (root.hasAttribute('data-sweep') || root.hasAttribute('data-fx-shake')) return true
  for (const field of document.querySelectorAll('[data-glass-gather]')) if (field !== own) return true
  return false
}

/** Corre `step` en cada cuadro del motor del vidrio (o de requestAnimationFrame sin motor) hasta que devuelva `false`. */
export function drive(step: (dt: number) => boolean): () => void {
  const engine = getGlassEngine()
  if (engine) return engine.drive(step)
  let last = performance.now()
  let id = 0
  let stopped = false
  const tick = (now: number) => {
    if (stopped) return
    const dt = Math.min(1 / 30, Math.max(0, now - last) / 1000)
    last = now
    if (step(dt)) id = requestAnimationFrame(tick)
  }
  id = requestAnimationFrame(tick)
  return () => {
    stopped = true
    cancelAnimationFrame(id)
  }
}

/**
 * El estado ocupado de una demo con efecto de pantalla. `run` lo aplica con flushSync ANTES del efecto
 * (la foto de la página ya trae el control ocupado), espera lo que devuelva `play` y luego a que la
 * pantalla quede quieta: un efecto de pantalla no se dispara en ráfaga.
 */
export function useLock() {
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const run = useCallback(async (play: () => unknown) => {
    if (lock.current) return
    lock.current = true
    flushSync(() => setBusy(true))
    try {
      await play()
    } catch (error) {
      reportError(error)
    }
    await wait(120)
    await quiet()
    lock.current = false
    if (alive.current) setBusy(false)
  }, [])
  return { busy, run, alive }
}

/**
 * Cuando una vista del mockup reemplaza a otra, el control enfocado desaparece y el foco cae al cuerpo
 * de la página: con teclado o lector de pantalla, quien estaba ahí se pierde. Llama a la función que
 * devuelve justo antes del cambio; cuando cambia `key`, si el foco se perdió, pasa a `target()` sin
 * desplazar la página.
 */
export function useFocusRescue(key: unknown, target: () => HTMLElement | null | undefined) {
  const armed = useRef(false)
  const pick = useRef(target)
  pick.current = target
  useEffect(() => {
    if (!armed.current) return
    armed.current = false
    const active = document.activeElement
    if (active && active !== document.body) return
    pick.current()?.focus({ preventScroll: true })
  }, [key])
  return useCallback(() => void (armed.current = true), [])
}

// ─── Movimiento disponible ──────────────────────────────────────────────────

const REDUCED = '(prefers-reduced-motion: reduce)'
const onReduced = (cb: () => void) => {
  const query = matchMedia(REDUCED)
  query.addEventListener('change', cb)
  return () => query.removeEventListener('change', cb)
}

/** `full`: hay efectos; `reduced`: movimiento reducido; `flat`: sin WebGL2. En los dos últimos, el resultado llega igual. */
export function useMotionMode(): 'full' | 'reduced' | 'flat' | null {
  const reduced = useSyncExternalStore(onReduced, () => matchMedia(REDUCED).matches, () => false)
  const [webgl, setWebgl] = useState<boolean | null>(null)
  useEffect(() => setWebgl(!!getGlassEngine()), [])
  if (webgl === null) return null
  return reduced ? 'reduced' : webgl ? 'full' : 'flat'
}

/** Qué verá quien lee: con efectos, o sin ellos y con el mismo resultado. */
export function ModePill() {
  const mode = useMotionMode()
  if (!mode) return <span className="h-7" />
  const text = { full: 'Movimiento completo', reduced: 'Movimiento reducido: mismo resultado, sin efectos', flat: 'Sin WebGL2: mismo resultado, sin efectos' }[mode]
  const dot = { full: 'bg-ok', reduced: 'bg-[#e08600] dark:bg-[#ffbf3d]', flat: 'bg-faint' }[mode]
  return (
    <span role="status" className="inline-flex h-7 items-center gap-2 rounded-full border border-border px-3 text-caption font-medium text-muted-foreground">
      <span aria-hidden className={cx('size-1.5 rounded-full', dot)} />
      {text}
    </span>
  )
}

// ─── Íconos, niveles y etiquetas ────────────────────────────────────────────

export type Icon = ComponentProps<typeof HugeiconsIcon>['icon']

/** Un ícono de Hugeicons con el trazo de los mockups. */
export function Ico({ icon, size = 18, stroke = 1.75, className }: { icon: Icon; size?: number; stroke?: number; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={cx('shrink-0', className)} aria-hidden />
}

const LEVELS: Record<Level, { label: string; dot: string; title: string; legend: string }> = {
  Pantalla: { label: 'Pantalla completa', dot: 'bg-brand', title: 'Mueve toda la pantalla: sólo para el momento que pesa', legend: 'sólo el momento que pesa' },
  Regional: { label: 'Regional', dot: 'bg-cyan', title: 'La página se recoge hacia un punto sin cambiar de pantalla', legend: 'se recoge hacia un punto' },
  Local: { label: 'Local', dot: 'bg-faint', title: 'No mueve la página', legend: 'no mueve la página' },
}

/** Qué tanto de la pantalla mueve una receta. */
export function LevelTag({ level, short = false, className = '' }: { level: Level; short?: boolean; className?: string }) {
  const l = LEVELS[level]
  return (
    <span title={l.title} className={cx('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 text-caption font-medium whitespace-nowrap text-foreground', className)}>
      <span aria-hidden className={cx('size-1.5 rounded-full', l.dot)} />
      {short ? level : l.label}
    </span>
  )
}

/** La escalera de intensidad: qué quiere decir cada nivel (en táctil no hay `title` que leer). */
export function LevelLegend({ className = '' }: { className?: string }) {
  return (
    <ul aria-label="Niveles de intensidad" className={cx('flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-muted-foreground', className)}>
      {(Object.keys(LEVELS) as Level[]).map((level) => (
        <li key={level} className="flex items-center gap-2">
          <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', LEVELS[level].dot)} />
          <span>
            <span className="font-medium text-foreground">{LEVELS[level].label}</span>
            <span aria-hidden> · </span>
            <span className="sr-only">: </span>
            {LEVELS[level].legend}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** El nombre de un grupo de opciones en la barra del escenario. */
export function ToolbarLabel({ children }: { children: ReactNode }) {
  return <span className="mr-0.5 pl-1.5 text-caption text-faint">{children}</span>
}

/** Regresa la demo a como empezó. */
export function ResetButton({ onReset, disabled = false, label = 'Reiniciar' }: { onReset: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onReset}
      disabled={disabled}
      className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
    >
      <Ico icon={ArrowReloadHorizontalIcon} size={14} />
      {label}
    </button>
  )
}

// ─── El código de una receta ────────────────────────────────────────────────

/** El código de una receta: el archivo y el botón de copiar siempre a la vista; el código, al abrirlo. */
export function RecipeCode({ code, file }: { code: string; file: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-code">
      <div className="flex h-11 items-center gap-1 pr-1.5 pl-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="press flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-ui font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <Ico icon={CodeIcon} size={16} />
          <span className="shrink-0">{open ? 'Ocultar el código' : 'Ver el código'}</span>
          <span className="min-w-0 truncate font-mono text-caption text-faint">{file}</span>
          <Ico icon={open ? ArrowUp01Icon : ArrowDown01Icon} size={16} className="ml-auto" />
        </button>
        {!open && <CopyButton text={code} />}
      </div>
      {open && (
        <div id={id} className="border-t border-border">
          <CodeBlock code={code} bare />
        </div>
      )}
    </div>
  )
}

// ─── La sección de una receta ───────────────────────────────────────────────

export type RecipeSectionProps = {
  meta: PatternMeta
  /** El código para copiar. */
  code: string
  /** El nombre del archivo del código. */
  file: string
  /** Opciones en la barra del escenario. */
  toolbar?: ReactNode
  /** Regresa la demo a como empezó. */
  onReset?: () => void
  /** Reiniciar no está disponible (un efecto en curso). */
  resetDisabled?: boolean
  /** Qué tocar y qué esperar, bajo el escenario. */
  hint?: ReactNode
  /** Clases del escenario (relleno, alto). */
  stageClassName?: string
  /** El mockup: un teléfono o una ventana. */
  children: ReactNode
}

/**
 * Una sección por receta. En escritorio: a la izquierda el número, el título, el problema y abajo la
 * receta; a la derecha el escenario plano con su barra, una nota y el código. En teléfono: título y
 * problema, la demo, y luego la receta.
 */
export function RecipeSection({ meta, code, file, toolbar, onReset, resetDisabled, hint, stageClassName = '', children }: RecipeSectionProps) {
  const title = `${meta.id}-titulo`
  return (
    // Sin scroll-mt: el html ya deja 5rem arriba para el encabezado fijo, y la sección trae su propio aire.
    <section id={meta.id} aria-labelledby={title} className="border-t border-border py-14 sm:py-20">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.22fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-10 xl:gap-x-20">
        <header className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
          <p className="flex min-w-0 items-center gap-2.5 font-mono text-caption text-faint">
            <span className="text-foreground">{meta.index}</span>
            <span aria-hidden className="h-3 w-px shrink-0 bg-border-strong" />
            <span className="truncate">{meta.api}</span>
          </p>
          <h2 id={title} className="text-[30px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[36px]">
            {meta.title}
          </h2>
          <div className="flex flex-col gap-2">
            <span className="font-mono text-micro tracking-[0.14em] text-faint uppercase">El problema</span>
            <p className="max-w-[56ch] text-body text-pretty text-muted-foreground">
              <Inline text={meta.problem} />
            </p>
          </div>
        </header>

        <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="overflow-hidden rounded-2xl border border-border bg-stage">
            <div className="flex min-h-12 flex-wrap items-center gap-1.5 border-b border-border px-2.5 py-2">
              {toolbar ?? (
                <span className="inline-flex h-8 items-center gap-2 pl-1.5 font-mono text-micro tracking-[0.12em] text-faint uppercase">
                  <span aria-hidden className="size-1.5 rounded-full bg-ok" />
                  En vivo
                </span>
              )}
              {onReset && (
                <span className="ml-auto">
                  <ResetButton onReset={onReset} disabled={resetDisabled} />
                </span>
              )}
            </div>
            <div className={cx('flex justify-center px-4 py-8 sm:px-8 sm:py-10', stageClassName)}>{children}</div>
          </div>
          {hint && <Hint className="px-1">{hint}</Hint>}
          <RecipeCode code={code} file={file} />
        </div>

        <div className="flex min-w-0 flex-col gap-7 lg:col-start-1 lg:row-start-2">
          <div className="flex flex-col gap-3.5">
            <span className="font-mono text-micro tracking-[0.14em] text-faint uppercase">La receta</span>
            <ol className="flex flex-col gap-3">
              {meta.steps.map((step, i) => (
                <li key={i} className="grid grid-cols-[24px_minmax(0,1fr)] gap-3 text-body-sm text-pretty text-foreground">
                  <span aria-hidden className="grid size-6 place-items-center rounded-full border border-border-strong font-mono text-micro text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">
                    <Inline text={step} />
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <dl className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <dt className="text-caption font-semibold text-foreground">Sin movimiento</dt>
              <dd className="text-caption text-pretty text-muted-foreground">
                <Inline text={meta.still} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-caption font-semibold text-foreground">Cuándo no</dt>
              <dd className="text-caption text-pretty text-muted-foreground">
                <Inline text={meta.avoid} />
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelTag level={meta.level} />
            {meta.uses.map((u) => (
              <UseChip key={u} use={u} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Átomos de los mockups ──────────────────────────────────────────────────

const PESOS = { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const satisfies Format

/**
 * Un número que rueda al cambiar (NumberFlow, es-MX). NumberFlow dibuja sus dígitos en un shadow root
 * y la foto de la página (la que se inclina) sólo recorre el DOM normal: el mismo número va también
 * como texto en la misma celda, con el relleno transparente. En pantalla se ve NumberFlow; en la foto, el texto.
 */
export function Cifra({ value, format, suffix = '', className }: { value: number; format?: Format; suffix?: string; className?: string }) {
  const text = new Intl.NumberFormat('es-MX', format).format(value) + suffix
  return (
    <span className={cx('inline-grid tabular-nums', className)}>
      <span aria-hidden className="col-start-1 row-start-1 [-webkit-text-fill-color:transparent] select-none">
        {text}
      </span>
      <NumberFlow value={value} locales="es-MX" format={format} suffix={suffix} className="col-start-1 row-start-1" />
    </span>
  )
}

/** Pesos con centavos que ruedan al cambiar. */
export function Pesos({ value, className }: { value: number; className?: string }) {
  return <Cifra value={value} format={PESOS} className={className} />
}

const AVATAR = ['#3d7bff', '#0e9f6e', '#c2410c', '#7c3aed', '#0e7490', '#be185d']

/** Un disco plano con las iniciales. */
export function Avatar({ name, color, className = 'size-9 text-caption' }: { name: string; color?: string; className?: string }) {
  const tint = color ?? AVATAR[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR.length]
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center rounded-full font-semibold text-white', className)} style={{ background: tint }}>
      {iniciales(name)}
    </span>
  )
}

/**
 * Un campo de texto plano para los mockups: etiqueta, campo y, si lo hay, el error unido con aria-describedby.
 * La foto de la página (la que se inclina o gira) sólo dibuja nodos de texto, y el valor de un <input> no lo
 * es: sin más, los campos saldrían vacíos mientras la página se mueve. Por eso el valor (o el placeholder)
 * va también como texto encima del campo, con el relleno transparente: en pantalla se ve el input; en la foto, el texto.
 */
export function TextField({
  label,
  error,
  note,
  className = '',
  inputClassName = '',
  ...input
}: { label: string; error?: string; note?: string; className?: string; inputClassName?: string; ref?: Ref<HTMLInputElement> } & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>) {
  const id = useId()
  const help = `${id}-ayuda`
  const value = input.value == null ? '' : String(input.value)
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-caption font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative min-w-0">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || note ? help : undefined}
          {...input}
          className={cx(
            'h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-ui text-foreground placeholder:text-faint focus-visible:outline-2 focus-visible:-outline-offset-1',
            // Con error, el foco no lo tapa: el borde sigue rojo y el anillo también.
            error ? 'border-danger focus-visible:outline-danger/35' : 'border-border-strong focus-visible:border-brand focus-visible:outline-brand/35',
            inputClassName,
          )}
        />
        <span
          aria-hidden
          className={cx(
            'pointer-events-none absolute inset-0 flex items-center overflow-hidden border border-transparent px-3 text-ui whitespace-pre [-webkit-text-fill-color:transparent] select-none',
            value ? 'text-foreground' : 'text-faint',
            inputClassName,
          )}
        >
          {value || input.placeholder}
        </span>
      </div>
      {error ? (
        <p id={help} className="flex items-start gap-1.5 text-caption text-danger">
          <Ico icon={AlertCircleIcon} size={14} className="mt-px" />
          <span className="text-pretty">{error}</span>
        </p>
      ) : note ? (
        <p id={help} className="text-caption text-faint">
          {note}
        </p>
      ) : null}
    </div>
  )
}

// ─── Estilos propios ────────────────────────────────────────────────────────

const CSS = `
@keyframes pat-spin{to{transform:rotate(360deg)}}
.pat-spin{animation:pat-spin .8s linear infinite}
@keyframes pat-in{from{opacity:0;transform:translateY(4px)}}
.pat-in{animation:pat-in .32s cubic-bezier(.23,1,.32,1) both}
@media (prefers-reduced-motion:reduce){.pat-spin{animation:none}.pat-in{animation:pat-fade .15s ease-out both}}
@keyframes pat-fade{from{opacity:0}}
`

/** Los fotogramas de la página (una vez, en la ruta): el giro del indicador y la entrada de un aviso. */
export function PatronesStyles() {
  return <style>{CSS}</style>
}

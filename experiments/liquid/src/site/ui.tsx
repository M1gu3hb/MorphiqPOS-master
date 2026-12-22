import { useId, useRef, type ReactNode } from 'react'

// Controles del marco del sitio (no del kit): pestañas de texto y un botón sobrio. El vidrio sólo vive en
// las demos y en los momentos que lo merecen; el marco se queda quieto y legible.

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Pestañas planas (role=tablist) para «Vista previa / Código», gestores de paquetes y filtros. */
export function TextTabs<T extends string>({
  value,
  onChange,
  options,
  label,
  className = '',
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: readonly { value: T; label: ReactNode }[]
  label: string
  className?: string
  size?: 'sm' | 'md'
}) {
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const move = (dir: number) => {
    const i = options.findIndex((o) => o.value === value)
    const next = options[(i + dir + options.length) % options.length]
    onChange(next.value)
    requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus())
  }
  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className={cx('inline-flex items-center gap-0.5 rounded-lg', className)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') (e.preventDefault(), move(1))
        if (e.key === 'ArrowLeft') (e.preventDefault(), move(-1))
      }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            id={`${id}-${o.value}`}
            type="button"
            role="tab"
            data-value={o.value}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              'press rounded-md font-medium whitespace-nowrap',
              size === 'sm' ? 'h-7 px-2 text-caption' : 'h-8 px-3 text-ui',
              on ? 'bg-muted text-foreground shadow-[inset_0_0_0_1px_var(--border)]' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Botón sobrio del marco. `tone="brand"` para la acción principal de una sección. */
export function Button({
  children,
  onClick,
  tone = 'plain',
  size = 'md',
  className = '',
  type = 'button',
  disabled,
  ...rest
}: {
  children: ReactNode
  onClick?: () => void
  tone?: 'plain' | 'brand' | 'ghost'
  size?: 'sm' | 'md'
  className?: string
  type?: 'button' | 'submit'
  disabled?: boolean
  'aria-label'?: string
  title?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      {...rest}
      className={cx(
        'press inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap disabled:opacity-45',
        size === 'sm' ? 'h-8 px-3 text-ui' : 'h-10 px-4 text-body-sm',
        tone === 'brand' && 'bg-brand text-white hover:brightness-110',
        tone === 'plain' && 'border border-border-strong bg-surface text-foreground hover:bg-muted',
        tone === 'ghost' && 'text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  )
}

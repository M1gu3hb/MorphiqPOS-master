import { HugeiconsIcon } from '@hugeicons/react'
import type { ButtonHTMLAttributes, ComponentProps, CSSProperties, KeyboardEvent } from 'react'

// Lo que comparten las piezas del portal. Son las de `ui/base.tsx` y `ui/controles.tsx` sin sus preferencias, su fondo ni su
// sonido: con ellos vendría medio punto de venta en el teléfono del cliente. Mismas clases, mismo aspecto.

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
/** Variables CSS en `style` sin pelear con los tipos. */
export const vars = (v: Record<`--${string}`, string | number | undefined>) => v as CSSProperties

export type IconoDe = ComponentProps<typeof HugeiconsIcon>['icon']
export const Ico = ({ icon, size = 18, stroke = 1.6 }: { icon: IconoDe; size?: number; stroke?: number }) => <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className="p-ico" aria-hidden />

export function Boton({ tono = 'primario', ancho, className, children, ...resto }: { tono?: 'primario' | 'secundario'; ancho?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cx('a-boton', ancho && 'p-ancho', className)} data-tono={tono} {...resto}>
      <span className="a-boton-contenido">{children}</span>
    </button>
  )
}

/**
 * Las flechas de un grupo hecho con botones: `radio` dentro de `radiogroup`, o `tab` dentro de `tablist`. Mueven el foco a la
 * vecina y la eligen; Inicio y Fin van a los extremos. El grupo es una sola parada de Tab.
 */
export function flechas(e: KeyboardEvent<HTMLElement>) {
  const salto = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? 'inicio' : e.key === 'End' ? 'fin' : 0
  if (!salto) return
  const papel = e.currentTarget.getAttribute('role')
  const todos = [...(e.currentTarget.parentElement?.closest('[role=radiogroup],[role=tablist]')?.querySelectorAll<HTMLElement>(`[role=${papel}]:not(:disabled)`) ?? [])]
  const i = todos.indexOf(e.currentTarget)
  const j = salto === 'inicio' ? 0 : salto === 'fin' ? todos.length - 1 : (i + salto + todos.length) % todos.length
  e.preventDefault()
  todos[j]?.focus({ preventScroll: true })
  todos[j]?.click()
}

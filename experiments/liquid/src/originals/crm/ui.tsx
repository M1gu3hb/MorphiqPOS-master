// CRM con pulso · piezas chicas: íconos, montos que ruedan (con su texto gemelo para la foto que el
// kit inclina), avatares de iniciales, la marca de Cenit Solar, etiquetas planas y los estilos que
// Tailwind no da.

import { HugeiconsIcon } from '@hugeicons/react'
import { Sun03Icon } from '@hugeicons/core-free-icons'
import NumberFlow from '@number-flow/react'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'

import { getGlassEngine } from '@/components/liquid-glass/engine'
import { cx } from '@/site/ui'
import { iniciales } from '../mx'
import { VENDEDORES, type VendedorId } from './data'

type Icon = ComponentProps<typeof HugeiconsIcon>['icon']

/** Un ícono de Hugeicons con el trazo del CRM. */
export function Ico({ icon, size = 18, stroke = 1.75, className }: { icon: Icon; size?: number; stroke?: number; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={cx('shrink-0', className)} aria-hidden />
}

const PESOS = { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 } as const
const PORCIENTO = { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 } as const
const pesos = new Intl.NumberFormat('es-MX', PESOS)
const porciento = new Intl.NumberFormat('es-MX', PORCIENTO)
const enteros = new Intl.NumberFormat('es-MX')

/**
 * Un número que rueda al cambiar (NumberFlow, es-MX), con su texto gemelo.
 *
 * NumberFlow dibuja sus dígitos en un shadow root, y la foto de la página que el kit toma para
 * inclinarla sólo recorre el DOM normal: sin ayuda, las cifras desaparecerían mientras la página se
 * inclina. Por eso el mismo número va también como texto en la misma celda, con el relleno
 * transparente: en pantalla se ve NumberFlow; la foto, que pinta el texto con su `color`, trae el gemelo.
 */
function Rueda({ value, texto, format, className }: { value: number; texto: string; format?: ComponentProps<typeof NumberFlow>['format']; className?: string }) {
  return (
    <span className={cx('inline-grid tabular-nums', className)}>
      <span aria-hidden className="col-start-1 row-start-1 [-webkit-text-fill-color:transparent] select-none">
        {texto}
      </span>
      <NumberFlow value={value} locales="es-MX" format={format} className="col-start-1 row-start-1" />
    </span>
  )
}

/** Pesos sin centavos: $1,180,000. */
export const Monto = ({ value, className }: { value: number; className?: string }) => <Rueda value={value} texto={pesos.format(value)} format={PESOS} className={className} />

/** Un porcentaje con un decimal: 40.9 % (es-MX lo escribe pegado: 40.9%). */
export const Porcentaje = ({ value, className }: { value: number; className?: string }) => <Rueda value={value} texto={porciento.format(value)} format={PORCIENTO} className={className} />

/** Un conteo: 12. */
export const Cuenta = ({ value, className }: { value: number; className?: string }) => <Rueda value={value} texto={enteros.format(value)} className={className} />

/**
 * Una raya de 1 px hecha de color plano, no de borde. La foto que el kit inclina pinta cualquier
 * borde como un marco completo (con el borde de arriba): un `border-b` desaparecería y un `border-t`
 * se volvería caja. Esta raya sale idéntica. `lado` la coloca sobre el borde de su padre posicionado.
 */
export function Raya({ lado, className }: { lado?: 'arriba' | 'abajo'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'block shrink-0 bg-border',
        lado === 'arriba' && 'absolute inset-x-0 top-0 h-px',
        lado === 'abajo' && 'absolute inset-x-0 bottom-0 h-px',
        !lado && 'h-px',
        className,
      )}
    />
  )
}

/** Iniciales en un círculo plano: con el color del vendedor, o neutro para un contacto. */
export function Avatar({ vendedor, nombre, size = 24, className }: { vendedor?: VendedorId; nombre?: string; size?: number; className?: string }) {
  const v = vendedor ? VENDEDORES[vendedor] : null
  const texto = v ? v.nombre : (nombre ?? '')
  return (
    <span
      aria-hidden
      title={v ? v.nombre : undefined}
      className={cx('grid shrink-0 place-items-center rounded-full font-semibold tracking-tight select-none', v ? 'text-white' : 'bg-muted text-foreground', className)}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)), ...(v ? { backgroundColor: v.color } : null) }}
    >
      {iniciales(texto)}
    </span>
  )
}

/** La marca de Cenit Solar: un cuadro ámbar plano con el sol. */
export function Marca({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center rounded-[30%] bg-[#e89a0c] text-white dark:bg-[#f0a41c]', className)} style={{ width: size, height: size }}>
      <HugeiconsIcon icon={Sun03Icon} size={Math.round(size * 0.6)} strokeWidth={2} />
    </span>
  )
}

export type TonoChip = 'neutro' | 'aviso' | 'peligro' | 'oro' | 'marca' | 'ok'

const TONOS: Record<TonoChip, string> = {
  neutro: 'bg-muted text-muted-foreground',
  aviso: 'bg-[#e08600]/12 text-[#995700] dark:bg-[#ffbf3d]/12 dark:text-[#ffc95c]',
  peligro: 'bg-danger/12 text-[#c8243a] dark:text-[#ff7a86]',
  oro: 'bg-[#c99a2e]/14 text-[#7d5800] dark:bg-[#f5d27a]/12 dark:text-[#f5d27a]',
  marca: 'bg-brand/12 text-[#2257d6] dark:text-[#7fa6ff]',
  ok: 'bg-ok/14 text-[#0b7a52] dark:text-ok',
}

/** Una etiqueta plana (sin vidrio: en una tarjeta, el vidrio sería ruido). */
export function Chip({ children, tono = 'neutro', icon, className }: { children: ReactNode; tono?: TonoChip; icon?: Icon; className?: string }) {
  return (
    <span className={cx('inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] leading-none font-semibold whitespace-nowrap', TONOS[tono], className)}>
      {icon && <Ico icon={icon} size={11} stroke={2} />}
      {children}
    </span>
  )
}

/** El punto de color de una etapa. */
export const Punto = ({ color, className }: { color: string; className?: string }) => (
  <span aria-hidden className={cx('inline-block size-2 shrink-0 rounded-full', className)} style={{ backgroundColor: color }} />
)

/** Un interruptor plano para cuando no hay WebGL2 (el de vidrio no tendría con qué dibujarse). */
export function Interruptor({ checked, onChange, label, description, color = '#3d7bff' }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; color?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group inline-flex cursor-pointer items-center gap-3 rounded-full text-left text-[14px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]"
    >
      <span aria-hidden className={cx('relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors duration-200', !checked && 'bg-current/20')} style={checked ? { backgroundColor: color } : undefined}>
        <span className={cx('absolute top-[2px] left-[2px] size-5 rounded-full bg-white motion-safe:transition-transform motion-safe:duration-200', checked && 'translate-x-[18px]')} />
      </span>
      <span className="flex flex-col">
        {label}
        {description && <span className="text-[12px] font-normal opacity-60">{description}</span>}
      </span>
    </button>
  )
}

/** Espera `ms` milisegundos (la demo simula al servidor y al correo). */
export const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))

/**
 * Si la página se inclina ahora por un efecto del kit (un giro, el aviso que llega). La ola de un giro
 * sigue cruzando la pantalla un momento después de que se quita `data-sweep` (su banda, `data-sweep-band`).
 */
export const ocupada = () => document.documentElement.hasAttribute('data-sweep') || document.querySelector('canvas[data-glass-gather], [data-sweep-band]') !== null

/**
 * Espera a que la pantalla quede libre de otro efecto del kit (el aviso que llegó, un giro que se
 * soltó), como máximo `max` ms: el latido que sigue necesita la página quieta.
 */
export function libre(max = 900) {
  const inicio = performance.now()
  return new Promise<void>((listo) => {
    const mirar = () => {
      if (!ocupada() || performance.now() - inicio > max) listo()
      else requestAnimationFrame(mirar)
    }
    requestAnimationFrame(mirar)
  })
}

/**
 * Espera a que el menú que se acaba de cerrar termine de irse (se queda montado con `data-ending-style`
 * mientras sale; el de vidrio, hasta que el vidrio vuelve a su botón), como máximo `max` ms.
 */
export function sinMenu(max = 600) {
  const inicio = performance.now()
  return new Promise<void>((listo) => {
    const mirar = () => {
      if (!document.querySelector(':is([data-glass-popup], [data-crm-menu]):is([data-open],[data-ending-style])') || performance.now() - inicio > max) listo()
      else requestAnimationFrame(mirar)
    }
    requestAnimationFrame(mirar)
  })
}

/**
 * Espera a que el diálogo que se acaba de cerrar se vaya del todo (se queda montado mientras se hunde),
 * como máximo `max` ms: lo que sigue (una gota que sale de la tarjeta) no debe salir debajo del panel.
 */
export function sinDialogo(max = 900) {
  const inicio = performance.now()
  return new Promise<void>((listo) => {
    const mirar = () => {
      if (!document.querySelector('[role="dialog"]') || performance.now() - inicio > max) listo()
      else requestAnimationFrame(mirar)
    }
    requestAnimationFrame(mirar)
  })
}

/** Si la pantalla es de escritorio (las cinco columnas a la vista). */
export function useMedia(query: string) {
  const [es, setEs] = useState(() => typeof window !== 'undefined' && matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const cambio = () => setEs(m.matches)
    cambio()
    m.addEventListener('change', cambio)
    return () => m.removeEventListener('change', cambio)
  }, [query])
  return es
}

/** Si el motor de vidrio puede dibujar (WebGL2). Sin él, los controles de vidrio van planos. */
export function useConVidrio() {
  const [con] = useState(() => typeof window !== 'undefined' && getGlassEngine() !== null)
  return con
}

/** Lo que Tailwind no da: barras de desplazamiento finas y una entrada suave (sólo opacidad). */
export const CRM_CSS = `
.crm-scroll { scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
.crm-sin-barra { scrollbar-width: none; }
.crm-sin-barra::-webkit-scrollbar { display: none; }
@keyframes crm-fade-in { from { opacity: 0; } }
@media (prefers-reduced-motion: no-preference) {
  .crm-fade-in { animation: crm-fade-in 0.24s var(--ease-out) both; }
}
`

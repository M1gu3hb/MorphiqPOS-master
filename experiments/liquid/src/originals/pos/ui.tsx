// POS líquido · piezas chicas de la caja: íconos, pesos que ruedan, la marca, el reloj y los
// estilos que Tailwind no da (el deslizador nativo del descuento, la entrada de una fila).

import { HugeiconsIcon } from '@hugeicons/react'
import { MountainIcon } from '@hugeicons/core-free-icons'
import NumberFlow from '@number-flow/react'
import { useEffect, useState, type ComponentProps } from 'react'

import { cx } from '@/site/ui'
import { hora } from '../mx'

type Icon = ComponentProps<typeof HugeiconsIcon>['icon']

/** Un ícono de Hugeicons con el trazo de la caja. */
export function Ico({ icon, size = 18, stroke = 1.75, className }: { icon: Icon; size?: number; stroke?: number; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={cx('shrink-0', className)} aria-hidden />
}

/**
 * La tecla de borrar un dígito (⌫), con el mismo trazo que los íconos de la caja. El juego libre de
 * Hugeicons no la trae: su «DeletePutBack» parece un bote de basura, y en un teclado se lee «tirar».
 */
export function IcoBorrar({ size = 20, stroke = 1.75, className }: { size?: number; stroke?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('shrink-0', className)}
      aria-hidden
    >
      <path d="M9.2 5h9.3A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5H9.2a2 2 0 0 1-1.5-.68L2.6 12.66a1 1 0 0 1 0-1.32L7.7 5.68A2 2 0 0 1 9.2 5Z" />
      <path d="m11.75 9.75 4.5 4.5m0-4.5-4.5 4.5" />
    </svg>
  )
}

const PESOS = { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const

/**
 * Un monto en pesos que rueda al cambiar (NumberFlow, es-MX).
 *
 * NumberFlow dibuja sus dígitos en un shadow root, y la foto de la página que el kit toma para
 * inclinarla (drawDom) sólo recorre el DOM normal: sin ayuda, los montos desaparecerían mientras
 * la página se inclina. Por eso el mismo monto va también como texto en la misma celda, con el
 * relleno transparente: en pantalla no se ve (se ve NumberFlow), y la foto, que pinta el texto con
 * su `color`, sí lo trae.
 */
export function Pesos({ value, className, signo }: { value: number; className?: string; signo?: '−' }) {
  return (
    <span className={cx('inline-flex items-baseline tabular-nums', className)}>
      {signo && <span aria-hidden>{signo}</span>}
      <span className="inline-grid">
        <span aria-hidden className="col-start-1 row-start-1 [-webkit-text-fill-color:transparent] select-none">
          {mxnTexto(value)}
        </span>
        <NumberFlow value={value} locales="es-MX" format={PESOS} className="col-start-1 row-start-1" />
      </span>
    </span>
  )
}

const pesosTexto = new Intl.NumberFormat('es-MX', PESOS)
const mxnTexto = (n: number) => pesosTexto.format(n)

const enteros = new Intl.NumberFormat('es-MX')

/** Un conteo que rueda al cambiar («38 ventas»), con el mismo texto gemelo que `Pesos` para la foto. */
export function Cuenta({ value, sufijo = '', className }: { value: number; sufijo?: string; className?: string }) {
  return (
    <span className={cx('inline-grid tabular-nums', className)}>
      <span aria-hidden className="col-start-1 row-start-1 [-webkit-text-fill-color:transparent] select-none">
        {enteros.format(value)}
        {sufijo}
      </span>
      <NumberFlow value={value} locales="es-MX" suffix={sufijo} className="col-start-1 row-start-1" />
    </span>
  )
}

/**
 * Una raya de 1 px hecha de color plano, no de borde. La foto de la página que el kit inclina
 * pinta cualquier borde como un marco completo (con el grosor, estilo y color del de arriba): un
 * `border-b` desaparecería y un `border-t` se volvería caja. Esta raya sale idéntica.
 * `lado` la coloca sobre el borde de su padre posicionado; sin `lado`, ocupa su renglón.
 */
export function Raya({ lado, className }: { lado?: 'arriba' | 'abajo' | 'izquierda'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'block shrink-0 bg-border',
        lado === 'arriba' && 'absolute inset-x-0 top-0 h-px',
        lado === 'abajo' && 'absolute inset-x-0 bottom-0 h-px',
        lado === 'izquierda' && 'absolute inset-y-0 left-0 w-px',
        !lado && 'h-px',
        className,
      )}
    />
  )
}

/** La marca de Café Volcán: un cuadro de color plano con el volcán. */
export function MarcaVolcan({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('grid shrink-0 place-items-center rounded-[30%] bg-[#cf4a26] text-white dark:bg-[#e0603c]', className)}
      style={{ width: size, height: size }}
    >
      <HugeiconsIcon icon={MountainIcon} size={Math.round(size * 0.56)} strokeWidth={2} />
    </span>
  )
}

/** La hora (24 h) que avanza sola, al minuto. */
export function useHora() {
  const [ahora, setAhora] = useState(() => hora())
  useEffect(() => {
    let id = 0
    const tick = () => {
      setAhora(hora())
      const d = new Date()
      id = window.setTimeout(tick, (60 - d.getSeconds()) * 1000 - d.getMilliseconds() + 20)
    }
    tick()
    return () => window.clearTimeout(id)
  }, [])
  return ahora
}

/** Iniciales en un círculo plano (con el color de la marca: sobre la barra se distingue en los dos temas). */
export function Avatar({ nombre, className }: { nombre: string; className?: string }) {
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center rounded-full bg-[#cf4a26]/14 font-semibold text-[#b23f1f] dark:bg-[#e0603c]/22 dark:text-[#f3a185]', className)}>
      {iniciales}
    </span>
  )
}

/**
 * Lo que Tailwind no da: el deslizador nativo del descuento (plano, sin degradados) y las entradas (una
 * fila nueva del ticket, los productos al cambiar de categoría, el ticket vacío). Con movimiento
 * reducido no hay entradas.
 */
export const POS_CSS = `
.pos-range { -webkit-appearance: none; appearance: none; width: 100%; height: 28px; background: transparent; cursor: pointer; }
.pos-range:focus-visible { outline: none; }
.pos-range::-webkit-slider-runnable-track { height: 6px; border-radius: 999px; background: linear-gradient(to right, var(--pos-fill) var(--pos-at), var(--pos-track) var(--pos-at)); }
.pos-range::-moz-range-track { height: 6px; border-radius: 999px; background: var(--pos-track); }
.pos-range::-moz-range-progress { height: 6px; border-radius: 999px; background: var(--pos-fill); }
.pos-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; margin-top: -9px; width: 24px; height: 24px; border-radius: 999px; background: #fff; border: 1px solid rgb(0 0 0 / 0.12); box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); transition: scale 0.15s var(--ease-out); }
.pos-range::-moz-range-thumb { width: 24px; height: 24px; border-radius: 999px; background: #fff; border: 1px solid rgb(0 0 0 / 0.12); box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.pos-range:active::-webkit-slider-thumb { scale: 1.12; }
.pos-range:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--ring); outline-offset: 2px; }
.pos-range:focus-visible::-moz-range-thumb { outline: 2px solid var(--ring); outline-offset: 2px; }
@keyframes pos-row-in { from { opacity: 0; transform: translateY(-6px); } }
@keyframes pos-fade-in { from { opacity: 0; } }
@keyframes pos-vacio-in { 0% { opacity: 0; } 50%, 100% { opacity: 1; } }
@keyframes pos-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: no-preference) {
  .pos-row-in { animation: pos-row-in 0.32s var(--ease-out) both; }
  .pos-fade-in { animation: pos-fade-in 0.24s var(--ease-out) both; }
  .pos-vacio-in { animation: pos-vacio-in 0.5s var(--ease-out) both; }
}
.pos-spin { animation: pos-spin 0.8s linear infinite; }
@media (prefers-reduced-motion: reduce) { .pos-spin { animation-duration: 2.4s; } }
`

/**
 * Un giro chico de espera. En el cobro va dentro de lo que se queda vivo mientras la página se inclina;
 * en el PIN, la inclinación lo vuelve a fotografiar mientras gira (por eso no lleva `data-glass-skip`:
 * con él desaparecería justo mientras la caja verifica).
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cx('pos-spin size-4 shrink-0', className)} aria-hidden>
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Si lo que acaba de aparecer anima su entrada. No cuando aparece con un giro de página (abrir la caja,
 * el lector): el giro fotografía la página nueva en cuanto cambia, y una entrada a medias
 * salía en la foto (filas o productos transparentes que aparecían de golpe al terminar el giro).
 * Se decide una vez, al montar.
 */
export function useEntrada() {
  const [entra] = useState(() => typeof document === 'undefined' || !document.documentElement.hasAttribute('data-sweep'))
  return entra
}

/**
 * El foco visible de los botones de vidrio del kit (GlassButton y lo que lo usa). Su anillo de foco es
 * una sombra, y el vidrio, ya dibujado, quita las sombras de su anfitrión: con el teclado no se veía
 * dónde estabas. Un contorno sí se pinta (y lleva su estilo: en Tailwind v4, `outline-none` deja el
 * estilo del contorno en «none» aunque luego se pida `outline-2`).
 */
export const FOCO_VIDRIO = 'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring'

/** Espera `ms` milisegundos (la demo simula al banco, al lector y al servidor). */
export const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))

/**
 * Si un giro del kit sigue en pantalla: la página cambiando o la cola de su ola (el anillo y las
 * partículas siguen unos segundos después de que la página nueva ya está). Mientras tanto el kit no
 * empieza otro giro ni otro lector: `turn` y `scan` sólo cambiarían la página, sin movimiento.
 */
export function girando() {
  return document.documentElement.hasAttribute('data-sweep') || document.querySelector('[data-sweep-band]') !== null
}

/** Si la pantalla tiene otro efecto encima: un giro (o su cola), una sacudida o una inclinación. */
function ocupada() {
  return girando() || document.documentElement.hasAttribute('data-fx-shake') || document.querySelector('canvas[data-glass-gather]') !== null
}

/**
 * Espera, como máximo `max` ms, a que la pantalla quede libre de otro efecto (con `soloGiro`, sólo de
 * un giro: una inclinación no cuenta). Mira con temporizadores y no por cuadro: con la pestaña oculta
 * tampoco se queda esperando. Resuelve `true` si quedó libre.
 */
export function libre(max = 900, soloGiro = false) {
  const hasta = performance.now() + max
  return new Promise<boolean>((listo) => {
    const mirar = () => {
      if (!(soloGiro ? girando() : ocupada())) listo(true)
      else if (performance.now() >= hasta) listo(false)
      else window.setTimeout(mirar, 60)
    }
    mirar()
  })
}

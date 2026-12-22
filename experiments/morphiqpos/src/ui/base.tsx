import { HugeiconsIcon } from '@hugeicons/react'
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent } from 'react'

import { prefs, usePrefs } from '~/site/prefs'
import { MOVIMIENTOS, TIEMPOS } from '~/tokens'

// Lo que comparten todas las piezas: unir clases, íconos y el reloj de la coreografía.

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Variables CSS en `style` sin pelear con los tipos. */
export const vars = (v: Record<`--${string}`, string | number | undefined>) => v as CSSProperties

/**
 * Las flechas de un grupo de radios hechos con botones (`role="radio"` dentro de `role="radiogroup"`): mueven el
 * foco a la opción vecina y la eligen, Inicio y Fin van a los extremos. El grupo es una sola parada de Tab:
 * `tabIndex` 0 en la elegida (o en la primera si no hay) y -1 en las demás.
 */
export function teclasRadio(e: KeyboardEvent<HTMLElement>) {
  const salto = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? 'inicio' : e.key === 'End' ? 'fin' : 0
  if (!salto) return
  const todos = [...(e.currentTarget.closest('[role=radiogroup]')?.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled)') ?? [])]
  const i = todos.indexOf(e.currentTarget)
  const j = salto === 'inicio' ? 0 : salto === 'fin' ? todos.length - 1 : (i + salto + todos.length) % todos.length
  e.preventDefault()
  todos[j]?.focus()
  todos[j]?.click()
}

export type IconoDe = ComponentProps<typeof HugeiconsIcon>['icon']

/** Un ícono de Hugeicons con el trazo fino del POS. */
export function Ico({ icon, size = 18, stroke = 1.6, className }: { icon: IconoDe; size?: number; stroke?: number; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} className={cx('shrink-0', className)} aria-hidden />
}

/** El lugar de una tarjeta en el orden de entrada de su pantalla. Lo pone `Tarjeta`; lo leen cifras y gráficas. */
export const Orden = createContext(0)

/** Milisegundos hasta que aterriza lo que entra en el lugar `i` (lo mismo que calcula el CSS con --a-llega). */
export function llegada(i: number) {
  const { movimiento } = prefs()
  if (movimiento === 'calma') return 0
  const base = document.documentElement.hasAttribute('data-primera') ? TIEMPOS.revelarTarjetas : 40
  return base + Math.min(i, 14) * MOVIMIENTOS[movimiento].escalon
}

/**
 * El valor que se muestra mientras la pantalla se arma: cero hasta que su tarjeta aterriza, y luego el
 * valor real (la cifra rueda hasta él). Después, cada cambio pasa directo. En «calma» nunca hay cero.
 */
export function useConteo(valor: number, extra = 0) {
  const i = useContext(Orden)
  const calma = usePrefs().movimiento === 'calma'
  const [listo, setListo] = useState(calma)
  const hasta = useRef(0)
  useEffect(() => {
    if (listo) return
    if (calma) return setListo(true)
    if (!hasta.current) hasta.current = performance.now() + llegada(i) + TIEMPOS.conteo + extra
    const t = window.setTimeout(() => setListo(true), Math.max(0, hasta.current - performance.now()))
    return () => window.clearTimeout(t)
  }, [listo, calma, i, extra])
  return listo ? valor : 0
}

/** `true` cuando la tarjeta ya aterrizó: para lo que empieza después (un conteo propio, una gráfica). */
export function useAterrizo(extra = 0) {
  return useConteo(1, extra) === 1
}

/** Si una media query se cumple ahora mismo (y avisa cuando cambia). */
export function useMedia(consulta: string) {
  const [cumple, setCumple] = useState(() => typeof matchMedia === 'function' && matchMedia(consulta).matches)
  useEffect(() => {
    const m = matchMedia(consulta)
    const oye = () => setCumple(m.matches)
    oye()
    m.addEventListener('change', oye)
    return () => m.removeEventListener('change', oye)
  }, [consulta])
  return cumple
}

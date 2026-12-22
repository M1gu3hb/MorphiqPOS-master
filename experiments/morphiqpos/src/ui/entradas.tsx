import { Add01Icon, Delete02Icon, MinusSignIcon } from '@hugeicons/core-free-icons'
import NumberFlow from '@number-flow/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { usePrefs } from '~/site/prefs'

import { cx, Ico, vars } from './base'

// Controles con volumen: lo que se toca con el dedo en la tablet. La luz viene de arriba: las teclas
// sobresalen del carril (que es un pozo) y se hunden al presionar.

const GIRO = { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }

/** Un campo de texto del POS: hundido, de la altura de un botón, con su foco de siempre. */
export const CAMPO = 'a-hundido block h-11 w-full rounded-control px-4 text-[0.9375rem] outline-offset-2 placeholder:text-suave'

/**
 * Contador de cantidad: menos, número y más dentro de un carril. El número rueda al cambiar.
 * Con `quita`, en la última pieza el menos se vuelve «quitar» (bote de basura).
 */
export function Contador({
  valor,
  alCambiar,
  min = 0,
  max = 99,
  etiqueta,
  talla,
  quita,
  cargando,
  deshabilitado,
  forzar,
  sonido = 'cantidad',
  className,
}: {
  valor: number
  alCambiar: (v: number) => void
  min?: number
  max?: number
  /** A qué se le cambia la cantidad: «Comensales», «Tacos de rib eye». */
  etiqueta: string
  talla?: 'grande'
  quita?: boolean
  /** Está guardando el cambio: las teclas se apagan, el número se queda y aparece un indicador. */
  cargando?: boolean
  deshabilitado?: boolean
  /** Para la muestra: enseña «encima» o «presionado» sin cursor (en la tecla de más). */
  forzar?: 'encima' | 'presionado'
  /** Cómo suena (sonido/clic.ts): «ninguno» si la pantalla lo suena por su cuenta, como la ficha de la carta. */
  sonido?: 'cantidad' | 'ninguno'
  className?: string
}) {
  const anima = usePrefs().movimiento !== 'calma'
  const ultima = quita && valor <= Math.max(1, min + 1)
  return (
    <div role="group" aria-label={etiqueta} aria-busy={cargando || undefined} data-sonido={sonido} className={cx('a-contador', className)} data-talla={talla} data-cargando={cargando ? '' : undefined} data-deshabilitado={deshabilitado ? '' : undefined}>
      <button type="button" className="a-contador-tecla" aria-label={ultima ? `Quitar ${etiqueta}` : 'Uno menos'} disabled={deshabilitado || cargando} aria-disabled={valor <= min || undefined} onClick={() => valor > min && alCambiar(Math.max(min, valor - 1))}>
        <Ico icon={ultima ? Delete02Icon : MinusSignIcon} size={talla === 'grande' ? 18 : 16} stroke={1.8} />
      </button>
      <output className="a-contador-valor" aria-live="polite">
        <NumberFlow value={valor} animated={anima} spinTiming={GIRO} transformTiming={GIRO} opacityTiming={{ duration: 200, easing: 'ease-out' }} />
        {cargando && <span aria-hidden className="a-giro" />}
      </output>
      <button type="button" className="a-contador-tecla" aria-label="Uno más" disabled={deshabilitado || cargando} aria-disabled={valor >= max || undefined} data-forzar={forzar} onClick={() => valor < max && alCambiar(Math.min(max, valor + 1))}>
        <Ico icon={Add01Icon} size={talla === 'grande' ? 18 : 16} stroke={1.8} />
      </button>
    </div>
  )
}

// ─── Interruptor ────────────────────────────────────────────────────────────

/**
 * Interruptor con volumen: un perno que sobresale de un carril hundido. Al presionar el perno se
 * estira hacia donde va a caer; al soltar llega con resorte.
 */
export function Interruptor({
  activo,
  alCambiar,
  etiqueta,
  rotulo,
  descrito,
  disabled,
  cargando,
  forzar,
  className,
  id,
}: {
  activo: boolean
  alCambiar: (v: boolean) => void
  /** El nombre del interruptor, si no hay un texto a la vista que lo nombre. */
  etiqueta?: string
  /** `id` del texto que lo nombra y del que lo explica. */
  rotulo?: string
  descrito?: string
  disabled?: boolean
  /** Está guardando: el perno muestra un indicador y no acepta clics (el interruptor sigue en su sitio). */
  cargando?: boolean
  /** Para la muestra: enseña «encima» o «presionado» sin cursor. */
  forzar?: 'encima' | 'presionado'
  className?: string
  id?: string
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      aria-labelledby={rotulo}
      aria-describedby={descrito}
      aria-busy={cargando || undefined}
      disabled={disabled}
      data-cargando={cargando ? '' : undefined}
      data-forzar={forzar}
      onClick={cargando ? undefined : () => alCambiar(!activo)}
      className={cx('a-interruptor', className)}
    >
      <span aria-hidden className="a-interruptor-perno">
        {cargando && <span className="a-giro" />}
      </span>
    </button>
  )
}

/** Una fila con su interruptor: el texto es su etiqueta, así que tocarlo también lo mueve. */
export function FilaInterruptor({ activo, alCambiar, titulo, nota, disabled }: { activo: boolean; alCambiar: (v: boolean) => void; titulo: string; nota?: ReactNode; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-5 py-3.5">
      <label htmlFor={`${id}-i`} className={cx('min-w-0 flex-1', !disabled && 'cursor-pointer')}>
        <span id={`${id}-t`} className="block text-[0.9375rem] font-medium">
          {titulo}
        </span>
        {nota && (
          <span id={`${id}-n`} className="a-etiqueta mt-0.5 block text-pretty">
            {nota}
          </span>
        )}
      </label>
      <Interruptor id={`${id}-i`} activo={activo} alCambiar={alCambiar} rotulo={`${id}-t`} descrito={nota ? `${id}-n` : undefined} disabled={disabled} />
    </div>
  )
}

// ─── Deslizador de barras ───────────────────────────────────────────────────

/**
 * Deslizador «de horno»: una fila de barras verticales; las que quedan por debajo del valor se
 * encienden y la del valor crece y toma el acento. Se arrastra o se toca en cualquier punto; con
 * teclado es un control de rango normal (flechas, Inicio, Fin).
 */
export function Deslizador({
  valor,
  alCambiar,
  min = 0,
  max = 100,
  paso = 1,
  etiqueta,
  texto,
  marcas,
  deshabilitado,
  forzar,
  className,
}: {
  valor: number
  alCambiar: (v: number) => void
  min?: number
  max?: number
  paso?: number
  etiqueta: string
  /** Cómo se lee el valor en voz alta: «15 por ciento». */
  texto?: string
  /** Rótulos bajo algunas barras. */
  marcas?: readonly { valor: number; texto: string }[]
  deshabilitado?: boolean
  /** Para la muestra: enseña «encima» o «presionado» sin cursor. */
  forzar?: 'encima' | 'presionado'
  className?: string
}) {
  const n = Math.round((max - min) / paso) + 1
  const aqui = Math.max(0, Math.min(n - 1, Math.round((valor - min) / paso)))
  const barras = useRef<HTMLDivElement>(null)
  const baja = useRef(false)
  const [arrastrando, setArrastrando] = useState(false)

  const desde = (e: PointerEvent) => {
    const r = barras.current!.getBoundingClientRect()
    const k = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))
    if (k !== aqui) alCambiar(min + k * paso)
  }
  return (
    <div className={cx('a-deslizador', className)} style={vars({ '--n': n })} data-forzar={forzar} data-deshabilitado={deshabilitado ? '' : undefined}>
      <div
        ref={barras}
        className="a-deslizador-barras"
        data-arrastra={arrastrando ? '' : undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 || deshabilitado) return
          baja.current = true
          setArrastrando(true)
          e.currentTarget.setPointerCapture(e.pointerId)
          desde(e)
        }}
        onPointerMove={(e) => baja.current && desde(e)}
        onPointerUp={() => {
          baja.current = false
          setArrastrando(false)
        }}
        onPointerCancel={() => {
          baja.current = false
          setArrastrando(false)
        }}
      >
        {Array.from({ length: n }, (_, k) => (
          <span key={k} aria-hidden data-enciende={k <= aqui ? '' : undefined} data-aqui={k === aqui ? '' : undefined} />
        ))}
        <input type="range" min={min} max={max} step={paso} value={valor} disabled={deshabilitado} aria-label={etiqueta} aria-valuetext={texto} onChange={(e) => alCambiar(Number(e.target.value))} />
      </div>
      {marcas && (
        <div aria-hidden className="a-deslizador-marcas">
          {marcas.map((m) => (
            <span key={m.valor} data-aqui={m.valor === valor ? '' : undefined} style={{ left: `${((Math.round((m.valor - min) / paso) + 0.5) / n) * 100}%` }}>
              {m.texto}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Teclado de cobro ───────────────────────────────────────────────────────

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'borrar'] as const

/** Lo que queda escrito después de una tecla: hasta seis enteros y dos decimales, sin ceros a la izquierda. */
export function teclear(actual: string, tecla: string) {
  if (tecla === 'borrar') return actual.slice(0, -1)
  if (tecla === '.') return actual.includes('.') ? actual : `${actual || '0'}.`
  if (!/^\d$/.test(tecla)) return actual
  const [entero, decimal] = actual.split('.')
  if (decimal !== undefined) return decimal.length >= 2 ? actual : actual + tecla
  if (entero === '0') return tecla
  return entero.length >= 6 ? actual : actual + tecla
}

/**
 * Teclado numérico de cobro: teclas grandes que sobresalen y se hunden. Con el foco dentro también
 * escucha el teclado físico (dígitos, punto y Retroceso).
 */
export function Teclado({
  alPulsar,
  etiqueta = 'Teclado numérico',
  deshabilitado,
  entero,
  callado,
  className,
}: {
  alPulsar: (tecla: string, desde?: HTMLElement) => void
  etiqueta?: string
  deshabilitado?: boolean
  /** Sin punto decimal: el del PIN (su lugar queda vacío y las demás teclas no se mueven). */
  entero?: boolean
  /** Las teclas no suenan por su cuenta: quien lo usa dice qué momento es cada una (el PIN, con su tono). */
  callado?: boolean
  className?: string
}) {
  const fisico = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
    if (deshabilitado || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.key === 'Backspace' ? 'borrar' : e.key === ',' ? '.' : e.key
    if (t !== 'borrar' && (t !== '.' || entero) && !/^\d$/.test(t)) return
    e.preventDefault()
    alPulsar(t)
  }
  // Dentro de un diálogo, el teclado físico escribe aunque el foco no haya entrado a las teclas: el diálogo pasa los
  // dígitos y el Retroceso. Sólo si es el único teclado del diálogo, no está apagado (inert) y el foco no está en un
  // campo de texto (ahí se escribe lo suyo).
  const caja = useRef<HTMLDivElement>(null)
  const oye = useRef(fisico)
  oye.current = fisico
  useEffect(() => {
    const dialogo = caja.current?.closest('dialog')
    if (!dialogo) return
    const alTeclear = (e: globalThis.KeyboardEvent) => {
      const el = caja.current
      const desde = e.target instanceof Element ? e.target : null
      if (!el || e.defaultPrevented || el.contains(desde) || el.closest('[inert]')) return
      if (desde?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (dialogo.querySelectorAll('.a-teclado').length !== 1) return
      oye.current(e)
    }
    dialogo.addEventListener('keydown', alTeclear)
    return () => dialogo.removeEventListener('keydown', alTeclear)
  }, [])
  return (
    <div ref={caja} role="group" aria-label={etiqueta} className={cx('a-teclado', className)} onKeyDown={fisico}>
      {TECLAS.map((t) =>
        t === '.' && entero ? (
          <span key={t} aria-hidden />
        ) : (
        <button key={t} type="button" disabled={deshabilitado} className="a-tecla" data-tecla={t} data-sonido={callado ? 'ninguno' : t === 'borrar' ? 'borrar' : 'tecla'} aria-label={t === 'borrar' ? 'Borrar' : t === '.' ? 'Punto decimal' : undefined} onClick={(e) => alPulsar(t, e.currentTarget)}>
          {t === 'borrar' ? (
            <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.2 5.5h9.3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.2a2 2 0 0 1-1.5-.7L3 12l4.7-5.8a2 2 0 0 1 1.5-.7Z" />
              <path d="m11.5 9.5 5 5m0-5-5 5" />
            </svg>
          ) : (
            t
          )}
        </button>
        ),
      )}
    </div>
  )
}

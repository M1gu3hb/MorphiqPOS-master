import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { momento } from '~/momentos'
import { useAnimacion } from '~/site/prefs'
import { RESORTES, resorteCss } from '~/tokens'

import { cx, Ico, vars, type IconoDe } from './base'

// Un control que se transforma en una barra de acción: una píldora que, al tocarla, se abre en una barra
// oscura con 2–4 acciones (ícono + nombre) y vuelve a ser píldora (Esc, «Cancelar», tocar fuera o al correr
// una acción). Referencia: la píldora gris de «Goals» que se vuelve barra negra con tres íconos.
//
// Técnica (medida antes de elegir): UNA superficie que cambia de tamaño, radio y color sin deformar nada.
//  · La barra vive a su tamaño final, anclada a la píldora, y se recorta con `clip-path: inset(… round r)`.
//    Cerrada, el recorte es exactamente la píldora; abierta, es la barra entera. Es un solo valor que el
//    navegador interpola (tamaño y radio a la vez) con el resorte de `RESORTES.firme` (curva `linear()`),
//    sin reflujo y sin escalar el contenido: nada se estira, el texto no se deforma.
//    (FLIP con `scale` obligaba a contraescalar cada hijo y a esquinas elípticas; se descartó.)
//  · La sombra no puede vivir dentro del recorte: es una capa hermana que va de la forma de la píldora a la
//    de la barra con `transform` (translate + scale; blanda, así que la escala desigual no se nota).
//  · El color pasa de píldora (cristal) a barra (tinta) con un fundido de opacidad entre las dos capas, y las
//    etiquetas se cruzan con un puente de desenfoque corto.
//  · La píldora ocupa su lugar en el flujo y la barra es una capa absoluta: nada alrededor se mueve.
//  · Interrumpible: son transiciones, así que cerrar a medio abrir vuelve desde donde va.
// Con la animación `morph` apagada (o en «calma» / movimiento reducido) la barra no viaja: se funde.

/** El resorte de la superficie: sin rebote (un rebote quedaría recortado por la propia barra). */
const RESORTE = resorteCss(RESORTES.firme)

export type AccionBarra = {
  id: string
  nombre: string
  icono?: IconoDe
  /** Lo que hace. Sin ella (p. ej. «Cancelar») sólo cierra la barra. */
  onClick?: () => void
  /** `fuerte`: la acción principal, una ficha clara sobre la barra. */
  tono?: 'normal' | 'fuerte'
  disabled?: boolean
  /** `false`: la barra se queda abierta tras correr la acción. */
  cierra?: boolean
}

export type BarraAccionProps = {
  /** El texto de la píldora. */
  etiqueta: string
  icono?: IconoDe
  /** De 2 a 4. */
  acciones: readonly AccionBarra[]
  /** El nombre de la barra de herramientas, para el lector de pantalla. */
  nombre: string
  /** Un texto al inicio de la barra (una pregunta de confirmación). */
  aviso?: ReactNode
  /** Un bloque bajo el aviso (el resumen de lo que se va a confirmar). */
  detalle?: ReactNode
  /** La píldora ocupa todo el ancho y la barra mide lo mismo; si no, la barra se centra sobre la píldora. */
  completo?: boolean
  /** Hacia dónde crece la barra: sobre la píldora (por defecto) o debajo de ella. */
  crece?: 'arriba' | 'abajo'
  /** Un indicador pequeño dentro de la píldora; mientras carga no se abre. */
  cargando?: boolean
  /** Apagada: queda `aria-disabled` (conserva foco y toque, no abre) para poder decir lo que falta. */
  disabled?: boolean
  /** El id de la nota que dice por qué está apagada (`aria-describedby`). */
  descripcion?: string
  /** Se llama al tocarla (o Enter) estando apagada: lleva a lo que falta. */
  alFaltar?: () => void
  /** Sólo para mostrarla ya abierta (muestras). */
  inicialAbierta?: boolean
  alCambiar?: (abierta: boolean) => void
  className?: string
}

const limita = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function BarraAccion({ etiqueta, icono, acciones, nombre, aviso, detalle, completo, crece = 'arriba', cargando, disabled, descripcion, alFaltar, inicialAbierta, alCambiar, className }: BarraAccionProps) {
  const id = useId()
  const animada = useAnimacion('morph')
  const [abierta, setAbierta] = useState(!!inicialAbierta)
  const [activo, setActivo] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const capa = useRef<HTMLDivElement>(null)
  const barra = useRef<HTMLDivElement>(null)
  const pildora = useRef<HTMLButtonElement>(null)
  /** El foco sólo viaja a la primera acción cuando la persona abre; una barra que nace abierta no roba el foco. */
  const abrio = useRef(false)

  /** Mide la píldora y la barra y deja en el host lo que el CSS necesita: el recorte cerrado y abierto, el desvío y la sombra. */
  const medir = useCallback(() => {
    const h = host.current
    const c = capa.current
    const p = pildora.current
    if (!h || !c || !p) return
    const wp = h.offsetWidth
    const hp = h.offsetHeight
    const wb = c.offsetWidth
    const hb = c.offsetHeight
    if (!wp || !hp || !wb || !hb) return
    // La barra se centra en la píldora y, si se saldría de la ventana, se desvía lo que haga falta sin soltarla.
    let dx = 0
    if (!completo) {
      const natural = h.getBoundingClientRect().left + (wp - wb) / 2
      const vw = document.documentElement.clientWidth
      const lim = Math.max(0, (wb - wp) / 2)
      dx = limita(limita(natural, 8, vw - 8 - wb) - natural, -lim, lim)
    }
    const izq = (wb - wp) / 2 - dx
    const der = wb - wp - izq
    const abajo = crece === 'abajo'
    const arr = abajo ? 0 : hb - hp
    const aba = abajo ? hb - hp : 0
    const rp = parseFloat(getComputedStyle(p).borderTopLeftRadius) || hp / 2
    const rb = hb <= 72 ? hb / 2 : 28
    const s = h.style
    const r = (n: number) => `${Math.round(n * 100) / 100}px`
    s.setProperty('--m-cerrado', `inset(${r(arr)} ${r(der)} ${r(aba)} ${r(izq)} round ${r(rp)})`)
    s.setProperty('--m-abierto', `inset(0px 0px 0px 0px round ${r(rb)})`)
    s.setProperty('--m-dx', r(dx))
    s.setProperty('--m-br', r(rb))
    // La sombra, de la forma de la píldora a la de la barra.
    s.setProperty('--m-tx', r(izq + wp / 2 - wb / 2))
    s.setProperty('--m-ty', r(arr + hp / 2 - hb / 2))
    s.setProperty('--m-sx', String(Math.round((wp / wb) * 1000) / 1000))
    s.setProperty('--m-sy', String(Math.round((hp / hb) * 1000) / 1000))
  }, [completo, crece])

  useLayoutEffect(() => {
    medir()
    const ro = new ResizeObserver(medir)
    if (host.current) ro.observe(host.current)
    if (capa.current) ro.observe(capa.current)
    window.addEventListener('resize', medir)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [medir, acciones.length, aviso, detalle])

  const botones = () => [...(barra.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]

  const cambiar = useCallback(
    (v: boolean, devuelveFoco = false) => {
      if (v !== abierta) momento(v ? 'abrir' : 'cerrar')
      setAbierta(v)
      alCambiar?.(v)
      if (!v && devuelveFoco) pildora.current?.focus({ preventScroll: true })
    },
    [alCambiar, abierta],
  )

  // Al abrir, el foco va a la primera acción.
  useEffect(() => {
    if (!abierta || !abrio.current) return
    setActivo(0)
    botones()[0]?.focus({ preventScroll: true })
  }, [abierta])

  // Tocar fuera cierra (sin quitarle el foco a lo que se tocó).
  useEffect(() => {
    if (!abierta) return
    const fuera = (e: PointerEvent) => {
      if (e.target instanceof Node && !host.current?.contains(e.target)) cambiar(false)
    }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierta, cambiar])

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && abierta) {
      e.preventDefault()
      e.stopPropagation()
      return cambiar(false, true)
    }
    if (!abierta || !(e.target instanceof HTMLElement) || !barra.current?.contains(e.target)) return
    const lista = botones()
    const i = lista.indexOf(e.target as HTMLButtonElement)
    if (i < 0) return
    const siguiente = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % lista.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + lista.length) % lista.length : e.key === 'Home' ? 0 : e.key === 'End' ? lista.length - 1 : -1
    if (siguiente < 0) return
    e.preventDefault()
    lista[siguiente]?.focus()
  }

  // Si el foco sale de la barra hacia otro lado (Tab), se cierra.
  const alSalir = (e: React.FocusEvent<HTMLDivElement>) => {
    if (abierta && e.relatedTarget instanceof Node && !host.current?.contains(e.relatedTarget)) cambiar(false)
  }

  const ocupada = !!cargando
  const idBarra = `${id}-barra`
  const idAviso = `${id}-aviso`

  return (
    <div
      ref={host}
      className={cx('a-morph', className)}
      data-abierta={abierta ? '' : undefined}
      data-completo={completo ? '' : undefined}
      data-crece={crece}
      data-sin={animada ? undefined : ''}
      onKeyDown={alTeclear}
      onBlur={alSalir}
      style={vars({ '--m-curva': RESORTE.curva, '--m-ms': `${RESORTE.ms}ms` })}
    >
      <button
        ref={pildora}
        type="button"
        className="a-morph-pildora"
        aria-expanded={abierta}
        aria-controls={idBarra}
        aria-busy={ocupada || undefined}
        aria-disabled={ocupada || disabled || undefined}
        aria-describedby={disabled && descripcion ? descripcion : undefined}
        tabIndex={abierta ? -1 : undefined}
        onClick={() => {
          if (ocupada) return
          if (disabled) return alFaltar?.()
          if (abierta) return cambiar(false)
          abrio.current = true
          medir()
          cambiar(true)
        }}
      >
        <span className="a-morph-etiqueta">
          {ocupada ? <span className="a-morph-gira" aria-hidden /> : icono && <Ico icon={icono} size={18} />}
          {etiqueta}
        </span>
      </button>

      <div ref={capa} className="a-morph-capa" inert={!abierta}>
        <span aria-hidden className="a-morph-sombra" />
        <div ref={barra} id={idBarra} role="toolbar" aria-label={nombre} aria-describedby={aviso ? idAviso : undefined} className="a-morph-barra">
          <span aria-hidden className="a-morph-fondo" />
          <div className="a-morph-contenido">
            {aviso && (
              <p id={idAviso} className="a-morph-aviso">
                {aviso}
              </p>
            )}
            {detalle && <div className="a-morph-detalle">{detalle}</div>}
            <div className="a-morph-acciones">
              {acciones.map((a, i) => (
                <button
                  key={a.id}
                  type="button"
                  className="a-morph-accion"
                  data-tono={a.tono ?? 'normal'}
                  disabled={a.disabled}
                  tabIndex={i === activo ? 0 : -1}
                  onFocus={() => setActivo(i)}
                  onClick={() => {
                    a.onClick?.()
                    if (a.cierra !== false) cambiar(false, true)
                  }}
                >
                  {a.icono && <Ico icon={a.icono} size={18} />}
                  {a.nombre}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { cx, Ico, vars } from './base'

// El selector de fecha: el mes en una rejilla de 6 semanas (para que no brinque de alto), la fecha elegida
// en una píldora que se desliza de un día a otro y flechas para cambiar de mes. Es una rejilla de fechas de
// teclado: flechas ±1 día y ±1 semana, Inicio y Fin (lunes y domingo), Re Pág y Av Pág ±1 mes (con Mayús,
// ±1 año), Enter o Espacio eligen. Las fechas son «AAAA-MM-DD» para no pelear con husos horarios.

const pad = (n: number) => String(n).padStart(2, '0')
export const aIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const deIso = (s: string) => {
  const [a, m, d] = s.split('-').map(Number)
  return new Date(a, m - 1, d)
}
const suma = (iso: string, dias: number) => {
  const d = deIso(iso)
  d.setDate(d.getDate() + dias)
  return aIso(d)
}
/** Suma meses sin pasarse de fin de mes (31 de enero + 1 mes = 28 de febrero). */
const sumaMeses = (iso: string, meses: number) => {
  const d = deIso(iso)
  const dia = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + meses)
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return aIso(d)
}
/** 0 = lunes … 6 = domingo. */
const diaSemana = (d: Date) => (d.getDay() + 6) % 7

const MES = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' })
const LARGA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const SEMANA = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function Calendario({
  valor,
  alCambiar,
  min,
  max,
  hoy = aIso(new Date()),
  etiqueta,
  deshabilitado,
  forzar,
  className,
}: {
  /** La fecha elegida, «2026-12-19». */
  valor: string
  alCambiar: (iso: string) => void
  min?: string
  max?: string
  /** El día de hoy (por defecto, el del reloj). */
  hoy?: string
  etiqueta: string
  deshabilitado?: boolean
  forzar?: 'encima' | 'presionado'
  className?: string
}) {
  // `visto` es el mes que se enseña y `foco` el día que recibe el teclado (que no es lo mismo que el elegido).
  const [foco, setFoco] = useState(valor)
  const [visto, setVisto] = useState(() => valor.slice(0, 7))
  const rejilla = useRef<HTMLDivElement>(null)
  const dentro = useRef(false)

  useEffect(() => {
    setFoco(valor)
    setVisto(valor.slice(0, 7))
  }, [valor])
  useEffect(() => {
    if (dentro.current) rejilla.current?.querySelector<HTMLElement>(`[data-dia='${foco}']`)?.focus()
  }, [foco, visto])

  const fuera = (iso: string) => (min !== undefined && iso < min) || (max !== undefined && iso > max)
  const [aa, mm] = visto.split('-').map(Number)
  const primero = new Date(aa, mm - 1, 1)
  const inicio = suma(aIso(primero), -diaSemana(primero))
  const dias = Array.from({ length: 42 }, (_, k) => suma(inicio, k))
  const k = dias.indexOf(valor)

  const ir = (iso: string) => {
    if (fuera(iso)) return
    setFoco(iso)
    setVisto(iso.slice(0, 7))
  }
  const mes = (n: number) => {
    const nuevo = sumaMeses(`${visto}-01`, n).slice(0, 7)
    setVisto(nuevo)
    setFoco(sumaMeses(foco, n))
  }
  const tecla = (e: KeyboardEvent) => {
    const d = deIso(foco)
    const a: Record<string, string> = {
      ArrowLeft: suma(foco, -1),
      ArrowRight: suma(foco, 1),
      ArrowUp: suma(foco, -7),
      ArrowDown: suma(foco, 7),
      Home: suma(foco, -diaSemana(d)),
      End: suma(foco, 6 - diaSemana(d)),
      PageUp: sumaMeses(foco, e.shiftKey ? -12 : -1),
      PageDown: sumaMeses(foco, e.shiftKey ? 12 : 1),
    }
    if (e.key in a) {
      e.preventDefault()
      ir(a[e.key])
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!fuera(foco)) alCambiar(foco)
    }
  }
  const anterior = sumaMeses(`${visto}-01`, -1)
  const siguiente = sumaMeses(`${visto}-01`, 1)
  const sinAtras = min !== undefined && anterior.slice(0, 7) < min.slice(0, 7)
  const sinAdelante = max !== undefined && siguiente.slice(0, 7) > max.slice(0, 7)

  return (
    <div className={cx('a-calendario', className)} data-forzar={forzar} data-deshabilitado={deshabilitado ? '' : undefined}>
      <div className="a-calendario-cabeza">
        <button type="button" className="a-redondo" aria-label="Mes anterior" disabled={deshabilitado} aria-disabled={sinAtras || undefined} onClick={() => !sinAtras && mes(-1)}>
          <Ico icon={ArrowLeft01Icon} size={18} />
        </button>
        <h3 className="a-calendario-mes" aria-live="polite">
          {mayus(MES.format(primero))}
        </h3>
        <button type="button" className="a-redondo" aria-label="Mes siguiente" disabled={deshabilitado} aria-disabled={sinAdelante || undefined} onClick={() => !sinAdelante && mes(1)}>
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
      </div>
      <div aria-hidden className="a-calendario-semana">
        {SEMANA.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <div
        ref={rejilla}
        role="grid"
        aria-label={`${etiqueta}, ${MES.format(primero)}`}
        className="a-calendario-rejilla"
        style={vars({ '--c': k < 0 ? 0 : k % 7, '--f': k < 0 ? 0 : Math.floor(k / 7) })}
        onFocus={() => (dentro.current = true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) dentro.current = false
        }}
        onKeyDown={deshabilitado ? undefined : tecla}
      >
        <span aria-hidden className="a-calendario-pildora" data-oculta={k < 0 ? '' : undefined} />
        {Array.from({ length: 6 }, (_, f) => (
          <div key={f} role="row" className="a-calendario-fila">
            {dias.slice(f * 7, f * 7 + 7).map((iso) => {
              const d = deIso(iso)
              const ajeno = iso.slice(0, 7) !== visto
              const sin = deshabilitado || fuera(iso)
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  data-dia={iso}
                  data-ajeno={ajeno ? '' : undefined}
                  data-hoy={iso === hoy ? '' : undefined}
                  aria-selected={iso === valor}
                  aria-current={iso === hoy ? 'date' : undefined}
                  aria-label={LARGA.format(d)}
                  aria-disabled={sin || undefined}
                  tabIndex={iso === foco && !deshabilitado ? 0 : -1}
                  className="a-calendario-dia"
                  onClick={() => {
                    if (sin) return
                    setFoco(iso)
                    alCambiar(iso)
                  }}
                >
                  {d.getDate()}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** «Sábado 19 de diciembre» para mostrar la fecha elegida. */
export const fechaLarga = (iso: string) => mayus(new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(deIso(iso)))

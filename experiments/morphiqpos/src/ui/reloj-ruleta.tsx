import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { enHora, mismaHora, PASO_MIN, quedaEnHora, sePuede, type Ventana } from '~/data/horas'

import { cx } from './base'
import { CASILLAS, Ruleta } from './ruleta'

// El reloj de ruleta: la hora se elige en dos vueltas. La primera es la hora; al detenerse, la rueda pasa sola a los minutos.
// En el centro se lee la hora completa, y tocar la hora o los minutos regresa a esa vuelta. Con teclado, cada parte es un
// `slider`: flechas, Re Pág y Av Pág, Inicio y Fin.

type Vuelta = 'hora' | 'minuto'
const HORAS_DIA = 24
/** Lo que se deja leer la hora antes de pasar a los minutos (ms). */
const RESPIRO = 280
const dos = (n: number) => String(n).padStart(2, '0')
const TECLAS: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3 }

export function RelojRuleta({
  valor,
  alCambiar,
  ventana,
  etiqueta,
  deshabilitado,
  className,
}: {
  /** Minutos desde la medianoche: 20:15 es 1215. */
  valor: number
  alCambiar: (min: number) => void
  /** Lo que se puede elegir. Lo demás se ve apagado. */
  ventana: Ventana
  etiqueta: string
  deshabilitado?: boolean
  className?: string
}) {
  const [vuelta, setVuelta] = useState<Vuelta>('hora')
  // El que va pasando bajo la lengüeta mientras gira.
  const [pasa, setPasa] = useState<number | null>(null)
  const sigue = useRef<ReturnType<typeof setTimeout>>(undefined)
  const espera = () => clearTimeout(sigue.current)
  useEffect(() => espera, [])

  const hora = Math.floor(valor / 60) % HORAS_DIA
  const minuto = valor % 60
  const enHoras = vuelta === 'hora'
  const puedeHora = (h: number) => quedaEnHora(ventana, h)
  const puedeMinuto = (p: number) => sePuede(ventana, hora * 60 + p * PASO_MIN)
  const ponHora = (h: number) => alCambiar(h * 60 + mismaHora(ventana, h, minuto))
  const ponMinuto = (m: number) => alCambiar(hora * 60 + m)

  const parte = (de: Vuelta) => {
    const esHora = de === 'hora'
    const elegido = esHora ? hora : minuto
    const vivo = vuelta === de && pasa !== null ? (esHora ? pasa : pasa * PASO_MIN) : elegido
    const pasos = Array.from({ length: esHora ? HORAS_DIA : CASILLAS }, (_, i) => i)
    // En el orden del turno: con uno que cruza la medianoche, la 1 va después de las 23.
    const caben = (esHora ? pasos.filter(puedeHora) : pasos.filter(puedeMinuto)).map((p) => (esHora ? p : p * PASO_MIN)).sort((a, b) => (esHora ? enTurno(ventana, a) - enTurno(ventana, b) : a - b))
    const pon = esHora ? ponHora : ponMinuto
    return (
      <button
        type="button"
        role="slider"
        aria-label={esHora ? `${etiqueta}: hora` : `${etiqueta}: minutos`}
        aria-orientation="vertical"
        aria-valuemin={caben.length ? Math.min(...caben) : elegido}
        aria-valuemax={caben.length ? Math.max(...caben) : elegido}
        aria-valuenow={elegido}
        aria-valuetext={enHora(valor)}
        disabled={deshabilitado}
        data-turno={vuelta === de ? '' : undefined}
        data-no={(esHora ? puedeHora(vivo) : puedeMinuto(vivo / PASO_MIN)) ? undefined : ''}
        onClick={() => {
          espera()
          setVuelta(de)
        }}
        onFocus={(e) => {
          // Con el teclado, llegar a una parte ya es su vuelta.
          if (!e.currentTarget.matches(':focus-visible')) return
          espera()
          setVuelta(de)
        }}
        onKeyDown={(e: KeyboardEvent) => {
          const i = caben.indexOf(elegido)
          const a = e.key === 'Home' ? 0 : e.key === 'End' ? caben.length - 1 : e.key in TECLAS ? Math.min(caben.length - 1, Math.max(0, i + TECLAS[e.key])) : null
          if (a === null || !caben.length) return
          e.preventDefault()
          espera()
          setVuelta(de)
          if (caben[a] !== elegido) pon(caben[a])
        }}
      >
        {dos(vivo)}
      </button>
    )
  }

  return (
    <Ruleta
      className={cx('a-reloj', className)}
      tanda={vuelta}
      valor={enHoras ? hora : minuto / PASO_MIN}
      vuelta={enHoras ? HORAS_DIA : CASILLAS}
      texto={(p) => dos(enHoras ? p : p * PASO_MIN)}
      puede={enHoras ? puedeHora : puedeMinuto}
      deshabilitado={deshabilitado}
      alPasar={setPasa}
      alTomar={espera}
      alElegir={(p) => {
        setPasa(null)
        if (!enHoras) return ponMinuto(p * PASO_MIN)
        ponHora(p)
        espera()
        sigue.current = setTimeout(() => setVuelta('minuto'), RESPIRO)
      }}
    >
      <div role="group" aria-label={etiqueta} className="a-reloj-hora" data-vuelta={vuelta}>
        {parte('hora')}
        <span aria-hidden>:</span>
        {parte('minuto')}
      </div>
    </Ruleta>
  )
}

/** Para ordenar: lo de la madrugada de un turno que cruza va al final. */
const enTurno = (v: Ventana, hora: number) => (hora * 60 + 59 < v.desde ? hora + HORAS_DIA : hora)

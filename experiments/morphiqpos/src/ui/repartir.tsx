import { useRef } from 'react'

import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'

import { cx, vars } from './base'

// Repartir un monto entre dos: una barra que es el monto entero, partida donde está la perilla. La parte de la
// izquierda (cocina) lleva el color de la brasa; la de la derecha (piso), el cristal hundido. Arriba, cada parte con
// su porcentaje y su monto. Hasta dónde se puede mover lo marca una raya en la barra («hasta 50 %»).
// Es un `input type="range"` de verdad debajo (flechas, Inicio/Fin, lector de pantalla): lo demás es dibujo.
// Sustituye a la perilla de «Propina para cocina» del Corte (ronda 4); la perilla sigue en Piezas.

const centavos = (n: number) => Math.round(n * 100) / 100

export function Repartir({
  valor,
  alCambiar,
  total,
  max = 50,
  paso = 5,
  izquierda,
  derecha,
  etiqueta,
  forzar,
  className,
}: {
  /** El porcentaje que va a la izquierda. */
  valor: number
  alCambiar: (v: number) => void
  /** El monto que se reparte. */
  total: number
  max?: number
  paso?: number
  izquierda: string
  derecha: string
  /** El nombre del control para el lector de pantalla. */
  etiqueta: string
  /** Para la muestra: enseña la perilla «presionada» sin dedo. */
  forzar?: 'presionado'
  className?: string
}) {
  const arrastra = useRef(false)
  const uno = centavos((total * valor) / 100)
  const otro = centavos(total - uno)
  return (
    <div className={cx('a-repartir', className)} style={vars({ '--p': valor / 100, '--tope': max / 100 })} data-forzar={forzar}>
      <div className="flex items-end justify-between gap-4">
        <p>
          <span className="a-etiqueta block">
            {izquierda} · <span className="tabular-nums">{valor}&nbsp;%</span>
          </span>
          <span key={uno} className="a-brinca mt-0.5 inline-block text-[1.25rem] font-light tracking-[-0.02em] tabular-nums">
            {mxn(uno)}
          </span>
        </p>
        <p className="text-right">
          <span className="a-etiqueta block">
            {derecha} · <span className="tabular-nums">{100 - valor}&nbsp;%</span>
          </span>
          <span key={otro} className="a-brinca mt-0.5 inline-block text-[1.25rem] font-light tracking-[-0.02em] tabular-nums">
            {mxn(otro)}
          </span>
        </p>
      </div>
      <div className="a-repartir-barra mt-3" data-categoria="brasa">
        <input
          type="range"
          min={0}
          max={max}
          step={paso}
          value={valor}
          aria-label={etiqueta}
          aria-valuetext={`${izquierda} ${valor} por ciento, ${mxn(uno)}; ${derecha} ${mxn(otro)}`}
          // Cada paso suena mientras se arrastra con el dedo (con las flechas, en silencio: ya suena el teclado).
          onPointerDown={() => (arrastra.current = true)}
          onPointerUp={() => (arrastra.current = false)}
          onPointerCancel={() => (arrastra.current = false)}
          onChange={(e) => {
            if (arrastra.current) momento('paso', { desde: e.currentTarget })
            alCambiar(Number(e.target.value))
          }}
        />
        <span aria-hidden className="a-repartir-uno" />
        <span aria-hidden className="a-repartir-tope" />
        <span aria-hidden className="a-repartir-perilla" />
      </div>
      <p className="a-etiqueta mt-2 text-right">Hasta {max}&nbsp;% a {izquierda.toLowerCase()}</p>
    </div>
  )
}

import { cx, vars } from './base'

// La barra de progreso con punto: un carril hundido, el avance y un punto en la punta. Con `meta` lleva una
// marca en su lugar, que se enciende cuando el avance la alcanza. Sin `valor` (cargando) es indeterminada:
// una franja que va y viene; en calma se queda quieta a medio carril.

export function Progreso({
  valor,
  max = 100,
  meta,
  etiqueta,
  texto,
  rotuloMeta,
  cargando,
  className,
}: {
  /** Lo avanzado. Sin él, la barra es indeterminada. */
  valor?: number
  max?: number
  /** Dónde está la meta (en la misma escala que `valor`). */
  meta?: number
  etiqueta: string
  /** Cómo se lee el avance en voz alta: «38 de 50 comandas». */
  texto?: string
  /** Lo que dice la marca de la meta: «Meta 50». */
  rotuloMeta?: string
  /** Indeterminada: no se sabe cuánto falta. */
  cargando?: boolean
  className?: string
}) {
  const indeterminada = cargando || valor === undefined
  const p = indeterminada ? 0 : Math.max(0, Math.min(1, valor! / max))
  const m = meta === undefined ? undefined : Math.max(0, Math.min(1, meta / max))
  const lograda = m !== undefined && p >= m - 1e-6
  return (
    <div
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={indeterminada ? undefined : valor}
      aria-valuetext={indeterminada ? 'Cargando…' : texto}
      aria-busy={indeterminada || undefined}
      data-indeterminada={indeterminada ? '' : undefined}
      data-lograda={lograda ? '' : undefined}
      className={cx('a-progreso', m !== undefined && 'a-progreso-con-meta', className)}
      style={vars({ '--p': p, '--m': m ?? 0 })}
    >
      <div className="a-progreso-carril">
        <span aria-hidden className="a-progreso-avance" />
        {!indeterminada && <span aria-hidden className="a-progreso-punto" />}
        {m !== undefined && <span aria-hidden className="a-progreso-meta" />}
      </div>
      {m !== undefined && rotuloMeta && (
        <span aria-hidden className="a-progreso-rotulo">
          {rotuloMeta}
        </span>
      )}
    </div>
  )
}

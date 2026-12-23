import type { Fase } from '~/site/idavuelta'

import { Ico, vars, type IconoDe } from './base'

// La línea de paradas de Orden (`Recorrido`, ui/idavuelta.tsx), con sus mismas clases. Aquella trae las preferencias y los
// botones del punto de venta; ésta, sólo el dibujo.

/** El anillo de 16 puntos: con este largo, cada punto y su hueco miden 2π/… lo que el CSS espera (6.283). */
const VUELTA_16 = 100.53

export function Recorrido({ fase, avance = 0, receptor, final, dice }: {
  fase: Fase
  /** Lo que ya está hecho de `encurso`, de 0 a 1. */
  avance?: number
  /** Quién recibe y cómo se ve cuando terminó. */
  receptor: IconoDe
  final: IconoDe
  dice: string
}) {
  return (
    <div role="img" aria-label={dice} className="a-rec" data-fase={fase} data-talla="normal" style={vars({ '--a-rec-avance': fase === 'listo' ? 1 : Math.max(0, Math.min(1, avance)), '--a-rec-espera': '0ms' })}>
      <span className="a-rec-origen" />
      <span className="a-rec-tramo">
        <span className="a-rec-puntos" />
        <span className="a-rec-hilo" />
        <span className="a-rec-lleva">
          <span className="a-rec-cuenta" />
        </span>
      </span>
      <span className="a-rec-parada a-rec-receptor">
        <svg className="a-rec-orbita" viewBox="0 0 42 42" aria-hidden>
          <circle cx="21" cy="21" r="20" pathLength={VUELTA_16} />
        </svg>
        <Ico icon={receptor} size={18} />
      </span>
      <span className="a-rec-tramo">
        <span className="a-rec-canal">
          <span className="a-rec-lleno" />
        </span>
      </span>
      <span className="a-rec-parada a-rec-final">
        <Ico icon={final} size={18} />
      </span>
    </div>
  )
}

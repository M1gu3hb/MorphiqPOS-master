import type { InsumoDelAlmacen } from '~/data/almacen'

import { cx, vars } from '../base'
import { ENVASES } from './envases'

// EL ENVASE DE UN INSUMO: frasco, botella, huacal, charola o rejilla, con lo que queda adentro. Es el mismo en Almacén, al
// contar, en la nota de compra y en la receta. Son dibujos quietos en capas: sólo se mueve el contenido, y sólo si cambió.

const DE = '/morphiqpos/assets/almacen/'

/** De 0 a 1. Con algo adentro nunca se ve vacío del todo, y en negativo se ve vacío. */
export function llenoDe(i: Pick<InsumoDelAlmacen, 'existencia' | 'lleno'>, hay = i.existencia): number {
  if (hay === null) return 0.7
  const [n, tope] = [Number(hay), Math.max(Number(i.lleno), Number(hay))]
  return n <= 0 || tope <= 0 ? 0 : Math.max(0.07, Math.min(1, n / tope))
}

export function Envase({ i, hay, className }: { i: Pick<InsumoDelAlmacen, 'envase' | 'color' | 'existencia' | 'lleno'>; /** Para verlo con otra cantidad: la que se está contando. */ hay?: string | null; className?: string }) {
  const e = ENVASES[i.envase]
  const capa = (n: string) => `url(${DE}${i.envase}-${n}.webp)`
  return (
    <span
      aria-hidden
      className={cx('a-envase', className)}
      data-envase={i.envase}
      style={vars({ '--w': e.w, '--h': e.h, '--trae-color': i.color, '--baja': `${((1 - llenoDe(i, hay)) * e.alto * 100).toFixed(2)}%`, '--sombra': capa('sombra'), '--atras': capa('atras'), '--forma': capa('forma'), '--trae': capa('trae'), '--frente': capa('frente') })}
    >
      <span className="a-envase-forma">
        <span />
      </span>
    </span>
  )
}

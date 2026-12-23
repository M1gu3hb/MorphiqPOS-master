import type { Pedido } from '~/data/llevar'

import { Bolsa, type FormaBolsa } from './bolsa'

/** La bolsa en chico, junto a un título que ya dice el nombre: su etiqueta sólo lleva el número. */
export function BolsaMini({ pedido, ancho = 52, forma, className }: { pedido: Pedido; ancho?: number; forma?: FormaBolsa; className?: string }) {
  return (
    <Bolsa pedido={pedido} ancho={ancho} forma={forma} className={className}>
      <span aria-hidden className="b-et b-et-numero" data-largo={pedido.numero > 99 ? 'algo' : undefined}>
        {pedido.numero}
      </span>
    </Bolsa>
  )
}

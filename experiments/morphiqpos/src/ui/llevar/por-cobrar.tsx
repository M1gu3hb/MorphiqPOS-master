import { Add01Icon } from '@hugeicons/core-free-icons'

import { cuentaDe, horaDe, totalPedido, type Pedido } from '~/data/llevar'
import { enDinero } from '~/data/restaurante'

import { Ico } from '../base'
import { Bolsa } from './bolsa'

/** Las bolsas que faltan de pagar, arriba de la retícula de mesas de Cobrar, y el lugar vacío de la siguiente. */
export function BolsasPorCobrar({ pedidos, valor, alElegir, alPoner }: { pedidos: readonly Pedido[]; valor: number | null; alElegir: (p: Pedido) => void; alPoner: () => void }) {
  return (
    <div role="group" aria-label="Para llevar" className="mt-3 px-1">
      <p className="a-etiqueta">Para llevar</p>
      <ul className="b-cobrar-fila a-desliza">
        {pedidos.map((p) => (
          <li key={p.id}>
            <button type="button" className="b-cobrar-toque" aria-pressed={cuentaDe(p) === valor} aria-label={`${p.nombre}, ${enDinero(totalPedido(p))}, para las ${horaDe(p.para)}`} onClick={() => alElegir(p)}>
              <Bolsa pedido={p} ancho={66}>
                <span aria-hidden className="b-et b-et-chica" data-largo={p.nombre.length > 12 ? 'algo' : undefined}>
                  <span className="b-et-nombre">{p.nombre}</span>
                </span>
              </Bolsa>
              <span className="text-[0.8125rem] font-medium tabular-nums">{enDinero(totalPedido(p))}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="b-cobrar-toque b-cobrar-nueva" onClick={alPoner}>
            <span className="b-cobrar-hueco">
              <Ico icon={Add01Icon} size={20} />
            </span>
            <span className="text-[0.8125rem] font-medium">Nueva</span>
          </button>
        </li>
      </ul>
    </div>
  )
}

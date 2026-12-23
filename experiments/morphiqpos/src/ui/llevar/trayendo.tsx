import type { Pedido } from '~/data/llevar'

import { Suelta } from '../tarjeta'
import { Bolsa } from './bolsa'

const EN_BLANCO: Pedido = { id: 'v', numero: 0, nombre: '', para: 0, lineas: [] }

/** Mientras llegan: la repisa con bolsas sin nombre. */
export function Trayendo({ chica }: { chica: number }) {
  return (
    <div className="b-pantalla" aria-busy="true">
      <Suelta i={0} className="b-cab">
        <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Para llevar</h1>
      </Suelta>
      <Suelta i={1} className="b-repisa">
        <p className="sr-only" role="status">
          Trayendo los pedidos
        </p>
        <ul aria-hidden className="b-fila b-espera">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i} className="b-lugar b-toque">
              <Bolsa pedido={EN_BLANCO} ancho={chica} forma="abierta" className="b-chica">
                <span className="b-et" />
              </Bolsa>
              <span className="b-pie" />
            </li>
          ))}
        </ul>
        <span aria-hidden className="b-tabla" />
      </Suelta>
    </div>
  )
}

import NumberFlow from '@number-flow/react'

import { enCalma, vars } from '../base'

// LA MESA PUESTA, vista de arriba. Es la misma pieza de principio a fin: aquí se sientan los que vienen, luego se vuelve la rueda de
// las horas y al final cae en el mapa. Quien se suma llega desde afuera y los demás le hacen lugar.

const COLORES = ['brasa', 'mar', 'postres', 'entradas', 'bebidas', 'tacos'] as const
/** Más de éstos no se dibujan: la mesa se ve llena y el número dice cuántos. */
export const PUESTOS = 12

export function LaMesa({ n, tope }: { n: number; tope: number }) {
  const caben = Math.min(tope, PUESTOS)
  const estan = Math.min(n, PUESTOS)
  return (
    <div className="r-mesa" aria-hidden data-apretada={estan > 8 ? '' : undefined}>
      {Array.from({ length: caben }, (_, i) => {
        const esta = i < estan
        // El que no ha llegado espera frente al lugar que le va a tocar.
        const giro = 180 + (i * 360) / (esta ? estan : i + 1)
        return (
          <span key={i} className="r-puesto" data-esta={esta ? '' : undefined} data-categoria={COLORES[i % COLORES.length]} style={vars({ '--giro': `${giro}deg` })}>
            <i className="r-silla" />
            <i className="r-plato" />
          </span>
        )
      })}
      <span className="r-tabla" />
      <span className="r-cuantos">
        <NumberFlow value={n} animated={!enCalma()} />
      </span>
    </div>
  )
}

import { useId } from 'react'

import type { Avance } from '../datos/vista'
import { ARTES } from './arte'
import { EnMaterial } from './arte/armado'
import type { Arte, DeArte } from './arte/base'
import { paraDibujar } from './arte/dibujo'
import { coloresDeCara } from './colores'
import { esEscena, type Estilo } from './estilos'

// LA IMAGEN DE CADA CARTERA, a su medida exacta: no es la tarjeta encogida. Es el mismo dibujo, acomodado al hueco que da cada una, con
// lo que lleva el cliente. Sin letra: las dos lo piden. El servidor hace el PNG con este mismo SVG.

export type Medida = 'google' | 'apple' | 'cartel'
/**
 * `px`: lo que se le manda. `util`: entre qué alturas (de 0 a 100) no la tapa nada.
 * Google Wallet, hero image de lealtad: 1032×812 con 20 dp de aire arriba y abajo. Apple Wallet: la franja de store card, 375×144 pt, y
 * desde iOS 27 el cartel completo, 358×448 pt, con el nombre arriba y los datos y el código sobre la parte de abajo.
 */
export const MEDIDAS: Record<Medida, Readonly<{ px: readonly [number, number]; util: readonly [number, number] }>> = {
  google: { px: [1032, 812], util: [7, 93] },
  apple: { px: [1125, 432], util: [7, 93] },
  cartel: { px: [1074, 1344], util: [15, 60] },
}
const PARTES = 10
export function Franja({ e, avance, medida, className }: { e: Estilo; avance: Avance; medida: Medida; className?: string }) {
  const id = useId().replace(/\W/g, '')
  const { px, util } = MEDIDAS[medida]
  const h = (px[1] / px[0]) * 100
  const suyo: Pick<Arte, 'dePuntos'> & Partial<Arte> = esEscena(e.acomodo) ? ARTES[e.acomodo] : { dePuntos: PARTES }
  const p: DeArte = paraDibujar(suyo, avance, { id: `f${id}`, c: coloresDeCara(e.material, e.color, e.sello2), donde: 'franja', h, util: { y: (util[0] / 100) * h, h: ((util[1] - util[0]) / 100) * h } })
  return (
    <svg className={className} viewBox={`0 0 100 ${h.toFixed(2)}`} xmlns="http://www.w3.org/2000/svg" aria-hidden>
      {suyo.Fondo && suyo.Cuenta ? (
        <>
          <rect width="100" height={h} fill={p.c.base} />
          <suyo.Fondo {...p} />
          <suyo.Cuenta {...p} />
        </>
      ) : (
        <EnMaterial e={e} p={p} />
      )}
    </svg>
  )
}

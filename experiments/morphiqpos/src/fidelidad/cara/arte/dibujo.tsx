import { memo } from 'react'

import type { Avance } from '../../datos/vista'
import type { ColoresDeCara } from '../colores'
import { ALTO } from '../sitios'
import type { Arte, DeArte } from './base'

// El dibujo de un diseño, ya con lo que lleva el cliente.

/** Cuántas partes lleva: las visitas tal cual; los puntos, repartidos en las partes del diseño. */
export function paraDibujar(arte: Pick<Arte, 'dePuntos'>, a: Avance, { id, c, nuevos = [], donde = 'tarjeta', w = 100, h = ALTO, util = { y: 0, h } }: { id: string; c: ColoresDeCara; nuevos?: readonly number[]; donde?: DeArte['donde']; w?: number; h?: number; util?: DeArte['util'] }): DeArte {
  const cifra = donde === 'franja' ? a.saldo : undefined
  if (a.como === 'visitas') return { cifra, id, donde, w, h, util, c, n: Math.min(a.cuantas, Math.max(0, a.saldo)), de: a.cuantas, premios: a.premios.map((p) => p.en), nuevos }
  const tope = a.premios.at(-1)?.en ?? 1
  const parte = (v: number) => (Math.min(1, Math.max(0, v / tope)) * arte.dePuntos)
  // A la centésima: un punto más no vuelve a dibujar lo que no se nota.
  return { cifra, id, donde, w, h, util, c, n: Math.round(parte(a.saldo) * 50) / 50, de: arte.dePuntos, premios: a.premios.map((p) => Math.max(1, Math.round(parte(p.en)))), nuevos }
}
const Quieto = memo(
  ({ arte: { Fondo }, p }: { arte: Arte; p: DeArte }) => <Fondo {...p} />,
  (a, b) => a.arte === b.arte && a.p.c === b.p.c && a.p.n === b.p.n && a.p.de === b.p.de && a.p.w === b.p.w && a.p.h === b.p.h && a.p.id === b.p.id && a.p.premios.join() === b.p.premios.join(),
)
Quieto.displayName = 'Quieto'

export function Dibujo({ arte, p, cuenta = true, className = 'fi-arte' }: { arte: Arte; p: DeArte; cuenta?: boolean; className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${p.w} ${p.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <Quieto arte={arte} p={p} />
      {cuenta && <arte.Cuenta {...p} />}
    </svg>
  )
}

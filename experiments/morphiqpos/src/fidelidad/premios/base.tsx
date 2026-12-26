import type { ReactNode } from 'react'

// Lo que comparten los dibujos de los premios: sus luces. Cada uno va en un cuadro de 100, parado en y = 92.

/** Un degradado con nombre propio. `v`: de arriba abajo; `h`: de lado a lado, como algo redondo; `r`: una bola. */
export function Luz({ id, tipo = 'v', de }: { id: string; tipo?: 'v' | 'h' | 'r'; de: readonly (string | readonly [number, string, number?])[] }) {
  const paradas = de.map((x, i) => {
    const [o, color, opaco] = typeof x === 'string' ? [i / Math.max(1, de.length - 1), x] : x
    return <stop key={i} offset={o} stopColor={color} stopOpacity={opaco} />
  })
  if (tipo === 'r') return <radialGradient id={id} cx=".36" cy=".28" r=".85">{paradas}</radialGradient>
  return <linearGradient id={id} x1="0" y1="0" x2={tipo === 'h' ? 1 : 0} y2={tipo === 'h' ? 0 : 1}>{paradas}</linearGradient>
}
/** La sombra en la mesa. */
export const Sombra = ({ id, ancho = 34, y = 92 }: { id: string; ancho?: number; y?: number }) => (
  <>
    <defs>
      <radialGradient id={`${id}s`}>
        <stop offset="0" stopColor="#1c0f08" stopOpacity=".5" />
        <stop offset=".6" stopColor="#1c0f08" stopOpacity=".2" />
        <stop offset="1" stopColor="#1c0f08" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="52" cy={y} rx={ancho} ry={ancho * 0.16} fill={`url(#${id}s)`} />
  </>
)
export const Vapor = ({ x = 50, y = 30 }: { x?: number; y?: number }) => (
  <g className="pr-vapor" fill="none" stroke="#fff" strokeLinecap="round" transform={`translate(${x} ${y})`}>
    <path d="M-9 0C-15 -8 -3 -13 -9 -22" strokeWidth="3" opacity=".42" />
    <path d="M1 -2C-5 -11 8 -16 1 -27" strokeWidth="3.4" opacity=".5" />
    <path d="M11 0C6 -7 16 -12 11 -20" strokeWidth="2.8" opacity=".36" />
  </g>
)
export type Dibujo = (p: { id: string }) => ReactNode

import { aLch, deLch, type Hex } from '~/portal/colores'

import { claro, mano, oscuro, p2, Parte, veces, type Arte, type DeArte } from './base'

// TORNASOL. Papel holográfico cortado en prismas: cada visita prende uno, y juntos barren el arcoíris.

const luz = (h: Hex, gira: number, l: number, croma = 0.11): Hex => deLch([l, croma, aLch(h)[2] + gira])
function prismas({ donde, w, util, de }: DeArte) {
  const [x0, ancho, y0, alto] = donde === 'tarjeta' ? [5, 90, 20.6, 26] : [3, w - 6, util.y + util.h * 0.08, util.h * 0.84]
  // Entre más parejos de lado, más se ven cortados.
  const pinta = (f: number) => Math.min(ancho / Math.ceil(de / f), (alto / f) * 0.9)
  const filas = [1, 2, 3, 4].reduce((a, f) => (pinta(f) > pinta(a) + 0.4 ? f : a), 1)
  const cols = Math.ceil(de / filas)
  return { filas, cols, a: ancho / cols, b: alto / filas, sitio: (i: number) => {
    const f = Math.floor(i / cols)
    const enFila = f === filas - 1 ? de - cols * (filas - 1) : cols
    return { x: x0 + ancho / 2 + ((i % cols) - (enFila - 1) / 2) * (ancho / cols), y: y0 + (f + 0.5) * (alto / filas) }
  } }
}
function Fondo({ c, w, h, id }: DeArte) {
  const t = c.oscura ? 0.36 : 0.9
  return (
    <g>
      <defs>
        <linearGradient id={`iris${id}`} x1="0" y1="0" x2="1" y2="1">
          {veces(7, (i) => <stop key={i} offset={p2(i / 6)} stopColor={i % 2 ? c.base : luz(c.sello, i * 1.02, t, 0.055)} />)}
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#iris${id})`} />
      <g stroke={claro(c.base, 0.7)} strokeWidth=".22" opacity=".6">{veces(22, (i) => <path key={i} d={`M${p2(i * 9 - 60)} ${h}L${p2(i * 9)} 0`} />)}</g>
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = prismas(p)
  const { c } = p
  const [a, b, corte] = [m.a * 0.47, m.b * 0.46, Math.min(m.a, m.b) * 0.13]
  // Ocho esquinas: un corte de joya.
  const v = [[-a + corte, -b], [a - corte, -b], [a, -b + corte], [a, b - corte], [a - corte, b], [-a + corte, b], [-a, b - corte], [-a, -b + corte]] as const
  const borde = `M${v.map((q) => q.map(p2).join(' ')).join('L')}Z`
  return (
    <g>
      {veces(p.de, (i) => {
        const s = m.sitio(i)
        const mesa = v.map(([x, y], j) => [p2(x * 0.5 + mano(i, a * 0.07, j)), p2(y * 0.52 + mano(i, b * 0.07, j + 8))] as const)
        const va = (i / p.de) * 5.6
        const premio = p.premios.includes(i + 1)
        return (
          <Parte
            key={i} i={i} p={p} x={s.x} y={s.y}
            vacia={
              <g>
                <path d={borde} fill={oscuro(c.base, 0.1)} fillOpacity=".5" stroke={premio ? c.sello : oscuro(c.base, 0.3)} strokeWidth={premio ? 0.6 : 0.28} />
                <path d={mesa.map(([x, y], j) => `M${x} ${y}L${p2(v[j][0])} ${p2(v[j][1])}`).join('')} stroke={oscuro(c.base, 0.3)} strokeWidth=".2" opacity=".7" />
              </g>
            }
          >
            <path d={borde} fill={luz(c.sello, va, 0.84)} />
            {v.map((q, j) => {
              const k = (j + 1) % 8
              return <path key={j} d={`M${q.map(p2).join(' ')}L${v[k].map(p2).join(' ')}L${mesa[k].join(' ')}L${mesa[j].join(' ')}Z`} fill={luz(c.sello, va + j * 0.62 + (i % 3) * 0.3, [0.93, 0.86, 0.76, 0.7, 0.74, 0.8, 0.88, 0.96][j], 0.125)} />
            })}
            <path d={`M${mesa.map((q) => q.join(' ')).join('L')}Z`} fill={luz(c.sello, va + 0.5, 0.92, 0.075)} />
            <path d={`M${mesa[7].join(' ')}L${mesa[0].join(' ')}L${mesa[1].join(' ')}L${mesa[6].join(' ')}Z`} fill="#fff" opacity=".6" />
            <path d={borde} fill="none" stroke="#fff" strokeWidth=".32" opacity=".85" />
            {premio && <path d={ESTRELLA} transform={`scale(${p2(Math.min(a, b) * 0.052)})`} fill={oscuro(c.sello, 0.35)} />}
          </Parte>
        )
      })}
    </g>
  )
}
const ESTRELLA = 'M0 -9C1.4 -2.6 2.6 -1.4 9 0C2.6 1.4 1.4 2.6 0 9C-1.4 2.6 -2.6 1.4 -9 0C-2.6 -1.4 -1.4 -2.6 0 -9Z'
const Pared: Arte['Pared'] = ({ en, c }) => (
  <g>
    {veces(4, (i) => veces(4, (j) => (
      <path key={`${i}${j}`} d={(i + j) % 2 ? 'M0 0H25L0 25Z' : 'M25 0V25H0Z'} transform={`translate(${i * 25} ${j * 25})`} fill={luz(c.sello, (i + j) * 0.9, aLch(en)[0] > 0.6 ? 0.9 : 0.34, 0.06)} opacity=".6" />
    )))}
  </g>
)
export const tornasol: Arte = {
  Fondo, Cuenta, Pared, pared: 'claro', dePuntos: 10, cae: 'corre',
  zona: { x: 5, y: 20, w: 90, h: 27 },
  letreros: {
    marca: { x: 5.6, y: 6, w: 60, h: 11, max: 7.4 },
    cifra: { x: 66, y: 5.6, w: 28.4, al: 'der', numero: 8.6 },
    sigue: { x: 5.6, y: 52, w: 88, talla: 3.7, caben: 46 },
  },
}

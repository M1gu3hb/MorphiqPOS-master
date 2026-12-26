import { claro, deLchLuz, lleva, mano, oscuro, p2, seMueve, veces, type Arte, type DeArte } from './base'

// BRASA. Un brasero bajo la parrilla: cada visita prende un carbón, y entre más hay, más alumbra.

/** Un carbón de verdad: seis o siete caras, ninguna igual. */
const piedra = (i: number, r: number) => {
  const n = 7
  return veces(n, (j) => {
    const a = (j / n) * 2 * Math.PI + mano(i, 0.2, j)
    const q = r * (0.92 + mano(i, 0.16, j + 9))
    return [p2(Math.cos(a) * q * 1.12), p2(Math.sin(a) * q * 0.9)] as const
  })
}
const trazo = (ps: readonly (readonly [number, number])[]) => `M${ps.map((x) => x.join(' ')).join('L')}Z`
function cama({ donde, w, h, util, de }: DeArte) {
  const [y0, alto] = donde === 'tarjeta' ? [35, 22] : [util.y + util.h * (h < 50 ? 0.34 : 0.36), util.h * (h < 50 ? 0.62 : 0.5)]
  const ancho = donde === 'tarjeta' ? 90 : Math.min(92, alto * 3)
  const filas = de <= 7 ? 1 : de <= 15 ? 2 : 3
  const cols = Math.ceil((de + (filas > 1 ? 1 : 0)) / filas)
  const r = Math.min((ancho / cols) * 0.5, alto / (filas * 1.5 + 0.35))
  return { r, y0, alto, sitio: (i: number) => {
    // Alternados: cada carbón se recarga entre dos de abajo.
    let [f, k] = [0, i]
    const en = (x: number) => (x % 2 ? cols - 1 : cols)
    while (k >= en(f) && f < filas - 1) k -= en(f++)
    const enFila = f === filas - 1 ? de - veces(f, en).reduce((a, b) => a + b, 0) : en(f)
    return { x: w / 2 + (k - (enFila - 1) / 2) * (ancho / cols) + mano(i, r * 0.1), y: y0 + alto - r * 0.95 - f * r * 1.42 + mano(i, r * 0.07, 3), r: r * (1 + mano(i, 0.07, 5)) }
  } }
}
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const m = cama(p)
  const va = Math.min(1, p.n / p.de)
  return (
    <g>
      <defs>
        <radialGradient id={`lumbre${id}`} gradientUnits="userSpaceOnUse" cx={w / 2} cy={p2(m.y0 + m.alto)} r={p2(w * 0.62)} gradientTransform={`translate(0 ${p2((m.y0 + m.alto) * 0.3)}) scale(1 .7)`}>
          <stop offset="0" stopColor={c.sello} stopOpacity=".85" />
          <stop offset=".45" stopColor={c.sello} stopOpacity=".28" />
          <stop offset="1" stopColor={c.sello} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`halo${id}`}><stop offset=".3" stopColor={c.sello} stopOpacity=".5" /><stop offset="1" stopColor={c.sello} stopOpacity="0" /></radialGradient>
        <radialGradient id={`ascua${id}`} cx=".46" cy=".52" r=".62">
          <stop offset="0" stopColor={deLchLuz(c.sello, 0.93)} />
          <stop offset=".34" stopColor={deLchLuz(c.sello, 0.8)} />
          <stop offset=".74" stopColor={c.sello} />
          <stop offset="1" stopColor={oscuro(c.sello, 0.5)} />
        </radialGradient>
        <linearGradient id={`fierro${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={claro(c.base, 0.34)} />
          <stop offset="1" stopColor={oscuro(c.base, 0.3)} />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={c.base} />
      <rect width={w} height={h} fill={`url(#lumbre${id})`} opacity={p2(0.1 + va * 0.9)} style={{ transition: 'opacity 1s ease-out' }} />
      {/* La ceniza de abajo. */}
      <g fill={oscuro(c.base, 0.34)}>{veces(16, (i) => <path key={i} d={trazo(piedra(i + 40, m.r * 0.72))} transform={`translate(${p2((i / 15) * w + mano(i, 3))} ${p2(m.y0 + m.alto - m.r * 0.3 + mano(i, 1.6, 2))})`} />)}</g>
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = cama(p)
  const { c, id, w } = p
  const chispas = Math.round(Math.min(1, p.n / p.de) * 12)
  return (
    <g>
      {veces(p.de, (i) => {
        const s = m.sitio(i)
        const n = lleva(p.n, i)
        const cara = piedra(i, s.r)
        const premio = p.premios.includes(i + 1)
        const grieta = `M${p2(-s.r * 0.72)} ${p2(-s.r * 0.12)}L${p2(-s.r * 0.18)} ${p2(s.r * 0.14)}L${p2(s.r * 0.1)} ${p2(-s.r * 0.3)}L${p2(s.r * 0.62)} ${p2(-s.r * 0.1)}M${p2(-s.r * 0.18)} ${p2(s.r * 0.14)}L${p2(-s.r * 0.06)} ${p2(s.r * 0.6)}`
        return (
          <g key={i} transform={`translate(${p2(s.x)} ${p2(s.y)})`}>
            <path d={trazo(cara)} fill={claro(c.base, 0.1)} stroke={premio ? c.sello : claro(c.base, 0.28)} strokeWidth={premio ? 0.6 : 0.3} />
            <path d={trazo(cara.slice(3, 7).concat([[0, 0]]))} fill={claro(c.base, 0.2)} />
            <path d={grieta} fill="none" stroke={oscuro(c.base, 0.5)} strokeWidth=".4" />
            <g opacity={n > 0 && n < 1 ? p2(0.25 + n * 0.6) : n} {...seMueve(p, i)}>
              <circle r={p2(s.r * 1.75)} fill={`url(#halo${id})`} />
              <path d={trazo(cara)} fill={`url(#ascua${id})`} />
              <path d={trazo(cara.slice(3, 7).concat([[p2(s.r * 0.1), p2(-s.r * 0.16)]]))} fill={oscuro(c.sello, 0.62)} opacity=".62" />
              <path d={grieta} fill="none" stroke={deLchLuz(c.sello, 0.96)} strokeWidth=".55" strokeLinecap="round" />
            </g>
          </g>
        )
      })}
      {veces(chispas, (i) => <circle key={i} cx={p2(w * (0.08 + 0.84 * ((i * 0.37) % 1)))} cy={p2(m.y0 - m.alto * (0.05 + (p.donde === 'tarjeta' ? 0.2 : 0.5) * ((i * 0.61) % 1)))} r={p2(0.22 + ((i * 7) % 5) / 11)} fill={deLchLuz(c.sello, 0.86)} />)}
      {/* La parrilla, por encima. */}
      <g fill={`url(#fierro${id})`}>{veces(3, (i) => <rect key={i} x="-1" y={p2(m.y0 + m.alto * (0.06 + i * 0.33))} width={w + 2} height=".95" rx=".4" opacity={0.92} />)}</g>
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en, c }) => (
  <g>
    {[[24, 26, 1], [74, 60, 2], [30, 84, 3], [88, 12, 4]].map(([x, y, i]) => (
      <g key={i} transform={`translate(${x} ${y})`}>
        <path d={trazo(piedra(i, 13))} fill={claro(en, 0.045)} />
        <path d="M-9 -2L-2 2L1 -4L8 -1" fill="none" stroke={c.sello} strokeWidth=".9" opacity=".28" />
      </g>
    ))}
  </g>
)
export const brasa: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 9, cae: 'prende',
  zona: { x: 6, y: 34, w: 88, h: 23 },
  letreros: {
    marca: { x: 6, y: 6, w: 60, h: 15, max: 10.4 },
    cifra: { x: 68, y: 6.2, w: 26, al: 'der', numero: 11.6 },
    sigue: { x: 6, y: 22.6, w: 88, talla: 3.8, caben: 46 },
  },
}

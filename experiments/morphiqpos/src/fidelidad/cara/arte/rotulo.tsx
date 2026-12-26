import { aparta, claro, lleva, mano, opuesto, oscuro, p2, seMueve, tintaDe, veces, type Arte, type DeArte } from './base'

// RÓTULO. La taquería pintada a mano: cada visita le pone una capa al trompo. Lleno, trae su piña.

const CARNE = ['#c8451d', '#e0662a', '#b23a18', '#d9552a', '#ec8038']
const trompo = ({ donde, w, util }: DeArte) => (donde === 'tarjeta' ? { x: 74.4, abajo: 52, alto: 29, r: 12.6 } : { x: w / 2, abajo: util.y + util.h * 0.92, alto: util.h * 0.62, r: Math.min(util.h * 0.25, 17) })
function capas(p: DeArte) {
  const t = trompo(p)
  const e = t.alto / p.de
  return veces(p.de, (i) => {
    // Angosto abajo, ancho arriba, y se cierra en la punta.
    const u = (i + 0.5) / p.de
    const r = t.r * (0.5 + 0.56 * u ** 0.8 - 0.22 * Math.max(0, u - 0.86) / 0.14)
    return { x: t.x + mano(i, 0.5), y: t.abajo - (i + 0.5) * e, r: r + mano(i, 0.7, 1), e }
  })
}
const Pina = ({ x, y, k }: { x: number; y: number; k: number }) => (
  <g transform={`translate(${p2(x)} ${p2(y)}) scale(${p2(k * 100) / 100})`}>
    {[-38, -20, 0, 20, 38].map((g) => <path key={g} d="M0 -12C-4 -20 -2 -27 0 -32C2 -27 4 -20 0 -12Z" fill={g % 40 ? '#2f7d32' : '#4c9a3f'} transform={`rotate(${g} 0 -10)`} />)}
    <ellipse rx="11" ry="13" fill="#f6b21c" />
    <path d="M-9 -7L7 9M-11 0L1 12M-4 -12L10 3M9 -7L-7 9M11 0L-1 12M4 -12L-10 3" stroke="#c97a08" strokeWidth="1.2" />
    <ellipse cx="-4" cy="-5" rx="3" ry="4.4" fill="#fff" opacity=".35" />
  </g>
)
function Fondo(p: DeArte) {
  const { c, w, h } = p
  const t = trompo(p)
  const cy = t.abajo - t.alto * 0.5
  const verde = opuesto(c.sello, 0.5)
  return (
    <g>
      <rect width={w} height={h} fill={c.base} />
      {/* Los rayos, a brocha. */}
      <g fill={aparta(c, c.base, 0.36)}>
        {veces(14, (i) => {
          const a = (i / 14) * 2 * Math.PI
          const b = a + Math.PI / 14
          return <path key={i} d={`M${t.x} ${p2(cy)}L${p2(t.x + 170 * Math.cos(a))} ${p2(cy + 170 * Math.sin(a))}L${p2(t.x + 170 * Math.cos(b))} ${p2(cy + 170 * Math.sin(b))}Z`} />
        })}
      </g>
      {p.donde === 'tarjeta' && (
        <g fill="none" stroke={c.sello}>
          <rect x="1.9" y="1.9" width={p2(w - 3.8)} height={p2(h - 3.8)} rx="1.6" strokeWidth="1" />
          <rect x="3.4" y="3.4" width={p2(w - 6.8)} height={p2(h - 6.8)} rx="1" strokeWidth=".32" />
        </g>
      )}
      <circle cx={t.x} cy={p2(cy)} r={p2(p.donde === 'tarjeta' ? 20 : t.r * 1.72)} fill={c.sello} />
      <circle cx={t.x} cy={p2(cy)} r={p2(p.donde === 'tarjeta' ? 18.8 : t.r * 1.6)} fill="none" stroke={c.base} strokeWidth=".4" />
      {/* El fierro y su charola. */}
      <path d={`M${t.x} ${p2(t.abajo - t.alto - t.r * 0.62)}V${p2(t.abajo + 1)}`} stroke="#3b3b40" strokeWidth="1.1" strokeLinecap="round" />
      <path d={`M${p2(t.x - t.r * 0.95)} ${p2(t.abajo + 0.4)}H${p2(t.x + t.r * 0.95)}L${p2(t.x + t.r * 0.8)} ${p2(t.abajo + 2.6)}H${p2(t.x - t.r * 0.8)}Z`} fill="#4a4a52" />
      <path d={`M${p2(t.x - t.r * 0.95)} ${p2(t.abajo + 0.4)}H${p2(t.x + t.r * 0.95)}`} stroke="#c9c9d2" strokeWidth=".5" />
      {p.donde === 'tarjeta' && <path d={`M6 ${p2(h - 21.4)}Q14 ${p2(h - 23.4)} 24 ${p2(h - 21.6)}T44 ${p2(h - 22)}`} fill="none" stroke={verde} strokeWidth="1.1" strokeLinecap="round" />}
    </g>
  )
}
function Cuenta(p: DeArte) {
  const xs = capas(p)
  const { c } = p
  const t = trompo(p)
  const llena = p.n >= p.de
  return (
    <g>
      {xs.map((s, i) => {
        const n = lleva(p.n, i)
        const forma = (r: number) => `M${p2(-r)} ${p2(-s.e * 0.1)}C${p2(-r * 1.02)} ${p2(-s.e * 0.62)} ${p2(-r * 0.6)} ${p2(-s.e * 0.62)} 0 ${p2(-s.e * 0.6)}S${p2(r * 1.04)} ${p2(-s.e * 0.6)} ${p2(r)} ${p2(-s.e * 0.05)}C${p2(r * 1.02)} ${p2(s.e * 0.6)} ${p2(r * 0.5)} ${p2(s.e * 0.62)} 0 ${p2(s.e * 0.6)}S${p2(-r * 1.02)} ${p2(s.e * 0.58)} ${p2(-r)} ${p2(-s.e * 0.1)}Z`
        const premio = p.premios.includes(i + 1)
        return (
          <g key={i} transform={`translate(${p2(s.x)} ${p2(s.y)})`}>
            <path d={forma(s.r * 0.96)} fill={oscuro(c.sello, 0.24)} stroke={premio ? c.base : claro(c.sello, 0.5)} strokeWidth={premio ? 0.6 : 0.32} strokeDasharray={premio ? undefined : '1.1 .9'} />
            <g opacity={n > 0 && n < 1 ? p2(0.3 + n * 0.5) : n} {...seMueve(p, i)}>
              <path d={forma(s.r)} fill={CARNE[i % 5]} />
              <path d={`M${p2(-s.r * 0.8)} ${p2(-s.e * 0.22)}Q${p2(-s.r * 0.2)} ${p2(-s.e * 0.46)} ${p2(s.r * 0.5)} ${p2(-s.e * 0.26)}`} stroke="#ffd9a0" strokeWidth={p2(Math.min(0.8, s.e * 0.16))} strokeLinecap="round" fill="none" opacity=".75" />
              <path d={`M${p2(s.r * 0.1)} ${p2(s.e * 0.3)}Q${p2(s.r * 0.6)} ${p2(s.e * 0.34)} ${p2(s.r * 0.86)} ${p2(s.e * 0.06)}M${p2(-s.r * 0.7)} ${p2(s.e * 0.24)}l${p2(s.r * 0.24)} ${p2(s.e * 0.12)}`} stroke="#5c1c08" strokeWidth={p2(Math.min(0.7, s.e * 0.15))} strokeLinecap="round" fill="none" opacity=".7" />
            </g>
          </g>
        )
      })}
      <g opacity={llena ? 1 : 0.2} style={{ transition: 'opacity .6s' }}>
        <Pina x={t.x} y={t.abajo - t.alto - t.r * 0.3} k={t.r / 32} />
      </g>
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g>
    {/* El azulejo blanco de la taquería, en el color de su pared. */}
    <path d="M0 0H100V100H0Z" fill={en} />
    <g fill="none" stroke={oscuro(en, 0.12)} strokeWidth="1.6">
      <path d="M0 0H100M0 50H100M0 0V50M50 0V50M25 50V100M75 50V100" />
    </g>
    <g fill="none" stroke={claro(en, 0.12)} strokeWidth=".9">
      <path d="M2 48V2H48M52 48V2H98M27 98V52H73M77 98V52H100M0 52H23" />
    </g>
  </g>
)
export const rotulo: Arte = {
  Fondo, Cuenta, Pared, pared: 'sello', dePuntos: 8, cae: 'entra',
  zona: { x: 52, y: 9, w: 42, h: 45 },
  letreros: {
    marca: { x: 7, y: 7.4, w: 42, h: 24, max: 13.4, tinta: (c) => tintaDe(c, c.sello), estilo: (c) => ({ textShadow: `.38cqw .38cqw 0 ${aparta(c, c.base, 0.7)}, .8cqw .8cqw 0 ${c.oscura ? '#000000' : oscuro(c.sello, 0.55)}` }) },
    cifra: { x: 7, y: 44.4, w: 15, numero: 11.4, apilada: 'si crece' },
    sigue: { x: 27, y: 46.4, w: 28, talla: 3.5, caben: 42, renglones: 2 },
  },
}

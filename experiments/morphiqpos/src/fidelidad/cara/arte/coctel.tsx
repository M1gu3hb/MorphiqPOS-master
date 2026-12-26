import { claro, lleva, oscuro, p2, rueda, seMueve, veces, type Arte, type DeArte } from './base'

// COCTEL. El vaso se sirve en capas, una por visita. Lleno, trae su rodaja y su popote.

/** El vaso, con su base en y = 0 y 60 de alto; `ancho(y)` da su medio ancho por dentro. */
const ancho = (y: number) => 12.6 + (-y / 60) * 4.6
const lugar = ({ donde, w, util }: DeArte) => (donde === 'tarjeta' ? { x: 22, y: 57, k: 0.8 } : { x: w / 2, y: util.y + util.h * 0.95, k: (util.h * 0.86) / 72 })
const color = (p: DeArte, i: number) => {
  const u = p.de > 1 ? i / (p.de - 1) : 1
  return rueda(p.c.sello, -14 + u * 62, 0.55 + u * 0.3)
}
const LUCES = [[8, 14, 5], [19, 52, 7], [33, 24, 4], [67, 20, 6], [81, 50, 8], [92, 16, 5], [72, 70, 5], [28, 78, 6]] as const
function Fondo(p: DeArte) {
  const { c, w, h, id, donde } = p
  const m = lugar(p)
  return (
    <g>
      <defs>
        <radialGradient id={`barra${id}`} cx={p2(m.x / w)} cy=".55" r=".7">
          <stop offset="0" stopColor={claro(c.base, 0.2)} /><stop offset="1" stopColor={oscuro(c.base, 0.18)} />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#barra${id})`} />
      {/* Las luces de la barra, fuera de foco. */}
      {donde === 'franja' && LUCES.map(([x, y, r], i) => <circle key={i} cx={x} cy={p2((y / 90) * h)} r={r} fill={rueda(c.sello, i * 23, 0.78)} opacity={0.1 + (i % 3) * 0.05} />)}
      <ellipse cx={m.x} cy={p2(m.y + 0.8)} rx={p2(19 * m.k)} ry={p2(2.6 * m.k)} fill="#000" opacity=".34" />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const { c, de, id } = p
  const m = lugar(p)
  const [piso, tope] = [-4.4, -51]
  const paso = (piso - tope) / de
  const vidrio = `M${-ancho(-58) - 1.4} -60L${-ancho(0) - 1.4} -1.4Q${-ancho(0) - 1.2} 0 ${-ancho(0) + 0.6} 0H${ancho(0) - 0.6}Q${ancho(0) + 1.2} 0 ${ancho(0) + 1.4} -1.4L${ancho(-58) + 1.4} -60`
  const lleno = p.n >= de
  const arriba = piso - Math.min(de, p.n) * paso
  return (
    <g transform={`translate(${m.x} ${p2(m.y)}) scale(${p2(m.k)})`}>
      <defs>
        <clipPath id={`vaso${id}`}><path d={`M${-ancho(-60)} -60L${-ancho(piso)} ${piso + 1}Q0 ${piso + 2.6} ${ancho(piso)} ${piso + 1}L${ancho(-60)} -60Z`} /></clipPath>
        <linearGradient id={`brillo${id}`}><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".2" stopColor="#fff" stopOpacity=".06" /><stop offset=".78" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".24" /></linearGradient>
      </defs>
      {/* El popote y la rodaja: se adivinan hasta que está lleno. */}
      <g opacity={lleno ? 1 : 0.24} style={{ transition: 'opacity .7s' }}>
        <path d="M3 -8L12.6 -71" stroke={claro(c.base, 0.86)} strokeWidth="2.6" strokeLinecap="round" /><path d="M3 -8L12.6 -71" stroke={c.sello} strokeWidth="2.6" strokeDasharray="3 4" />
        <g transform="translate(-15 -60) rotate(-16)">
          <circle r="9.4" fill={rueda(c.sello, 34, 0.72)} /><circle r="8" fill={claro(rueda(c.sello, 44, 0.86), 0.55)} />
          {veces(8, (i) => <path key={i} d="M0 -1.2L2.5 -6.2Q0 -7.6 -2.5 -6.2Z" fill={rueda(c.sello, 36, 0.78)} transform={`rotate(${i * 45})`} />)}
        </g>
      </g>
      <path d={vidrio} fill="#fff" opacity=".1" />
      <g clipPath={`url(#vaso${id})`}>
        {[...veces(de, (i) => i)].reverse().map((i) => {
          const n = lleva(p.n, i)
          const y = piso - (i + 1) * paso
          return (
            <g key={i} opacity={n > 0 && n < 1 ? p2(0.3 + n * 0.6) : n} {...seMueve(p, i)}>
              <path d={`M-20 ${p2(y)}Q-9 ${p2(y - (i % 2 ? 1.3 : -0.9))} 0 ${p2(y)}T20 ${p2(y)}V${p2(y + paso + 3)}H-20Z`} fill={color(p, i)} />
            </g>
          )
        })}
        {/* Los hielos flotan en lo que ya se sirvió. */}
        {p.n >= 1 && veces(3, (i) => (
          <rect key={i} x={[-10, 0.6, -6][i]} y={p2(Math.min(piso - 9.6, arriba + [0.6, 2.6, 11][i]))} width="9.4" height="9.4" rx="2" fill="#fff" fillOpacity=".3" stroke="#fff" strokeOpacity=".62" strokeWidth=".6" transform={`rotate(${[-12, 9, 20][i]} 0 ${p2(arriba)})`} />
        ))}
        <path d="M-20 -60H20V0H-20Z" fill={`url(#brillo${id})`} />
      </g>
      <path d={vidrio} fill="none" stroke="#fff" strokeWidth=".95" strokeLinejoin="round" opacity=".8" />
      <ellipse cy="-60" rx={ancho(-58) + 1.4} ry="1.7" fill="none" stroke="#fff" strokeWidth=".8" opacity=".8" />
      <path d="M-13.4 -52L-10.9 -12" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".72" />
      {/* Las rayitas de la medida: la del premio es la larga. */}
      {veces(de, (i) => {
        const y = piso - (i + 1) * paso
        const premio = p.premios.includes(i + 1)
        const x = ancho(y) + 3.4
        const ya = lleva(p.n, i) >= 1
        return premio
          ? <g key={i} transform={`translate(${p2(x + 2)} ${p2(y)})`}><circle r="2.5" cy=".6" fill={ya ? rueda(c.sello, 8, 0.6) : 'none'} stroke={ya ? claro(c.sello, 0.4) : claro(c.base, 0.7)} strokeWidth=".6" /><path d="M0 -1.8Q.6 -5 3.4 -6" fill="none" stroke={claro(c.base, 0.7)} strokeWidth=".6" /></g>
          : <path key={i} d={`M${p2(x)} ${p2(y)}h2.4`} stroke={claro(c.base, ya ? 0.9 : 0.5)} strokeWidth=".7" strokeLinecap="round" />
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en, c }) => (
  <g>
    {[[18, 20, 13], [62, 12, 8], [84, 52, 15], [36, 66, 10], [66, 88, 7]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={rueda(c.sello, i * 26, 0.76)} opacity={0.07 + (i % 2) * 0.04} />)}
    <path d="M0 100H100" stroke={claro(en, 0.06)} strokeWidth=".6" />
  </g>
)
export const coctel: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 8, cae: 'sube',
  zona: { x: 44, y: 24, w: 50, h: 20 },
  letreros: {
    marca: { x: 44, y: 7, w: 50, h: 19, max: 10.6 },
    cifra: { x: 44, y: 32, w: 40, numero: 12 },
    sigue: { x: 44, y: 47.6, w: 50, talla: 3.7, caben: 46, renglones: 2 },
  },
}

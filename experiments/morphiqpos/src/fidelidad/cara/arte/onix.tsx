import { aparta, claro, enCirculo, lleva, oscuro, p2, veces, type Arte, type DeArte } from './base'

// ÓNIX. Negro con filo de oro: una carátula de reloj grabada a torno. Cada visita pone un índice de oro.

const caratula = ({ donde, w, util }: DeArte) => (donde === 'franja' ? { x: w / 2, y: util.y + util.h / 2, r: Math.min(util.h * 0.45, w * 0.33) } : { x: 69.5, y: 31.5, r: 24.5 })
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const t = caratula(p)
  const oro = `url(#oro${id})`
  return (
    <g>
      <defs>
        <linearGradient id={`oro${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={claro(c.sello, 0.42)} />
          <stop offset=".34" stopColor={c.sello} />
          <stop offset=".52" stopColor={claro(c.sello, 0.6)} />
          <stop offset=".7" stopColor={c.sello} />
          <stop offset="1" stopColor={oscuro(c.sello, 0.4)} />
        </linearGradient>
        <radialGradient id={`pulido${id}`} cx=".32" cy=".2" r="1">
          <stop offset="0" stopColor={claro(c.base, 0.17)} />
          <stop offset=".5" stopColor={claro(c.base, 0.03)} />
          <stop offset="1" stopColor={oscuro(c.base, 0.5)} />
        </radialGradient>
        <radialGradient id={`plato${id}`} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor={claro(c.base, 0.13)} />
          <stop offset=".6" stopColor={claro(c.base, 0.05)} />
          <stop offset="1" stopColor={oscuro(c.base, 0.35)} />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#pulido${id})`} />
      {/* El torneado: elipses que giran sobre su centro. */}
      <g fill="none" stroke={c.sello} strokeWidth=".13">
        <g opacity=".3">{veces(36, (i) => <ellipse key={i} cx={t.x} cy={t.y} rx={p2(t.r * 1.62)} ry={p2(t.r * 0.9)} transform={`rotate(${i * 5} ${t.x} ${t.y})`} />)}</g>
      </g>
      <circle cx={t.x} cy={t.y} r={p2(t.r * 1.03)} fill={`url(#plato${id})`} />
      <g fill="none" stroke={c.sello} strokeWidth=".11" opacity=".42">{veces(30, (i) => <ellipse key={i} cx={t.x} cy={t.y} rx={p2(t.r * 0.62)} ry={p2(t.r * 0.3)} transform={`rotate(${i * 6} ${t.x} ${t.y})`} />)}</g>
      <circle cx={t.x} cy={t.y} r={p2(t.r * 0.46)} fill={aparta(c, c.base, 0.3)} />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 0.46)} fill="none" stroke={oro} strokeWidth=".3" />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 1.03)} fill="none" stroke={oro} strokeWidth=".55" />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 0.985)} fill="none" stroke={c.sello} strokeWidth=".14" opacity=".7" />
      {p.donde === 'tarjeta' && <rect x="1.7" y="1.7" width={p2(w - 3.4)} height={p2(h - 3.4)} rx="2.6" fill="none" stroke={oro} strokeWidth=".42" />}
    </g>
  )
}
// Los números de la carátula van dibujados: la imagen de la cartera no lleva letra y así se ve igual en cualquier parte. Cada uno, de 10 × 16.
const GRABADOS = [
  'M5 0C1.6 0 0 3.4 0 8S1.6 16 5 16S10 12.6 10 8S8.4 0 5 0Z',
  'M2.6 3.2L6 0V16',
  'M.6 4.4C.6 1.7 2.4 0 5 0S9.4 1.7 9.4 4.3C9.4 8.4 .4 11.4 .4 16H9.8',
  'M.8 3C1.4 1.1 2.9 0 5 0C7.6 0 9.2 1.6 9.2 3.9S7.5 7.6 4.4 7.6C7.8 7.6 9.8 9.2 9.8 11.8S7.9 16 5 16C2.6 16 .9 14.9 .2 12.8',
  'M7.4 16V0L0 11.4H10',
  'M9 0H2L1.2 7.2C2.2 6.4 3.6 5.9 5 5.9C8 5.9 9.9 7.9 9.9 10.9S7.9 16 4.8 16C2.5 16 .8 14.9 .1 13',
  'M8.6 .2C3.6 1.6 .2 6 .2 10.8C.2 14 2.1 16 5 16S9.8 14 9.8 11S7.9 6.2 5.1 6.2C2.6 6.2 .7 7.9 .3 10',
  'M.2 0H9.8C6.6 4.6 4.4 10 3.8 16',
  'M5 7.4C2.6 7.4 1 5.9 1 3.7S2.6 0 5 0S9 1.5 9 3.7S7.4 7.4 5 7.4C2 7.4 .2 9.1 .2 11.7S2 16 5 16S9.8 14.3 9.8 11.7S8 7.4 5 7.4Z',
  'M1.4 15.8C6.4 14.4 9.8 10 9.8 5.2C9.8 2 7.9 0 5 0S.2 2 .2 5S2.1 9.8 4.9 9.8C7.4 9.8 9.3 8.1 9.7 6',
] as const
function Grabado({ cifra, x, y, r, tinta }: { cifra: number; x: number; y: number; r: number; tinta: string }) {
  const van = [...String(Math.max(0, Math.round(cifra)))].map(Number)
  const ancho = van.length * 14 - 4
  const k = Math.min((r * 1.02) / 16, (r * 1.36) / ancho)
  return (
    <g transform={`translate(${p2(x - (ancho * k) / 2)} ${p2(y - 8 * k)}) scale(${(k).toFixed(4)})`} fill="none" stroke={tinta} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
      {van.map((d, i) => (
        <path key={i} d={GRABADOS[d]} transform={`translate(${i * 14} 0)`} />
      ))}
    </g>
  )
}
function Cuenta(p: DeArte) {
  const t = caratula(p)
  const { c, id, de } = p
  const ancho = Math.min(2.1, (t.r * 4) / de / 2.4)
  const largo = t.r * 0.3
  return (
    <g>
      {p.cifra !== undefined && <Grabado cifra={p.cifra} x={t.x} y={t.y} r={t.r * 0.46} tinta={claro(c.sello, 0.5)} />}
      {veces(de, (i) => {
        const g = ((i + 1) / de) * 360 - 90
        const [x, y] = enCirculo(t.x, t.y, t.r * 0.76, g)
        const cuanto = lleva(p.n, i)
        const premio = p.premios.includes(i + 1)
        const turno = p.nuevos.indexOf(i)
        const forma = premio ? `M0 ${p2(-largo * 0.62)}L${p2(ancho * 1.25)} 0L0 ${p2(largo * 0.62)}L${p2(-ancho * 1.25)} 0Z` : `M${p2(-ancho / 2)} ${p2(-largo / 2)}H${p2(ancho / 2)}V${p2(largo / 2)}H${p2(-ancho / 2)}Z`
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${p2(g + 90)})`}>
            <path d={forma} fill={oscuro(c.base, 0.5)} stroke={c.sello} strokeWidth=".2" strokeOpacity=".62" />
            <g className="fa-parte" opacity={cuanto} data-cae={turno >= 0 || undefined} style={turno >= 0 ? ({ '--turno': `${turno * 170}ms` } as object) : undefined}>
              <path d={forma} fill={`url(#oro${id})`} />
              <path d={premio ? `M0 ${p2(-largo * 0.62)}L${p2(ancho * 1.25)} 0L0 ${p2(largo * 0.62)}Z` : `M0 ${p2(-largo / 2)}H${p2(ancho / 2)}V${p2(largo / 2)}H0Z`} fill="#000" opacity=".22" />
              <path d={premio ? `M0 ${p2(-largo * 0.62)}L0 ${p2(largo * 0.62)}` : `M0 ${p2(-largo / 2)}V${p2(largo / 2)}`} stroke="#fff" strokeWidth=".12" opacity=".8" />
            </g>
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ c, en }) => (
  <g fill="none" stroke={c.sello} strokeWidth=".28" opacity=".13">
    <rect width="100" height="100" fill={en} stroke="none" opacity="0" />
    {veces(5, (f) => <path key={f} d={`M-5 ${f * 20 + 10}Q7.5 ${f * 20 - 6} 20 ${f * 20 + 10}T45 ${f * 20 + 10}T70 ${f * 20 + 10}T95 ${f * 20 + 10}T120 ${f * 20 + 10}M-5 ${f * 20 + 10}Q7.5 ${f * 20 + 26} 20 ${f * 20 + 10}T45 ${f * 20 + 10}T70 ${f * 20 + 10}T95 ${f * 20 + 10}T120 ${f * 20 + 10}`} />)}
  </g>
)
export const onix: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 12, cae: 'entra',
  zona: { x: 50, y: 10, w: 43, h: 43 },
  letreros: {
    marca: { x: 6.4, y: 7.4, w: 38, h: 20, max: 8.4 },
    cifra: { x: 57.5, y: 24.4, w: 24, al: 'centro', numero: 11, apilada: true },
    sigue: { x: 6.4, y: 48.4, w: 34, talla: 3.6, caben: 44, renglones: 2 },
    cliente: { x: 6.4, y: 41.4, w: 34, talla: 3.2 },
  },
}

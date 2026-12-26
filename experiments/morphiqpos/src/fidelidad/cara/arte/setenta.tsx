import { claro, lleva, oscuro, p2, rueda, seMueve, veces, type Arte, type DeArte } from './base'

// SETENTA. Un sol de esquina con franjas: cada visita pinta una.

const TONOS: readonly (readonly [number, number])[] = [[0, 0.56], [22, 0.68], [44, 0.8], [-12, 0.4], [30, 0.74]]
const sol = ({ donde, w, h, util }: DeArte) => (donde === 'tarjeta' ? { x: w, y: h, dentro: 22.4, fuera: 54 } : { x: w / 2, y: util.y + util.h + (h < 50 ? 0 : util.h * 0.04), dentro: Math.min(util.h * 0.26, 13), fuera: Math.min(util.h * 0.98, 60) })
const aro = (x: number, y: number, a: number, b: number) => `M${p2(x - b)} ${p2(y)}A${p2(b)} ${p2(b)} 0 0 1 ${p2(x + b)} ${p2(y)}H${p2(x + a)}A${p2(a)} ${p2(a)} 0 0 0 ${p2(x - a)} ${p2(y)}Z`
function Fondo(p: DeArte) {
  const { c, w, h } = p
  const s = sol(p)
  return (
    <g>
      <rect width={w} height={h} fill={c.base} />
      <circle cx={s.x} cy={p2(s.y)} r={p2(s.fuera + 1.6)} fill={claro(c.base, 0.42)} />
      <circle cx={s.x} cy={p2(s.y)} r={p2(s.dentro - 0.7)} fill={c.sello} />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const { c, de } = p
  const s = sol(p)
  const paso = (s.fuera - s.dentro) / de
  const aire = Math.min(0.7, paso * 0.16)
  return (
    <g>
      {veces(de, (i) => {
        const [a, b] = [s.dentro + i * paso, s.dentro + (i + 1) * paso - aire]
        const n = lleva(p.n, i)
        const [g, l] = TONOS[i % TONOS.length]
        const premio = p.premios.includes(i + 1)
        const r = (a + b) / 2
        return (
          <g key={i}>
            <path d={aro(s.x, s.y, a, b)} fill={oscuro(c.base, 0.1)} />
            <g opacity={n > 0 && n < 1 ? p2(0.3 + n * 0.5) : n} {...seMueve(p, i)}><path d={aro(s.x, s.y, a, b)} fill={rueda(c.sello, g, l)} /></g>
            {/* Donde hay premio, estrellas sobre la franja. */}
            {premio && (p.donde === 'tarjeta' ? [205, 225, 245] : [215, 240, 270, 300, 325]).map((t) => {
              const e = Math.min(1.7, paso * 0.4)
              return <path key={t} d="M0 -1L.3 -.3L1 0L.3 .3L0 1L-.3 .3L-1 0L-.3 -.3Z" fill={n >= 1 ? '#fff8e6' : c.sello} transform={`translate(${p2(s.x + r * Math.cos((t * Math.PI) / 180))} ${p2(s.y + r * Math.sin((t * Math.PI) / 180))}) scale(${p2(e * 1.25)})`} />
            })}
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en, c }) => (
  <g>
    {[[0, 50], [100, 50], [50, 100]].map(([x, y]) => (
      <g key={`${x}-${y}`}>
        <circle cx={x} cy={y} r="50" fill={en} />
        {[46, 36, 26, 16].map((r, i) => <circle key={r} cx={x} cy={y} r={r} fill="none" stroke={rueda(c.sello, TONOS[i][0], TONOS[i][1])} strokeWidth="6" opacity=".16" />)}
      </g>
    ))}
  </g>
)
export const setenta: Arte = {
  Fondo, Cuenta, Pared, pared: 'claro', dePuntos: 8, cae: 'abre',
  zona: { x: 5, y: 21, w: 52, h: 22 },
  letreros: {
    marca: { x: 6, y: 6, w: 56, h: 15, max: 12 },
    cifra: { x: 83.6, y: 49.8, w: 14, al: 'centro', numero: 9, apilada: true, tinta: (c) => c.sobreSello, sobre: (c) => [c.sello] },
    sigue: { x: 6, y: 46.6, w: 37.6, talla: 3.9, caben: 44, renglones: 2 },
  },
}

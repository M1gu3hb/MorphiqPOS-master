import { claro, enCirculo, lleva, opuesto, oscuro, p2, tintaDe, veces, type Arte, type DeArte } from './base'

// NEÓN. El letrero de la cantina: un agave de tubos apagados. Cada visita prende una penca, y la pared se va iluminando.

/** Una penca parada, con la punta arriba: mide 100 de alto. */
const PENCA = 'M-5 -8C-13 -34 -12 -66 0 -100C12 -66 13 -34 5 -8'
const mata = ({ donde, w, util }: DeArte) => (donde === 'franja' ? { x: w / 2, y: util.y + util.h * 0.93, alto: Math.min(util.h * 0.78, w * 0.42) } : { x: 67.5, y: 55, alto: 39 })
const pencas = (p: DeArte) => {
  const m = mata(p)
  return veces(p.de, (i) => {
    // De las orillas al centro sería más raro: se prenden de izquierda a derecha, como se lee.
    const t = p.de === 1 ? 0.5 : i / (p.de - 1)
    const g = -82 + t * 164
    const lejos = Math.abs(t - 0.5) * 2
    return { g: p2(g), k: p2((m.alto / 100) * (1 - 0.46 * lejos ** 2) * (i % 2 ? 0.86 : 1)), ancho: p2(Math.min(1.25, 11 / p.de + 0.25)) }
  })
}
const Muro = ({ c, w, h }: Pick<DeArte, 'c' | 'w' | 'h'>) => (
  <g stroke={claro(c.base, 0.055)} strokeWidth=".32" fill="none">
    {veces(Math.ceil(h / 5.2) + 1, (f) => (
      <path key={f} d={`M0 ${p2(f * 5.2)}H${w}${veces(Math.ceil(w / 11) + 1, (i) => `M${p2(i * 11 + (f % 2 ? 5.5 : 0))} ${p2(f * 5.2)}v5.2`).join('')}`} />
    ))}
  </g>
)
function Tubo({ d, color, grueso = 1, prendido = 1 }: { d: string; color: string; grueso?: number; prendido?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={prendido}>
      <path d={d} stroke={color} strokeWidth={p2(4.6 * grueso)} opacity=".16" />
      <path d={d} stroke={color} strokeWidth={p2(2.6 * grueso)} opacity=".34" />
      <path d={d} stroke={color} strokeWidth={p2(1.15 * grueso)} />
      <path d={d} stroke={claro(color as `#${string}`, 0.78)} strokeWidth={p2(0.5 * grueso)} />
    </g>
  )
}
const penca = (x: number, y: number, g: number, k: number, ancho: number) => {
  // Los puntos ya en su lugar: el grueso del tubo no se deforma al girarlo.
  const [s, c] = [Math.sin((g * Math.PI) / 180), Math.cos((g * Math.PI) / 180)]
  return PENCA.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a: string, b: string) => {
    const [px, py] = [Number(a) * k * ancho * 1.5, Number(b) * k]
    return `${p2(x + px * c - py * s)} ${p2(y + px * s + py * c)}`
  })
}
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const m = mata(p)
  const acento = opuesto(c.sello, 0.8)
  const r = p2(m.alto * 0.2)
  return (
    <g>
      <defs>
        <radialGradient id={`brillo${id}`}>
          <stop offset="0" stopColor={c.sello} stopOpacity=".5" />
          <stop offset=".5" stopColor={c.sello} stopOpacity=".16" />
          <stop offset="1" stopColor={c.sello} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`rincon${id}`} cx=".5" cy="1" r="1">
          <stop offset="0" stopColor={acento} stopOpacity=".2" />
          <stop offset="1" stopColor={acento} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={c.base} />
      <Muro c={c} w={w} h={h} />
      <rect x="0" y={p2(h * 0.45)} width={w} height={p2(h * 0.55)} fill={`url(#rincon${id})`} />
      {/* La luz que las pencas prendidas echan en la pared. */}
      <ellipse cx={m.x} cy={p2(m.y - m.alto * 0.5)} rx={p2(m.alto * 1.15)} ry={p2(m.alto * 0.95)} fill={`url(#brillo${id})`} opacity={p2(0.12 + 0.88 * Math.min(1, p.n / p.de))} style={{ transition: 'opacity .8s ease-out' }} />
      {/* La piña, siempre prendida. */}
      <Tubo color={acento} grueso={0.95} d={`M${p2(m.x - r)} ${p2(m.y)}A${r} ${r} 0 0 1 ${p2(m.x + r)} ${p2(m.y)}`} />
      <Tubo color={acento} grueso={0.7} d={`M${p2(m.x - r * 0.62)} ${m.y}L${p2(m.x + r * 0.16)} ${p2(m.y - r * 0.9)}M${p2(m.x - r * 0.02)} ${m.y}L${p2(m.x + r * 0.62)} ${p2(m.y - r * 0.66)}M${p2(m.x + r * 0.62)} ${m.y}L${p2(m.x - r * 0.16)} ${p2(m.y - r * 0.9)}M${p2(m.x + r * 0.02)} ${m.y}L${p2(m.x - r * 0.62)} ${p2(m.y - r * 0.66)}`} />
      <Tubo color={acento} grueso={0.95} d={`M${p2(m.x - m.alto * 0.62)} ${p2(m.y + 2.6)}H${p2(m.x + m.alto * 0.62)}`} />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = mata(p)
  const { c } = p
  return (
    <g>
      {pencas(p).map((x, i) => {
        const [ox, oy] = enCirculo(m.x, m.y, m.alto * 0.2, x.g - 90)
        const d = penca(ox, oy, x.g, x.k * 0.8, x.ancho)
        const cuanto = lleva(p.n, i)
        const premio = p.premios.includes(i + 1)
        const [px, py] = enCirculo(ox, oy, x.k * 80 + 2.6, x.g - 90)
        const turno = p.nuevos.indexOf(i)
        return (
          <g key={i}>
            <path d={d} fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="1.1" strokeLinecap="round" />
            <path d={d} fill="none" stroke={oscuro(c.base, 0.3)} strokeWidth=".5" strokeLinecap="round" />
            {premio && <circle cx={px} cy={py} r="1.1" fill="none" stroke={opuesto(c.sello, 0.8)} strokeWidth=".55" />}
            <g className="fa-parte" opacity={cuanto > 0 && cuanto < 1 ? p2(0.2 + cuanto * 0.6) : cuanto} data-cae={turno >= 0 || undefined} style={turno >= 0 ? ({ '--turno': `${turno * 170}ms` } as object) : undefined}>
              <Tubo d={d} color={c.sello} />
              {premio && <circle cx={px} cy={py} r="1.1" fill={opuesto(c.sello, 0.8)} />}
            </g>
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g stroke={claro(en, 0.05)} strokeWidth=".5" fill="none">
    {veces(8, (f) => (
      <path key={f} d={`M0 ${p2(f * 12.5)}H100M${f % 2 ? 0 : 12.5} ${p2(f * 12.5)}v12.5M${f % 2 ? 25 : 37.5} ${p2(f * 12.5)}v12.5M${f % 2 ? 50 : 62.5} ${p2(f * 12.5)}v12.5M${f % 2 ? 75 : 87.5} ${p2(f * 12.5)}v12.5`} />
    ))}
  </g>
)
export const neon: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 11, cae: 'prende',
  zona: { x: 50, y: 6, w: 44, h: 46 },
  letreros: {
    marca: { x: 6, y: 7, w: 44, h: 18, max: 9.4, tinta: (c) => tintaDe(c, claro(c.sello, 0.86)), estilo: (c) => ({ textShadow: `0 0 .5cqw ${c.sello}, 0 0 1.6cqw ${c.sello}, 0 0 4cqw ${c.sello}` }) },
    cifra: { x: 6, y: 33, w: 30, numero: 12 },
    sigue: { x: 6, y: 50, w: 34, talla: 3.5, caben: 44, renglones: 2 },
  },
}

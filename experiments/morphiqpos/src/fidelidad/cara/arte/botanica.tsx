import { claro, lleva, mano, oscuro, p2, Parte, rueda, veces, type Arte, type DeArte } from './base'

// BOTÁNICA. Una rama que crece: cada visita le sale una hoja, y donde hay premio, florece.

type Punto = readonly [number, number]
const curva = ([a, b, c, d]: readonly Punto[], t: number) => {
  const u = 1 - t
  const en = (k: 0 | 1) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]
  const va = (k: 0 | 1) => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k])
  return { x: en(0), y: en(1), gira: (Math.atan2(va(1), va(0)) * 180) / Math.PI }
}
const rama = ({ donde, w, h, util }: DeArte): { p: readonly Punto[]; largo: number } =>
  donde === 'tarjeta'
    ? { p: [[-3, 41], [34, 48], [56, 20], [103, 27]], largo: 15 }
    : h < 50
      ? { p: [[-4, util.y + util.h * 0.72], [32, util.y + util.h * 0.9], [62, util.y + util.h * 0.2], [w + 4, util.y + util.h * 0.44]], largo: 17 }
      : { p: [[14, util.y + util.h + 4], [66, util.y + util.h * 0.78], [18, util.y + util.h * 0.36], [80, util.y + util.h * 0.12]], largo: util.h * 0.3 }
/** Una hoja que nace en 0,0 y crece hacia arriba, de 20 de largo. */
const HOJA = 'M0 0C-7 -4 -8 -13 0 -20C8 -13 7 -4 0 0Z'
const NERVIOS = 'M0 -1V-18M0 -5L-4 -8.6M0 -5L4 -8.6M0 -9L-4.2 -12.6M0 -9L4.2 -12.6M0 -13L-2.6 -15.4M0 -13L2.6 -15.4'
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const r = rama(p)
  const [a, b, d, e] = r.p
  const via = `M${a.map(p2).join(' ')}C${b.map(p2).join(' ')} ${d.map(p2).join(' ')} ${e.map(p2).join(' ')}`
  return (
    <g>
      <defs>
        <radialGradient id={`sombra${id}`} cx=".3" cy=".2" r="1"><stop offset="0" stopColor={claro(c.base, 0.1)} /><stop offset="1" stopColor={oscuro(c.base, 0.3)} /></radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#sombra${id})`} />
      {/* Las hojas de atrás, en sombra. */}
      <g fill={claro(c.base, 0.075)}>
        {[[8, h * 0.98, 24, 2.3], [34, h * 1.04, -16, 1.9], [90, h * 1.02, -38, 2.6], [98, h * 0.5, -64, 1.7], [60, -2, 170, 1.5]].map(([x, y, g, k], i) => <path key={i} d={HOJA} transform={`translate(${x} ${p2(y)}) rotate(${g}) scale(${k})`} />)}
      </g>
      <path d={via} fill="none" stroke={rueda(c.base, 6, c.oscura ? 0.62 : 0.46)} strokeWidth={p.donde === 'tarjeta' ? 0.9 : 1.2} strokeLinecap="round" />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const { c, de } = p
  const r = rama(p)
  const alta = p.donde === 'franja' && p.h >= 50
  // Con muchas, más chicas: ninguna tapa a la de junto.
  const k = Math.min(r.largo, (alta ? p.util.h * 2.4 : 236) / de) / 20
  return (
    <g>
      {veces(de, (i) => {
        const q = curva(r.p, 0.07 + (0.87 * (i + 0.5)) / de)
        const lado = i % 2 ? 1 : -1
        const premio = p.premios.includes(i + 1)
        // Todas miran hacia donde crece la rama.
        const gira = p2(q.gira + 90 + lado * 58 + mano(i, 7))
        const verde = rueda(c.base, [-18, -32, -6][i % 3], c.oscura ? [0.72, 0.64, 0.78][i % 3] : [0.5, 0.44, 0.56][i % 3])
        return (
          <Parte
            key={i} i={i} p={p} x={q.x} y={q.y}
            vacia={<path d={HOJA} fill={claro(c.base, 0.05)} stroke={premio ? c.sello : claro(c.base, c.oscura ? 0.42 : 0.1)} strokeWidth={premio ? 1.1 : 0.7} strokeDasharray="1.6 1.4" transform={`rotate(${gira}) scale(${p2(k)})`} />}
          >
            <g transform={`rotate(${gira}) scale(${p2(k)})`}>
              {premio ? (
                <g transform="translate(0 -11)">
                  {veces(7, (j) => <ellipse key={j} cy="-6.4" rx="3.7" ry="6.2" fill={j % 2 ? c.sello : claro(c.sello, 0.22)} transform={`rotate(${j * 51.4})`} />)}
                  <circle r="3.4" fill={rueda(c.sello, 48, 0.84)} />{veces(6, (j) => <circle key={j} cy="-2.3" r=".6" fill={oscuro(c.sello, 0.3)} transform={`rotate(${j * 60})`} />)}
                </g>
              ) : (
                <>
                  <path d={HOJA} fill={verde} /><path d="M0 0C7 -4 8 -13 0 -20Z" fill={oscuro(verde, 0.16)} />
                  <path d={NERVIOS} stroke={claro(verde, 0.4)} strokeWidth=".5" fill="none" strokeLinecap="round" />
                </>
              )}
            </g>
          </Parte>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g>
    {[[20, 40, 24, 1.7], [64, 34, -36, 1.4], [88, 88, 14, 1.8], [40, 96, -58, 1.3], [8, 90, 62, 1.1]].map(([x, y, g, k], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${g}) scale(${k})`}><path d={HOJA} fill={claro(en, 0.05)} /><path d={NERVIOS} stroke={claro(en, 0.11)} strokeWidth=".4" fill="none" /></g>
    ))}
  </g>
)
export const botanica: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 10, cae: 'florece',
  zona: { x: 5, y: 19, w: 90, h: 28 },
  letreros: {
    marca: { x: 5.6, y: 5, w: 58, h: 13, max: 11 },
    cifra: { x: 68, y: 46, w: 26.4, al: 'der', numero: 10.6 },
    sigue: { x: 5.6, y: 53.4, w: 62, talla: 3.8, caben: 36 },
  },
}

import { claro, lleva, mano, oscuro, p2, rueda, seMueve, veces, type Arte, type DeArte } from './base'

// PAPEL PICADO. Dos mecates de lado a lado: cada visita cuelga su papel, calado de verdad (se ve lo de atrás).

const GIROS = [0, 150, 55, 205, 285, 100]
/** Un papel de 100 de ancho y 120 de alto, colgado de y = 0, con sus calados. */
const CALADO = [
  // La flor de en medio.
  ...veces(8, (i) => {
    const a = (i * Math.PI) / 4
    const [x, y] = [50 + 17 * Math.cos(a), 50 + 17 * Math.sin(a)]
    const [u, v] = [Math.cos(a) * 9, Math.sin(a) * 9]
    const [q, r] = [-Math.sin(a) * 4.6, Math.cos(a) * 4.6]
    return `M${p2(x - u)} ${p2(y - v)}Q${p2(x + q)} ${p2(y + r)} ${p2(x + u)} ${p2(y + v)}Q${p2(x - q)} ${p2(y - r)} ${p2(x - u)} ${p2(y - v)}Z`
  }),
  'M50 45a5 5 0 1 0 .01 0Z',
  ...[14, 32, 50, 68, 86].map((x) => `M${x} 10l4.6 5.6l-4.6 5.6l-4.6 -5.6Z`),
  ...[[16, 34], [84, 34], [16, 66], [84, 66]].map(([x, y]) => `M${x} ${y - 7}L${x + 6} ${y}L${x} ${y + 7}L${x - 6} ${y}Z`),
  ...[20, 35, 50, 65, 80].map((x) => `M${x} 80a4 4 0 1 0 .01 0Z`),
  ...[12, 88].map((x) => `M${x} 48a3 3 0 1 0 .01 0Z`),
].join('')
const PAPEL = `M2 0H98V92${veces(6, (i) => `Q${p2(98 - i * 16 - 2)} 108 ${p2(98 - (i + 1) * 16)} 92`).join('')}Z${CALADO}`
const ORILLA = `M2 0H98V92${veces(6, (i) => `Q${p2(98 - i * 16 - 2)} 108 ${p2(98 - (i + 1) * 16)} 92`).join('')}Z`

function tendedero({ donde, w, h, util, de }: DeArte) {
  const filas = donde === 'tarjeta' ? (de <= 5 ? 1 : 2) : h < 50 ? (de <= 5 ? 1 : 2) : de <= 4 ? 1 : de <= 12 ? 2 : 3
  const cols = Math.ceil(de / filas)
  const alto = (donde === 'tarjeta' ? 35.5 : util.h) / filas
  const ancho = Math.min((w - 4) / cols, alto / 1.12)
  const y0 = donde === 'tarjeta' ? 1.6 : util.y + (util.h - filas * alto) / 2 + 1
  return { filas, cols, alto, ancho, y0, sitio: (i: number) => {
    const [f, c] = [Math.floor(i / cols), i % cols]
    const enFila = f === filas - 1 ? de - cols * (filas - 1) : cols
    const paso = (w - 4) / Math.max(enFila, cols)
    const x = w / 2 + (c - (enFila - 1) / 2) * paso
    // El mecate se cuelga: más abajo a la mitad.
    return { x, y: y0 + f * alto + 2.6 * (1 - ((x - w / 2) / (w / 2)) ** 2), gira: ((x - w / 2) / (w / 2)) * -3.4 }
  } }
}
const color = (p: DeArte, i: number) => rueda(p.c.sello, GIROS[i % GIROS.length], i % 6 === 0 ? undefined : [0.8, 0.84, 0.76, 0.74, 0.82, 0.8][i % 6])
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const t = tendedero(p)
  return (
    <g>
      <defs>
        <linearGradient id={`cielo${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={claro(c.base, 0.12)} />
          <stop offset="1" stopColor={oscuro(c.base, 0.16)} />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#cielo${id})`} />
      {veces(t.filas, (f) => (
        <path key={f} d={`M-1 ${p2(t.y0 + f * t.alto - 0.6)}Q${w / 2} ${p2(t.y0 + f * t.alto + 5)} ${w + 1} ${p2(t.y0 + f * t.alto - 0.6)}`} fill="none" stroke={claro(c.base, 0.78)} strokeWidth=".45" />
      ))}
    </g>
  )
}
function Cuenta(p: DeArte) {
  const t = tendedero(p)
  const k = p2((t.ancho * 0.94) / 100)
  // A lo ancho se estira tantito: así cuelgan juntos.
  const kx = p2(Math.min(((p.w - 4) / t.cols) * 0.0093, k * 1.34))
  return (
    <g>
      {veces(p.de, (i) => {
        const s = t.sitio(i)
        const n = lleva(p.n, i)
        const premio = p.premios.includes(i + 1)
        return (
          <g key={i} transform={`translate(${p2(s.x)} ${p2(s.y)}) rotate(${p2(s.gira + mano(i, 1.6))}) scale(${kx} ${k}) translate(-50 0)`}>
            <path d={ORILLA} fill="#fff" fillOpacity={premio ? 0.2 : 0.07} stroke={claro(p.c.base, 0.8)} strokeWidth="1.8" strokeDasharray="5 4" opacity={premio ? 0.95 : 0.5} />
            <g opacity={n > 0 && n < 1 ? p2(0.3 + n * 0.5) : n} {...seMueve(p, i)}>
              <path d={PAPEL} transform="translate(5 7)" fill="#000" opacity=".2" fillRule="evenodd" />
              <path d={PAPEL} fill={color(p, i)} fillRule="evenodd" />
              <path d="M2 0H98V5H2Z" fill="#fff" opacity=".34" />
            </g>
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g fill={claro(en, 0.1)} fillRule="evenodd">
    <path d={PAPEL} transform="translate(3 6) scale(.44)" />
    <path d={PAPEL} transform="translate(53 6) scale(.44)" opacity=".6" />
    <path d={PAPEL} transform="translate(-22 56) scale(.44)" opacity=".6" />
    <path d={PAPEL} transform="translate(28 56) scale(.44)" />
    <path d={PAPEL} transform="translate(78 56) scale(.44)" opacity=".6" />
  </g>
)
export const picado: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 10, cae: 'cuelga',
  zona: { x: 5, y: 4, w: 90, h: 32 },
  letreros: {
    marca: { x: 5.6, y: 42, w: 60, h: 10.2, max: 9.4 },
    cifra: { x: 68, y: 42.6, w: 26.6, al: 'der', numero: 12 },
    sigue: { x: 5.6, y: 55.4, w: 88, talla: 3.6, caben: 46 },
  },
}

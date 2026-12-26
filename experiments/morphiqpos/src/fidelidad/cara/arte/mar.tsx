import { aparta, claro, lleva, mano, opuesto, oscuro, p2, seMueve, veces, type Arte, type DeArte } from './base'
import type { ColoresDeCara } from '../colores'

// MAR. La marea sube con cada visita y levanta la lancha. Las boyas marcan dónde hay premio.

/** El agua de abajo, siempre honda: ahí va el letrero. */
const hondo = (c: ColoresDeCara) => (c.sobreSello === '#ffffff' ? oscuro(c.sello, 0.32) : claro(c.sello, 0.2))
const marea = ({ donde, util, h }: DeArte) => (donde === 'tarjeta' ? { fondo: 48.6, sube: 24.6, x: 63, k: 1 } : { fondo: util.y + util.h * 0.86, sube: util.h * 0.56, x: 50, k: h < 50 ? 0.95 : 1.7 })
/** Una ola de lado a lado y todo lo que tiene abajo. */
const ola = (y: number, i: number, w: number, h: number, alto: number) => {
  const largo = 14 + (i % 3) * 3
  const x0 = -largo * (0.3 + ((i * 0.37) % 1))
  return `M${p2(x0)} ${p2(y)}${veces(Math.ceil((w + largo * 2) / largo), () => `q${p2(largo / 4)} ${p2(-alto)} ${p2(largo / 2)} 0t${p2(largo / 2)} 0`).join('')}V${h + 2}H${p2(x0)}Z`
}
const Lancha = ({ c }: { c: ColoresDeCara }) => (
  <g>
    <path d="M1 -3V-19" stroke={oscuro(c.sello, 0.5)} strokeWidth=".7" strokeLinecap="round" />
    <path d="M2 -18.4C8 -14 10 -9 10.4 -5H2Z" fill="#fffdf6" /><path d="M0 -16.6C-4 -12.6 -6 -8.6 -6.4 -5H0Z" fill={opuesto(c.sello, 0.68)} />
    <path d="M-10 -3.4H13.4C12 1 9.6 3 6 3H-4.4C-7.4 3 -9.4 0.4 -10 -3.4Z" fill={opuesto(c.sello, 0.56)} /><path d="M-10 -3.4H13.4L12.9 -1.8H-9.7Z" fill="#fffdf6" />
  </g>
)
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const m = marea(p)
  const sol = opuesto(c.sello, 0.8)
  const y = m.fondo - m.sube * 0.72
  return (
    <g>
      <defs>
        <linearGradient id={`tarde${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.base} /><stop offset="1" stopColor={c.oscura ? aparta(c, c.base, 0.3) : claro(sol, 0.52)} />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#tarde${id})`} />
      <circle cx={m.x + 3} cy={p2(y)} r={p2(13 * m.k ** 0.7)} fill={sol} />
      {[1.32, 1.7].map((k) => <circle key={k} cx={m.x + 3} cy={p2(y)} r={p2(13 * m.k ** 0.7 * k)} fill="none" stroke={sol} strokeWidth=".5" opacity={p2((1.1 - k * 0.45) * (c.oscura ? 0.4 : 1))} />)}
    </g>
  )
}
function Cuenta(p: DeArte) {
  const { c, w, h, de } = p
  const m = marea(p)
  const alto = m.sube / de
  const y = (i: number) => m.fondo - (i + 1) * alto
  const cresta = Math.min(2.3, alto * 0.75) * (p.donde === 'tarjeta' ? 1 : 1.3)
  const llega = Math.min(de, p.n)
  const abajo = hondo(c)
  return (
    <g>
      {/* Hasta dónde va a subir. */}
      {veces(de, (i) => <path key={i} d={`M0 ${p2(y(i))}H${w}`} stroke={c.sello} strokeWidth=".25" strokeDasharray="1.2 1.6" opacity=".45" />)}
      <g transform={`translate(${m.x} ${p2(m.fondo - llega * alto)}) scale(${m.k}) rotate(${p2(-3 + (llega % 2) * 5)})`}>
        <Lancha c={c} />
      </g>
      {[...veces(de, (i) => i)].reverse().map((i) => {
        const n = lleva(p.n, i)
        const premio = p.premios.includes(i + 1)
        // De clara arriba a honda abajo.
        const tono = claro(c.sello, 0.62 * ((i + 1) / de))
        return (
          <g key={i}>
            {premio && (
              <g transform={`translate(${p2(w * 0.9 + mano(i, 2))} ${p2(y(i) + (n ? 0.2 : 0.8))}) scale(${p2(m.k)}) rotate(9)`} opacity={n ? 1 : 0.55}>
                <circle r="2.5" fill="#fffdf6" /><path d="M-2.5 0a2.5 2.5 0 0 1 5 0Z" fill={opuesto(c.sello, 0.6)} /><path d="M0 -2.5V-5.4" stroke={oscuro(c.sello, 0.4)} strokeWidth=".5" /><path d="M0 -5.6l3 1.1l-3 1.1Z" fill={opuesto(c.sello, 0.6)} />
              </g>
            )}
            <g opacity={n > 0 && n < 1 ? p2(0.3 + n * 0.6) : n} {...seMueve(p, i)}>
              <path d={ola(y(i), i, w, h, cresta)} fill={tono} />
              <path d={ola(y(i), i, w, h, cresta).split('V')[0]} fill="none" stroke="#fff" strokeWidth={p2(0.42 * m.k ** 0.5)} opacity=".72" />
            </g>
          </g>
        )
      })}
      <path d={ola(m.fondo, 7, w, h, 1.5)} fill={abajo} />
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g fill="none" stroke={claro(en, 0.12)} strokeWidth="1.5">
    {/* Escamas de agua. */}
    {[[0, 0], [50, 0], [100, 0], [25, 25], [75, 25], [0, 50], [50, 50], [100, 50], [25, 75], [75, 75], [0, 100], [50, 100], [100, 100]].map(([x, y]) => (
      <g key={`${x}-${y}`} transform={`translate(${x} ${y + 25})`}>
        <path d="M-25 0A25 25 0 0 1 25 0A25 25 0 0 1 0 -25A25 25 0 0 1 -25 0" stroke="none" fill={en} />
        <path d="M-25 0A25 25 0 0 1 25 0M-17 0A17 17 0 0 1 17 0M-9 0A9 9 0 0 1 9 0" />
      </g>
    ))}
  </g>
)
export const mar: Arte = {
  Fondo, Cuenta, Pared, pared: 'sello', dePuntos: 9, cae: 'sube',
  zona: { x: 6, y: 20, w: 88, h: 27 },
  letreros: {
    marca: { x: 5.6, y: 5.6, w: 60, h: 13, max: 10.4 },
    cifra: { x: 68, y: 5.6, w: 26.4, al: 'der', numero: 10 },
    sigue: { x: 5.6, y: 53, w: 88, talla: 3.8, caben: 46, tinta: (c) => c.sobreSello, sobre: (c) => [hondo(c)] },
  },
}

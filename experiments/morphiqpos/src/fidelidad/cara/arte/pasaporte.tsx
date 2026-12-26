import type { ReactNode } from 'react'

import { aparta, claro, enCirculo, lleva, mano, oscuro, p2, rueda, seMueve, veces, type Arte, type DeArte } from './base'

// PASAPORTE. Una hoja con su filigrana: cada visita deja un sello distinto, chueco y encimado, como los de verdad.

const ESTRELLA = `M${veces(10, (i) => enCirculo(0, 0, i % 2 ? 3.2 : 7.4, i * 36 - 90).join(' ')).join('L')}Z`
const picos = (n: number, a: number, b: number) => `M${veces(n * 2, (i) => enCirculo(0, 0, i % 2 ? a : b, (i * 180) / n).join(' ')).join('L')}Z`
/** Cada sello cabe en un círculo de 20 y se pinta con su propia tinta. */
const TINTAS: readonly ((t: string) => ReactNode)[] = [
  (t) => <g fill="none" stroke={t} strokeWidth="1.5"><circle r="18.6" /><circle r="13" strokeWidth=".9" /><circle r="15.8" strokeWidth="2.6" strokeDasharray="2 1.7 4 1.7" /><path d={ESTRELLA} fill={t} stroke="none" /></g>,
  (t) => <g fill="none" stroke={t} strokeWidth="1.6"><rect x="-20" y="-12.6" width="40" height="25.2" rx="3" /><path d="M-20 -5H20M-20 5.4H20" strokeWidth="1" /><path d="M-14 .2H14" strokeWidth="4.6" strokeDasharray="4 1.6 2.4 1.6 6 1.8" /><path d="M-14 -8.8H4M-10 9H14" strokeWidth="1.9" strokeDasharray="3 1.2" /></g>,
  (t) => <g fill="none" stroke={t} strokeWidth="1.5"><path d={`M${veces(6, (i) => enCirculo(0, 0, 19, i * 60).join(' ')).join('L')}Z`} /><path d={`M${veces(6, (i) => enCirculo(0, 0, 15.4, i * 60).join(' ')).join('L')}Z`} strokeWidth=".8" /><path d="M0 9C-9 3 -9 -7 -3.6 -7.4C-1.4 -7.4 0 -5.4 0 -4C0 -5.4 1.4 -7.4 3.6 -7.4C9 -7 9 3 0 9Z" fill={t} stroke="none" /></g>,
  (t) => <g fill="none" stroke={t} strokeWidth="1.5"><ellipse rx="20" ry="13.4" /><ellipse rx="16.6" ry="10.2" strokeWidth=".8" /><path d="M-13 -3q3.2 -3.4 6.5 0t6.5 0t6.5 0t6.5 0M-13 2.4q3.2 -3.4 6.5 0t6.5 0t6.5 0t6.5 0" strokeWidth="1.8" /></g>,
  (t) => <g fill="none" stroke={t} strokeWidth="1.5" strokeLinejoin="round"><path d="M0 -18.6L19 14.4H-19Z" /><path d="M0 -11.4L12.8 10.8H-12.8Z" strokeWidth=".8" /><circle cy="4" r="4" fill={t} stroke="none" /></g>,
  (t) => <g><path d={picos(16, 17, 20)} fill={t} /><circle r="13.6" fill="none" stroke="#fff" strokeWidth="1" opacity=".9" /><path d="M-7.4 .4L-2.2 5.8L8 -5.6" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></g>,
]
function hoja({ donde, w, util, de }: DeArte) {
  const [x0, ancho, y0, alto] = donde === 'tarjeta' ? [4, 92, 17.6, 32.4] : [6, w - 12, util.y + util.h * 0.03, util.h * 0.94]
  const cabe = (f: number) => Math.min(ancho / Math.ceil(de / f), alto / f)
  const filas = [1, 2, 3, 4].reduce((a, f) => (cabe(f) > cabe(a) ? f : a), 1)
  const cols = Math.ceil(de / filas)
  // En la tarjeta casi se tocan; en la cartera van sueltos y enteros.
  const k = Math.min(cabe(filas) * (donde === 'tarjeta' ? 1.06 : 0.86), donde === 'tarjeta' ? 19 : 28) / 40
  return { k, sitio: (i: number) => {
    const f = Math.floor(i / cols)
    const enFila = f === filas - 1 ? de - cols * (filas - 1) : cols
    return { x: x0 + ancho / 2 + ((i % cols) - (enFila - 1) / 2) * (ancho / cols) + mano(i, k * 3), y: y0 + (f + 0.5) * (alto / filas) + mano(i, k * 4, 3), gira: mano(i, 19, 5) }
  } }
}
function Filigrana({ color, w, h }: { color: string; w: number; h: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth=".2" opacity=".6">
      {veces(11, (i) => <path key={i} d={`M-4 ${p2(h * (0.1 + i * 0.08))}C${p2(w * 0.22)} ${p2(h * (-0.36 + i * 0.13))} ${p2(w * 0.34)} ${p2(h * (0.96 - i * 0.03))} ${p2(w * 0.55)} ${p2(h * 0.5)}S${p2(w * 0.84)} ${p2(h * (0.02 + i * 0.1))} ${w + 4} ${p2(h * (0.94 - i * 0.085))}`} />)}
      {veces(18, (i) => <ellipse key={i} cx={w * 0.77} cy={p2(h * 0.46)} rx={p2(h * 0.4)} ry={p2(h * 0.13)} transform={`rotate(${i * 10} ${w * 0.77} ${p2(h * 0.46)})`} />)}
    </g>
  )
}
function Fondo({ c, w, h, id }: DeArte) {
  return (
    <g>
      <defs>
        <linearGradient id={`hoja${id}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={aparta(c, c.base, 0.3)} /><stop offset=".5" stopColor={c.base} /><stop offset="1" stopColor={c.oscura ? aparta(c, c.base, 0.45) : claro(rueda(c.sello, 30, 0.86), 0.5)} /></linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#hoja${id})`} />
      <Filigrana color={c.oscura ? claro(c.base, 0.16) : oscuro(c.base, 0.22)} w={w} h={h} />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = hoja(p)
  const { c } = p
  return (
    <g>
      {veces(p.de, (i) => {
        const s = m.sitio(i)
        const n = lleva(p.n, i)
        const premio = p.premios.includes(i + 1)
        const t = rueda(c.sello, [0, 215, 128, 0, 265, 40][i % 6], [0.42, 0.4, 0.44, 0.48, 0.42, 0.46][i % 6] + (c.oscura ? 0.34 : 0))
        return (
          <g key={i} transform={`translate(${p2(s.x)} ${p2(s.y)}) scale(${p2(m.k * 100) / 100})`}>
            <circle r="13" fill="none" stroke={premio ? c.sello : c.oscura ? claro(c.base, 0.42) : oscuro(c.base, 0.42)} strokeWidth={premio ? 1.8 : 1} strokeDasharray="2.4 2.6" opacity={n >= 1 ? 0 : 1} />
            {premio && n < 1 && <path d={ESTRELLA} fill={c.sello} transform="scale(.9)" opacity=".8" />}
            <g transform={`rotate(${s.gira})`}>
              <g opacity={n > 0 && n < 1 ? p2(0.2 + n * 0.5) : n * 0.92} {...seMueve(p, i)}>{TINTAS[premio ? 5 : i % 5](t)}</g>
            </g>
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g fill="none" stroke={claro(en, 0.1)} strokeWidth=".5">
    {veces(12, (i) => <ellipse key={i} cx="50" cy="50" rx="46" ry="15" transform={`rotate(${i * 15} 50 50)`} />)}
    {[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => veces(6, (i) => <ellipse key={`${x}${y}${i}`} cx={x} cy={y} rx="22" ry="8" transform={`rotate(${i * 30} ${x} ${y})`} />))}
  </g>
)
export const pasaporte: Arte = {
  Fondo, Cuenta, Pared, pared: 'sello', dePuntos: 8, cae: 'estampa',
  zona: { x: 5, y: 18, w: 90, h: 31 },
  letreros: {
    marca: { x: 5.6, y: 5.4, w: 62, h: 10.6, max: 7 },
    cifra: { x: 68, y: 5, w: 26.4, al: 'der', numero: 8.4 },
    sigue: { x: 5.6, y: 54, w: 88, talla: 3.4, caben: 44 },
  },
}

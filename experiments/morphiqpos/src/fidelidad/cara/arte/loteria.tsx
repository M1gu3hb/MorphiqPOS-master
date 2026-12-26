import type { ReactNode } from 'react'

import { claro, lleva, mano, oscuro, p2, rueda, seMueve, veces, type Arte, type DeArte } from './base'

// LOTERÍA. Las cartas boca abajo sobre la mesa: cada visita voltea una. Las figuras son nuestras, dibujadas aquí.

type Tintas = { a: string; b: string; d: string }
/** Cada figura cabe en un cuadro de 60 con el centro en 0. */
const FIGURAS: readonly ((t: Tintas) => ReactNode)[] = [
  // El sol
  (t) => (
    <g>
      {veces(12, (i) => <path key={i} d="M-4 -17L0 -29L4 -17Z" fill={i % 2 ? t.a : t.d} transform={`rotate(${i * 30})`} />)}
      <circle r="16" fill={t.d} />
      <path d="M-7 -3q2 -3 4 0M3 -3q2 -3 4 0M-6 5q6 6 12 0" stroke="#5a2a10" strokeWidth="1.9" fill="none" strokeLinecap="round" />
      <circle cx="-9" cy="3" r="2.6" fill={t.a} opacity=".6" /><circle cx="9" cy="3" r="2.6" fill={t.a} opacity=".6" />
    </g>
  ),
  // El nopal
  (t) => (
    <g fill={t.b}>
      <ellipse cy="14" rx="11" ry="16" /><ellipse cx="-13" cy="-5" rx="8" ry="12" transform="rotate(-28 -13 -5)" /><ellipse cx="13" cy="-8" rx="8.4" ry="13" transform="rotate(24 13 -8)" />
      <circle cx="-20" cy="-17" r="4" fill={t.a} /><circle cx="17" cy="-23" r="4.4" fill={t.a} /><circle cx="24" cy="-17" r="3.6" fill={t.a} />
      <path d="M-4 8l2 2M4 14l2 2M-5 20l2 2M-15 -8l2 2M12 -12l2 2M15 -4l2 2" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  ),
  // El corazón
  (t) => (
    <g>
      <path d="M0 26C-10 17 -27 6 -27 -9C-27 -20 -19 -25 -12 -25C-6 -25 -2 -21 0 -16C2 -21 6 -25 12 -25C19 -25 27 -20 27 -9C27 6 10 17 0 26Z" fill={t.a} />
      <path d="M-20 -12C-19 -18 -15 -20 -11 -20" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
      <path d="M-28 14L26 -18M26 -18l-9 1M26 -18l-4 8M-28 14l7 -1M-24 18l3 -6" stroke={t.d} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </g>
  ),
  // La luna
  (t) => (
    <g>
      <path d="M8 -27A27 27 0 1 0 24 14A22 22 0 1 1 8 -27Z" fill={t.d} />
      <path d="M-13 1q3 -3 6 0M-11 12q5 3 8 0" stroke="#5a2a10" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {[[13, -8, 4], [22, 2, 2.4], [18, -21, 2.6]].map(([x, y, r]) => <path key={x} d={`M${x} ${y - r}L${x + r * 0.3} ${y - r * 0.3}L${x + r} ${y}L${x + r * 0.3} ${y + r * 0.3}L${x} ${y + r}L${x - r * 0.3} ${y + r * 0.3}L${x - r} ${y}L${x - r * 0.3} ${y - r * 0.3}Z`} fill={t.a} />)}
    </g>
  ),
  // El pescado
  (t) => (
    <g>
      <path d="M-26 0C-16 -17 8 -17 17 0C8 17 -16 17 -26 0Z" fill={t.b} /><path d="M13 0L28 -13V13Z" fill={t.a} /><path d="M-6 -12L4 -21L6 -9ZM-6 12L2 19L5 9Z" fill={t.a} />
      <path d="M-13 -8Q-7 0 -13 8M-4 -8Q2 0 -4 8M5 -6Q9 0 5 6" stroke="#fff" strokeWidth="1.8" fill="none" /><circle cx="-18" cy="-2" r="2.6" fill="#fff" /><circle cx="-18.6" cy="-2" r="1.2" fill="#222" />
    </g>
  ),
  // La maceta
  (t) => (
    <g>
      <path d="M-13 6H13L9 27H-9Z" fill={t.a} /><path d="M-16 1H16V8H-16Z" fill={t.d} />
      <path d="M0 2V-13M0 -2Q-9 -4 -13 -11M0 -4Q9 -6 13 -13" stroke={t.b} strokeWidth="2.6" fill="none" />
      {[[0, -18], [-14, -14], [14, -16]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}>{veces(6, (i) => <circle key={i} cx="0" cy="-4.6" r="3.4" fill={t.a} transform={`rotate(${i * 60})`} />)}<circle r="2.8" fill={t.d} /></g>)}
    </g>
  ),
  // La sandía
  (t) => (
    <g>
      <path d="M-28 -8A28 28 0 0 0 28 -8Z" fill={t.b} /><path d="M-24 -8A24 24 0 0 0 24 -8Z" fill="#fff" /><path d="M-21.6 -8A21.6 21.6 0 0 0 21.6 -8Z" fill={t.a} />
      {[[-12, -2], [-3, 1], [7, -2], [14, -3], [-6, 8], [4, 8]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="1.3" ry="2.3" fill="#2a1410" />)}
    </g>
  ),
  // La estrella
  (t) => (
    <g>
      {veces(5, (i) => <g key={i} transform={`rotate(${i * 72})`}><path d="M0 -29L7 -9L0 0Z" fill={t.d} /><path d="M0 -29L-7 -9L0 0Z" fill={t.a} /></g>)}
      <circle r="4.6" fill={t.b} />
    </g>
  ),
  // El sombrero
  (t) => (
    <g>
      <path d="M-30 9C-20 0 20 0 30 9C24 21 -24 21 -30 9Z" fill={t.d} /><path d="M-12 7C-12 -14 -7 -23 0 -23C7 -23 12 -14 12 7C6 11 -6 11 -12 7Z" fill={t.d} /><path d="M-12.4 2C-6 6 6 6 12.4 2V7.4C6 11.4 -6 11.4 -12.4 7.4Z" fill={t.a} />
      <path d="M-25 11Q0 22 25 11" stroke={t.b} strokeWidth="2.2" fill="none" strokeDasharray="3 2.6" />
    </g>
  ),
  // El chile
  (t) => (
    <g>
      <path d="M-14 -16C-22 -4 -14 16 6 23C14 26 24 24 27 18C16 20 10 10 8 -2C6 -14 -6 -24 -14 -16Z" fill={t.a} /><path d="M-13 -9C-15 0 -9 11 1 16" stroke="#fff" strokeWidth="2.8" fill="none" strokeLinecap="round" opacity=".6" />
      <path d="M-16 -15C-10 -21 0 -20 5 -11C-2 -12 -8 -10 -16 -15Z" fill={t.b} /><path d="M-6 -18C-7 -24 -3 -28 1 -28" stroke={t.b} strokeWidth="3.2" fill="none" strokeLinecap="round" />
    </g>
  ),
]
/** Una carta de 70×104 con el centro en 0. */
const CARTA = 'M-31 -52H31A4 4 0 0 1 35 -48V48A4 4 0 0 1 31 52H-31A4 4 0 0 1 -35 48V-48A4 4 0 0 1 -31 -52Z'
type Mesa = Readonly<{ k: number; sitio: (i: number) => { x: number; y: number; gira: number } }>
function mesa({ w, h, util, de }: DeArte): Mesa {
  const [x0, ancho, y0, alto] = [4, w - 8, util.y, util.h]
  const de1 = (f: number) => Math.min(ancho / Math.ceil(de / f) / 74, alto / f / 108)
  const filas = [1, 2, 3, 4].reduce((a, f) => (de1(f) > de1(a) ? f : a), 1)
  const [k, cols] = [Math.min(de1(filas), h > 50 ? 0.36 : 0.29), Math.ceil(de / filas)]
  return { k, sitio: (i) => {
    const f = Math.floor(i / cols)
    const enFila = f === filas - 1 ? de - cols * (filas - 1) : cols
    const paso = Math.min(k * 80, (ancho - k * 74) / Math.max(1, cols - 1))
    return { x: x0 + ancho / 2 + ((i % cols) - (enFila - 1) / 2) * paso, y: y0 + alto / 2 + (f - (filas - 1) / 2) * k * 112, gira: mano(i, 4.6) }
  } }
}
/** En la tarjeta, si son muchas, van en la mesa pero entre el nombre y lo que sigue. */
const EN_MEDIO = { y: 18.6, h: 32 }
/** En la tarjeta van en la mano: las que ya salieron se abren y se ven grandes; las que faltan esperan juntas en el mazo. */
function enLaMano({ de, n }: DeArte): Mesa {
  const [x0, ancho, y, junto] = [5.4, 89, 34.4, 2.6]
  const k = Math.min(0.292, ancho / ((de - 1) * 42 + 72))
  const [carta, abierto] = [k * 72, k * 74]
  const pasos = veces(de - 1, (i) => Math.min(1, Math.max(0, n - i)))
  const abiertas = pasos.reduce((a, x) => a + x, 0)
  const cerradas = de - 1 - abiertas
  const libre = ancho - carta
  const cerrado = cerradas ? Math.min(abierto, Math.max(junto, (libre - abierto * abiertas) / cerradas)) : 0
  const paso = abiertas ? Math.min(abierto, (libre - cerrado * cerradas) / abiertas) : 0
  const xs = pasos.reduce<number[]>((a, x) => [...a, a.at(-1)! + cerrado + (paso - cerrado) * x], [0])
  const orilla = x0 + carta / 2 + (libre - xs.at(-1)!) / 2
  return { k, sitio: (i) => ({ x: orilla + xs[i], y: y + mano(i, 0.9, 3), gira: mano(i, 3.6) }) }
}
function Fondo({ c, w, h, id }: DeArte) {
  return (
    <g>
      <defs>
        <radialGradient id={`mesa${id}`} cx=".5" cy=".42" r=".8">
          <stop offset="0" stopColor={claro(c.base, 0.13)} />
          <stop offset="1" stopColor={oscuro(c.base, 0.3)} />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#mesa${id})`} />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = p.donde !== 'tarjeta' ? mesa(p) : p.de <= 11 ? enLaMano(p) : mesa({ ...p, util: EN_MEDIO })
  const { c } = p
  const t = { a: rueda(c.sello, 0, 0.58), b: rueda(c.sello, 125, 0.55), d: rueda(c.sello, 52, 0.83) }
  const en = (i: number) => {
    const s = m.sitio(i)
    const [x, y, k] = [p2(s.x), p2(s.y), Math.round(m.k * 1000) / 1000]
    // El atributo es para la imagen de la cartera; el estilo, para que en la tarjeta se recorran sin brincar.
    return { transform: `translate(${x} ${y}) rotate(${s.gira}) scale(${k})`, style: { transform: `translate(${x}px, ${y}px) rotate(${s.gira}deg) scale(${k})`, transition: 'transform .7s cubic-bezier(.3,.8,.3,1)' } }
  }
  return (
    <g>
      {/* El mazo, boca abajo: la que sigue queda arriba. */}
      {veces(p.de, (j) => {
        const i = p.de - 1 - j
        return (
          <g key={i} {...en(i)} opacity={lleva(p.n, i) >= 1 ? 0 : 1}>
            <path d={CARTA} transform="translate(3 5)" fill="#000" opacity=".22" />
            <path d={CARTA} fill={claro(c.base, 0.9)} />
            <path d="M-29 -46H29V46H-29Z" fill={p.premios.includes(i + 1) ? t.a : claro(c.base, 0.2)} />
            {veces(5, (f) => <path key={f} d={`M-29 ${-46 + f * 18.4}l14.5 9.2l14.5 -9.2l14.5 9.2l14.5 -9.2M-29 ${-27.6 + f * 18.4}l14.5 -9.2l14.5 9.2l14.5 -9.2l14.5 9.2`} fill="none" stroke={claro(c.base, 0.86)} strokeWidth="1.6" opacity=".55" />)}
          </g>
        )
      })}
      {veces(p.de, (i) => {
        const n = lleva(p.n, i)
        const fondo = claro(rueda(c.sello, [0, 170, 60, 230, 110][i % 5], 0.86), 0.45)
        return (
          <g key={i} {...en(i)}>
            <g opacity={n > 0 && n < 1 ? p2(0.25 + n * 0.5) : n} {...seMueve(p, i)}>
              <path d={CARTA} transform="translate(3 5)" fill="#000" opacity=".26" />
              <path d={CARTA} fill="#fffaf0" />
              <path d="M-29 -46H29V34H-29Z" fill={fondo} />
              <path d="M-29 -46H29V34H-29Z" fill="none" stroke="#3a2417" strokeWidth="1.6" />
              <g transform="translate(0 -6)">{FIGURAS[(i * 3) % 10](t)}</g>
              {/* El nombre va como renglón: así de chico no se leería. */}
              <path d="M-16 40.6H16" stroke="#3a2417" strokeWidth="3.4" strokeLinecap="round" opacity=".8" />
            </g>
          </g>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g fill="none" stroke={claro(en, 0.09)} strokeWidth="2.4">
    <path d="M0 0L25 25L50 0L75 25L100 0M0 50L25 25L50 50L75 25L100 50L75 75L50 50L25 75L0 50M0 100L25 75L50 100L75 75L100 100" />
    {[[25, 0], [75, 0], [0, 25], [50, 25], [100, 25], [25, 50], [75, 50], [0, 75], [50, 75], [100, 75], [25, 100], [75, 100]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4.4" fill={claro(en, 0.09)} stroke="none" />)}
  </g>
)
export const loteria: Arte = {
  Fondo, Cuenta, Pared, pared: 'hondo', dePuntos: 8, cae: 'voltea',
  zona: { x: 5, y: 19, w: 90, h: 29 },
  letreros: {
    marca: { x: 5.6, y: 5, w: 62, h: 11.5, max: 8.6 },
    cifra: { x: 68, y: 5, w: 26.6, al: 'der', numero: 9.4 },
    sigue: { x: 5.6, y: 52.8, w: 88, talla: 3.8, caben: 46 },
  },
}

import { claro, lleva, opuesto, oscuro, p2, Parte, veces, type Arte, type DeArte } from './base'

// TALAVERA. Un muro de azulejos: cada visita pinta el suyo. El azul se junta en las orillas, como el cobalto de verdad.

const PETALO = 'M0 -6C9 -12 13 -25 0 -38C-13 -25 -9 -12 0 -6Z'
const HOJITA = 'M0 0C5 -5 6 -13 0 -19C-6 -13 -5 -5 0 0Z'
type Tintas = { azul: string; hondo: string; sol: string; id: string }
/** Los tres motivos, en un cuadro de 100 con el centro en 0. */
function Motivo({ cual, azul, hondo, sol, id }: Tintas & { cual: number }) {
  const lavado = `url(#lavado${id})`
  const esquinas = [0, 90, 180, 270].map((g) => (
    <g key={g} transform={`rotate(${g})`}>
      <path d="M-50 -50H-25A25 25 0 0 1 -50 -25Z" fill={cual === 1 ? sol : azul} />
      <path d="M-50 -50H-36A14 14 0 0 1 -50 -36Z" fill={cual === 1 ? hondo : sol} />
    </g>
  ))
  if (cual === 1)
    return (
      <g>
        {esquinas}
        {veces(4, (i) => <path key={i} d="M0 -9C15 -15 19 -30 0 -45C-19 -30 -15 -15 0 -9Z" fill={lavado} transform={`rotate(${i * 90})`} />)}
        {veces(4, (i) => <path key={i} d={PETALO} fill={sol} transform={`rotate(${45 + i * 90}) scale(.8)`} />)}
        {veces(4, (i) => <path key={i} d="M0 -17C4 -22 4 -29 0 -35C-4 -29 -4 -22 0 -17Z" fill="#fff" opacity=".8" transform={`rotate(${i * 90})`} />)}
        <circle r="8.5" fill={hondo} />
        <circle r="3.6" fill={sol} />
      </g>
    )
  if (cual === 2)
    return (
      <g>
        {esquinas}
        <circle r="36" fill="none" stroke={azul} strokeWidth="5" />
        {veces(12, (i) => <circle key={i} cy="-36" r="2" fill="#fff" transform={`rotate(${i * 30 + 15})`} />)}
        {veces(8, (i) => <path key={i} d={HOJITA} fill={i % 2 ? sol : lavado} transform={`rotate(${i * 45}) translate(0 -8) scale(1.05)`} />)}
        <circle r="7.5" fill={azul} />
        <circle r="3" fill="#fff" />
      </g>
    )
  return (
    <g>
      {esquinas}
      {veces(8, (i) => <path key={i} d={PETALO} fill={i % 2 ? azul : lavado} transform={`rotate(${i * 45}) scale(${i % 2 ? 0.78 : 1.02})`} />)}
      {veces(8, (i) => <circle key={i} cy="-42" r="2.4" fill={sol} transform={`rotate(${i * 45 + 22.5})`} />)}
      <circle r="10" fill={sol} />
      <circle r="5" fill={hondo} />
    </g>
  )
}
/** El cuadro de azulejos: los suyos, tan grandes como quepan; en la franja, el muro sigue de lado a lado. */
function muro({ donde, w, h, util, de }: DeArte) {
  if (donde === 'tarjeta') {
    const k = Math.max(2, Math.ceil(Math.sqrt(de)))
    return { lado: h / k, cols: k, filas: k, x: w - h, y: 0 }
  }
  const de1 = (f: number) => Math.min(util.h / f, w / Math.ceil(de / f))
  const filas = [1, 2, 3, 4, 5].reduce((a, f) => (de1(f) > de1(a) + 0.01 ? f : a), 1)
  const [lado, cols] = [de1(filas), Math.ceil(de / filas)]
  return { lado, cols, filas, x: (w - cols * lado) / 2, y: util.y + (util.h - filas * lado) / 2 }
}
const Azulejo = ({ lado, base }: { lado: number; base: string }) => (
  <g>
    <rect x={-lado / 2} y={-lado / 2} width={lado} height={lado} fill={claro(base as `#${string}`, 0.35)} />
    <rect x={-lado / 2} y={-lado / 2} width={lado} height={lado} fill="none" stroke={oscuro(base as `#${string}`, 0.2)} strokeWidth={0.34} />
    <path d={`M${p2(-lado / 2 + 0.4)} ${p2(lado / 2 - 0.4)}V${p2(-lado / 2 + 0.4)}H${p2(lado / 2 - 0.4)}`} fill="none" stroke="#fff" strokeWidth=".3" opacity=".9" />
  </g>
)
const tintas = (p: Pick<DeArte, 'c' | 'id'>): Tintas => ({ azul: p.c.sello, hondo: oscuro(p.c.sello, 0.42), sol: opuesto(p.c.sello), id: p.id })
const Lavado = ({ c, id }: Pick<DeArte, 'c' | 'id'>) => (
  <radialGradient id={`lavado${id}`} cx="0" cy="-20" r="24" gradientUnits="userSpaceOnUse">
    <stop offset="0" stopColor={claro(c.sello, 0.34)} />
    <stop offset=".7" stopColor={c.sello} />
    <stop offset="1" stopColor={oscuro(c.sello, 0.3)} />
  </radialGradient>
)
const sitioDe = (m: ReturnType<typeof muro>, i: number) => ({ x: m.x + ((i % m.cols) + 0.5) * m.lado, y: m.y + (Math.floor(i / m.cols) + 0.5) * m.lado })

function Fondo(p: DeArte) {
  const m = muro(p)
  const t = tintas(p)
  // Desde dónde empieza el muro: en la tarjeta, donde los suyos; en la franja, desde afuera.
  const [c0, f0] = p.donde === 'tarjeta' ? [0, 0] : [-Math.ceil(m.x / m.lado), -Math.ceil(m.y / m.lado)]
  const [cn, fn] = [Math.ceil((p.w - m.x) / m.lado - 0.01) - c0, Math.ceil((p.h - m.y) / m.lado - 0.01) - f0]
  const { c, h } = p
  return (
    <g>
      <defs>
        <Lavado c={c} id={p.id} />
      </defs>
      {veces(cn * fn, (i) => {
        const [col, fila] = [(i % cn) + c0, Math.floor(i / cn) + f0]
        const [x, y] = [m.x + (col + 0.5) * m.lado, m.y + (fila + 0.5) * m.lado]
        const suyo = col >= 0 && col < m.cols && fila >= 0 && fila * m.cols + col < p.de
        return (
          <g key={i} transform={`translate(${p2(x)} ${p2(y)})`}>
            <Azulejo lado={m.lado} base={c.base} />
            {!suyo && (
              <g transform={`scale(${p2(m.lado / 100)})`}>
                <path d="M-50 -50L50 50M50 -50L-50 50" stroke={t.azul} strokeWidth="2.4" opacity=".5" />
                <rect x="-15" y="-15" width="30" height="30" transform="rotate(45)" fill={t.sol} />
                <rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" fill={t.azul} />
              </g>
            )}
          </g>
        )
      })}
      {p.donde === 'tarjeta' && (
        <g>
          <rect x={p2(m.x - 2.1)} width="2.1" height={h} fill={t.azul} />
          {veces(Math.ceil(h / 3), (i) => <circle key={i} cx={p2(m.x - 1.05)} cy={p2(i * 3 + 1.5)} r=".62" fill={t.sol} />)}
        </g>
      )}
    </g>
  )
}
function Cuenta(p: DeArte) {
  const m = muro(p)
  const t = tintas(p)
  const k = m.lado / 100
  return (
    <g>
      {veces(p.de, (i) => {
        const s = sitioDe(m, i)
        const cual = (i * 2 + Math.floor(i / m.cols)) % 3
        const premio = p.premios.includes(i + 1)
        return (
          <Parte key={i} i={i} p={p} {...s} vacia={
            // El que falta sólo está trazado. El del premio trae su estrella.
            <g transform={`scale(${p2(k)})`} opacity={lleva(p.n, i) ? 0 : 1}>
              {veces(8, (j) => <path key={j} d={PETALO} fill="none" stroke={t.azul} strokeWidth="1.5" opacity=".3" transform={`rotate(${j * 45})`} />)}
              <circle r="9" fill={premio ? t.sol : 'none'} stroke={t.azul} strokeWidth="1.5" strokeOpacity={premio ? 1 : 0.3} />
            </g>
          }>
            <g transform={`scale(${p2(k)})`}>
              <Motivo cual={cual} {...t} />
              <ellipse cx="-18" cy="-30" rx="22" ry="7" fill="#fff" opacity=".22" transform="rotate(-24 -18 -30)" />
            </g>
          </Parte>
        )
      })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ c, en, id }) => {
  const x = { azul: claro(en, 0.1), hondo: en, sol: claro(en, 0.16), id }
  return (
    <g>
      <defs>
        <radialGradient id={`lavado${id}`} cx="0" cy="-20" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={claro(en, 0.13)} />
          <stop offset="1" stopColor={claro(en, 0.06)} />
        </radialGradient>
      </defs>
      {[[25, 25, 0], [75, 25, 2], [25, 75, 2], [75, 75, 0]].map(([a, b, cual]) => (
        <g key={`${a}${b}`} transform={`translate(${a} ${b}) scale(.5)`}>
          <Motivo cual={cual} {...x} />
          <rect x="-50" y="-50" width="100" height="100" fill="none" stroke={oscuro(c.sello, 0.25)} strokeWidth="1" />
        </g>
      ))}
    </g>
  )
}
export const talavera: Arte = {
  Fondo, Cuenta, Pared, pared: 'sello', dePuntos: 9, cae: 'florece',
  zona: { x: 40, y: 4, w: 56, h: 55 },
  letreros: {
    marca: { x: 4.6, y: 5.5, w: 28, h: 17, max: 8 },
    cifra: { x: 4.6, y: 27, w: 28, numero: 13 },
    sigue: { x: 4.6, y: 46.6, w: 28.5, talla: 3.5, caben: 42, renglones: 2 },
  },
}

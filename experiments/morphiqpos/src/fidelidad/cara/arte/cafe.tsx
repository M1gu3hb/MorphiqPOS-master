import { claro, lleva, mano, oscuro, p2, Parte, veces, type Arte, type DeArte } from './base'

// CAFÉ. La taza vista desde arriba: con cada visita el barista sirve un pétalo más del dibujo, y se tuesta un grano.

const GRANO = 'M-10 0C-10 -6.4 -5.6 -10 0 -10C5.6 -10 10 -6.4 10 0C10 6.4 5.6 10 0 10C-5.6 10 -10 6.4 -10 0Z'
const RAJA = 'M-9.4 1.6C-5.4 -4.6 -2 3.6 1.4 -.6C4.4 -4 7 .6 9.4 -1.8'
function Grano({ color, id }: { color: string; id: string }) {
  return (
    <g transform="scale(1 .72)">
      <ellipse cx=".8" cy="3" rx="10" ry="10" fill="#1a0d06" opacity=".22" />
      <path d={GRANO} fill={`url(#grano${id})`} />
      <path d={RAJA} fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
      <path d={RAJA} transform="translate(0 1.1)" fill="none" stroke="#fff" strokeWidth=".6" strokeLinecap="round" opacity=".28" />
      <ellipse cx="-3.4" cy="-6" rx="3.6" ry="1.5" fill="#fff" opacity=".34" transform="rotate(-18 -3.4 -6)" />
    </g>
  )
}
/** En una franja baja la taza se sale por arriba y por abajo; en una alta cabe con todo y plato, y los granos la rodean. */
const taza = ({ donde, w, h, util }: DeArte) => {
  if (donde === 'tarjeta') return { x: 81, y: 30.5, r: 23.5, rodea: false }
  return h < 50 ? { x: w * 0.5, y: h * 0.56, r: h * 0.6, rodea: false } : { x: w * 0.5, y: util.y + util.h / 2, r: Math.min(util.h, w * 0.86) * 0.31, rodea: true }
}
/** El tulipán que sirve el barista: pétalos de crema, de abajo hacia arriba, y al final el corazón. Lo que falta se adivina en el café. */
function Tulipan({ p, r }: { p: DeArte; r: number }) {
  const partes = Math.min(9, Math.max(4, p.de))
  const va = (p.n / p.de) * partes
  const petalos = partes - 1
  const paso = 0.98 / petalos
  const dibujo = veces(partes, (i) => {
    if (i === petalos) return `M0 ${p2(-r * 0.2)}C${p2(-r * 0.46)} ${p2(-r * 0.4)} ${p2(-r * 0.32)} ${p2(-r * 0.8)} 0 ${p2(-r * 0.58)}C${p2(r * 0.32)} ${p2(-r * 0.8)} ${p2(r * 0.46)} ${p2(-r * 0.4)} 0 ${p2(-r * 0.2)}Z`
    const t = petalos === 1 ? 0 : i / (petalos - 1)
    const y = r * (0.66 - paso * 0.86 * i)
    const [w, g, alza] = [r * (0.74 - 0.3 * t), r * paso * 0.54, r * (0.42 - 0.12 * t)]
    const punta = y - alza
    return `M${p2(-w)} ${p2(punta)}C${p2(-w * 1.06)} ${p2(y - alza * 0.2)} ${p2(-w * 0.5)} ${p2(y + g * 0.5)} 0 ${p2(y + g * 0.6)}C${p2(w * 0.5)} ${p2(y + g * 0.5)} ${p2(w * 1.06)} ${p2(y - alza * 0.2)} ${p2(w)} ${p2(punta)}C${p2(w * 0.78)} ${p2(y - alza * 0.3)} ${p2(w * 0.34)} ${p2(y - g * 0.5)} 0 ${p2(y - g * 0.4)}C${p2(-w * 0.34)} ${p2(y - g * 0.5)} ${p2(-w * 0.78)} ${p2(y - alza * 0.3)} ${p2(-w)} ${p2(punta)}Z`
  })
  return (
    <g strokeLinejoin="round">
      {dibujo.map((d, i) => (
        <g key={i} fill="#f8ead4" stroke="#f8ead4" strokeWidth={p2(r * 0.018)}>
          <path d={d} opacity=".1" />
          <path d={d} opacity={lleva(va, i)} style={{ transition: 'opacity .7s ease-out' }} />
        </g>
      ))}
    </g>
  )
}
function Fondo(p: DeArte) {
  const { c, w, h, id } = p
  const t = taza(p)
  return (
    <g>
      <defs>
        <radialGradient id={`loza${id}`} cx=".36" cy=".3" r=".85">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".62" stopColor="#f1ece6" />
          <stop offset="1" stopColor="#c9bfb4" />
        </radialGradient>
        <radialGradient id={`liquido${id}`} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#8f5630" />
          <stop offset=".8" stopColor="#7a4323" />
          <stop offset=".93" stopColor="#a86a38" />
          <stop offset="1" stopColor="#5a2f17" />
        </radialGradient>
        <radialGradient id={`sombra${id}`}>
          <stop offset=".68" stopColor="#1a0d06" stopOpacity=".34" />
          <stop offset="1" stopColor="#1a0d06" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`grano${id}`} cx=".34" cy=".28" r=".9">
          <stop offset="0" stopColor={claro(c.sello, 0.28)} />
          <stop offset=".55" stopColor={c.sello} />
          <stop offset="1" stopColor={oscuro(c.sello, 0.45)} />
        </radialGradient>
      </defs>
      {p.donde === 'franja' && <rect width={w} height={h} fill={c.base} />}
      {/* El plato, la taza y su asa. */}
      <circle cx={p2(t.x + t.r * 0.07)} cy={p2(t.y + t.r * 0.14)} r={p2(t.r * 1.62)} fill={`url(#sombra${id})`} />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 1.42)} fill={`url(#loza${id})`} />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 1.34)} fill="none" stroke={c.sello} strokeWidth=".5" opacity=".75" />
      <circle cx={p2(t.x + t.r * 0.05)} cy={p2(t.y + t.r * 0.1)} r={p2(t.r * 1.14)} fill={`url(#sombra${id})`} />
      <g transform={`rotate(34 ${t.x} ${t.y})`}>
        <path d={`M${p2(t.x + t.r * 0.9)} ${p2(t.y - t.r * 0.17)}H${p2(t.x + t.r * 1.32)}A${p2(t.r * 0.17)} ${p2(t.r * 0.17)} 0 0 1 ${p2(t.x + t.r * 1.32)} ${p2(t.y + t.r * 0.17)}H${p2(t.x + t.r * 0.9)}Z`} fill="#f4efe9" stroke="#cfc6bc" strokeWidth=".3" />
      </g>
      <circle cx={t.x} cy={t.y} r={t.r} fill={`url(#loza${id})`} />
      <circle cx={t.x} cy={t.y} r={p2(t.r * 0.9)} fill="#3a1d0e" />
      <circle cx={t.x} cy={p2(t.y + t.r * 0.02)} r={p2(t.r * 0.875)} fill={`url(#liquido${id})`} />
    </g>
  )
}
function Cuenta(p: DeArte) {
  const t = taza(p)
  const { c, id, de } = p
  const porFila = de <= 5 ? de : Math.ceil(de / (de > 12 ? 3 : 2))
  const filas = Math.ceil(de / porFila)
  const paso = Math.min(9.6, 42 / porFila)
  const g = Math.min(3.9, paso * 0.44)
  return (
    <g>
      <g transform={`translate(${t.x} ${t.y}) rotate(-24)`}>
        <Tulipan p={p} r={t.r * 0.86} />
        <ellipse cx={p2(-t.r * 0.3)} cy={p2(-t.r * 0.52)} rx={p2(t.r * 0.34)} ry={p2(t.r * 0.09)} fill="#fff" opacity=".2" transform={`rotate(-14)`} />
      </g>
      {p.donde === 'tarjeta'
        ? veces(de, (i) => {
            const fila = Math.floor(i / porFila)
            const [x, y] = [6 + g + (i % porFila) * paso, 34.5 + (fila - (filas - 1) / 2) * Math.min(8.6, paso * 1.02)]
            const k = p2(g / 10)
            return (
              <Parte key={i} i={i} p={p} x={x} y={y} vacia={
                <g transform={`rotate(${mano(i, 26) - 28}) scale(${k})`}>
                  <path d={GRANO} transform="scale(1 .72)" fill={p.premios.includes(i + 1) ? claro(c.sello, 0.72) : 'none'} stroke={c.sello} strokeWidth="1.3" opacity=".55" />
                  <path d={RAJA} transform="scale(1 .72)" fill="none" stroke={c.sello} strokeWidth="1.3" strokeLinecap="round" opacity=".55" />
                </g>
              }>
                <g transform={`rotate(${mano(i, 26) - 28}) scale(${k})`}>
                  <Grano color={oscuro(c.sello, 0.62)} id={id} />
                </g>
              </Parte>
            )
          })
        : veces(de, (i) => {
            const lado = i % 2 ? 1 : -1
            const j = Math.floor(i / 2)
            const vuelta = ((i + 0.5) / de) * 2 * Math.PI - Math.PI / 2
            const [x, y] = t.rodea ? [t.x + Math.cos(vuelta) * t.r * 1.62, t.y + Math.sin(vuelta) * t.r * 1.62] : [p.w / 2 + lado * (t.r * 1.66 + 5 + (j % 3) * 9.4 + (Math.floor(j / 3) % 2) * 4), 7 + Math.floor(j / 3) * 9.6]
            return (
              <Parte key={i} i={i} p={p} x={x} y={y} vacia={<path d={GRANO} transform={`rotate(${mano(i, 40)}) scale(.36 .26)`} fill="none" stroke={c.sello} strokeWidth="1.4" opacity=".5" />}>
                <g transform={`rotate(${mano(i, 40)}) scale(.36)`}>
                  <Grano color={oscuro(c.sello, 0.62)} id={id} />
                </g>
              </Parte>
            )
          })}
    </g>
  )
}
const Pared: Arte['Pared'] = ({ en }) => (
  <g fill="none" stroke={claro(en, 0.09)} strokeWidth="1.1" strokeLinecap="round">
    {[[20, 18, -30], [68, 30, 24], [36, 66, 70], [86, 82, -52], [4, 92, 12]].map(([x, y, g]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${g}) scale(.86)`}>
        <path d={GRANO} transform="scale(1 .72)" />
        <path d={RAJA} transform="scale(1 .72)" />
      </g>
    ))}
  </g>
)
export const cafe: Arte = {
  Fondo, Cuenta, Pared, pared: 'sello', dePuntos: 8, cae: 'rebota',
  zona: { x: 6, y: 26, w: 42, h: 18.4 },
  letreros: {
    marca: { x: 6, y: 5.6, w: 43, h: 15, max: 8.6 },
    cifra: { x: 6, y: 48, w: 14, numero: 9.4, apilada: 'si crece' },
    sigue: { x: 22.6, y: 49.8, w: 27, talla: 3.3, caben: 40, renglones: 2 },
  },
}

import { CENTRO, FORMA } from '../formas'
import type { Estilo } from '../estilos'
import { enZona } from '../sitios'
import { claro, mano, oscuro, p2, Parte, veces, type DeArte } from './base'

// LOS QUE SE ARMAN CON EL MATERIAL, para la imagen de la cartera: su material, su foto y sus sellos, grandes. Ahí no va letra.

const Material = ({ e, p: { c, w, h, id } }: { e: Estilo; p: DeArte }) => (
  <g>
    <defs>
      <linearGradient id={`mat${id}`} x1="0" y1="0" x2={e.material === 'metal' ? 1 : 0.5} y2={e.material === 'metal' ? 0.24 : 1}>
        {e.material === 'metal' ? [c.bajo, c.alto, c.base, c.bajo, c.alto, c.base, c.bajo].map((k, i) => <stop key={i} offset={p2(i / 6)} stopColor={k} />) : [c.alto, c.base, c.bajo].map((k, i) => <stop key={i} offset={i / 2} stopColor={k} />)}
      </linearGradient>
      <radialGradient id={`luz${id}`} cx=".9" cy="1.02" r=".8">
        <stop offset="0" stopColor={c.sello} stopOpacity={e.material === 'vidrio' ? 0.5 : 0.1} />
        <stop offset="1" stopColor={c.sello} stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width={w} height={h} fill={`url(#mat${id})`} />
    {e.material === 'metal' && <g stroke="#fff" strokeWidth=".12">{veces(Math.ceil(h / 1.1), (i) => <path key={i} d={`M0 ${p2(i * 1.1 + mano(i, 0.4))}H${w}`} opacity={p2(0.05 + Math.abs(mano(i, 0.1, 2)))} />)}</g>}
    {e.material === 'foto' && e.foto && <image href={e.foto} width={w} height={h} preserveAspectRatio="xMidYMid slice" />}
    {e.material === 'foto' && <rect width={w} height={h} fill={c.base} opacity=".34" />}
    <rect width={w} height={h} fill={`url(#luz${id})`} />
    {e.material === 'vidrio' && <path d={`M0 0H${p2(w * 0.46)}L${p2(w * 0.2)} ${h}H0Z`} fill="#fff" opacity=".06" />}
  </g>
)
export function EnMaterial({ e, p }: { e: Estilo; p: DeArte }) {
  const { c, id, util } = p
  const lugares = enZona({ x: 9, y: util.y + util.h * 0.06, w: 82, h: util.h * 0.88 }, p.de, 13)
  const d = FORMA[e.sello]
  return (
    <g>
      <Material e={e} p={p} />
      <defs>
        <radialGradient id={`sello${id}`} cx=".34" cy=".26" r=".95">
          <stop offset="0" stopColor={claro(c.sello, e.alSellar === 'tinta' ? 0 : 0.42)} />
          <stop offset=".45" stopColor={c.sello} />
          <stop offset="1" stopColor={oscuro(c.sello, e.alSellar === 'tinta' ? 0 : 0.34)} />
        </radialGradient>
      </defs>
      {lugares.map((s, i) => {
        const k = p2(s.r / 50)
        const gira = e.alSellar === 'tinta' ? mano(i, 13) : 0
        return (
          <Parte key={i} i={i} p={p} x={s.x} y={s.y} vacia={
            <g transform={`scale(${k}) translate(-50 -50)`}>
              <path d={d} fill={c.bajo} opacity=".32" />
              <path d={d} fill="none" stroke={p.premios.includes(i + 1) ? c.sello : c.tinta} strokeWidth={p.premios.includes(i + 1) ? 5 : 2.6} opacity={p.premios.includes(i + 1) ? 0.95 : 0.42} />
            </g>
          }>
            <g transform={`rotate(${gira}) scale(${k}) translate(-50 -50)`}>
              {e.alSellar !== 'tinta' && <path d={d} transform="translate(3 6)" fill="#000" opacity=".26" />}
              <path d={d} fill={e.alSellar === 'perfora' ? oscuro(c.bajo, 0.62) : `url(#sello${id})`} />
              {CENTRO[e.sello] && <path d={CENTRO[e.sello]} fill={c.base} />}
              {e.alSellar !== 'tinta' && e.alSellar !== 'perfora' && <ellipse cx="38" cy="26" rx="17" ry="6.5" fill="#fff" opacity=".45" transform="rotate(-24 38 26)" />}
            </g>
          </Parte>
        )
      })}
    </g>
  )
}

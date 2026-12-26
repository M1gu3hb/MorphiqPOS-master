import { memo, useId, type ComponentType } from 'react'

import { aLch, contraste, deLch, SE_LEE, type Hex } from '~/portal/colores'

import { ARTES } from './arte'
import { claro, oscuro, p2, veces, type DePared, type Pared } from './arte/base'
import { coloresDeCara, type ColoresDeCara } from './colores'
import { esEscena, type Armado, type Estilo } from './estilos'

// EL CUARTO: donde vive la tarjeta en el teléfono del cliente. Toda la página toma su carácter: la pared, la letra y el botón.

export type Cuarto = Readonly<{ en: Hex; tinta: Hex; suave: Hex; boton: Hex; sobreBoton: Hex; /** Lo que ya se juntó. */ vivo: Hex; oscuro: boolean }>
const NEGRA: Hex = '#14100e'
const letraSobre = (h: Hex): Hex => (contraste('#ffffff', h) >= SE_LEE ? '#ffffff' : NEGRA)
const honda = (h: Hex, luz: number) => deLch([luz, Math.min(0.08, aLch(h)[1] + 0.015), aLch(h)[2]])

export function cuartoDe(pared: Pared, c: ColoresDeCara, noche = false): Cuarto {
  const pide = { sello: c.sello, base: c.base, hondo: c.oscura ? oscuro(c.base, 0.3) : honda(c.sello, 0.25), claro: noche ? honda(c.base, 0.23) : claro(c.base, 0.5) }[pared]
  // De noche ninguna pared deslumbra.
  const en = noche && aLch(pide)[0] > 0.6 ? honda(pide, 0.3) : pide
  const x = coloresDeCara('papel', en, pared === 'sello' ? c.base : c.sello)
  const lisa = [c.sello, c.base, x.tinta].find((h) => contraste(h, x.base) >= 3.2) ?? x.tinta
  // El botón lleva luz arriba: si su letra queda justa, se oscurece o se aclara tantito.
  const boton = [0, 0.08, 0.16, 0.24].map((k) => (k ? (letraSobre(lisa) === '#ffffff' ? oscuro(lisa, k) : claro(lisa, k)) : lisa)).find((h) => contraste(letraSobre(lisa), h) >= SE_LEE + 0.9) ?? lisa
  const vivo = [c.sello, x.sello, c.base].find((h) => contraste(h, x.base) >= 3) ?? x.tinta
  return { en: x.base, tinta: x.tinta, suave: x.suave, boton, sobreBoton: letraSobre(lisa), vivo, oscuro: x.oscura }
}

// ─── Las paredes de los que se arman con el material ────────────────────────
const Lisa = () => null
const Mantel = ({ en, c }: DePared) => (
  <g fill={c.sello}>
    <rect width="100" height="100" fill={en} />
    <rect x="18" width="26" height="100" opacity=".09" />
    <rect x="8" width="3" height="100" opacity=".12" />
    <rect x="51" width="3" height="100" opacity=".12" />
  </g>
)
const Cepillada = ({ en }: DePared) => (
  <g strokeWidth=".7">
    {veces(26, (i) => (
      <path key={i} d={`M0 ${p2(i * 3.85 + 1)}H100`} stroke={i % 3 ? claro(en, 0.05) : oscuro(en, 0.18)} opacity={0.35 + ((i * 7) % 10) / 16} />
    ))}
  </g>
)
const Rayada = ({ en }: DePared) => <path d="M0 50L50 0H100L0 100ZM50 100L100 50V100Z" fill={oscuro(en, 0.05)} />
const Estrellada = ({ en }: DePared) => {
  const d = 'M0 -9L2.6 -2.8L9 -2.8L3.8 1.4L5.8 8L0 4L-5.8 8L-3.8 1.4L-9 -2.8L-2.6 -2.8Z'
  return (
    <g fill={oscuro(en, 0.12)}>
      <path d={d} transform="translate(25 25)" />
      <path d={d} transform="translate(75 75)" />
      <circle cx="75" cy="25" r="2.6" />
      <circle cx="25" cy="75" r="2.6" />
    </g>
  )
}
const DE_ARMADOS: Record<Armado, Readonly<{ pared: Pared; Pared: ComponentType<DePared> }>> = {
  cristal: { pared: 'hondo', Pared: Lisa },
  cartulina: { pared: 'claro', Pared: Mantel },
  placa: { pared: 'hondo', Pared: Cepillada },
  postal: { pared: 'hondo', Pared: Lisa },
  cartel: { pared: 'sello', Pared: Rayada },
  boleto: { pared: 'sello', Pared: Estrellada },
}
export const paredDe = ({ acomodo }: Pick<Estilo, 'acomodo'>) => (esEscena(acomodo) ? ARTES[acomodo] : DE_ARMADOS[acomodo])

/** La pared, con su luz de arriba. En la de foto, la foto misma, desenfocada. */
export const EnPared = memo(function EnPared({ e, c, x }: { e: Estilo; c: ColoresDeCara; x: Cuarto }) {
  const id = useId().replace(/\W/g, '')
  const { Pared: Dibujo } = paredDe(e)
  return (
    <div className="cu" aria-hidden data-oscuro={x.oscuro || undefined} data-acomodo={e.acomodo}>
      {e.material === 'foto' && e.foto ? (
        <img className="cu-foto" src={e.foto} alt="" />
      ) : (
        <svg className="cu-pared" width="100%" height="100%">
          <defs>
            <pattern id={`pared${id}`} width="92" height="92" patternUnits="userSpaceOnUse">
              <g transform="scale(.92)">
                <Dibujo c={c} en={x.en} id={`m${id}`} />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#pared${id})`} />
        </svg>
      )}
      <i className="cu-luz" />
    </div>
  )
})

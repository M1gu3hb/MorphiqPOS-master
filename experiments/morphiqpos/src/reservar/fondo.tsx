import { PALETAS, type PaletaId, type Tema } from '~/tokens'

import { vars } from './base'
import type { Vista } from './pasos'

// El fondo: una malla por paso. Al avanzar, una se vuelve la otra. Con un solo color del negocio, la malla sale de ese color.

export const PALETA_DE: Readonly<Record<Vista, PaletaId>> = { personas: 'lima', dia: 'cielo', hora: 'uva', lugar: 'electrico', quien: 'humo', mia: 'brasa' }

const malla = (id: PaletaId, tema: Tema) => {
  const [c0, c1, c2, c3, c4] = PALETAS[id][tema].malla
  return [
    `radial-gradient(84% 70% at 0% 0%, ${c0} 0%, ${c0} 16%, transparent 100%)`,
    `radial-gradient(74% 62% at 100% 0%, ${c1} 0%, transparent 100%)`,
    `radial-gradient(90% 60% at 100% 100%, ${c2} 0%, transparent 100%)`,
    `radial-gradient(80% 60% at 0% 100%, ${c3} 0%, transparent 100%)`,
    `radial-gradient(60% 40% at 40% 56%, ${c4} 0%, transparent 100%)`,
    `linear-gradient(${c4}, ${c4})`,
  ].join(', ')
}
const IDS = [...new Set(Object.values(PALETA_DE))]

export const Fondo = ({ vista, tema, uno }: { vista: Vista; tema: Tema; uno: boolean }) => (
  <div className="r-fondo" aria-hidden>
    {uno ? <span className="r-malla" data-ve="" /> : IDS.map((id) => <span key={id} className="r-malla" data-ve={PALETA_DE[vista] === id ? '' : undefined} style={vars({ '--malla': malla(id, tema) })} />)}
  </div>
)

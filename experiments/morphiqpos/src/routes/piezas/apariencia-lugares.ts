import type { LugarDeApariencia } from '~/site/lugar'

export type Pestana = 'estilo' | 'fondo' | 'numeros' | 'movimiento'

/** Lo que pide el buscador de la configuración: en qué pestaña vive y dónde queda el foco. */
export const LUGARES: Readonly<Record<LugarDeApariencia, { pestana: Pestana; foco: string }>> = {
  paleta: { pestana: 'estilo', foco: '.ap-colores [aria-checked=true]' },
  tarjetas: { pestana: 'fondo', foco: '.ap-tarjetas [aria-checked=true]' },
  fondo: { pestana: 'fondo', foco: '.ap-fondos [aria-checked=true]' },
  numeros: { pestana: 'numeros', foco: '.ap-numeros [aria-checked=true]' },
  movimiento: { pestana: 'movimiento', foco: '.ap-animacion [aria-checked=true]' },
}

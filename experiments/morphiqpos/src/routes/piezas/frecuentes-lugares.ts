import type { LugarDeFrecuentes } from '~/site/lugar'

import type { Pestana } from './frecuentes-escena'

/** Lo que pide el buscador de la configuración: en qué pestaña vive y dónde queda el foco. */
export const LUGARES: Readonly<Record<LugarDeFrecuentes, { pestana: Pestana; foco: string }>> = {
  'frecuente-cara': { pestana: 'cara', foco: '.fe-disenos [aria-checked=true]' },
  'frecuente-reglas': { pestana: 'reglas', foco: '.fe-dentro [aria-checked=true]' },
  'frecuente-cobrar': { pestana: 'reglas', foco: '.fe-dentro .pq-prende [role=switch]' },
  'frecuente-va': { pestana: 'va', foco: '.fe-registro' },
}

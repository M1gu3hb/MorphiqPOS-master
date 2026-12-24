import type { Cocina, Parte } from '~/data/estaciones'
import { tomarLugar, type LugarDeCocina } from '~/site/lugar'

import type { Nota } from './estaciones-estado'

/** Cómo abre: en lo que se buscó en Configuración, con el foco en su control, o sin buscar nada, en las estaciones. */
export type Inicio = { parte: Parte; foco?: string; elegida?: string; antes?: Cocina; nota?: Nota; carga?: boolean; nombre?: string }
export const LUGARES: Readonly<Record<LugarDeCocina, { parte: Parte; foco: string }>> = {
  // «Añadir estación» o, si ya no caben, el renglón que lo dice.
  estaciones: { parte: 'estaciones', foco: '.es-pies > .a-boton, .es-pies > .cj-tope' },
  tiempos: { parte: 'tiempos', foco: '.es-tope[data-que=roja]' },
  voz: { parte: 'voz', foco: '.es-voz [aria-checked=true]' },
  vista: { parte: 'vista', foco: '.es-voz [aria-checked=true]' },
}
export const inicio = (): Inicio => {
  const pedido = tomarLugar(LUGARES)
  return pedido ? LUGARES[pedido] : { parte: 'estaciones' }
}

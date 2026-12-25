// Hecho por la herramienta que dibuja los envases (three.js): su tamaño y qué parte de su alto ocupa lo que traen. No se
// edita a mano.

import type { Envase } from '~/data/almacen'

export const ENVASES: Record<Envase, { readonly w: number; readonly h: number; readonly alto: number }> = {
  frasco: { w: 396, h: 544, alto: 0.7879 },
  botella: { w: 272, h: 567, alto: 0.6995 },
  huacal: { w: 561, h: 415, alto: 0.855 },
  charola: { w: 583, h: 344, alto: 0.8216 },
  rejilla: { w: 562, h: 405, alto: 0.893 },
}

import type { MIRROR } from '../../components/liquid-glass/engine'

// Lo que el borde del vidrio refleja de lo que tiene alrededor (MIRROR en engine.ts), como perillas: lo
// comparten los laboratorios que lo afinan (/liquid/mirror-lab y /liquid/pull-lab). Del sitio original
// (src/routes/{-$locale}/-mirror-knobs.ts), en español.

export type MirrorKey = keyof typeof MIRROR

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
export const MIRROR_STORE = 'glass-mirror-tuning-5'

// Cada perilla: su rango y qué hace.
export const MIRROR_KNOBS: { key: MirrorKey; min: number; max: number; step: number; label: string; hint: string }[] = [
  { key: 'line', min: 0, max: 1, step: 0.05, label: 'En la línea del borde', hint: 'Cuánto del vecino se ve en la línea del borde. La línea es tan fina como la luz del borde bajo el cursor, y no engorda' },
  { key: 'band', min: 0, max: 2, step: 0.05, label: 'Imagen dentro del borde', hint: 'Cuánto se ve justo por dentro de la línea; de ahí se desvanece hacia adentro' },
  { key: 'depth', min: 0.05, max: 2, step: 0.01, label: 'Profundidad de la imagen', hint: 'Qué tan adentro llega la imagen (× la mitad del vidrio): más honda donde el vecino está más cerca, más delgada hacia los lados' },
  { key: 'fall', min: 0.2, max: 6, step: 0.05, label: 'Desvanecido hacia adentro', hint: 'Qué tan rápido se apaga del borde hacia adentro: más alto la deja más pegada al borde' },
  { key: 'soft', min: 0, max: 1, step: 0.01, label: 'Suavidad', hint: 'Qué tan borrosa es la imagen (0 = un reflejo nítido del vecino)' },
  { key: 'gain', min: 0, max: 4, step: 0.05, label: 'Ganancia', hint: 'Cuántas veces su diferencia con la superficie cuenta un vecino' },
  { key: 'dim', min: 0, max: 1, step: 0.05, label: 'Vecinos más oscuros', hint: 'Cuánto oscurece el borde un vecino más oscuro que la superficie (0 = nada)' },
  { key: 'reach', min: 0.1, max: 3, step: 0.05, label: 'Alcance', hint: 'Qué tan lejos mira la orilla del borde (× la altura del vidrio): un vecino más lejano aún se ve, como una media luna más delgada' },
  { key: 'reachMin', min: 0, max: 96, step: 1, label: 'Alcance, mínimo (px)', hint: 'Un vidrio pequeño mira al menos así de lejos' },
  { key: 'reachMax', min: 16, max: 240, step: 1, label: 'Alcance, máximo (px)', hint: 'Un vidrio alto no mira más lejos que esto' },
  { key: 'near', min: 0, max: 1, step: 0.05, label: 'Parte: cerca', hint: 'Cuánto de lo que junta un punto viene del extremo cercano de su mirada' },
  { key: 'mid', min: 0, max: 1, step: 0.05, label: 'Parte: a medio camino', hint: 'Cuánto viene de la mitad de su mirada' },
  { key: 'far', min: 0, max: 1, step: 0.05, label: 'Parte: extremo lejano', hint: 'Cuánto viene del extremo lejano de su mirada' },
  { key: 'bounce', min: 0, max: 1.5, step: 0.05, label: 'Lado lejano de la luz del borde', hint: 'Su brillo, contra el lado iluminado (ahí estaba el viejo borde azul)' },
  { key: 'tint', min: 0, max: 1, step: 0.05, label: 'El lado lejano toma color', hint: 'Cuánto del color de alrededor toma ese lado (0 = siempre blanco)' },
]

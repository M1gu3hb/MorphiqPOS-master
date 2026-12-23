// Hecho por la herramienta que dibuja la bolsa (three.js): dónde va cada capa y las cuatro esquinas de su etiqueta, en por
// ciento del marco. No se edita a mano.

export const PROPORCION = 0.7561

export const CAPAS = {
  'plana': { caja: [15.22, 12.2, 74.7, 74.01], etiqueta: [[21.53, 37.11], [80.94, 44.2], [79.55, 77.72], [22.9, 69.57]] },
  'medio': { caja: [10.99, 9.76, 81.85, 80.18], etiqueta: [[17.5, 39.99], [77.84, 47.34], [76.58, 81.32], [19.06, 72.88]] },
  'atras': { caja: [6.25, 7.32, 89.52, 86.66], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'frente': { caja: [6.35, 14.25, 89.31, 79.8], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'junta': { caja: [7.86, 10.59, 86.29, 83.46], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'picuda': { caja: [7.86, 12.42, 86.29, 81.63], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'dobla': { caja: [8.06, 15.17, 85.89, 78.89], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'cerrada': { caja: [8.06, 17.61, 85.89, 76.45], etiqueta: [[13.02, 43.17], [74.4, 50.83], [73.29, 85.3], [14.82, 76.55]] },
  'sombra-plana': { caja: [23.99, 50.38, 105.44, 33.92] },
  'sombra-medio': { caja: [20.16, 47.87, 110.79, 40.02] },
  'sombra-abierta': { caja: [15.83, 45.27, 116.43, 46.57] },
  'sombra-cerrada': { caja: [15.83, 52.21, 110.89, 39.63] },
  'tazon': { caja: [29.23, 33.46, 44.76, 25.84] },
  'caja': { caja: [27.02, 32.39, 48.59, 26.68] },
  'vaso': { caja: [35.69, 20.66, 31.85, 44.05] },
  'rollo': { caja: [30.75, 37.73, 41.73, 17.68] },
} as const

export type Capa = keyof typeof CAPAS

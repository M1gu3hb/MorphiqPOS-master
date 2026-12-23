// Lo escribe scripts/imagenes-cajas.mjs: no se edita a mano.

export const LIENZO = [1080, 1032] as const
/** Las cantidades con que hay dinero dibujado. */
export const FONDOS_DIBUJADOS: readonly number[] = [250, 500, 1000, 1500, 2000, 3000, 5000, 8000, 12000]
/** Cada pieza: dónde está en la hoja, su tamaño y dónde va en el lienzo. */
export type Pieza = readonly [sx: number, sy: number, ancho: number, alto: number, x: number, y: number]
export const PIEZAS: Readonly<Record<string, Pieza>> = {
  'abierta-traje': [0, 0, 438, 383, 86, 442],
  'mesa': [440, 0, 1058, 379, 11, 450],
  'sombra-abierta': [1500, 0, 521, 366, 71, 462],
  'sombra-ayer': [0, 385, 521, 350, 71, 462],
  'ayer-traje': [523, 385, 420, 290, 104, 442],
  'sombra-cerrada': [945, 385, 521, 271, 71, 462],
  'cerrada-traje': [1468, 385, 419, 252, 105, 442],
  'viva': [0, 737, 244, 200, 198, 311],
  'apagada': [246, 737, 244, 200, 198, 311],
  'abierta-detalle': [492, 737, 410, 193, 98, 609],
  'rollo': [904, 737, 74, 191, 359, 613],
  'p0-traje': [980, 737, 304, 185, 579, 395],
  'p2-traje': [1286, 737, 321, 183, 577, 246],
  'p1-traje': [1609, 737, 308, 182, 581, 322],
  'p3-traje': [0, 939, 316, 180, 580, 170],
  'sombra-1': [318, 939, 394, 159, 531, 451],
  'sombra-2': [714, 939, 418, 159, 531, 451],
  'sombra-3': [1134, 939, 452, 159, 531, 451],
  'sombra-4': [1588, 939, 460, 159, 531, 451],
  'sombra-sin': [0, 1121, 312, 129, 229, 502],
  'dinero-3000': [314, 1121, 337, 118, 149, 615],
  'dinero-5000': [653, 1121, 337, 118, 149, 615],
  'dinero-8000': [992, 1121, 363, 118, 123, 615],
  'dinero-12000': [1357, 1121, 363, 118, 123, 615],
  'dinero-2000': [0, 1252, 337, 108, 149, 625],
  'dinero-1500': [339, 1252, 336, 103, 150, 630],
  'ayer-detalle': [677, 1252, 392, 100, 116, 609],
  'dinero-1000': [1071, 1252, 335, 98, 150, 635],
  'abierta-llave': [1408, 1252, 66, 89, 439, 756],
  'dinero-250': [1476, 1252, 328, 88, 157, 645],
  'dinero-500': [0, 1362, 328, 88, 157, 645],
  'ayer-llave': [330, 1362, 63, 86, 443, 665],
  'cerrada-llave': [395, 1362, 62, 85, 445, 628],
  'p3-llave': [459, 1362, 48, 66, 836, 296],
  'p2-llave': [509, 1362, 47, 64, 841, 373],
  'p1-llave': [558, 1362, 46, 63, 831, 454],
  'p0-llave': [606, 1362, 46, 63, 825, 530],
  'cerrada-detalle': [654, 1362, 351, 49, 141, 623],
  'p2-detalle': [1007, 1362, 261, 42, 617, 369],
  'p3-detalle': [1270, 1362, 266, 38, 608, 292],
  'p1-detalle': [1538, 1362, 258, 36, 609, 450],
  'p0-detalle': [0, 1452, 255, 36, 606, 526],
}
/** Dónde van las letras de cada caja en el lienzo: [x, y, ancho, alto]. */
export type Recuadro = readonly [x: number, y: number, ancho: number, alto: number]
export const LETRAS: Readonly<Record<string, Readonly<Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>>>>> = {
  'p3': { rotulo: [608.9, 292.9, 162.1, 37], ficha: [835.1, 319.8, 49.9, 43.3] },
  'p2': { rotulo: [617, 374, 159.7, 36.6], ficha: [840.7, 396.5, 49, 40.9] },
  'p1': { rotulo: [609.2, 451.6, 158, 34.3], ficha: [829.9, 476.6, 48.6, 40.9] },
  'p0': { rotulo: [606.3, 526.6, 156, 34.7], ficha: [824.1, 553.1, 48, 40.2] },
  'cerrada': { rotulo: [141.5, 627.7, 215.7, 43.7], ficha: [444.3, 659.8, 62.9, 53.4] },
  'abierta': { rotulo: [117.2, 755.8, 229, 45.3], ficha: [438.5, 790, 66.7, 55.4] },
  'ayer': { rotulo: [134.6, 664.6, 219.5, 44.2], ficha: [442.6, 697.3, 64, 54], fecha: [362.3, 696.5, 68.7, 46.6] },
}

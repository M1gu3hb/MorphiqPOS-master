// Lo escribe scripts/imagenes-ventas.mjs: no se edita a mano.
import type { Corte } from './cuenta-lugares'

/** Cada pieza: dónde está en la hoja, su tamaño y dónde va en el lienzo. */
type Pieza = readonly [sx: number, sy: number, ancho: number, alto: number, x: number, y: number]
type Sitios = Readonly<{
  /** Dónde va el papel: x, y, ancho, alto. */
  papel: readonly [number, number, number, number]
  /** Dónde pisa la primera moneda. */
  pie: readonly [number, number]
  /** Cuánto se corre cada moneda, y su tamaño: con pocas, con varias y con muchas (`MONTONES`). */
  monedas: readonly (readonly (readonly [x: number, y: number, k: number])[])[]
  piezas: Readonly<Record<string, Pieza>>
}>
export const SITIOS: Readonly<Record<Corte, Sitios>> = {
  larga: {
    papel: [101.4, 115.8, 568.7, 922.7],
    pie: [795.1, 1070.4],
    monedas: [
      [[0, 0, 1], [199.746, -13.55, 0.988]],
      [[0, 0, 1], [115.21, -13.55, 0.99], [228.372, -26.86, 0.979], [339.539, -39.934, 0.968]],
      [[0, 0, 1], [66.44, -13.55, 0.99], [131.698, -26.86, 0.981], [195.806, -39.934, 0.971], [258.793, -52.781, 0.962], [320.69, -65.405, 0.952], [381.524, -77.812, 0.942], [441.322, -90.007, 0.933]],
    ],
    piezas: {
      'mesa': [0, 0, 1102, 1163, 39, 73],
      'transferencia': [1104, 0, 360, 462, 685, 546],
      'precio': [1466, 0, 446, 290, 711, 750],
      'gafete-Mesero': [0, 1165, 447, 279, 704, 767],
      'gafete-Caja': [449, 1165, 447, 279, 704, 767],
      'moneda-1000': [898, 1165, 242, 259, 675, 839],
      'tarjeta': [1142, 1165, 454, 254, 726, 837],
      'efectivo': [0, 1446, 515, 234, 502, 931],
      'moneda-500': [517, 1446, 242, 233, 675, 865],
      'moneda-200': [761, 1446, 242, 211, 675, 887],
      'moneda-100': [1005, 1446, 242, 188, 675, 910],
      'moneda-50': [1249, 1446, 242, 163, 675, 935],
      'pinza': [1493, 1446, 300, 147, 235, 21],
    },
  },
  corta: {
    papel: [123, 95.5, 571.2, 924.5],
    pie: [825.6, 841.1],
    monedas: [
      [[0, 0, 1], [203.409, -13.519, 0.982]],
      [[0, 0, 1], [116.939, -13.519, 0.985], [231.144, -26.722, 0.97], [342.708, -39.62, 0.954]],
      [[0, 0, 1], [67.053, -13.519, 0.987], [132.538, -26.722, 0.974], [196.509, -39.62, 0.961], [259.018, -52.223, 0.948], [320.115, -64.541, 0.934], [379.846, -76.584, 0.921], [438.258, -88.36, 0.908]],
    ],
    piezas: {
      'mesa': [0, 0, 1033, 911, 73, 53],
      'transferencia': [1035, 0, 362, 461, 708, 319],
      'precio': [1399, 0, 444, 290, 736, 521],
      'gafete-Mesero': [0, 913, 451, 280, 729, 537],
      'gafete-Caja': [453, 913, 451, 280, 729, 537],
      'moneda-1000': [906, 913, 249, 266, 702, 603],
      'tarjeta': [1157, 913, 427, 256, 753, 606],
      'efectivo': [0, 1195, 534, 242, 525, 696],
      'moneda-500': [536, 1195, 249, 240, 702, 629],
      'moneda-200': [787, 1195, 249, 217, 702, 652],
      'moneda-100': [1038, 1195, 249, 193, 702, 676],
      'moneda-50': [1289, 1195, 249, 167, 702, 702],
      'pinza': [1540, 1195, 302, 148, 257, 0],
    },
  },
}

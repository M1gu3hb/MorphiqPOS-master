import type { DelPiso, MapaLeido } from './plano'

// EL RESTAURANTE DE EJEMPLO, SIN SU PUNTO DE VENTA: dónde está cada mesa y si ahora tiene gente. Lo de adentro (quién atiende, cuánto
// llevan, quién reservó) no viaja a la página. Es el de `data/salon.ts`; una prueba cuida que no se separen.

const MESAS = [
  [1, 'salon', 'redonda', 4, 10, 10, 11, 11],
  [2, 'salon', 'redonda', 4, 24, 10, 11, 11],
  [3, 'salon', 'cuadrada', 4, 38, 10, 11, 11],
  [4, 'salon', 'redonda', 2, 51, 10, 9, 9],
  [5, 'salon', 'larga', 6, 13, 29, 16, 10.5],
  [6, 'salon', 'cuadrada', 4, 31, 29, 11, 11],
  [7, 'salon', 'larga', 8, 47, 29, 20, 10.5],
  [8, 'salon', 'redonda', 4, 10, 49, 11, 11],
  [9, 'salon', 'redonda', 2, 23.5, 49, 9, 9],
  [10, 'salon', 'cuadrada', 4, 37, 49, 11, 11],
  [11, 'salon', 'redonda', 4, 51, 49, 11, 11],
  [12, 'terraza', 'redonda', 4, 71, 10, 11, 11],
  [13, 'terraza', 'redonda', 4, 84.5, 10, 11, 11],
  [14, 'terraza', 'redonda', 2, 95, 10, 9, 9],
  [15, 'terraza', 'larga', 6, 73.5, 27, 16, 10.5],
  [16, 'terraza', 'cuadrada', 4, 91, 27, 11, 11],
  [17, 'terraza', 'redonda', 2, 70, 42, 9, 9],
  [18, 'terraza', 'redonda', 4, 84, 42, 11, 11],
  [19, 'barra', 'banco', 1, 68.5, 55, 7, 7],
  [20, 'barra', 'banco', 1, 77.5, 55, 7, 7],
  [21, 'barra', 'banco', 1, 86.5, 55, 7, 7],
  [22, 'barra', 'banco', 1, 95.5, 55, 7, 7],
] as const

export const MAPA_DE_MUESTRA: MapaLeido = {
  pestanas: [{ id: 'p1', nombre: 'Piso 1', alto: 62 }],
  secciones: [
    { id: 'salon', nombre: 'Salón', pestana: 'p1' },
    { id: 'terraza', nombre: 'Terraza', pestana: 'p1' },
    { id: 'barra', nombre: 'Barra', pestana: 'p1', barra: true },
  ],
  mesas: MESAS.map(([n, zona, forma, sillas, x, y, w, h]) => ({ id: `m${n}`, n, zona, forma, sillas, x, y, w, h })),
}

export const PISO_DE_MUESTRA: readonly DelPiso[] = [
  { n: 1, estado: 'unida', minutos: 52, comensales: 4 },
  { n: 2, estado: 'unida', minutos: 52, comensales: 4 },
  { n: 3, estado: 'cobrar', minutos: 74, comensales: 4 },
  { n: 5, estado: 'esperando', minutos: 38, comensales: 6 },
  { n: 6, estado: 'sentada', minutos: 4, comensales: 2 },
  { n: 7, estado: 'reservada', minutos: 0, comensales: 0, reserva: { hora: '20:30', personas: 8 } },
  { n: 8, estado: 'comiendo', minutos: 63, comensales: 4 },
  { n: 10, estado: 'esperando', minutos: 27, comensales: 4 },
  { n: 11, estado: 'cuenta', minutos: 81, comensales: 3 },
  { n: 12, estado: 'comiendo', minutos: 44, comensales: 4 },
  { n: 14, estado: 'llamando', minutos: 31, comensales: 2 },
  { n: 15, estado: 'comiendo', minutos: 22, comensales: 5 },
  { n: 16, estado: 'limpiar', minutos: 0, comensales: 0 },
  { n: 17, estado: 'reservada', minutos: 0, comensales: 0, reserva: { hora: '20:00', personas: 2 } },
  { n: 18, estado: 'esperando', minutos: 12, comensales: 4 },
  { n: 19, estado: 'cobrar', minutos: 67, comensales: 1 },
  { n: 20, estado: 'fuera', minutos: 0, comensales: 0 },
  { n: 21, estado: 'sentada', minutos: 3, comensales: 1 },
]

import type { FormaDePago } from '~/site/ventas'

// LA MESA CON LA CUENTA (P03): qué hay sobre ella y dónde. Sin 3D, para que la versión ligera no lo baje.

/** Lo que cae al pie de la cuenta, según lo que se decide. */
export type Escena = Readonly<{
  /** El precio de la carta. */
  precio?: boolean
  gafete?: Gafete
  /** La propina, en centavos: cae en monedas. */
  propina?: number
  formas?: readonly FormaDePago[]
}>
export type Gafete = 'Mesero' | 'Caja'
/** El color del gafete de cada puesto, en la mesa y en su lista. */
export const GAFETES: Readonly<Record<Gafete | 'Gerencia', string>> = { Mesero: '#ffb23e', Caja: '#2f9f94', Gerencia: '#101b46' }

/** Las monedas, de la más grande a la más chica. */
export const DENOMINACIONES = [
  { valor: 1000, radio: 0.72, oro: true, caben: 6 },
  { valor: 500, radio: 0.64, oro: false, caben: 1 },
  { valor: 200, radio: 0.57, oro: false, caben: 2 },
  { valor: 100, radio: 0.5, oro: false, caben: 1 },
  { valor: 50, radio: 0.42, oro: true, caben: 1 },
] as const
/** Las que caben al pie. Una propina enorme se queda en las que caben; en el papel va completa. */
export const MAX_MONEDAS = 8

/** Con qué monedas se junta esa propina. Lo que no llega a cincuenta centavos no se dibuja. */
export function monedasDe(centavos: number): number[] {
  const salen: number[] = []
  let falta = centavos
  for (const { valor, caben } of DENOMINACIONES) {
    for (let n = 0; n < caben && falta >= valor && salen.length < MAX_MONEDAS; n++) {
      salen.push(valor)
      falta -= valor
    }
  }
  return salen
}

export type Lugar = Readonly<{ x: number; y: number; z: number }>
export const LUGARES = {
  precio: { x: 3.15, y: 0, z: 0.45 },
  gafete: { x: 3.1, y: 0, z: 0.55 },
  transferencia: { x: 2.75, y: 0, z: -0.2 },
  tarjeta: { x: 3.22, y: 0, z: 1.25 },
  efectivo: { x: 1.95, y: 0, z: 2.6 },
} as const satisfies Record<string, Lugar>
/** Con cuántas monedas cambia lo que se separan. */
export const MONTONES = [2, 4, MAX_MONEDAS] as const
/** Recargadas al pie de la tablita: primero las grandes. */
export const lugarDeMoneda = (i: number, cuantas: number): Lugar => ({ x: 2.2 + i * (cuantas > MONTONES[1] ? 0.42 : cuantas > MONTONES[0] ? 0.72 : 1.24), y: 0, z: 1.85 - i * 0.24 })

/** La mesa redonda, dónde va y su radio; y si la tablita es la baja, la del teléfono. */
export type Redonda = Readonly<{ x: number; z: number; r: number; baja?: true }>
/** Desde dónde se mira, y qué tan ancho tiene que verse. */
export type Vista = Readonly<{ centro: readonly [number, number, number]; desde: readonly [number, number, number]; cabe: number }>
/** Las tres formas de verla. `junta`: cuánto se arriman las cosas a la cuenta. */
export const FORMAS_DE_VER = {
  /** La mesa se sale por la orilla. */
  larga: { mesa: { x: 2.9, z: 0.5, r: 5.84 }, vista: { centro: [1.05, 2.42, 0], desde: [-5.7, 7.6, 24.2], cabe: 0.98 }, junta: 0 },
  /** La tableta de pie: la mesa chica, completa. */
  pie: { mesa: { x: 0.95, z: 0.15, r: 3.55 }, vista: { centro: [0.95, 2.3, 0], desde: [-4.8, 6.6, 25], cabe: 0.96 }, junta: 0 },
  /** El teléfono se acerca a los totales. */
  cerca: { mesa: { x: 0.82, z: -0.35, r: 3.35, baja: true }, vista: { centro: [0.8, 1.7, 0], desde: [-3.4, 4.6, 19.4], cabe: 1.2 }, junta: 0.24 },
} as const satisfies Record<string, { mesa: Redonda; vista: Vista; junta: number }>
export type FormaDeVer = keyof typeof FORMAS_DE_VER

/** La de la versión ligera, de frente. `corta`: la del teléfono. */
export type Corte = 'larga' | 'corta'
export const DE_FRENTE: Readonly<Record<Corte, { lienzo: readonly [number, number]; mesa: Redonda; vista: Vista }>> = {
  larga: { lienzo: [1180, 1260], mesa: FORMAS_DE_VER.pie.mesa, vista: { centro: [0.95, 2.3, 0], desde: [0, 6.6, 26], cabe: 0.94 } },
  corta: { lienzo: [1180, 980], mesa: FORMAS_DE_VER.cerca.mesa, vista: { centro: [0.8, 1.7, 0], desde: [0, 4.9, 20.3], cabe: 1.2 } },
}

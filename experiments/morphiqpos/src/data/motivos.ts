import { MOTIVOS_CANCELAR, MOTIVOS_CORTESIA, MOTIVOS_DESCUENTO } from './caja'

// LOS MOTIVOS DE SIEMPRE (P09): los que trae un negocio que todavía no ha puesto los suyos, el más usado primero.

export type ParaQue = 'merma' | 'cancelar' | 'descuento' | 'cortesia'
/** `veces`: cuántas este mes. Nulo: no se sabe. */
export type MotivoDelNegocio = Readonly<{ id: string; nombre: string; veces: number | null }>

const motivos = (nombres: readonly string[], veces: readonly number[]) =>
  nombres
    .map((nombre, i) => ({ id: nombre.toLowerCase(), nombre, veces: veces[i] ?? 0 }))
    .sort((a, b) => b.veces - a.veces) as readonly MotivoDelNegocio[]

export const MOTIVOS_DE_SIEMPRE: Readonly<Record<ParaQue, readonly MotivoDelNegocio[]>> = {
  merma: motivos(['Se echó a perder', 'Se cayó o se rompió', 'Salió mal de cocina', 'Degustación'], [11, 6, 4, 2]),
  cancelar: motivos(MOTIVOS_CANCELAR, [6, 8, 3, 2]),
  descuento: motivos(MOTIVOS_DESCUENTO, [6, 9, 5, 3, 0]),
  cortesia: motivos(MOTIVOS_CORTESIA, [7, 3, 4, 0]),
}

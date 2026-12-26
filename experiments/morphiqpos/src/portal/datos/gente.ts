import type { Categoria } from '~/data/menu'

/** Los colores de quienes se sientan, por orden de llegada: los seis de la carta. */
export const COLORES: readonly Categoria[] = ['mar', 'brasa', 'postres', 'bebidas', 'entradas', 'tacos']
/** El de quien llegó en ese lugar (desde 1). Es el mismo en su teléfono y en el punto de venta. */
export const colorDe = (numero: number): Categoria => COLORES[(Math.max(1, numero) - 1) % COLORES.length]

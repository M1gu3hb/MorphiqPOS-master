import { comoSeDice } from '~/data/dicho'
import { loDe, type Cocina } from '~/data/estaciones'
import type { Dibujo } from '~/data/menu'
import { MENU } from '~/data/menus'

// La comanda de muestra del pase: lo que se cuelga del riel al configurar la cocina.

/** La comanda de muestra: la mesa 7 pidió algo de cada parte de la carta. */
type LoPedido = Readonly<Record<Dibujo, { cuantos: number; corto: string; /** Como se oye, si no es igual. */ dicho?: string }>>
const DE_FABRICA: LoPedido = {
  entradas: { cuantos: 1, corto: 'Guacamole' },
  brasa: { cuantos: 1, corto: 'Arrachera' },
  mar: { cuantos: 1, corto: 'Aguachile' },
  tacos: { cuantos: 2, corto: 'Tacos de rib eye' },
  postres: { cuantos: 1, corto: 'Flan de cajeta' },
  bebidas: { cuantos: 2, corto: 'Aguas jamaica', dicho: 'Agua de jamaica' },
}
export const PEDIDO: LoPedido = MENU ? (Object.fromEntries(Object.entries(MENU.pase).map(([k, p]) => [k, { cuantos: DE_FABRICA[k as Dibujo].cuantos, ...p }])) as LoPedido) : DE_FABRICA
/** Las que se ven en la regla: a qué minuto va cada una. */
export const EN_LA_REGLA = [
  { id: 't1', mesa: 4, minuto: 4, dice: '4:20', de: 'tacos', caliente: true },
  { id: 't2', mesa: 7, minuto: 11, dice: '11:05', de: 'brasa', caliente: true },
  { id: 't3', mesa: 12, minuto: 18, dice: '18:30', de: 'bebidas', caliente: false },
  { id: 't4', mesa: 2, minuto: 25, dice: '25:10', de: 'postres', caliente: false },
] as const satisfies readonly { id: string; mesa: number; minuto: number; dice: string; de: Dibujo; caliente: boolean }[]

/** Qué tan vieja se ve: de 0 a 1 va bien, de 1 a 2 hay que apurarla, de 2 a 3 va atrasada. Sigue a los minutos sin brincos. */
export function edadDe(minuto: number, c: Pick<Cocina, 'ambar' | 'roja'>): number {
  if (minuto < c.ambar) return (minuto / c.ambar) * 0.7
  if (minuto < c.roja) return 1 + ((minuto - c.ambar) / (c.roja - c.ambar)) * 0.7
  return 2 + Math.min(1, (minuto - c.roja) / 14)
}
/** Lo que se oye al llegar la comanda. */
export const frase = (c: Cocina, id: string) => comoSeDice('Mesa 7', loDe(c, id).map((k) => ({ cuantos: PEDIDO[k].cuantos, nombre: PEDIDO[k].dicho ?? PEDIDO[k].corto })))

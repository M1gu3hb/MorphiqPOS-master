import { bolsaDe, esDeLlevar } from '~/data/llevar'

import { nombreDeMesa } from './sesion'

// Cómo se dice una mesa dentro de una frase. Con nombre propio va tal cual y sin artículo: «Privado pidió la cuenta»,
// «Regresar la comanda de Privado». Sin él, como siempre: «la mesa 4». Sola, en un título, es `nombreDeMesa`.

const conNumero = (n: number, sin: string) => {
  const dice = nombreDeMesa(n)
  return dice === `Mesa ${n}` ? sin : dice
}
/** «la mesa 4» o «Privado». */
export const laMesa = (n: number): string => (esDeLlevar(n) ? `la bolsa ${bolsaDe(n)}` : conNumero(n, `la mesa ${n}`))
/** «mesa 4» o «Privado». */
export const mesaEnFrase = (n: number): string => (esDeLlevar(n) ? `bolsa ${bolsaDe(n)}` : conNumero(n, `mesa ${n}`))
/** Al empezar una frase: «La mesa 4» o «Privado». */
export const LaMesa = (n: number): string => (esDeLlevar(n) ? `La bolsa ${bolsaDe(n)}` : conNumero(n, `La mesa ${n}`))

/** Lo que se guarda al cobrar: sólo si la mesa tiene nombre propio. */
export const lugarDe = (n: number): { lugar?: string } => {
  const dice = nombreDeMesa(n)
  return dice === `Mesa ${n}` ? {} : { lugar: dice }
}

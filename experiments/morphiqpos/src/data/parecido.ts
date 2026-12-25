import type { Categoria } from './menu'

// QUÉ DIBUJO LE TOCA A ALGO DE LA CARTA DE VERDAD. La pantalla tiene seis dibujos, uno por parte de la carta de ejemplo; el motor
// manda nombres, no dibujos. Por el nombre se escoge el que más se le parece. Es sólo adorno: el nombre siempre va escrito.

const PALABRAS: readonly (readonly [Categoria, RegExp])[] = [
  ['bebidas', /bebida|agua|refresco|soda|jugo|caf[eé]|\bt[eé]\b|limonada|naranjada|cerveza|vino|mezcal|tequila|margarita|c[oó]ctel|barra|malteada|licuado|smoothie/i],
  ['postres', /postre|flan|pastel|helado|nieve|churro|pay\b|galleta|brownie|crepa|dulce/i],
  ['tacos', /taco|quesadilla|burrito|gringa|torta|hamburguesa|s[aá]ndwich|tostada|wrap|enchilada/i],
  ['mar', /\bmar\b|marisco|pescado|camar[oó]n|ceviche|aguachile|at[uú]n|salm[oó]n|pulpo|ostion|sushi/i],
  ['brasa', /brasa|parrilla|carne|corte|arrachera|rib ?eye|costilla|pollo|res\b|asad|fuerte|chuleta|alitas/i],
]
/** Una vianda es para dibujar la bolsa: lo que va adentro. */
export const DE_EJEMPLO: Readonly<Record<Categoria, string>> = { entradas: 'guacamole', brasa: 'arrachera', mar: 'aguachile', tacos: 'taco-ribeye', postres: 'flan', bebidas: 'jamaica' }
export const aQueSeParece = (nombre: string): Categoria => PALABRAS.find(([, dice]) => dice.test(nombre))?.[0] ?? 'entradas'

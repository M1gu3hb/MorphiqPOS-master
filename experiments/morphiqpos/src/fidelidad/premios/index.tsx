import { useId } from 'react'

import { Luz, Sombra, type Dibujo } from './base'
import { agua, cerveza, copa } from './bebidas'
import { cafe, helado, pan, postre } from './dulces'
import { campana, hamburguesa, pizza, plato, taco } from './salados'

// EL PREMIO, dibujado. Sale solo de cómo lo llamó el negocio; la comida que no tiene dibujo propio va servida y tapada; lo que no se
// reconoce es un regalo.

const regalo: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={42} />
    <defs>
      <Luz id={`${id}c`} tipo="h" de={['#a51d2c', [0.3, '#e0475a'], [1, '#8a1422']]} />
      <Luz id={`${id}l`} tipo="h" de={['#d99a2b', [0.4, '#ffe29a'], [1, '#c07f18']]} />
    </defs>
    <path d="M16 48H84V86C84 90 82 92 78 92H22C18 92 16 90 16 86Z" fill={`url(#${id}c)`} />
    <path d="M42 48H58V92H42Z" fill={`url(#${id}l)`} />
    <path d="M10 34C10 31 12 30 15 30H85C88 30 90 31 90 34V46C90 49 88 50 85 50H15C12 50 10 49 10 46Z" fill="#d23a4d" /><path d="M41 30H59V50H41Z" fill={`url(#${id}l)`} /><path d="M12 33H88" stroke="#fff" strokeWidth="1.6" opacity=".45" strokeLinecap="round" />
    <path d="M50 30C38 30 20 26 22 15C24 5 42 10 50 30C58 10 76 5 78 15C80 26 62 30 50 30Z" fill={`url(#${id}l)`} /><path d="M46 26C40 18 31 13 29 17C28 22 38 26 46 26ZM54 26C60 18 69 13 71 17C72 22 62 26 54 26Z" fill="#a5640f" opacity=".55" />
  </g>
)
const rebaja: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={32} />
    <defs>
      <Luz id={`${id}e`} tipo="r" de={['#ffe7a6', '#f0b13a', '#c07a14']} />
    </defs>
    <g transform="rotate(-12 50 50)">
      <path d="M22 34L50 10L78 34V82C78 87 75 90 70 90H30C25 90 22 87 22 82Z" fill={`url(#${id}e)`} />
      <circle cx="50" cy="28" r="5" fill="#6b3f06" />
      <path d="M50 28C46 16 34 8 24 12" stroke="#7d2320" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="39" cy="52" r="7" fill="none" stroke="#6b3f06" strokeWidth="5" /><circle cx="61" cy="72" r="7" fill="none" stroke="#6b3f06" strokeWidth="5" /><path d="M63 48L37 77" stroke="#6b3f06" strokeWidth="5" strokeLinecap="round" />
    </g>
  </g>
)
export const DIBUJOS = { cafe, postre, pan, helado, taco, hamburguesa, pizza, plato, campana, copa, cerveza, agua, regalo, rebaja } as const
export type DibujoId = keyof typeof DIBUJOS
const DICE: readonly (readonly [DibujoId, RegExp])[] = [
  ['rebaja', /%|descuento|rebaja|\$\s*\d|gratis en|vale por/],
  ['campana', /(^| )(cena|comida|buffet|men[uú])( |$)/],
  ['cafe', /caf[eé]|latte|capuch|cappu|espres|americano|chocolate caliente|(^| )t[eé]( |$)|atole|champurrado/],
  ['helado', /helado|nieve|paleta|gelato|malteada/],
  ['pan', /pan |pan$|concha|cuerno|croissant|bolillo|dona|galleta|muffin|rol\b/],
  // El dibujo es un flan: a lo dulce que no se le parece no le toca.
  ['postre', /postre|flan|gelatina|panna cotta|jericalla/],
  ['taco', /taco|gringa|quesadilla|tostada|sope|gordita|burrito|huarache|tlayuda|flauta|enchilada/],
  ['hamburguesa', /hamburgues|burger|torta|s[aá]ndwich|hot ?dog/],
  ['pizza', /pizza|calzone/],
  ['cerveza', /cerveza|chela|michelada|clamato|tarro/],
  ['copa', /margarita|mezcal|tequila|c[oó]ctel|coctel|copa|vino|trago|shot|mojito|carajillo|gin|sangr[ií]a/],
  ['agua', /agua|refresco|soda|jugo|limonada|naranjada|smoothie|bebida|jamaica|horchata/],
  ['plato', /sopa|caldo|pozole|ramen|consom|crema de|menudo|birria|ensalada|ceviche|aguachile|guacamole|mole/],
  ['campana', /churro|pastel|(^| )pay( |$)|cheesecake|tarta|arroz con leche|brownie|crepa|entrada|guarnici|platillo|plato|desayuno|orden|botana|alitas|papas|tabla|queso|costilla|carne|arrachera|cortes?( |$)|pollo|pasta|pescado|camar[oó]n|pulpo|sushi|carnitas|barbacoa|chilaquiles|huevos/],
]
export const dibujoDe = (nombre: string): DibujoId => DICE.find(([, d]) => d.test(nombre.toLowerCase()))?.[0] ?? 'regalo'

/** El premio de cuerpo entero. Es adorno: su nombre va escrito al lado. */
export function Premio({ nombre, className }: { nombre: string; className?: string }) {
  const id = useId().replace(/[^\w]/g, '')
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      {DIBUJOS[dibujoDe(nombre)]({ id })}
    </svg>
  )
}

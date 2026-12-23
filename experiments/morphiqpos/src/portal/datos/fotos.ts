import type { FotoPlatillo } from './tipos'

// Las fotos de muestra, cada una con su crédito: son de Wikimedia Commons y su licencia pide decir de quién son. El platillo
// que no está aquí no tiene foto. Las de verdad las subirá el negocio, con las mismas cuatro versiones.

const CREDITOS: Record<string, FotoPlatillo['credito']> = {
  esquites: { autor: 'Alondrapr', licencia: 'CC BY-SA 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Traditional_%22esquites%22.jpg' },
  guacamole: { autor: 'Bernard DUPONT', licencia: 'CC BY-SA 2.0', fuente: 'https://commons.wikimedia.org/wiki/File:Guacamole_with_Tortilla_Chips_-_Colonial_Quarter,_Campeche.jpg' },
  queso: { autor: 'MX', licencia: 'CC BY-SA 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Queso_fundido_con_chorizo_-_Puebla.jpg' },
  sopa: { autor: 'Wikiwrimo', licencia: 'CC BY-SA 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Tortilla_Soup.jpg' },
  arrachera: { autor: 'Michael C. Berch / MCB at en.wikipedia', licencia: 'CC BY-SA 2.5', fuente: 'https://commons.wikimedia.org/wiki/File:Hanger-steak-cooked-MCB.jpg' },
  pollo: { autor: 'Ovruni', licencia: 'CC BY-SA 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Pollo_a_la_Plancha.jpg' },
  pulpo: { autor: 'Daderot', licencia: 'CC0 1.0', fuente: 'https://commons.wikimedia.org/wiki/File:Grilled_octopus_with_potatoes_and_chorizo_-_Cambridge,_MA.jpg' },
  'taco-ribeye': { autor: 'T.Tseng', licencia: 'CC BY 2.0', fuente: 'https://commons.wikimedia.org/wiki/File:Tacos_de_Arrachera.jpg' },
  'taco-hongos': { autor: 'T.Tseng', licencia: 'CC BY 2.0', fuente: 'https://commons.wikimedia.org/wiki/File:Tacos_al_pastor,_taco_de_panza.jpg' },
  'taco-camaron': { autor: 'Missvain', licencia: 'CC BY 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Shrimp_tacos_at_Casa_Del_Sol_-_2021-08-24_-_Sarah_Stierch.jpg' },
  flan: { autor: 'Cary Bass', licencia: 'CC BY-SA 2.5', fuente: 'https://commons.wikimedia.org/wiki/File:Homemade_Flan.jpg' },
  churros: { autor: 'mike from New York, NY, US', licencia: 'CC BY-SA 2.0', fuente: 'https://commons.wikimedia.org/wiki/File:Churros_con_chocolate_Mexico_(32539051653).jpg' },
  jamaica: { autor: 'City Foodsters', licencia: 'CC BY 2.0', fuente: 'https://commons.wikimedia.org/wiki/File:Agua_Fresca_-_Jamaica_(11380609434).jpg' },
  cerveza: { autor: 'AxtImHause', licencia: 'CC BY 4.0', fuente: 'https://commons.wikimedia.org/wiki/File:Glass_beer_mug_full.jpg' },
}
const DE = '/morphiqpos/assets/platillos/'

export const fotoDe = (id: string): FotoPlatillo | undefined => (Object.hasOwn(CREDITOS, id) ? { chica: `${DE}${id}-480.webp`, grande: `${DE}${id}-800.webp`, dia: `${DE}${id}-dia.webp`, noche: `${DE}${id}-noche.webp`, credito: CREDITOS[id] } : undefined)

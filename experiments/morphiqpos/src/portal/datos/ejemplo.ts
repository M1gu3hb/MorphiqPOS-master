import { GRUPOS, type Opciones } from '~/data/menu'
import { deMuestra, opcionesDeMuestra } from '~/data/menus'

import { cartaDelMenu, opcionesLimpias, precioDe } from './carta'
import { inicialDe } from './esquema'
import { mesaNueva } from './reglas'
import type { Estado, LineaGuardada, PersonaGuardada } from './tipos'

// La mesa de la lámina: Vale, Santi, Rocío y un teléfono sin nombre, juntando su pedido en la mesa 5.

export const MESA_DE_LA_LAMINA = 5
/** Las mesas que tiene ese restaurante (SALON_INICIAL en data/salon.ts, que aquí no se carga). Una prueba cuida que coincidan. */
export const MESAS_DE_MUESTRA = 22
/** El restaurante de muestra, mientras «El negocio» no tenga el suyo. */
export const CASA = { nombre: 'Tizne', lugar: 'Roma Norte' }

const persona = (id: string, nombre: string, cat: PersonaGuardada['cat'], silla: number): Omit<PersonaGuardada, 'toco'> => ({ id, nombre, inicial: inicialDe(nombre), cat, silla })
const GENTE = [persona('yo', 'Vale', 'mar', 4), persona('santi', 'Santi', 'brasa', 0), persona('rocio', 'Rocío', 'postres', 2), persona('cuatro', 'Teléfono 4', 'bebidas', 3)]
const LLEVAN: readonly [id: string, de: string, platillo: string, cantidad: number, opciones?: Opciones][] = [
  ['a1', 'yo', 'aguachile', 1, { picante: ['bravo'] }],
  ['a2', 'yo', 'jamaica', 1],
  ['b1', 'santi', 'ribeye', 1, { termino: ['tres'], extras: ['aguacate'] }],
  ['b2', 'santi', 'cerveza', 2],
  ['c1', 'rocio', 'esquites', 1, { sin: ['lacteos'] }],
  ['c2', 'rocio', 'taco-hongos', 1],
  ['d1', 'cuatro', 'mezcal', 1],
]

export function mesaDeLaLamina({ ahora, visita }: { ahora: number; visita: string }): Estado {
  const carta = cartaDelMenu()
  // En la carta de un negocio no están los de la lámina: cada quien pide de la suya.
  const hay = carta.filter((p) => !p.agotado && !p.peso)
  const lineas = LLEVAN.flatMap(([id, de, deFabrica, cantidad, o = {}], i): LineaGuardada[] => {
    const platillo = deMuestra(deFabrica)
    const p = carta.find((x) => x.id === platillo) ?? hay[i % hay.length]
    if (!p) return []
    const opciones = opcionesLimpias(p, opcionesDeMuestra({ ...p, grupos: p.grupos?.map((g) => g.id), peso: undefined, foto: undefined }, o, GRUPOS) ?? {})
    return [{ id, de, platillo: p.id, cantidad, opciones, precio: precioDe(p, opciones) }]
  })
  return { ...mesaNueva({ n: MESA_DE_LA_LAMINA, ahora, visita, sillas: 6, mesero: 'Itzel' }), personas: GENTE.map((p) => ({ ...p, toco: ahora })), lineas }
}

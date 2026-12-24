import * as T from 'three'

import { alumbra, mesaRedonda } from './cuenta'
import type { Redonda } from './cuenta-lugares'
import { PANTALLA } from './bascula-pintada'
import { Taller } from './taller'

// LA BÁSCULA (P09): la de cocina, con su plato de acero y su pantalla al frente. Está en la misma mesa que la cuenta de Ventas.

/** De la mesa a donde va el plato. */
export const ALTA = 1.18
const ANCHO_PANTALLA = 3.1

export type Bascula = Readonly<{ taller: Taller; /** Lo que baja con el peso. */ plato: T.Group; pantalla: T.CanvasTexture }>

export function armarBascula(noche: boolean, mesa: Redonda, x: number): Bascula {
  const t = new Taller(noche)
  mesaRedonda(t, mesa)
  t.sombra(x, 0.006, 0.3, 6.4, 4.6, 0.55)
  let plato: T.Group | undefined
  const pantalla = t.tela(PANTALLA.ancho, PANTALLA.alto, () => {})
  t.dentro(x, 0, 0, () => {
    const cuerpo = t.material('#fbfaf7', { roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.3 })
    for (const a of [-1, 1]) for (const b of [-1, 1]) t.tubo(0.2, 0.24, 0.16, '#2a2530', a * 1.75, 0.08, b * 1.1)
    t.caja(4.5, ALTA - 0.12, 3.2, 0.3, cuerpo, 0, 0.12 + (ALTA - 0.12) / 2, 0)
    t.caja(ANCHO_PANTALLA + 0.22, 0.98, 0.1, 0.05, t.material('#15111d', { roughness: 0.3, clearcoat: 0.8 }), 0, 0.65, 1.58)
    t.lamina(ANCHO_PANTALLA, (ANCHO_PANTALLA * PANTALLA.alto) / PANTALLA.ancho, new T.MeshBasicMaterial({ map: pantalla, toneMapped: false }), 0, 0.65, 1.636)
    const acero = t.material('#dfe3e9', { metalness: 0.75, roughness: 0.27, clearcoat: 0.2 })
    plato = t.dentro(0, ALTA, 0, () => {
      t.tubo(0.5, 0.62, 0.3, '#2a2530', 0, 0.02, 0)
      t.caja(4.3, 0.13, 3.04, 0.06, acero, 0, 0.2, 0)
    })
  })
  alumbra(t)
  return { taller: t, plato: plato!, pantalla }
}
/** De la orilla de arriba del cuerpo a donde se apoya lo que se pesa. */
export const SOBRE_EL_PLATO = 0.27

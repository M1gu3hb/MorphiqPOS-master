import { useSyncExternalStore } from 'react'

import { cartaViva, ponerCarta, type Categoria, type Platillo } from '~/data/menu'

// La carta del turno. Es la misma para todos: cocina agota un platillo y el mesero lo ve apagado al instante; la
// dueña cambia un precio en «Negocio» y la carta de «Tomar orden» ya lo trae. Vive en memoria, como el turno.

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
function poner(c: readonly Platillo[]) {
  ponerCarta(c)
  oyentes.forEach((o) => o())
}
const cambiar = (id: string, cambio: Partial<Platillo>) => poner(cartaViva().map((p) => (p.id === id ? { ...p, ...cambio } : p)))

/** La carta entera, con lo dado de baja: quien la pinta decide qué enseña. */
export const useCarta = () => useSyncExternalStore(suscribir, cartaViva)
/** Lo que se puede pedir hoy: lo que sigue en la carta. */
export const enCarta = (c: readonly Platillo[]) => c.filter((p) => !p.baja)

/** Se acabó (o volvió a haber). */
export const agotar = (id: string, agotado: boolean) => cambiar(id, { agotado: agotado || undefined })
export const ponerPrecio = (id: string, precio: number) => cambiar(id, { precio })
/** Sale de la carta sin borrarse: las cuentas abiertas que lo traen lo siguen cobrando. */
export const darDeBaja = (id: string, baja: boolean) => cambiar(id, { baja: baja || undefined })

let serie = 0
/** Un platillo nuevo, al final de su sección. Devuelve su id. */
export function darDeAlta(p: { nombre: string; categoria: Categoria; precio: number; nota: string }) {
  const id = `nuevo-${++serie}`
  poner([...cartaViva(), { ...p, id, marcas: ['nuevo'] }])
  return id
}

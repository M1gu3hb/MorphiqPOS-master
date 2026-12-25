import { useSyncExternalStore } from 'react'

import { acomodar } from '~/data/carta-editar'
import { cartaViva, GRUPOS, ponerCarta, ponerOpciones, type Categoria, type DondeSeVe, type Grupo, type GrupoId, type Platillo } from '~/data/menu'

// La carta del turno. Es la misma para todos: cocina agota un platillo y el mesero lo ve apagado al instante; la
// dueña cambia un precio en «Negocio» y la carta de «Tomar orden» ya lo trae. Vive en memoria, como el turno.

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Sólo con el motor: la que manda el servidor. */
export const ponerCartaDelMotor = (c: readonly Platillo[]) => poner(c)
function poner(c: readonly Platillo[]) {
  ponerCarta(c)
  oyentes.forEach((o) => o())
}
const cambiar = (id: string, cambio: Partial<Platillo>) => poner(cartaViva().map((p) => (p.id === id ? { ...p, ...cambio } : p)))

/** La carta entera, con lo dado de baja: quien la pinta decide qué enseña. */
export const useCarta = () => useSyncExternalStore(suscribir, cartaViva)
/** Lo que se puede pedir hoy desde ahí: lo que sigue en la carta y no se escondió. */
export const enCarta = (c: readonly Platillo[], donde: DondeSeVe = 'orden') => c.filter((p) => !p.baja && !p.oculto?.includes(donde))

/** Cambia un platillo y devuelve cómo deshacerlo. Deshacer sólo regresa esos datos: lo que se cambió después se queda. */
export function editar(id: string, cambio: Partial<Omit<Platillo, 'id'>>) {
  const p = cartaViva().find((x) => x.id === id)
  const antes = Object.fromEntries(Object.keys(cambio).map((k) => [k, p?.[k as keyof Platillo]])) as Partial<Platillo>
  cambiar(id, cambio)
  return () => cambiar(id, antes)
}
/** Se acabó (o volvió a haber). */
export const agotar = (id: string, agotado: boolean) => cambiar(id, { agotado: agotado || undefined })
export const ponerPrecio = (id: string, precio: number) => cambiar(id, { precio })
/** Sale de la carta sin borrarse: las cuentas abiertas que lo traen lo siguen cobrando. */
export const darDeBaja = (id: string, baja: boolean) => cambiar(id, { baja: baja || undefined })

/** Varios precios de una vez. Devuelve cómo deshacerlos: el que alguien cambió después se queda como lo puso. */
export function ponerPrecios(precios: ReadonlyMap<string, number>) {
  const antes = new Map(cartaViva().filter((p) => precios.has(p.id)).map((p) => [p.id, p.precio]))
  const pon = (m: ReadonlyMap<string, number>) => poner(cartaViva().map((p) => (m.has(p.id) ? { ...p, precio: m.get(p.id)! } : p)))
  pon(precios)
  return () => pon(new Map(cartaViva().flatMap((p) => (antes.has(p.id) && p.precio === precios.get(p.id) ? [[p.id, antes.get(p.id)!] as const] : []))))
}
/** Lo acomoda antes de otro de su sección, o al final. Devuelve cómo deshacerlo. */
export function mover(id: string, antesDe: string | null) {
  const c = cartaViva()
  const sigue = c.slice(c.findIndex((p) => p.id === id) + 1).find((p) => p.categoria === c.find((x) => x.id === id)?.categoria)?.id ?? null
  poner(acomodar(c, id, antesDe))
  return () => poner(acomodar(cartaViva(), id, sigue))
}
export function verEn(id: string, donde: DondeSeVe, seVe: boolean) {
  const oculto = (cartaViva().find((p) => p.id === id)?.oculto ?? []).filter((d) => d !== donde)
  const queda = seVe ? oculto : [...oculto, donde]
  return editar(id, { oculto: queda.length ? queda : undefined })
}
/** Cambia unas opciones para todos los platillos que las usan. Devuelve cómo deshacerlo. */
export function ponerGrupo(id: GrupoId, g: Grupo) {
  const antes = GRUPOS[id]
  const pon = (x: Grupo) => {
    ponerOpciones(id, x)
    // La carta es otra: quien pinta precios con extras se entera.
    poner([...cartaViva()])
  }
  pon(g)
  return () => pon(antes)
}

let serie = 0
/** Un platillo nuevo, al final de su sección. Devuelve su id. */
export function darDeAlta(p: { nombre: string; categoria: Categoria; precio: number; nota: string }) {
  const id = `nuevo-${++serie}`
  poner([...cartaViva(), { ...p, id, marcas: ['nuevo'] }])
  return id
}

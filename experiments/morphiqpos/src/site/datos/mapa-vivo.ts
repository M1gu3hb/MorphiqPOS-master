import type { Salon } from '@morphiqpos/contracts'

import type { Mapa } from '~/data/mapa'
import { mapaDelMotor } from '~/data/mapa-del-motor'

import { esBarra, traducirSalon } from './traducir'

// CÓMO ESTÁ EL MAPA AHORA, con el motor: lo último que dijo el servidor o, mientras se guarda un cambio de aquí, lo que se está
// editando. Llega por dos lados (con las mesas, cada pocos segundos, y con el mapa, al guardar): vale lo que se pidió después.
// Lo que se edita lo manda datos/guardar-mapa.ts.

/** Todas las peticiones de mesas y de mapa van numeradas: una respuesta vieja no tapa a una nueva. */
let pedidas = 0
export const turnoNuevo = () => ++pedidas

let ultimo: Readonly<{ turno: number; salon: Salon }> | null = null
let editado: Mapa | null = null
let piso = ''
let seccion = ''
/** El segundo de la lista de quien atiende es «Nadie todavía» (datos/traducir.ts). */
const NADIE = 1

/** Los dos últimos que se armaron: con lo mismo, el mismo. Cuesta, y casi nunca cambia. */
let armados: readonly Readonly<{ clave: string; mapa: Mapa }>[] = []
/** Lo que del salón es del mapa: ocupar una mesa no lo cambia. */
const claveDe = ({ pisos, zonas, mesas }: Salon) => JSON.stringify([pisos, zonas, mesas.map(({ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo }) => [id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo])])
export function armar(salon: Salon): Mapa {
  const clave = claveDe(salon)
  const hecho = armados.find((a) => a.clave === clave)
  if (hecho) return hecho.mapa
  piso ||= crypto.randomUUID()
  seccion ||= crypto.randomUUID()
  const vista = traducirSalon(salon, { ahora: 0, yo: '' })
  const numeros = new Map(vista.mesas.map((m) => [m.n, m]))
  const vistas = new Map([...vista.ids].map(([n, id]) => [id, numeros.get(n)!]))
  const mapa = mapaDelMotor(salon, { piso, seccion, nadie: NADIE, vistas, esBarra })
  armados = [{ clave, mapa }, ...armados].slice(0, 2)
  return mapa
}
/** Lo que se dibujó aquí ya está guardado: en este aparato se queda tal cual, sin que el plano se acomode por medio punto. */
export function quedoComo(mapa: Mapa) {
  if (!ultimo) return
  const clave = claveDe(ultimo.salon)
  armados = [{ clave, mapa }, ...armados.filter((a) => a.clave !== clave)].slice(0, 2)
}

export const llegoElMapa = (turno: number, salon: Salon) => {
  if (!ultimo || turno >= ultimo.turno) ultimo = { turno, salon }
}
/** Lo que dice el servidor, sin lo que se está editando. */
export const mapaDelServidor = (): Mapa | null => ultimo && armar(ultimo.salon)
export const mapaDeAhora = (): Mapa | null => editado ?? mapaDelServidor()
/** Lo que se cambió aquí y todavía no se sabe guardado. */
export const enEdicion = () => editado
export const editar = (m: Mapa | null) => void (editado = m)

/** Lo que datos/guardar-mapa.ts hace cuando empieza otra persona, y cuando el servidor vuelve a contestar. */
let quienGuarda = { olvida: () => {}, contesta: () => {} }
export const guardaElMapa = (q: typeof quienGuarda) => void (quienGuarda = q)
export const volvioAContestar = () => quienGuarda.contesta()
export function olvidarMapa() {
  ultimo = null
  editado = null
  quienGuarda.olvida()
}

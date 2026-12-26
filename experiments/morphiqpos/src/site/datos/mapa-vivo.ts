import type { Salon } from '@morphiqpos/contracts'

import type { Mapa } from '~/data/mapa'
import { mapaDelMotor } from '~/data/mapa-del-motor'
import { nombreLimpio } from '~/data/personal'
import { MESEROS, ponerMeseros } from '~/data/restaurante'

import { conEquipo, esBarra, traducirSalon } from './traducir'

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
const claveDe = ({ pisos, zonas, mesas }: Salon) => JSON.stringify([pisos, zonas.map(({ cerrada: _, ...z }) => z), mesas.map(({ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijo }) => [id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijo?.id, deFijo?.nombre])])
export function armar(salon: Salon): Mapa {
  const clave = claveDe(salon)
  const hecho = armados.find((a) => a.clave === clave)
  if (hecho) return hecho.mapa
  piso ||= crypto.randomUUID()
  seccion ||= crypto.randomUUID()
  const vista = traducirSalon(salon, { ahora: 0, yo: '' })
  const numeros = new Map(vista.mesas.map((m) => [m.n, m]))
  const vistas = new Map([...vista.ids].map(([n, id]) => [id, numeros.get(n)!]))
  // Quien tiene mesas de fijo puede no haber llegado todavía con el equipo: se le hace lugar por su nombre.
  ponerMeseros(conEquipo(MESEROS, salon.mesas.flatMap((m) => m.deFijo?.nombre ?? [])))
  const lugar = new Map(MESEROS.map((m, i) => [m.nadie ? '' : m.nombre, i]))
  const mapa = mapaDelMotor(salon, { piso, seccion, atiende: (m) => (m.deFijo ? (lugar.get(nombreLimpio(m.deFijo.nombre)) ?? NADIE) : NADIE), vistas, esBarra })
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
/** Lo que se ve: con lo que se está editando y las secciones cerradas. */
export function mapaDeAhora(): Mapa | null {
  const mapa = editado ?? mapaDelServidor()
  return mapa && conCerradas(mapa)
}
/** Lo que se cambió aquí y todavía no se sabe guardado. */
export const enEdicion = () => editado
export const editar = (m: Mapa | null) => void (editado = m)

// ─── Las secciones cerradas ─────────────────────────────────────────────────
// Cerrar una es de este turno y no del mapa: no se guarda con él, no cambia su versión y la cierra quien no lo dibuja
// (datos/secciones-vivas.ts). Aquí se le pone encima a lo que se ve, y se le quita a lo que se edita.

/** Las que se acaban de tocar y todavía no contesta el servidor: su id → cerrada. */
let tocadas: ReadonlyMap<string, boolean> = new Map()
export function tocarSeccion(id: string, cerrada: boolean | null) {
  const demas = [...tocadas].filter(([x]) => x !== id)
  tocadas = new Map(cerrada === null ? demas : [...demas, [id, cerrada]])
}
const estaCerrada = (id: string) => tocadas.get(id) ?? ultimo?.salon.zonas.find((z) => z.id === id)?.cerrada === true

let puestas = new WeakMap<Mapa, Readonly<{ cuales: string; mapa: Mapa }>>()
const deCual = new WeakMap<Mapa, Mapa>()
/** Con lo mismo, el mismo: las pantallas comparan por identidad. */
function conCerradas(mapa: Mapa): Mapa {
  const cuales = mapa.secciones.flatMap((x) => (estaCerrada(x.id) ? [x.id] : [])).join()
  if (!cuales) return mapa
  const hecho = puestas.get(mapa)
  if (hecho?.cuales === cuales) return hecho.mapa
  const nuevo: Mapa = { ...mapa, secciones: mapa.secciones.map((x) => (estaCerrada(x.id) ? { ...x, apagada: true } : x)) }
  puestas.set(mapa, { cuales, mapa: nuevo })
  deCual.set(nuevo, mapa)
  return nuevo
}
/** El mapa que se edita: lo cerrado no es de él. */
export const sinCerradas = (mapa: Mapa): Mapa => deCual.get(mapa) ?? mapa

/** Lo que datos/guardar-mapa.ts hace cuando empieza otra persona, y cuando el servidor vuelve a contestar. */
let quienGuarda = { olvida: () => {}, contesta: () => {} }
export const guardaElMapa = (q: typeof quienGuarda) => void (quienGuarda = q)
export const volvioAContestar = () => quienGuarda.contesta()
export function olvidarMapa() {
  ultimo = null
  editado = null
  armados = []
  tocadas = new Map()
  puestas = new WeakMap()
  quienGuarda.olvida()
}

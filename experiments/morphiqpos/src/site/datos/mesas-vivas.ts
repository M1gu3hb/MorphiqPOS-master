import type { Salon } from '@morphiqpos/contracts'

import type { Persona } from '~/data/personal'
import { MESEROS, ponerMeseros } from '~/data/restaurante'
import { ponerZonas } from '~/data/salon'

import { estado, latir, poner, VACIA } from './estado'
import { pedir } from './motor'
import { traducirSalon } from './traducir'

// LAS MESAS QUE MANDA EL MOTOR, puestas donde la pantalla las lee (datos/estado.ts). Aquí se piden y se ponen; cuándo se
// piden lo decide datos/vigia.ts. La última respuesta se guarda en la pestaña para pintar de inmediato al recargar.

const CLAVE = 'morphiqpos-salon'
/** `desfase`: lo que el reloj del servidor le lleva al de este aparato (ms). */
type Llegado = Readonly<{ de: string; salon: Salon; desfase: number }>

let yo: Persona | null = null
let llegado: Llegado | null = null
/** Lo último que se puso: si llega lo mismo, la pantalla ni se entera. */
let puesto = ''
let ids: ReadonlyMap<number, string> = new Map()

/** El id con que se le habla al motor de la mesa `n`. */
export const idDeMesa = (n: number) => ids.get(n)

/** Alguien empieza (entró, recargó o relevó a quien estaba): nada de lo de antes; si acaba de recargar, lo que recuerda la pestaña. */
export function empezarSalon(persona: Persona) {
  yo = persona
  llegado = null
  puesto = ''
  ids = new Map()
  ponerMeseros(traducirSalon({ zonas: [], mesas: [] }, { ahora: 0, yo: persona.nombre }).meseros)
  poner(VACIA)
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Llegado | null
    if (v?.de !== persona.id) return
    llegado = v
    ponerLlegado()
  } catch {
    llegado = null // Lo guardado no se entiende: se espera a lo que conteste el servidor.
  }
}

/** Alguien sale: lo que esta pestaña recordaba del salón se va con él. */
export function olvidarSalon() {
  yo = null
  llegado = null
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Pide las mesas y, en cuanto `cuando` lo permita, las pone. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerMesas(cuando?: () => Promise<void>, sola = false) {
  const de = yo
  const { datos, hora } = await pedir<Salon>('mesas', {}, { sola })
  await cuando?.()
  // Mientras contestaba, salió o entró alguien más: esto ya no es suyo.
  if (!de || yo !== de) return
  llegado = { de: de.id, salon: datos, desfase: hora - Date.now() }
  ponerLlegado()
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(llegado))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}

function ponerLlegado(): boolean {
  if (!yo || !llegado) return false
  const t = traducirSalon(llegado.salon, { ahora: Date.now() + llegado.desfase, yo: yo.nombre, meseros: MESEROS })
  const nuevo = JSON.stringify([t.zonas, t.mesas, t.meseros])
  if (nuevo === puesto) return false
  puesto = nuevo
  ids = t.ids
  ponerZonas(t.zonas)
  ponerMeseros(t.meseros)
  // Lo que lleva cada cuenta llega sumado y sin su detalle: es justo lo que la pantalla llama `previo`.
  const previo = Object.fromEntries(t.mesas.map((m) => [m.n, m.consumo]))
  // La mesa con la que se está sigue; al empezar, o si la quitaron, la primera.
  const mesa = t.mesas.some((m) => m.n === estado.mesa) ? estado.mesa : (t.mesas[0]?.n ?? 0)
  poner({ ...estado, mesa, mesas: t.mesas, previo, sinMesas: t.mesas.length ? undefined : 'Este lugar todavía no tiene mesas dadas de alta.' })
  return true
}

/** Pasó un minuto: los de cada mesa y la hora de arriba avanzan aunque no haya llegado nada. */
export function pasoUnMinuto() {
  if (!ponerLlegado()) latir()
}

/** No se pueden ver (su puesto, su plan, su sucursal): lo dice el servidor. Las que ya estaban se quedan. */
export const noHayMesas = (porque: string) => poner({ ...estado, sinMesas: porque })

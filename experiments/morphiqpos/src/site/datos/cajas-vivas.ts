import type { CajasEnPantalla } from '@morphiqpos/contracts'

import type { Persona } from '~/data/personal'

import { nombreDeCaja, ponerCajasDelMotor } from '../cajas'
import { cajaDe, estado, poner } from './estado'
import { pedir } from './motor'
import { traducirCajas } from './traducir'

// LAS CAJAS QUE MANDA EL MOTOR, puestas donde la pantalla las lee: cuáles hay (site/cajas.ts) y cómo está cada una
// (datos/estado.ts). Igual que las mesas (datos/mesas-vivas.ts): cuándo se piden lo decide datos/vigia.ts, y la última
// respuesta se guarda en la pestaña para que al recargar no se vea cerrada una caja que está abierta.

const CLAVE = 'morphiqpos-caja-abierta'
type Llegado = Readonly<{ de: string; cajas: CajasEnPantalla }>

let yo: Persona | null = null
let llegado: Llegado | null = null
/** La que se tocó en «Abrir caja», mientras siga libre. */
let escogida: string | null = null
let puesto = ''
let lugares: ReadonlyMap<string, number> = new Map()

/** Alguien empieza: nada de lo de antes; si acaba de recargar, lo que recuerda la pestaña. Va después de `empezarSalon`, que deja todo vacío. */
export function empezarCajas(persona: Persona) {
  yo = persona
  llegado = null
  escogida = null
  puesto = ''
  lugares = new Map()
  ponerCajasDelMotor([], 0)
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Llegado | null
    if (v?.de !== persona.id) return
    llegado = v
    ponerLlegado()
  } catch {
    llegado = null // Lo guardado no se entiende: se espera a lo que conteste el servidor.
  }
}

export function olvidarCajas() {
  yo = null
  llegado = null
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Pide cómo están las cajas y, en cuanto `cuando` lo permita, las pone. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerCajas(cuando?: () => Promise<void>, sola = false) {
  const de = yo
  const turno = ++pedidas
  const { datos } = await pedir<CajasEnPantalla>('caja', {}, { sola })
  await cuando?.()
  // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
  if (!de || yo !== de || turno < puestas) return
  puestas = turno
  llegado = { de: de.id, cajas: datos }
  ponerLlegado()
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(llegado))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}
let pedidas = 0
let puestas = 0

function ponerLlegado() {
  if (!llegado) return
  const t = traducirCajas(llegado.cajas, { escogida })
  const nuevo = JSON.stringify([t.cajas, t.montoCentavos, t.aqui, [...t.estan]])
  if (nuevo === puesto) return
  puesto = nuevo
  lugares = t.lugares
  ponerCajasDelMotor(t.cajas, t.montoCentavos)
  const { [t.aqui ?? '']: suya, ...otras } = Object.fromEntries(t.estan)
  const { turno = null, turnoPrevio = null, fondoDejado = null, movimientos = [], delEquipo } = suya ?? {}
  poner({ ...estado, aqui: t.aqui, turno, turnoPrevio, fondoDejado, movimientos, delEquipo, otras, sinCajas: undefined })
}

/** Pone una debajo de la pantalla: una libre, o la que se quedó de otro día en este aparato. Sólo se ve aquí; no se le pide a nadie. */
export function escogerCaja(id: string) {
  escogida = id
  ponerLlegado()
}

/** La que se va a abrir, con el lugar con que la conoce el servidor. */
export function cajaPorAbrir() {
  const id = estado.aqui !== null && !cajaDe(estado, estado.aqui).turno ? estado.aqui : ''
  return { id, lugar: lugares.get(id), nombre: nombreDeCaja(id) }
}

/** No se pueden ver (su puesto, su sucursal): lo dice el servidor. */
export const noHayCajas = (porque: string) => poner({ ...estado, sinCajas: porque })

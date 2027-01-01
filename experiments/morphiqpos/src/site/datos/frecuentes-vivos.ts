import type { TarjetaEnServicio } from '@morphiqpos/contracts'

import type { Persona } from '~/data/personal'

import { frecuentesDelMotor, ponerFrecuentesDelMotor } from '../frecuentes'
import { alCambiarConexion, enLinea } from '../idavuelta'
import { personaActual } from '../persona'
import { FalloMotor, pedir } from './motor'

// ¿HAY TARJETA DE CLIENTE FRECUENTE, Y CÓMO SE VE? Cambia de vez en cuando, así que se pide al entrar, al volver a la pestaña después de un
// rato y cuando aquí mismo se cambió. Nada pregunta con reloj.

/** Volver a la pestaña antes de esto no vuelve a preguntar (ms). */
const UN_RATO = 5 * 60_000

let al = -Infinity
let turno = 0

/** Si no llega, se queda lo que se sabía y se vuelve a pedir en cuanto haya cómo. */
export async function traerFrecuentes(yo: Persona | null = personaActual()): Promise<void> {
  if (!yo || yo.rol === 'cocina') return
  const este = ++turno
  al = performance.now()
  try {
    const { datos } = await pedir<TarjetaEnServicio>('tarjeta-en-servicio', {}, { sola: true })
    if (este === turno) ponerFrecuentesDelMotor(datos)
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (este === turno) al = -Infinity
  }
}
const siToca = () => void (!document.hidden && enLinea() && performance.now() - al >= UN_RATO && traerFrecuentes())

let oye = false
/** Alguien entró, o ya estaba dentro al recargar. */
export function empezarFrecuentes(persona: Persona) {
  if (!oye) {
    oye = true
    document.addEventListener('visibilitychange', siToca)
    alCambiarConexion(siToca)
  }
  void traerFrecuentes(persona)
}
/** Salió: lo de este negocio no espera a quien siga. */
export function olvidarFrecuentes() {
  turno++
  al = performance.now()
  if (frecuentesDelMotor()) ponerFrecuentesDelMotor(null)
}

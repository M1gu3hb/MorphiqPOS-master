import type { PulsoEnPantalla } from '@morphiqpos/contracts'

import { creaCompas } from '~/data/compas'

import { llegoElPulso, porPreguntar } from './espejo'
import { FalloMotor, pedir, SERVIDOR } from './motor'

// EL PULSO: al empezar cada vuelta del vigía, todo lo que esa vuelta va a pedir se pregunta en una sola llamada, con la versión de lo
// que ya se tiene; el servidor contesta completo sólo lo que cambió. Lo que llega se queda en datos/espejo.ts y de ahí lo toma quien
// lo pide. Sin pulso (la primera vuelta, o si el servidor no lo conoce) cada cosa se pide sola, como siempre.

/** Si el pulso falla y lo demás no, cuánto se deja en paz (ms). */
const DESCANSA = 60_000
/** Con esto, el servidor no conoce el pulso o no lo entendió: lo demás sí lo puede contestar. */
const NO_LO_CONOCE: readonly string[] = ['NO_ENCONTRADO', 'ENTRADA_INVALIDA']

const compas = creaCompas(() => performance.now())
/** Cuánto falta para la siguiente vuelta (ms): todos los aparatos preguntan a la misma hora del servidor. */
export const faltaParaLaSiguiente = () => compas.falta()

/** La versión de lo que el negocio dice de sí mismo, como venía en el último. */
let delNegocio = ''
export const negocioEnElPulso = () => delNegocio

let hastaCuando = -Infinity
/** El servidor tropezó con el último. */
let tropezo = false

/**
 * Pregunta junto lo de esta vuelta. `true`: ya se contestó, y si alguien había tocado algo, ya contó como uso; lo que siga puede
 * decir que va solo. `false`: no había qué preguntar o no lo conoce, y cada cosa se pide por su lado. Lo demás lo resuelve el
 * vigía, que espera más para volver a preguntar: pedir cada cosa sería hacerle seis preguntas a quien no pudo con una.
 */
export async function pulsar(de: string, sola: boolean): Promise<boolean> {
  const salio = performance.now()
  const llegoAlla = compas.sale()
  if (salio < hastaCuando) return false
  const pide = porPreguntar(de)
  if (!pide.length) return false
  try {
    const { datos, hora } = await pedir<PulsoEnPantalla>('pulso', { pide }, { sola, seRepite: true })
    llegoAlla(Date.parse(datos.ahora))
    // En otra pestaña entró alguien más: lo que contestó es de esa persona.
    if (datos.de !== de) return false
    delNegocio = datos.negocio ?? ''
    llegoElPulso(pide, datos.van, { de, salio, hora, ahora: datos.ahora })
    tropezo = false
    return true
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    const otraVez = tropezo
    tropezo = e.codigo === SERVIDOR
    // Dos tropiezos seguidos: puede ser sólo del pulso, y en Cocina hay quien espera.
    if (!NO_LO_CONOCE.includes(e.codigo) && !(tropezo && otraVez)) throw e
    hastaCuando = performance.now() + DESCANSA
    return false
  }
}

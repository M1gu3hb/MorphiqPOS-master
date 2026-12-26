import type { CajaContada, CajaEnPantalla, CajasEnPantalla, CorteCompleto, DiaEnPantalla, PropinasEnPantalla } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { diaDe } from '~/data/cajas'
import type { Persona } from '~/data/personal'

import { idDeTrabajo } from '../idavuelta'
import { recordarPrevio, seCerroAqui, traerCajas } from './cajas-vivas'
import { estado } from './estado'
import { FalloMotor, pedir } from './motor'
import { sinLoQueSeCuenta, traducirPista, type DeLaCaja, type PistaDelMotor } from './traducir-corte'

// EL CORTE QUE MANDA EL MOTOR: cómo va la caja de este aparato y, cuando se firma, cómo quedó. Vive sólo en memoria, y sólo
// mientras la misma persona sigue dentro: nada de esto se escribe en el aparato. A quien cuenta a ciegas el servidor no le manda lo que
// debe haber, y lo demás que deje adivinarlo se suelta en cuanto llega (datos/traducir-corte.ts → `sinLoQueSeCuenta`).

export type CorteVivo = Readonly<{
  /** La caja abierta de este aparato. */
  suya: DeLaCaja | null
  /** La que se acaba de cerrar aquí, con su día. */
  cerrada: (DeLaCaja & Readonly<{ dia: DiaEnPantalla | null }>) | null
  /** Por qué no se puede ver, si el servidor dijo que no. */
  porque?: string
}>
const NADA: CorteVivo = { suya: null, cerrada: null }

let yo: Persona | null = null
let vivo = NADA
const oyentes = new Set<() => void>()
/** De qué caja es cada movimiento que ya se vio aquí: para deshacerlo hay que decirla. */
let deQueCaja = new Map<string, string>()

function poner(v: CorteVivo) {
  vivo = v
  oyentes.forEach((o) => o())
}
export const corteVivo = () => vivo
export const useCorteVivo = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, corteVivo)

/** Alguien empieza, o se va: de la persona de antes no queda nada. */
export function empezarCorte(persona: Persona | null) {
  yo = persona
  deQueCaja = new Map()
  poner(NADA)
}

let pedidas = 0
let puestas = 0

async function traerDe(cajaId: string, sola: boolean): Promise<DeLaCaja | null> {
  const [caja, completo, propinas] = await Promise.all([
    pedir<CajasEnPantalla>('caja', { cajaId }, { sola }),
    pedir<CorteCompleto>('corte-completo', { cajaId }, { sola }),
    pedir<PropinasEnPantalla>('propinas', { cajaId }, { sola }),
  ])
  const suya = caja.datos.caja
  if (!suya) return null
  suya.movimientos.forEach((m) => deQueCaja.set(m.id, cajaId))
  return { cajaId, completo: completo.datos, propinas: propinas.datos, ...sinLoQueSeCuenta(suya) }
}

/** Cómo va la caja de este aparato. `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. */
export async function traerCorte(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = yo
  const cajaId = estado.turno?.folio
  if (!de || cajaId === undefined) {
    if (vivo.suya) poner({ ...vivo, suya: null })
    return
  }
  const turno = ++pedidas
  try {
    const suya = await traerDe(cajaId, sola)
    await cuando?.()
    // Entró alguien más, cambió la caja, o ya se puso una que se pidió después: ésta es de antes.
    if (yo !== de || turno < puestas || estado.turno?.folio !== cajaId) return
    puestas = turno
    // La que se cerró aquí está abierta otra vez: la reabrieron en otro aparato.
    poner({ cerrada: vivo.cerrada?.cajaId === cajaId ? null : vivo.cerrada, suya })
  } catch (e) {
    if (e instanceof FalloMotor && yo === de && !vivo.suya) poner({ ...vivo, porque: e.message })
    throw e
  }
}

/** El día de trabajo de una caja: el que se abrió o, si abrió de madrugada, el de antes. Lo dice el servidor. */
async function suDia({ id, abiertaEn }: CajaEnPantalla): Promise<DiaEnPantalla | null> {
  const abrio = new Date(abiertaEn)
  for (const hace of [0, 1]) {
    const fecha = diaDe(new Date(abrio.getFullYear(), abrio.getMonth(), abrio.getDate() - hace))
    const { datos } = await pedir<DiaEnPantalla>('dia', { fecha })
    if (datos.cajas.some((c) => c.cajaId === id)) return datos
  }
  return null
}

/** Cómo quedó la que se cerró. El día no detiene al corte: si no llega, sólo no se enseña. */
export async function traerCerrada(cajaId: string): Promise<void> {
  const de = yo
  const suya = await traerDe(cajaId, false)
  if (!de || yo !== de || !suya?.caja.cierre) return
  const dia = await suDia(suya.caja).catch(() => null)
  if (yo !== de) return
  recordarPrevio(suya.caja)
  poner({ suya: vivo.suya?.cajaId === cajaId ? null : vivo.suya, cerrada: { ...suya, dia } })
}
/** Se deja la pantalla, o se reabrió: ese corte ya no es lo que se está viendo. */
export const soltarCerrada = () => vivo.cerrada && poner({ ...vivo, cerrada: null })

/** La que se está firmando. Si se recarga a la mitad, es la que recuerda la pestaña. */
let firma: string | undefined
export function alFirmar(cajaId: string) {
  firma = cajaId
  abierta = undefined
}
/** La que está abierta en este aparato, preguntada después de firmar. */
let abierta: string | undefined
/** Se firmó, y está abierta: la respuesta se había perdido y, mientras, alguien la reabrió. */
export const sigueAbierta = (cajaId: string) => abierta === cajaId
/** Después de firmar, haya pasado o no. Si pasó, cómo quedó; si no, cómo va. */
export async function trasFirmar() {
  const cajaId = firma ?? estado.turno?.folio
  firma = undefined
  await traerCajas()
  abierta = estado.turno?.folio
  if (cajaId !== undefined && seCerroAqui(cajaId)) await traerCerrada(cajaId)
  else await traerCorte()
}

/** Las cajas y su corte, después de mover dinero. */
export async function ponerAlDiaElCorte() {
  await traerCajas()
  await traerCorte()
}

/** De qué caja es un movimiento que se vio aquí. */
export const cajaDelMovimiento = (id: string) => deQueCaja.get(id)
/** El más nuevo que vale eso y todavía se puede deshacer: para el «Deshacer» de lo que se acaba de anotar. */
export function ultimoMovimiento(centavos: number, motivo: string) {
  const suyos = vivo.suya?.caja.movimientos.filter((m) => m.montoCentavos === centavos && m.motivo === motivo && !m.deshecho && m.deshaceId === null) ?? []
  return suyos.reduce<(typeof suyos)[number] | null>((a, m) => (a && a.hora > m.hora ? a : m), null)
}
/** Lo que esta caja lleva sacado sin PIN, en centavos. */
export const sacadoDelMotor = () => vivo.suya?.caja.sacadoSinPinCentavos ?? 0

/**
 * Qué vale justo la diferencia. Lo busca el servidor cada vez que quien cuenta se detiene; es una pregunta, no un gesto: si no llega, no se
 * enseña ninguna pista y se puede seguir.
 */
export async function buscarPistas(contadoCentavos: number): Promise<readonly PistaDelMotor[]> {
  const cajaId = vivo.suya?.cajaId
  if (cajaId === undefined) return []
  const { datos } = await pedir<CajaContada>('contar-caja', { cajaId, contadoCentavos }, { clave: crypto.randomUUID?.() ?? idDeTrabajo('conteo') })
  return datos.pistas.map(traducirPista)
}

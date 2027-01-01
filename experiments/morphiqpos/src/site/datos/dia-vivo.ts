import type { PreguntaDelPulso, PulsoEnPantalla, ReporteDePeriodo } from '@morphiqpos/contracts'
import { useEffect, useMemo, useSyncExternalStore } from 'react'

import type { ElDia } from '~/data/dia'

import { useNegocio } from '../negocio-vivo'
import { personaActual, usePersona } from '../persona'
import { estaAbierto } from './descanso'
import { recordar, vieneEnElPulso } from './espejo'
import { porQueNoLlego } from './fila'
import { elHorarioDeAqui } from './lugar'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { traducirDia, type LosReportes } from './traducir-dia'

// «EL DÍA» CON EL MOTOR: tres reportes, los mismos de «Negocio». El de hoy va en el pulso de cada vuelta, sin otra llamada, y el servidor sólo lo
// vuelve a leer si algo se cobró, se canceló o se devolvió; el de ayer y el de la semana casi no cambian: vienen al entrar, y al volver si ya
// llevan rato. Cada uno se pide por cuántos días hace, así que qué día es lo dice el servidor. Es dinero y lleva nombres: no se guarda en el
// aparato, y se olvida cuando entra otra persona.

const PIDE = {
  hoy: { desde: 0, hasta: 0, con: 'horas' },
  ayer: { desde: -1, hasta: -1, con: 'horas' },
  semana: { desde: -6, hasta: 0, con: 'costumbre' },
} as const
const TODOS = ['hoy', 'ayer', 'semana'] as const
/** Cada cuánto el de hoy, si no viene en el pulso (ms). */
const CADA = 60_000
/** Al volver a la pantalla, desde cuándo los otros dos ya son viejos (ms). */
const VIEJOS = 10 * 60_000

type Vivo = Readonly<{ reportes?: LosReportes; /** Por qué no llega. */ porque?: string }>
const NADA: Vivo = {}
let vivo = NADA
let deQuien: string | undefined
let alHoy = -Infinity
let alosDemas = -Infinity
let enCamino: Promise<void> | null = null

const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const loSuyo = () => (deQuien !== undefined && deQuien === personaActual()?.id ? vivo : NADA)
/** Lo mismo que ya se ve, y en el mismo minuto: de la hora salen el reloj y lo que falta por vender. */
const AL_MINUTO = 'AAAA-MM-DDTHH:MM'.length
const loQueDice = ({ reportes, porque }: Vivo) => JSON.stringify([reportes && { ...reportes, hoy: { ...reportes.hoy, ahora: reportes.hoy.ahora?.slice(0, AL_MINUTO) } }, porque])
const esLoQueSeVe = (v: Vivo) => loQueDice(v) === loQueDice(vivo)
function poner(v: Vivo) {
  if (esLoQueSeVe(v)) return
  vivo = v
  oyentes.forEach((o) => o())
}

const UN_DIA = 86_400_000
/** Los tres hablan del mismo día: a la hora en que cambia, el de hoy llega primero. */
const casan = ({ hoy, ayer, semana }: LosReportes) => semana.hasta === hoy.hasta && Date.parse(hoy.hasta) - Date.parse(ayer.hasta) === UN_DIA

/** Los tres en una sola llamada. */
async function losTres(sola: boolean): Promise<LosReportes | null> {
  const pide: readonly PreguntaDelPulso[] = TODOS.map((cual) => ({ accion: 'reporte', cuerpo: PIDE[cual] }))
  const { datos } = await pedir<PulsoEnPantalla>('pulso', { pide }, { sola })
  if (datos.de !== deQuien) return null
  const [hoy, ayer, semana] = datos.van.map((va) => {
    if ('error' in va) throw new FalloMotor(va.error.codigo, va.error.mensaje)
    return 'datos' in va ? (va.datos as ReporteDePeriodo) : undefined
  })
  // Desde aquí el de hoy va en el pulso de cada vuelta.
  recordar('reporte', PIDE.hoy)
  return hoy && ayer && semana ? { hoy, ayer, semana } : null
}

async function pedirlos(faltan: boolean, cuando: (() => Promise<void>) | undefined, sola: boolean): Promise<void> {
  const de = deQuien
  const antes = { alHoy, alosDemas }
  alHoy = performance.now()
  if (faltan) alosDemas = alHoy
  try {
    let reportes = faltan ? await losTres(sola) : { ...vivo.reportes!, hoy: (await pedir<ReporteDePeriodo>('reporte', PIDE.hoy, { sola })).datos }
    // Empezó otro día mientras se veía: los otros dos eran del de antes.
    if (reportes && !casan(reportes)) {
      reportes = await losTres(sola)
      alosDemas = performance.now()
    }
    if (!reportes || esLoQueSeVe({ reportes })) return
    await cuando?.()
    if (deQuien === de && personaActual()?.id === de) poner({ reportes })
  } catch (e) {
    if (deQuien !== de) return
    ;({ alHoy, alosDemas } = antes)
    if (!(e instanceof FalloMotor)) throw e
    // Contestó que no: preguntarle en cada vuelta no lo va a cambiar.
    if (![SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) alHoy = performance.now()
    poner({ ...vivo, porque: porQueNoLlego(e) })
    throw e
  }
}

/**
 * Lo que toque: nada, el de hoy, o los tres. `entra`: alguien abrió la pantalla o tocó «Reintentar», o volvió a la pestaña (ahí el de
 * hoy llega en la vuelta del vigía, que sale en ese momento). `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca.
 * `sola`: nadie tocó nada (datos/motor.ts).
 */
export async function traerElDia({ cuando, sola = false, entra }: Readonly<{ cuando?: () => Promise<void>; sola?: boolean; entra?: 'abre' | 'vuelve' }> = {}): Promise<void> {
  const de = personaActual()?.id
  if (!de) return
  if (deQuien !== de) {
    vivo = NADA
    deQuien = de
    alHoy = alosDemas = -Infinity
    enCamino = null
  }
  if (enCamino) return enCamino
  const ahora = performance.now()
  const faltan = vivo.reportes ? !!entra && ahora - alosDemas >= VIEJOS : !!entra || ahora - alHoy >= CADA
  // Nadie tocó nada: si ya venía en el pulso de esta vuelta, se ve sin otra llamada.
  const viene = sola && !entra && !!vivo.reportes && vieneEnElPulso('reporte', PIDE.hoy)
  const tocaHoy = !!vivo.reportes && entra !== 'vuelve' && (viene || ahora - alHoy >= CADA)
  if (!faltan && !tocaHoy) return
  const va = pedirlos(faltan, cuando, sola).finally(() => {
    if (enCamino === va) enCamino = null
  })
  enCamino = va
  return va
}

export type VistaDelDia = Readonly<{ dia: ElDia | null; /** `null`: el negocio no ha puesto sus horas. */ abierto: boolean | null; porque?: string; reintentar: () => void }>

const entrar = (entra: 'abre' | 'vuelve' = 'abre') =>
  void traerElDia({ entra, sola: entra === 'vuelve' }).catch((e: unknown) => {
    if (!(e instanceof FalloMotor)) throw e
  })
function useElDia(): VistaDelDia {
  // Si entra otra persona, lo de la anterior se quita en ese momento y se pide lo suyo.
  const de = usePersona()?.id
  const { reportes, porque } = useSyncExternalStore(suscribir, loSuyo, loSuyo)
  // El horario llega con los datos del negocio.
  const negocio = useNegocio()
  const horario = elHorarioDeAqui()
  useEffect(() => {
    entrar()
    const alVolver = () => !document.hidden && entrar('vuelve')
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [de])
  const dia = useMemo(() => (reportes ? traducirDia(reportes, horario) : null), [reportes, horario, negocio])
  return { dia, abierto: estaAbierto(horario, new Date()), porque, reintentar: () => entrar() }
}

/** Sin el motor es `null`, y nada de esto queda en el armado (como `reporteDelMotor`). */
export const diaDelMotor = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { useElDia } : null

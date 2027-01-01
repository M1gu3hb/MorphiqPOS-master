import type { HorarioDelNegocio } from '@morphiqpos/contracts'
import { RESERVAS_DE_FABRICA } from '@morphiqpos/domain/reservas'

import { pendiente } from '~/data/cocina'
import { enServicio } from '~/data/restaurante'

import type { Sesion } from './estado'

// CUÁNDO SE DUERME LA PANTALLA: el negocio ya cerró, en ella no hay nada vivo y nadie la ha tocado. Es la que se queda prendida
// toda la noche. Dormida sólo le pregunta al servidor cada rato, por si su sesión ya no sigue; tocarla, regresar a ella o que abra el
// negocio la despierta (datos/vigia.ts). Que nadie toque Mesas en horas de servicio no cuenta: ahí siempre hay quien espere.

/** Dormida, cada cuánto se fija en su reloj si ya va a abrir (ms). */
export const REVISA = 30_000
/**
 * Dormida, cada cuánto pregunta una vez (ms): la sesión de gerencia vence a la media hora y cualquiera se puede cerrar desde otro
 * aparato, y lo que se quedó a la vista se tiene que quitar aunque nadie la toque.
 */
export const SE_ASOMA = 10 * 60_000
/** Cuánto lleva sin que nadie la toque (ms). */
const QUIETA = 5 * 60_000
/** Los que cierran tarde y los que llegan temprano: una hora de cada lado (min). */
const DE_CADA_LADO = 60
const DIA = 24 * 60

const dos = (n: number) => String(n).padStart(2, '0')
const enTexto = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

/** ¿A esa hora abre? Lo que se alarga de anoche también cuenta. */
function abre({ semana, cerrados }: HorarioDelNegocio, cuando: Date): boolean {
  return [0, 1].some((hace) => {
    const dia = new Date(cuando.getFullYear(), cuando.getMonth(), cuando.getDate() - hace)
    const min = cuando.getHours() * 60 + cuando.getMinutes() + hace * DIA
    return !cerrados.includes(enTexto(dia)) && (semana[dia.getDay()] ?? []).some(({ desde, hasta }) => desde <= min && min < hasta)
  })
}

type Vivo = Pick<Sesion, 'mesas' | 'cocina' | 'espera'>
const hayAlgo = ({ mesas, cocina, espera }: Vivo) => mesas.some((m) => enServicio(m.estado) || !!m.llamada) || cocina.some(pendiente) || !!espera?.length

/** ¿El negocio puso sus horas? Las de fábrica las trae quien guardó otra cosa de sus reservas: no dicen si ya cerró. */
const DE_FABRICA = JSON.stringify(RESERVAS_DE_FABRICA.semana)
/** ¿Está abierto a esa hora? `null`: no ha puesto sus horas. */
export const estaAbierto = (h: HorarioDelNegocio | null, cuando: Date): boolean | null => (loPusieron(h) ? abre(h, cuando) : null)
export const loPusieron = (h: HorarioDelNegocio | null): h is HorarioDelNegocio => !!h?.semana.some((dia) => dia.length) && JSON.stringify(h.semana) !== DE_FABRICA

/** `horario`: si no lo han puesto no se sabe si cerró, y no se duerme. `quieta`: cuánto lleva sin que la toquen (ms). */
export function seDuerme({ horario, vivo, quieta, cuando }: Readonly<{ horario: HorarioDelNegocio | null; vivo: Vivo; quieta: number; cuando: Date }>): boolean {
  if (!loPusieron(horario) || quieta < QUIETA || hayAlgo(vivo)) return false
  return ![-DE_CADA_LADO, 0, DE_CADA_LADO].some((min) => abre(horario, new Date(cuando.getTime() + min * 60_000)))
}

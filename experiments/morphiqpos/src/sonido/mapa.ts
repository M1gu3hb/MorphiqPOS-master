import type { MomentoId } from '~/momentos'

import type { Receta } from './biblioteca'
import { CINE } from './familias/cine'
import { LANZAMIENTO } from './familias/lanzamiento'
import { SEDA } from './familias/seda'
import { SOUND_LAB, TECLADOS } from './familias/sound-lab'
import type { Tune } from './sound-lab/react-bits-sound'

// EL MAPA DE SONIDOS: qué suena en cada momento de `momentos.ts`. Hay cuatro FAMILIAS, cada una completa (un sonido
// para cada momento) y cada una de una sola biblioteca, para que el turno entero suene a un mismo instrumento:
//   · Seda: el piano de SND. Suave, redonda y grave, con la cola corta. La de fábrica.
//   · Cine: los sonidos de sistema de Android (AOSP). Toques mínimos y, en los momentos grandes, frases con sala y cola.
//   · Sound Lab: la de las rondas 3 y 4, sintetizada por el motor de React Bits.
//   · Lanzamiento: los efectos del video de lanzamiento (aire, golpes, líquido, datos y vidrio), hechos aquí.
// Un momento, un sonido de biblioteca, afinado sólo con las perillas del motor (`Tune`).
//
// Y encima, LO ELEGIDO A MANO (a-mano.ts): cualquier sonido de la biblioteca en cualquier momento. Manda sobre la familia y se
// queda aunque se cambie. Se elige en Avisos y sonido.
//
// `otros`: lo que ofrece el panel de la demostración en su lugar; el primero es el de fábrica.

export type SonidoDeMomento = {
  receta: Receta
  afinado?: Tune
  otros: readonly Receta[]
  /** Suena con el sonido del teclado elegido (tecla y borrar), no con uno propio. Sólo en Sound Lab. */
  delTeclado?: true
}
export type SonidosDeFamilia = Readonly<Record<MomentoId, SonidoDeMomento>>

export const FAMILIAS = {
  seda: { nombre: 'Seda', nota: 'Piano: suave, redonda y grave, con la cola corta. De SND (SND02 piano).', sonidos: SEDA },
  cine: { nombre: 'Cine', nota: 'Toques mínimos y, en los momentos grandes, frases con sala y cola. De los sonidos de sistema de Android (AOSP).', sonidos: CINE },
  soundLab: { nombre: 'Sound Lab', nota: 'La de antes: sintetizada por React Bits · Sound Lab, más seca y con más aire.', sonidos: SOUND_LAB },
  lanzamiento: { nombre: 'Lanzamiento', nota: 'La del video: latigazos de aire, golpes graves, gotas, datos y vidrio. Lo que se toca mucho es corto; lo grande, para los hitos.', sonidos: LANZAMIENTO },
} as const satisfies Record<string, { nombre: string; nota: string; sonidos: SonidosDeFamilia }>

export type Familia = keyof typeof FAMILIAS
export const FAMILIA_IDS = Object.keys(FAMILIAS) as Familia[]
export const FAMILIA_DE_FABRICA: Familia = 'seda'

export { TECLADOS }
export type Teclado = (typeof TECLADOS)[number]
export const TECLADO_DE_FABRICA: Teclado = 'nib'

/** Lo elegido a mano, de cualquier familia. */
export type SonidosAMano = Readonly<Partial<Record<MomentoId, Receta>>>

export const sonidosDe = (f: Familia): SonidosDeFamilia => FAMILIAS[f].sonidos

/** ¿La familia deja elegir teclado? (Sólo Sound Lab: en las otras, la tecla es un momento más.) */
export const conTeclado = (f: Familia) => Object.values(sonidosDe(f)).some((s) => s.delTeclado)

/** La receta y el afinado con que suena un momento. Lo elegido a mano manda. */
export function sonidoDe(id: MomentoId, f: Familia, teclado: Teclado, aMano: SonidosAMano): { receta: Receta; afinado: Tune } {
  const { receta, afinado = {}, delTeclado } = sonidosDe(f)[id]
  const propio = aMano[id]
  // El afinado es del sonido de la familia: el elegido suena tal como se oyó (salvo la variación, que no cambia su carácter).
  if (propio) return { receta: propio, afinado: afinado.variation ? { variation: afinado.variation } : {} }
  return { receta: delTeclado ? teclado : receta, afinado }
}

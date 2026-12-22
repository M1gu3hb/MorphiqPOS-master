import type { MomentoId } from '~/momentos'

import type { Receta } from './biblioteca'
import { CINE } from './familias/cine'
import { SEDA } from './familias/seda'
import { SOUND_LAB, TECLADOS } from './familias/sound-lab'
import type { Tune } from './sound-lab/react-bits-sound'

// EL MAPA DE SONIDOS: qué suena en cada momento de `momentos.ts`. Hay tres FAMILIAS, cada una completa (un sonido
// para cada momento) y cada una de una sola biblioteca, para que el turno entero suene a un mismo instrumento:
//   · Seda: el piano de SND. Suave, redonda y grave, con la cola corta. La de fábrica.
//   · Cine: los sonidos de sistema de Android (AOSP). Toques mínimos y, en los momentos grandes, frases con sala y cola.
//   · Sound Lab: la de las rondas 3 y 4, sintetizada por el motor de React Bits.
// Un momento, un sonido de biblioteca, afinado sólo con las perillas del motor (`Tune`). Nunca se inventa uno.
//
// `otros`: lo que se puede elegir en su lugar en el panel (Sonido → Momentos); el primero es el de fábrica.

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
} as const satisfies Record<string, { nombre: string; nota: string; sonidos: SonidosDeFamilia }>

export type Familia = keyof typeof FAMILIAS
export const FAMILIA_IDS = Object.keys(FAMILIAS) as Familia[]
export const FAMILIA_DE_FABRICA: Familia = 'seda'

export { TECLADOS }
export type Teclado = (typeof TECLADOS)[number]
export const TECLADO_DE_FABRICA: Teclado = 'nib'

/** Lo que se cambió en el panel: por familia, el sonido elegido para un momento. */
export type CambiosDeSonido = Partial<Record<Familia, Partial<Record<MomentoId, Receta>>>>

export const sonidosDe = (f: Familia): SonidosDeFamilia => FAMILIAS[f].sonidos

/** Los momentos cuyo sonido se puede cambiar en el panel (en Sound Lab, tecla y borrar siguen al teclado). */
export const cambiable = (id: MomentoId, f: Familia) => !sonidosDe(f)[id].delTeclado

/** ¿La familia deja elegir teclado? (Sólo Sound Lab: en las otras, la tecla es un momento más.) */
export const conTeclado = (f: Familia) => Object.values(sonidosDe(f)).some((s) => s.delTeclado)

/** La receta y el afinado con que suena un momento, con la familia y lo que se eligió en el panel. */
export function sonidoDe(id: MomentoId, f: Familia, teclado: Teclado, cambios: CambiosDeSonido): { receta: Receta; afinado: Tune } {
  const s = sonidosDe(f)[id]
  const propio = cambios[f]?.[id]
  const receta = s.delTeclado ? teclado : propio && s.otros.includes(propio) ? propio : s.receta
  // El afinado es de la receta de fábrica: con otra elegida suena tal cual (salvo la variación, que no cambia su carácter).
  const afinado = receta === s.receta || s.delTeclado ? (s.afinado ?? {}) : s.afinado?.variation ? { variation: s.afinado.variation } : {}
  return { receta, afinado }
}

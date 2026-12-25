import type { ComoSeElige, Dia, HoraLibre, Lugar, Min, Respuestas } from './datos/tipos'

// A QUÉ PASO SE VA. Nadie pasa dos veces por lo mismo: siempre se va al primero que falta. Al corregir uno, se regresa a donde iba.

export type Paso = 'personas' | 'dia' | 'hora' | 'lugar' | 'quien'
export type Vista = Paso | 'mia'
export type Borrador = Readonly<{
  personas: number
  dia: Dia | null
  min: Min | null
  lugar: Lugar
  /** «Elijan por mí»: la mesa más justa de las libres. */
  cualquiera: boolean
  nombre: string
  respuestas: Respuestas
}>
export const VACIO: Borrador = { personas: 2, dia: null, min: null, lugar: null, cualquiera: false, nombre: '', respuestas: {} }

export const pasosDe = (elige: ComoSeElige): readonly Paso[] => ['personas', 'dia', 'hora', ...(elige === 'asignan' ? [] : (['lugar'] as const)), 'quien']
export const queFalta = (elige: ComoSeElige, b: Borrador): Paso => (!b.dia ? 'dia' : b.min === null ? 'hora' : elige !== 'asignan' && !b.lugar && !b.cualquiera ? 'lugar' : 'quien')
/** La hora que ya había escogido, si para tantos o ese día ya no se da. */
export const yaNoSeDa = (min: Min | null, horas: readonly HoraLibre[]): boolean => min !== null && !horas.some((h) => h.min === min && h.hay !== 'no')

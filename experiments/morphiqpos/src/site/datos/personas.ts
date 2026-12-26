import * as ejemplo from '../personas'
import * as motor from './personas-vivas'

// EL EQUIPO, CON DOS SALIDAS: en la demostración vive en este aparato (site/personas.ts); con el motor es del servidor
// (datos/personas-vivas.ts). Los dos tienen los mismos nombres, y la pantalla no sabe cuál es.

export type { Hecho, No, Persona, PersonasVivas, Salio } from '../personas'

type Puerto = Pick<
  typeof ejemplo,
  'personasVivas' | 'usePersonas' | 'anadirPersona' | 'ponerNombre' | 'ponerPuesto' | 'darPin' | 'verPin' | 'bajaPersona' | 'regresaPersona' | 'deshacerPersonas' | 'reintentarPersonas'
>
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

export const { personasVivas, usePersonas, anadirPersona, ponerNombre, ponerPuesto, darPin, verPin, bajaPersona, regresaPersona, deshacerPersonas, reintentarPersonas } = puerto

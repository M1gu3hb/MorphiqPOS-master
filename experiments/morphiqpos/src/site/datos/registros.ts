import * as ejemplo from '../registros'
import * as motor from './registros-vivos'

// LO QUE PASÓ, CON DOS SALIDAS: en la demostración sale de lo que hay en este aparato (site/registros.ts); con el motor, de lo que el
// servidor anotó (datos/registros-vivos.ts). Los dos tienen los mismos nombres, y la pantalla no sabe cuál es.

export type { RegistrosVivos } from '../registros'

type Puerto = Pick<typeof ejemplo, 'useRegistros' | 'hojaDe'>
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

export const { useRegistros, hojaDe } = puerto

import * as ejemplo from '../datos-del-negocio'
import * as motor from './datos-vivos'

// LOS DATOS DEL NEGOCIO, CON DOS SALIDAS: en la demostración salen de lo que hay en este aparato (site/datos-del-negocio.ts); con el
// motor, del servidor (datos/datos-vivos.ts). Los dos tienen los mismos nombres, y la pantalla no sabe cuál es.

export type { Archivo, Cosa, Cuantos, DatosVivos } from '../datos-del-negocio'

type DeEjemplo = Pick<typeof ejemplo, 'useDatosDelNegocio' | 'usePorQueFaltan' | 'elNombre' | 'esElNombre' | 'archivoDe' | 'traerCarta' | 'deshacerTraida' | 'dejarEnCeros'>
/** Con el motor, la carta con que se compara se le pide al servidor en ese momento. */
type Puerto = DeEjemplo & { revisarCarta: (texto: string) => ReturnType<typeof ejemplo.revisarCarta> | Promise<ReturnType<typeof ejemplo.revisarCarta>> }
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

export const { useDatosDelNegocio, usePorQueFaltan, elNombre, esElNombre, archivoDe, revisarCarta, traerCarta, deshacerTraida, dejarEnCeros } = puerto

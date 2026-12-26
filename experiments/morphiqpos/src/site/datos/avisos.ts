import * as ejemplo from '../avisos-del-negocio'
import * as motor from './avisos-vivos'

// AVISOS Y SONIDO, CON SUS DOS SALIDAS: en la demostración viven en este aparato (site/avisos-del-negocio.ts); con el motor, en el
// servidor (avisos-vivos.ts). La pantalla llama aquí con los mismos nombres.

export type { AvisosVivos, Hecho, Regla, Reglas, Voz } from '../avisos-del-negocio'

type Puerto = Pick<typeof ejemplo, 'avisosVivos' | 'useAvisosDelNegocio' | 'usePorQueNoLlegan' | 'aQuienSeAvisa' | 'ponerRegla' | 'ponerVoz' | 'ponerSonido' | 'deshacerAvisos' | 'reintentarAvisos'>
export const { avisosVivos, useAvisosDelNegocio, usePorQueNoLlegan, aQuienSeAvisa, ponerRegla, ponerVoz, ponerSonido, deshacerAvisos, reintentarAvisos }: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

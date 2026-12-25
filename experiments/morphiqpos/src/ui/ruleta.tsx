import { momento } from '~/momentos'

import { RuletaSuelta, type DeRuleta } from './ruleta-suelta'
import { useCalma } from './superficies-base'

export { CASILLAS } from './ruleta-suelta'

const alBrincar = (tono: number) => momento('paso', undefined, { tono })

/** La ruleta (ui/ruleta-suelta.tsx) con el sonido y las preferencias del punto de venta. */
export const Ruleta = (p: DeRuleta) => <RuletaSuelta {...p} calma={useCalma()} alBrincar={alBrincar} />

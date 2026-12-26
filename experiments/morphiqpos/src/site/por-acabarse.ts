import { useEffect } from 'react'

import { POR_ACABARSE, type PorAcabarse } from '~/data/insumos'

import { mirarAlmacen, useAlmacen } from './almacen'
import { MOTOR } from './datos/encendido'

// Lo que se acaba hoy o mañana, para quien manda. Con el motor sale del almacén de verdad, con lo que se gasta; en la demostración, el ejemplo.

const NADA: readonly PorAcabarse[] = []
function useDelAlmacen(): readonly PorAcabarse[] {
  const a = useAlmacen()
  useEffect(() => mirarAlmacen({ dia: true }), [])
  return a.servidor?.seAcaba ?? NADA
}
export const usePorAcabarse = MOTOR ? useDelAlmacen : () => POR_ACABARSE

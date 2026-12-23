import type { Rol } from '~/data/personal'

import { puede, type RutaId } from './routes'
import { useCobrando } from './sesion'
import { useVentaGuardada } from './venta-guardada'

/** ¿Está en una pantalla que no es de su puesto? Quién cobra puede cambiar con Cobrar abierta: quien ya está cobrando, termina. */
export function useAjena(rol: Rol | undefined, k: RutaId): boolean {
  useVentaGuardada()
  const cobrando = useCobrando()
  return !!rol && !puede(rol, k) && !(k === 'cobrar' && cobrando)
}

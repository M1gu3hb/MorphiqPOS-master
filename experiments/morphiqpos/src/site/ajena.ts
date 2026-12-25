import { CreditCardIcon } from '@hugeicons/core-free-icons'

import type { Rol } from '~/data/personal'

import { puede, type RutaId } from './routes'
import { useCobrando } from './sesion'
import { useVentaGuardada, ventaGuardada } from './venta-guardada'

/** ¿Está en una pantalla que no es de su puesto? Quién cobra puede cambiar con Cobrar abierta: quien ya está cobrando, termina. */
export function useAjena(rol: Rol | undefined, k: RutaId): boolean {
  useVentaGuardada()
  const cobrando = useCobrando()
  return !!rol && !puede(rol, k) && !(k === 'cobrar' && cobrando)
}

/** Por qué ya no puede estar en una pantalla que su puesto sí tiene: el negocio puso «Sólo caja» en Ventas y cobro. */
export const porQueSale = (rol: Rol, k: RutaId) =>
  k === 'cobrar' && rol === 'mesero' && ventaGuardada().cobran === 'caja' ? ({ titulo: 'Sólo la caja cobra', detalle: 'Así quedó en Ventas y cobro. Desde aquí puedes pedir la cuenta, y la caja la cobra.', tono: 'alerta', icono: CreditCardIcon } as const) : null

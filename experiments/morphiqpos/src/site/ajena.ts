import { CreditCardIcon, LoyaltyCardIcon } from '@hugeicons/core-free-icons'

import type { Rol } from '~/data/personal'

import { MOTOR } from './datos/encendido'
import { frecuentesDelMotor, useFrecuentesDelMotor } from './frecuentes'
import { puede, RUTAS, type RutaId } from './routes'
import { useCobrando } from './sesion'
import { useVentaGuardada, ventaGuardada } from './venta-guardada'

/** ¿Puede quedarse en esa pantalla? En Tarjetas, también mientras el servidor dice si el negocio la tiene encendida. */
export const cabeEn = (rol: Rol, k: RutaId) => puede(rol, k) || (MOTOR && k === 'tarjetas' && !frecuentesDelMotor() && (RUTAS[k].roles as readonly Rol[]).includes(rol))

/** ¿Está en una pantalla que no es de su puesto? Quién cobra puede cambiar con Cobrar abierta: quien ya está cobrando, termina. Y la tarjeta de
 *  cliente frecuente se puede apagar con Tarjetas abierta. */
export function useAjena(rol: Rol | undefined, k: RutaId): boolean {
  useVentaGuardada()
  useFrecuentesDelMotor()
  const cobrando = useCobrando()
  return !!rol && !cabeEn(rol, k) && !(k === 'cobrar' && cobrando)
}

/** Por qué ya no puede estar en una pantalla que su puesto sí tiene: el negocio puso «Sólo caja» en Ventas y cobro, o apagó la tarjeta. */
export const porQueSale = (rol: Rol, k: RutaId) => {
  if (k === 'cobrar' && rol === 'mesero' && ventaGuardada().cobran === 'caja') return { titulo: 'Sólo la caja cobra', detalle: 'Así quedó en Ventas y cobro. Desde aquí puedes pedir la cuenta, y la caja la cobra.', tono: 'alerta', icono: CreditCardIcon } as const
  if (k === 'tarjetas' && frecuentesDelMotor()?.encendido === false) return { titulo: 'La tarjeta de cliente frecuente está apagada', detalle: 'La enciende la dueña o la administración en Configuración.', tono: 'alerta', icono: LoyaltyCardIcon } as const
  return null
}

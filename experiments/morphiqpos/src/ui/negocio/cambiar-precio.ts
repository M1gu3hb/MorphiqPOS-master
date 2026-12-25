import type { Platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { editar } from '~/site/carta'

import { avisar } from '../aviso'
import type { Deshacer } from '../en-su-lugar'

/** Lo que ya salió a cocina se cobra como costaba: hay que decirlo cada vez que un precio cambia. */
export const DESDE_AHORA = 'La carta ya lo trae; las cuentas abiertas no cambian'

/** Un solo precio, desde la lista o desde la ficha. Se deshace con el botón de la pantalla. */
export function cambiarPrecio(p: Platillo, precio: number, d: Deshacer) {
  d.anota(editar(p.id, { precio }))
  momento('opcion')
  avisar({ titulo: `${p.nombre}: ${enDinero(precio)}`, detalle: `Antes ${enDinero(p.precio)}. ${DESDE_AHORA}` })
}

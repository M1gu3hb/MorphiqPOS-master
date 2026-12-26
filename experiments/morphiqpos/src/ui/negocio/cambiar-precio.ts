import type { Platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { editar } from '~/site/carta'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import type { Deshacer } from '../en-su-lugar'

/** Lo que ya salió a cocina se cobra como costaba: hay que decirlo cada vez que un precio cambia. */
export const DESDE_AHORA = 'La carta ya lo trae; las cuentas abiertas no cambian'

/** Un solo precio, desde la lista o desde la ficha. Se deshace con el botón de la pantalla. */
export function cambiarPrecio(p: Platillo, precio: number, d: Deshacer) {
  const puesto = editar(p.id, { precio })
  d.anota(puesto)
  momento('opcion')
  despues(puesto.listo, () => avisar({ titulo: `${p.nombre}: ${enDinero(precio)}`, detalle: `Antes ${enDinero(p.precio)}. ${DESDE_AHORA}` }))
}

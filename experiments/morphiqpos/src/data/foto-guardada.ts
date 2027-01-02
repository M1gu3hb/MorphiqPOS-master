import { otroTamano } from '@morphiqpos/domain/imagenes'

import type { FotoPlatillo } from '~/portal/datos/tipos'

// LA FOTO DE UN PLATILLO, POR SU DIRECCIÓN. Las que sube el negocio van en una carpeta con sus cuatro tamaños, y en el platillo se apunta la
// grande: de ella salen las demás. Se piden directo al almacén, y como cada foto nueva lleva otra dirección, el aparato las guarda.

/** Las que la página deja entrar (`vercel.json`): las de aquí mismo y las del almacén del negocio. */
const ENTRA = /^(\/(?!\/)|data:image\/|https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\/|https:\/\/[\w-]+\.supabase\.co\/storage\/v1\/object\/public\/)/
const CON_SUS_TAMANOS = /\/[0-9a-f]{32}\/grande\.(webp|jpg)$/
/** De una foto suelta no se sabe su mancha. */
const SIN_MANCHA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

export function versionesDe(direccion: string): FotoPlatillo | undefined {
  if (!ENTRA.test(direccion)) return undefined
  if (!CON_SUS_TAMANOS.test(direccion)) return { chica: direccion, grande: direccion, dia: SIN_MANCHA, noche: SIN_MANCHA }
  return { chica: otroTamano(direccion, 'chica'), grande: direccion, dia: otroTamano(direccion, 'dia'), noche: otroTamano(direccion, 'noche') }
}

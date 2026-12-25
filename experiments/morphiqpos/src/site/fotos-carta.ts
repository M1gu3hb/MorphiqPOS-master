import { useSyncExternalStore } from 'react'

import { fotoDe as deMuestra } from '~/portal/datos/fotos'
import type { FotoPlatillo } from '~/portal/datos/tipos'
import { manchas, recorta } from '~/ui/mancha'

// Las fotos que sube el negocio. Al subir una se hacen aquí mismo sus cuatro versiones: dos tamaños y los colores de día y de
// noche. Mandan sobre las de la muestra. Con el motor, lo que se guarda son esas cuatro.

const suyas = new Map<string, FotoPlatillo | null>()
const oyentes = new Set<() => void>()
let version = 0
export const fotoDe = (id: string) => (suyas.has(id) ? (suyas.get(id) ?? undefined) : deMuestra(id))
/** Se vuelve a pintar cuando cambia alguna. */
export const useFotos = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, () => version)

function pon(id: string, f: FotoPlatillo | null | undefined) {
  if (f === undefined) suyas.delete(id)
  else suyas.set(id, f)
  version++
  oyentes.forEach((o) => o())
}
const enWebp = (c: HTMLCanvasElement, calidad: number) =>
  new Promise<string>((listo, falla) => c.toBlob((b) => (b ? listo(URL.createObjectURL(b)) : falla(new Error('No se pudo guardar la foto'))), 'image/webp', calidad))

/** Más chica que esto se ve borrosa en la tarjeta. */
const ANCHO_MINIMO = 480

/** La pone y devuelve cómo regresar a la de antes. Si no sirve, truena con el porqué en palabras. */
export async function ponerFoto(id: string, archivo: Blob): Promise<() => void> {
  const antes = suyas.get(id)
  const url = URL.createObjectURL(archivo)
  try {
    const foto = new Image()
    foto.src = url
    await foto.decode().catch(() => {
      throw new Error('Ese archivo no es una foto')
    })
    if (foto.width < ANCHO_MINIMO) throw new Error('Es muy chica: se vería borrosa')
    const { dia, noche } = manchas(foto)
    const [chica, grande, d, n] = await Promise.all([enWebp(recorta(foto, 480, 360), 0.82), enWebp(recorta(foto, 800, 600), 0.82), enWebp(dia, 1), enWebp(noche, 1)])
    pon(id, { chica, grande, dia: d, noche: n })
  } finally {
    URL.revokeObjectURL(url)
  }
  return () => pon(id, antes)
}
export function quitarFoto(id: string) {
  const antes = suyas.get(id)
  pon(id, null)
  return () => pon(id, antes)
}

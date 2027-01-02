import { PIEZAS } from '@morphiqpos/domain/imagenes'
import { useSyncExternalStore } from 'react'

import { fotoDe as deMuestra } from '~/portal/datos/fotos'
import type { FotoPlatillo } from '~/portal/datos/tipos'
import { manchas, recorta } from '~/ui/mancha'

import { fotosDelMotor } from './datos/fotos-del-motor'
import { alCambiarHayImagenes, hayImagenes } from './datos/hay-imagenes'
import { ligeras } from './ligera'
import { personaActual } from './persona'
import type { Quedo } from './se-guarda'

// Las fotos que sube el negocio. Al subir una se hacen aquí mismo sus cuatro versiones: dos tamaños y los colores de día y de
// noche. Mandan sobre las de la muestra. Donde el servidor guarda imágenes son de todos los aparatos (datos/fotos-del-motor.ts); donde
// no, cada una se queda en el que la puso mientras no se cierre la página.

const suyas = new Map<string, FotoPlatillo | null>()
const oyentes = new Set<() => void>()
let version = 0
/** Las del servidor, si las guarda. */
const enTodos = () => (hayImagenes() ? fotosDelMotor : null)
export const fotoDe = (id: string) => {
  const todos = enTodos()
  if (todos) return todos.fotoDe(id)
  return suyas.has(id) ? (suyas.get(id) ?? undefined) : deMuestra(id)
}
/** Se vuelve a pintar cuando cambia alguna. */
export const useFotos = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, () => version)

function avisa() {
  version++
  oyentes.forEach((o) => o())
}
fotosDelMotor?.cuandoCambie(avisa)
alCambiarHayImagenes(avisa)

function pon(id: string, f: FotoPlatillo | null | undefined) {
  if (f === undefined) suyas.delete(id)
  else suyas.set(id, f)
  avisa()
}
const enWebp = (c: HTMLCanvasElement, calidad: number) =>
  new Promise<string>((listo, falla) => c.toBlob((b) => (b ? listo(URL.createObjectURL(b)) : falla(new Error('No se pudo guardar la foto'))), 'image/webp', calidad))

/** Más chica que esto se ve borrosa en la tarjeta. */
const ANCHO_MINIMO = 480
const CALIDAD = 0.82

/** Sus cuatro versiones. Si no sirve, truena con el porqué en palabras. */
async function corta(archivo: Blob) {
  const url = URL.createObjectURL(archivo)
  try {
    const foto = new Image()
    foto.src = url
    await foto.decode().catch(() => {
      throw new Error('Ese archivo no es una foto')
    })
    if (foto.width < ANCHO_MINIMO) throw new Error('Es muy chica: se vería borrosa')
    return { chica: recorta(foto, 480, 360), grande: recorta(foto, 800, 600), ...manchas(foto) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** La pone y devuelve cómo regresar a la de antes: sirve desde ya, aunque todavía esté subiendo. */
export async function ponerFoto(id: string, archivo: Blob): Promise<() => Quedo> {
  const de = personaActual()?.id
  const { chica, grande, dia, noche } = await corta(archivo)
  const todos = enTodos()
  if (!todos) {
    const antes = suyas.get(id)
    const [c, g, d, n] = await Promise.all([enWebp(chica, CALIDAD), enWebp(grande, CALIDAD), enWebp(dia, 1), enWebp(noche, 1)])
    pon(id, { chica: c, grande: g, dia: d, noche: n })
    return () => (pon(id, antes), true)
  }
  const tope = PIEZAS.platillo
  const piezas = await ligeras(
    {
      chica: { lienzo: chica, calidad: CALIDAD, bytes: tope.chica.bytes },
      grande: { lienzo: grande, calidad: CALIDAD, bytes: tope.grande.bytes },
      dia: { lienzo: dia, calidad: 1, bytes: tope.dia.bytes },
      noche: { lienzo: noche, calidad: 1, bytes: tope.noche.bytes },
    },
    'image/jpeg',
  )
  // Mientras se preparaba entró otra persona: no sale con su sesión.
  if (personaActual()?.id !== de) return () => true
  const ver = (b: Blob) => URL.createObjectURL(b)
  return todos.poner(id, { chica: ver(piezas.chica), grande: ver(piezas.grande), dia: ver(piezas.dia), noche: ver(piezas.noche) }, piezas)
}
export function quitarFoto(id: string): () => Quedo {
  const todos = enTodos()
  if (todos) return todos.quitar(id)
  const antes = suyas.get(id)
  pon(id, null)
  return () => (pon(id, antes), true)
}

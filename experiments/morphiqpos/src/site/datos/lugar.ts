import type { SesionEnPantalla } from '@morphiqpos/contracts'

import { NEGOCIO_DE_FABRICA, ponerNegocio } from '~/data/negocio'

import { MOTOR } from './encendido'

// De qué restaurante es este aparato, con el motor encendido: el nombre y la sucursal que contestó al entrar. Se recuerda
// aquí (no es secreto: es el letrero de la calle) para que la entrada lo diga desde antes de que alguien teclee su PIN. En
// un aparato donde nadie ha entrado no se sabe, y la entrada enseña sólo la hora.

const CLAVE = 'morphiqpos-lugar'
type Lugar = Pick<SesionEnPantalla, 'negocio' | 'sucursal'>

/** `NEGOCIO.sucursal` (data/restaurante.ts) sale de lo que va después de la primera coma del domicilio. */
const aplicar = ({ negocio, sucursal }: Lugar) => ponerNegocio({ ...NEGOCIO_DE_FABRICA, nombre: negocio, domicilio: `,${sucursal ?? ''}`, telefono: '', rfc: '' })

export function ponerLugar({ negocio, sucursal }: Lugar) {
  aplicar({ negocio, sucursal })
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ negocio, sucursal }))
  } catch {
    // Sin almacenamiento, se vuelve a saber cuando alguien entre.
  }
}

/** Antes de pintar: lo que se recuerda, o nada; nunca el restaurante de muestra. */
export function recordarLugar() {
  if (!MOTOR) return
  let l: Partial<Lugar> | null = null
  try {
    l = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<Lugar> | null
  } catch {
    // Lo guardado no se entiende: como si no hubiera.
  }
  aplicar({ negocio: typeof l?.negocio === 'string' ? l.negocio : '', sucursal: typeof l?.sucursal === 'string' ? l.sucursal : null })
}

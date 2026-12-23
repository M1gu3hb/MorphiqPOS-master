import type { Resultado } from '@morphiqpos/contracts'

import { hayRed, ponerContesta } from '../idavuelta'

// Cómo se le pide algo al motor: siempre POST a /api/motor/<acción>, con JSON y del mismo sitio. La cookie de la sesión
// viaja sola y la pantalla nunca la ve. El negocio y la sucursal no se mandan: los sabe el servidor.

export type Accion = 'entrar' | 'salir' | 'sesion' | 'mesas'

/** No contestó nadie: no hay red, o tardó de más. */
export const SIN_RESPUESTA = 'SIN_RESPUESTA'
/** Se cayó por dentro, o contestó algo que no se entiende. */
export const SERVIDOR = 'SERVIDOR'

/** `codigo`: uno de los dos de arriba, o el del motor (packages/contracts → CODIGOS_COMANDO). */
export class FalloMotor extends Error {
  constructor(
    readonly codigo: string,
    mensaje = '',
    /** Sólo al pasarse de intentos con el PIN. */
    readonly esperaSegundos?: number,
  ) {
    super(mensaje)
    this.name = 'FalloMotor'
  }
}

/** Lo más que se espera una respuesta (ms). */
const TOPE = 10_000

/**
 * Pide algo. Devuelve los datos y la hora del servidor: los minutos de las mesas se cuentan con su reloj, no con el de aquí.
 * `sola`: la pantalla lo pide sin que nadie haya tocado nada; se contesta igual, pero no alarga la sesión de gerencia.
 */
export async function pedir<T>(accion: Accion, cuerpo: object = {}, sola = false): Promise<{ datos: T; hora: number }> {
  if (!hayRed()) throw new FalloMotor(SIN_RESPUESTA)
  const corta = new AbortController()
  const reloj = window.setTimeout(() => corta.abort(), TOPE)
  let r: Response
  let texto: string
  try {
    r = await fetch(`/api/motor/${accion}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1', ...(sola && { 'x-morphiqpos-automatica': '1' }) },
      body: JSON.stringify(cuerpo),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: corta.signal,
    })
    texto = await r.text()
  } catch {
    throw new FalloMotor(SIN_RESPUESTA)
  } finally {
    window.clearTimeout(reloj)
  }
  const c = leer<T>(texto)
  // Contestó, aunque sea que no: hay con quién hablar.
  if (c && r.status < 500) ponerContesta(true)
  if (c?.ok) return { datos: c.datos, hora: Date.parse(r.headers.get('date') ?? '') || Date.now() }
  if (!c?.error || r.status >= 500) throw new FalloMotor(SERVIDOR)
  const espera = c.error.datos?.esperaSegundos
  throw new FalloMotor(c.error.codigo, c.error.mensaje, typeof espera === 'number' ? espera : undefined)
}

function leer<T>(texto: string): Resultado<T> | null {
  try {
    return JSON.parse(texto) as Resultado<T>
  } catch {
    return null
  }
}

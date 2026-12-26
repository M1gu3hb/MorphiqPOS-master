import type { Resultado } from '@morphiqpos/contracts'

import { hayRed, ponerContesta } from '../idavuelta'

// Cómo se le pide algo al motor: siempre POST a /api/motor/<acción>, con JSON y del mismo sitio. La cookie de la sesión
// viaja sola y la pantalla nunca la ve. El negocio y la sucursal no se mandan: los sabe el servidor.

export type Accion = 'entrar' | 'salir' | 'sesion' | 'intento' | 'mesas' | 'caja' | 'abrir-caja' | 'negocio' | 'guardar-negocio' | DeMesas | DeOrden | DeCocina
/** Mesas y su mapa (datos/comandos/mesas.ts). */
type DeMesas =
  | 'equipo' | 'mapa' | 'guardar-mapa' | 'abrir-mesa' | 'liberar-mesa' | 'unir-mesas' | 'separar-mesas' | 'cambiar-mesa' | 'pasar-mesa'
  | 'reservar-mesa' | 'mover-reserva' | 'cancelar-reserva' | 'mesa-fuera' | 'mesa-en-servicio' | 'pedir-cuenta' | 'llevar-cuenta' | 'atender-mesa'
  | 'cerrar-seccion' | 'marcar-mapa-de-siempre' | 'volver-al-mapa-de-siempre' | 'lista-de-espera' | 'anotar-en-espera' | 'sentar-de-espera' | 'quitar-de-espera'
/** La orden y los pedidos para llevar (datos/comandos/orden.ts, llevar.ts y regresar.ts). */
type DeOrden =
  | 'carta' | 'cuenta' | 'guardar-renglones' | 'enviar-cocina' | 'cancelar-renglon' | 'descuento' | 'cortesia' | 'regresar-renglon' | 'regresar-descuento'
  | 'para-llevar' | 'abrir-para-llevar' | 'cambiar-para-llevar' | 'descartar-para-llevar' | 'entregar-para-llevar'
/** Cocina y sus estaciones (datos/cocina-viva.ts y cocina-ajustes.ts). */
type DeCocina = 'cocina' | 'mover-platillos' | 'regresar-platillos' | 'cancelacion-vista' | 'ajustes-de-cocina' | 'fijar-cocina'

/** No contestó nadie: no hay red, o tardó de más. */
export const SIN_RESPUESTA = 'SIN_RESPUESTA'
/** Se cayó por dentro, o contestó algo que no se entiende. */
export const SERVIDOR = 'SERVIDOR'

/** `codigo`: uno de los dos de arriba, o el del motor (packages/contracts → CODIGOS_COMANDO). */
export class FalloMotor extends Error {
  constructor(
    readonly codigo: string,
    mensaje = '',
    readonly mas: Readonly<{
      /** Sólo al pasarse de intentos con el PIN. */
      esperaSegundos?: number
      /** Cuál regla del negocio no se cumplió: `CAJA_YA_ABIERTA`. */
      regla?: string
      /** A esa hora el negocio está cerrado: se puede, si se confirma. */
      fueraDeHorario?: true
      /** No llegó a salir de este aparato: seguro que no pasó. */
      noSalio?: true
    }> = {},
  ) {
    super(mensaje)
    this.name = 'FalloMotor'
  }
  get esperaSegundos() {
    return this.mas.esperaSegundos
  }
  get regla() {
    return this.mas.regla
  }
  /** Se mandó: aunque nadie haya contestado, pudo haber pasado. */
  get salio() {
    return !this.mas.noSalio
  }
}

/** Lo más que se espera una respuesta (ms). */
const TOPE = 10_000

/**
 * Pide algo. Devuelve los datos y la hora del servidor: los minutos de las mesas se cuentan con su reloj, no con el de aquí.
 * `sola`: la pantalla lo pide sin que nadie haya tocado nada; se contesta igual, pero no alarga la sesión de gerencia.
 * `clave`: la de intento, en todo lo que cambia algo. La pone datos/intentos.ts.
 */
export async function pedir<T>(accion: Accion, cuerpo: object = {}, { sola = false, clave }: { sola?: boolean; clave?: string } = {}): Promise<{ datos: T; hora: number }> {
  if (!hayRed()) throw new FalloMotor(SIN_RESPUESTA, '', { noSalio: true })
  const corta = new AbortController()
  const reloj = window.setTimeout(() => corta.abort(), TOPE)
  let r: Response
  let texto: string
  try {
    r = await fetch(`/api/motor/${accion}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1', ...(sola && { 'x-morphiqpos-automatica': '1' }), ...(clave && { 'idempotency-key': clave }) },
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
  const { esperaSegundos, regla, fueraDeHorario } = c.error.datos ?? {}
  throw new FalloMotor(c.error.codigo, c.error.mensaje, { ...(typeof esperaSegundos === 'number' && { esperaSegundos }), ...(typeof regla === 'string' && { regla }), ...(fueraDeHorario === true && { fueraDeHorario }) })
}

function leer<T>(texto: string): Resultado<T> | null {
  try {
    return JSON.parse(texto) as Resultado<T>
  } catch {
    return null
  }
}

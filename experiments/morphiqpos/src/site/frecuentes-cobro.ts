import { esDeLlevar } from '~/data/llevar'

import { MOTOR } from './datos/encendido'
import { hayFrecuentes } from './frecuentes'
import { brutoDe, cuentaDe, descuentoDe, lineasDe, nombreDeMesa, type Sesion } from './sesion'

// Avisarle a la tarjeta de cliente frecuente que una cuenta se pagó o se canceló. Apagada, no hace nada ni baja nada. Con el motor tampoco:
// lo suma y lo quita el servidor, junto con el cobro.

const despues = (hace: (m: typeof import('~/fidelidad/al-pagar')) => unknown) => {
  if (MOTOR || !hayFrecuentes().si) return
  // Si no llega, la cuenta ya quedó cobrada igual: sólo no se podrá sumar, y a mano queda registrado por qué.
  void import('~/fidelidad/al-pagar').then(hace).catch((e: unknown) => console.warn('La cuenta no quedó para la tarjeta de cliente frecuente.', e))
}
/** 128 bits al azar. */
const paseNuevo = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
/**
 * La cuenta de `n` se terminó de pagar: desde ahora puede sumar en una tarjeta. Se llama antes de dejar la mesa libre. Contesta el pase
 * que va en el código de su ticket, o nada si no hay tarjeta de cliente frecuente.
 */
export function cuentaPagada(s: Sesion, n: number, folio: string): string | undefined {
  if (MOTOR || !hayFrecuentes().si) return undefined
  const pase = paseNuevo()
  const c = { pase, folio, mesa: nombreDeMesa(n), cuando: Date.now(), llevar: esDeLlevar(n), bruto: brutoDe(s, n), descuento: descuentoDe(s, n), consumo: cuentaDe(s, n), lineas: lineasDe(s, n) }
  despues((m) => m.anota(c))
  return pase
}
/** Se canceló: lo que sumó regresa solo. */
export const cuentaCancelada = (folio: string) => despues((m) => m.devuelve(folio))
/** Se devolvió una parte, o se deshizo esa devolución: `queda` es lo que todavía es consumo, en centavos. */
export const cuentaDevuelta = (folio: string, queda: number) => despues((m) => m.devuelve(folio, queda))

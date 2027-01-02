import { prefs, type SimCocina } from '../prefs'
import { demostracion } from './lado'

// ENSAYAR QUÉ PASA CUANDO COCINA NO CONTESTA, con el motor encendido (panel → «Cocina, terminal y red»). Sólo en la demostración, y sólo al
// mandar una comanda: o no sale de aquí, o llega y se pierde la respuesta. Nada se escribe que no haya mandado alguien.

/** Las que ya fallaron: al reintentar siempre llega, y es la misma comanda. */
const yaFallaron = new Set<string>()

export function fallaEnsayada(accion: string, clave: string | undefined): Exclude<SimCocina, 'recibe'> | null {
  if (accion !== 'enviar-cocina' || !clave || demostracion().lado === null || yaFallaron.has(clave)) return null
  const contesta = prefs().simCocina
  if (contesta === 'recibe') return null
  yaFallaron.add(clave)
  return contesta
}

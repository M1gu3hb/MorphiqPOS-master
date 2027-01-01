import { enDinero } from '~/data/restaurante'

import { miles } from './cara/palabras'
import type { Junta, No, PorqueNo } from './datos/tipos'

// LO QUE SE DICE cuando algo no se pudo (los textos de la firma, firmas/FI.ts) y cómo se nombran las cosas.

export const DICE: Record<PorqueNo, string> = {
  apagado: 'La tarjeta de cliente frecuente está apagada.',
  datos: 'Algo no se entendió. Revisa lo que escribiste.',
  'sin-permiso': 'Tu puesto no usa las tarjetas.',
  'pide-permiso': 'Esto lo autoriza gerencia.',
  'sin-tarjeta': 'Esa tarjeta ya no está.',
  'sin-cuenta': 'Esa cuenta no está pagada o se canceló.',
  'cuenta-usada': 'Esa cuenta ya sumó en una tarjeta.',
  'cuenta-vieja': 'Esa cuenta tiene más de tres días.',
  'no-cuenta': 'Lo de esa cuenta no suma en la tarjeta.',
  'sin-telefono': 'Su ficha no tiene teléfono, y la tarjeta va con él.',
  'del-equipo': 'Es la tarjeta de alguien que trabaja aquí: no suma sola.',
  'en-una-cuenta': 'Ese premio está en una cuenta. Si no se ha cobrado, quítale ahí la cortesía; si ya se cobró, primero devuélvela completa.',
  'no-llega': 'A esa cuenta le faltan {dinero} para sumar.',
  'tope-dia': 'Hoy ya sumó lo de un día.',
  'es-tuya': 'Es tu tarjeta: la suma alguien más.',
  'sin-premio': 'Ese premio ya no está.',
  'ya-canjeado': 'Ese premio ya se canjeó.',
  'no-alcanza': '{falta}.',
  cambio: '{sus} cambiaron hace un momento. Ahora tiene {dato}.',
  'otro-precio': 'Ese premio ahora cuesta {dato} puntos.',
  'falta-motivo': 'Escribe por qué.',
  'tope-mano': 'A mano se suman {dato} cuando mucho.',
  'ya-deshecho': 'Eso ya se deshizo.',
  'premio-usado': 'El premio que ganó con eso ya se canjeó.',
  ticket: 'Ese ticket ya no suma.',
  'ya-esta': 'Ese teléfono ya está en tu lista. Aquí sale de quién es.',
  codigo: 'Ese código no es de una tarjeta de aquí.',
  'codigo-viejo': 'Ese código ya cambió. Que te enseñe el de ahora.',
  'codigo-leido': 'Ese código ya se leyó. En unos segundos sale otro.',
  espera: 'Espera un momento.',
  'sin-comprobar': 'Falta comprobar tu teléfono.',
  'sin-red': 'Sin internet. No se sumó nada todavía.',
  fallo: 'No se pudo. Vuelve a intentar.',
}
/** «1 visita», «45 puntos». */
export const tantos = (n: number, de: Junta) => `${miles(Math.abs(n))} ${de === 'visitas' ? (Math.abs(n) === 1 ? 'visita' : 'visitas') : Math.abs(n) === 1 ? 'punto' : 'puntos'}`

export function dice({ porque, dato, frase }: No, de: Junta): string {
  if (frase) return frase
  const n = Number(dato ?? 0)
  const pon: Record<string, string> = {
    '{dinero}': enDinero(n / 100),
    '{falta}': `Le ${n === 1 ? 'falta' : 'faltan'} ${tantos(n, de)}`,
    '{sus}': de === 'visitas' ? 'Sus visitas' : 'Sus puntos',
    '{dato}': typeof dato === 'number' ? miles(dato) : String(dato ?? ''),
  }
  return DICE[porque].replace(/\{\w+\}/g, (k) => pon[k] ?? '')
}

export { elPremio, unPremio } from './cara/palabras'

export function hace(cuando: number, ahora = Date.now()) {
  const min = Math.max(0, Math.round((ahora - cuando) / 60_000))
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} ${h < 36 ? 'día' : 'días'}`
}

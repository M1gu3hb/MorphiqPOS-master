import { CODIGOS_ERROR, ErrorDominio, type PorqueNoSuma } from '@morphiqpos/contracts';

/** Lo que se le dice a quien atiende. La pantalla puede decirlo a su manera con `porque` y `dato`. */
const DICE: Readonly<Record<PorqueNoSuma, string>> = {
  apagado: 'La tarjeta de cliente frecuente está apagada.',
  'sin-tarjeta': 'Esa tarjeta ya no está.',
  'sin-cuenta': 'Esa cuenta no está pagada o se canceló.',
  'cuenta-usada': 'Esa cuenta ya sumó en una tarjeta.',
  'cuenta-vieja': 'Esa cuenta tiene más de tres días.',
  'no-cuenta': 'Lo de esa cuenta no suma en la tarjeta.',
  'no-llega': 'A esa cuenta le falta para sumar.',
  'tope-dia': 'Hoy ya sumó lo de un día.',
  'es-tuya': 'Es la tarjeta de quien lo hace o de quien lo autoriza: que sea alguien más.',
  'sin-premio': 'Ese premio ya no está.',
  'ya-canjeado': 'Ese premio ya se canjeó.',
  'no-alcanza': 'Todavía no le alcanza.',
  cambio: 'Sus puntos cambiaron hace un momento. Revisa cuántos tiene.',
  'otro-precio': 'Ese premio ahora cuesta otra cosa.',
  'tope-mano': 'A mano no se pueden sumar tantos.',
  'ya-deshecho': 'Eso ya se deshizo.',
  'premio-usado': 'El premio que ganó con eso ya se canjeó.',
  codigo: 'Ese código no es de una tarjeta de aquí.',
  'codigo-viejo': 'Ese código ya cambió. Que te enseñe el de ahora.',
  'codigo-leido': 'Ese código ya se leyó. En unos segundos sale otro.',
  'sin-telefono': 'Su ficha no tiene teléfono, y la tarjeta va con él.',
  'del-equipo': 'Es la tarjeta de alguien que trabaja aquí: no suma sola.',
  'en-una-cuenta': 'Ese premio está en una cuenta. Si no se ha cobrado, quítale ahí la cortesía; si ya se cobró, primero devuélvela completa.',
};

/** `dato`: lo que falta, cuánto cuesta ahora, cuánto tiene… según el porqué. */
export const noSuma = (porque: PorqueNoSuma, dato?: number | string): ErrorDominio =>
  new ErrorDominio(CODIGOS_ERROR.FIDELIDAD, DICE[porque], { porque, ...(dato !== undefined && { dato }) });

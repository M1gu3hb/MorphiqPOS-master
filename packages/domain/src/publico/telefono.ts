/** El teléfono de la gente en las páginas públicas: diez cifras de México, sin el país. */

const MINUTO = 60;

/** Todos en segundos. La página usa los mismos; aquí es donde cuentan. */
export const TOPES_CODIGO = {
  cifras: 6,
  dura: 10 * MINUTO,
  intentos: 5,
  otroEn: 30,
  porTelefonoHora: 3,
  porTelefonoDia: 6,
  /** Quien trae el ticket de una cuenta pagada lleva sus propias cuentas: lo de los demás no lo deja fuera. */
  porTicketDia: 6,
  /** Más con ticket: en el restaurante todos salen por la misma red. */
  porRedHora: { sinTicket: 20, conTicket: 100 },
  porNegocioHora: { sinTicket: 100, conTicket: 100 },
  /** Los que cuidan el gasto: cada código es un mensaje que alguien paga. */
  porNegocioDia: { sinTicket: 300, conTicket: 300 },
  /** Con tantos en un día, gerencia lo ve en «cómo va». */
  avisaDesde: 200,
  /** Lo que dura comprobado un aparato. */
  aparatoDura: 30 * 24 * 60 * MINUTO,
} as const;

/** Con espacios, con +52, con el 1 de antes o con 044: siempre las mismas diez cifras. */
export function limpiarTelefono(texto: string): string {
  const cifras = texto.replace(/\D/g, '');
  if (cifras.length === 13 && /^(521|044|045)/.test(cifras)) return cifras.slice(3);
  if (cifras.length === 12 && cifras.startsWith('52')) return cifras.slice(2);
  return cifras;
}

/** De una clave que existe (ninguna empieza con 0 ni con 1) y no la misma cifra diez veces. */
export const sirveTelefono = (telefono: string): boolean =>
  /^[2-9]\d{9}$/.test(telefono) && !/^(\d)\1{9}$/.test(telefono);

/** Fuera lo que no se ve: los controles y las marcas de dirección, que voltean el texto. */
export const limpiarNombre = (texto: string, largo: number): string =>
  Array.from(texto.replace(/[\p{C}<>]/gu, '').trim().replace(/\s+/g, ' ')).slice(0, largo).join('').trim();

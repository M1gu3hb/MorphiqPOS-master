/**
 * Lo que va para llevar dentro de la cuenta de una mesa: «y dos tamales para llevar». Se cobra junto,
 * pero la cocina lo tiene que empacar. La marca va al principio de la nota del platillo porque es lo
 * que ya leen la cocina, la comanda, el ticket y la cuenta: ninguno se queda sin decirlo.
 */

export const MARCA_PARA_LLEVAR = 'PARA LLEVAR';

/** El mismo con que la nota junta las opciones y lo que escribe el mesero. */
const SEPARADOR = ' · ';

export function esParaLlevar(nota: string | null | undefined): boolean {
  const limpia = (nota ?? '').trim();
  return limpia === MARCA_PARA_LLEVAR || limpia.startsWith(`${MARCA_PARA_LLEVAR}${SEPARADOR}`);
}

/** La nota con su marca delante. Marcar dos veces no la repite. */
export function notaParaLlevar(nota: string | null | undefined): string {
  const limpia = (nota ?? '').trim();
  if (esParaLlevar(limpia)) return limpia;
  return limpia === '' ? MARCA_PARA_LLEVAR : `${MARCA_PARA_LLEVAR}${SEPARADOR}${limpia}`;
}

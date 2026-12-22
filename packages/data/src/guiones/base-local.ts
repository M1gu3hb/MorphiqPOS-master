/**
 * Los guiones del motor sólo escriben en una base de ESTA computadora. Para otra hay que escribir su
 * nombre completo a mano: así nadie aplica nada en la base equivocada por un `DATABASE_URL` olvidado.
 */
const LOCALES = new Set(['localhost', '127.0.0.1', '[::1]']);

export interface BaseElegida {
  readonly cadena: string;
  /** `servidor:puerto/base`, sin usuario ni contraseña: se puede enseñar. */
  readonly nombre: string;
  readonly esLocal: boolean;
}

export function elegirBase(cadena: string | undefined, hostPermitido?: string): BaseElegida {
  if (cadena === undefined || cadena === '') throw new Error('Falta DATABASE_URL.');
  if (!URL.canParse(cadena)) throw new Error('DATABASE_URL no es una dirección de Postgres.');
  const url = new URL(cadena);
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL no es una dirección de Postgres.');
  }
  // `pg` deja que `?host=` mande sobre el servidor de la dirección: sería una puerta de atrás.
  if (url.searchParams.has('host') || url.searchParams.has('port')) {
    throw new Error('DATABASE_URL no puede llevar el servidor en los parámetros.');
  }
  const esLocal = LOCALES.has(url.hostname);
  if (!esLocal && url.hostname !== hostPermitido) {
    throw new Error(`«${url.hostname}» no es una base de esta computadora: no se toca.`);
  }
  return { cadena, nombre: `${url.host}${url.pathname}`, esLocal };
}

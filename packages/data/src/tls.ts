import { rootCertificates, type ConnectionOptions } from 'node:tls';

import { RAIZ_SUPABASE } from './certificados/supabase-root-2021.ts';

/**
 * El TLS según a quién se conecta: un Postgres de esta computadora no lo tiene; cualquier otro se
 * comprueba contra las raíces del sistema y la de Supabase. Nunca se apaga la comprobación: el canal
 * iría cifrado, pero sin saber con quién.
 */
export function tlsPara(cadena: string): ConnectionOptions | false {
  const host = new URL(cadena).hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false;
  return { rejectUnauthorized: true, ca: [...rootCertificates, RAIZ_SUPABASE] };
}

/** Las cookies del motor. Sus banderas se deciden aquí y en ningún otro lado. */

export const COOKIE_SESION = 'morphiqpos_sesion';
/** Reconoce el aparato (una caja, una tableta) de una vez para otra. */
export const COOKIE_APARATO = 'morphiqpos_aparato';
/** El lugar de un comensal en su mesa. No es una sesión: con ella no se entra al punto de venta. */
export const COOKIE_LUGAR = 'morphiqpos_lugar';
/** El teléfono que hace de pantalla de una estación de cocina. Tampoco es una sesión. */
export const COOKIE_ESTACION = 'morphiqpos_estacion';

export function leerCookie(cabecera: string | null, nombre: string): string | undefined {
  for (const parte of (cabecera ?? '').split(';')) {
    const igual = parte.indexOf('=');
    if (igual === -1 || parte.slice(0, igual).trim() !== nombre) continue;
    try {
      return decodeURIComponent(parte.slice(igual + 1).trim());
    } catch {
      // Mal escrita: vale lo mismo que no traerla.
      return undefined;
    }
  }
  return undefined;
}

export interface OpcionesDeCookie {
  /** Nulo: se va al cerrar el navegador. */
  readonly maxEdadSegundos: number | null;
  readonly segura: boolean;
}

/**
 * `HttpOnly`: el código de la página no la puede leer. `SameSite=Lax`: no acompaña lo que mande otro
 * sitio; con `Strict`, quien abre el sistema desde un enlace aparecería siempre fuera.
 */
export function escribirCookie(
  nombre: string,
  valor: string,
  { maxEdadSegundos, segura }: OpcionesDeCookie,
): string {
  return [
    `${nombre}=${encodeURIComponent(valor)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    ...(maxEdadSegundos === null ? [] : [`Max-Age=${String(maxEdadSegundos)}`]),
    ...(segura ? ['Secure'] : []),
  ].join('; ');
}

export function borrarCookie(nombre: string, segura: boolean): string {
  return escribirCookie(nombre, '', { maxEdadSegundos: 0, segura });
}

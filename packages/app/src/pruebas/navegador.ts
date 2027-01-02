import type { Entorno } from '../entorno.ts';
import type { crearPuerta, RespuestaHttp } from '../http/puerta.ts';

/** La configuración de un negocio de prueba. */
export const entornoDe = (slug: string): Entorno => ({
  secretoSesion: 's'.repeat(32),
  pimienta: 'p'.repeat(32),
  clavePines: null,
  organizacion: slug,
  origenes: ['http://localhost'],
  cookiesSeguras: false,
  secretoDeClientes: 'c'.repeat(32),
  origenDeClientes: null,
  reservasAbiertas: false,
  almacenDeImagenes: null,
});

/** Un navegador contra la puerta de verdad: guarda las cookies que le mandan. */
export function navegadorEn(puerta: ReturnType<typeof crearPuerta>, desde: string) {
  const frasco = new Map<string, string>();
  return {
    frasco,
    async pedir(
      accion: string,
      entrada: unknown = {},
      clave?: string,
      mas: Readonly<Record<string, string>> = {},
    ): Promise<RespuestaHttp> {
      const cabeceras: Record<string, string> = {
        'content-type': 'application/json',
        'content-length': '20',
        'x-morphiqpos-request': '1',
        'x-forwarded-for': desde,
        cookie: [...frasco].map(([nombre, valor]) => `${nombre}=${valor}`).join('; '),
        ...(clave === undefined ? {} : { 'idempotency-key': clave }),
        ...mas,
      };
      const respuesta = await puerta(accion, {
        metodo: 'POST',
        cabeceras: { get: (nombre) => cabeceras[nombre] ?? null },
        leerCuerpo: async () => entrada,
      });
      for (const cookie of respuesta.cabeceras['set-cookie'] ?? []) {
        const [par = '', ...banderas] = cookie.split('; ');
        const [nombre = '', valor = ''] = par.split('=');
        if (banderas.includes('Max-Age=0')) frasco.delete(nombre);
        else frasco.set(nombre, valor);
      }
      return respuesta;
    },
    entrar(pin: string) {
      return this.pedir('entrar', { pin });
    },
  };
}

import { randomUUID } from 'node:crypto';

import { obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';

import type { Entorno } from '../entorno.ts';
import { clavesDe } from '../publico/accion.ts';
import { ponerEnlace } from '../publico/enlace.ts';
import { crearPuertaPublica, type RespuestaPublicaHttp } from '../publico/puerta.ts';
import type { Proveedores } from '../publico/proveedores.ts';
import { RUTAS_PUBLICAS } from '../publico/rutas.ts';
import { SECRETO } from './fidelidad.ts';
import { entornoDe } from './navegador.ts';
import type { Servicio } from './servicio.ts';

/** Las páginas de los clientes contra su puerta de verdad. Los mensajes no salen: se quedan en `recados`. */

export const ORIGEN = 'https://clientes.prueba';

export interface OtrasPaginas {
  readonly entorno?: Partial<Entorno>;
  readonly proveedores?: Partial<Proveedores>;
  readonly reloj?: () => Date;
}

/** Un celular de la calle: guarda sus cookies y tiene su propia red. */
export interface Celular {
  readonly frasco: Map<string, string>;
  pedir(accion: string, cuerpo?: object, mas?: OtraPeticion): Promise<RespuestaPublicaHttp>;
}
export interface OtraPeticion {
  readonly enlace?: string;
  readonly metodo?: string;
  readonly cabeceras?: Readonly<Record<string, string | null>>;
}

export async function paginasDe(s: Servicio, { entorno = {}, proveedores = {}, reloj }: OtrasPaginas = {}) {
  const enlace = `prueba-${randomUUID().slice(0, 12)}`;
  await s.como('Dueña').hace(ponerEnlace, { enlace });
  const recados: { readonly telefono: string; readonly texto: string }[] = [];
  const puerta = crearPuertaPublica(
    RUTAS_PUBLICAS,
    () => ({ ...entornoDe(s.negocio.slug), origenDeClientes: ORIGEN, ...entorno }),
    {
      mandar: async ({ telefono, texto }) => {
        recados.push({ telefono, texto });
      },
      esPersona: async () => true,
      cobrar: null,
      ...proveedores,
    },
    reloj,
  );

  const celular = (red: string = randomUUID()): Celular => {
    const frasco = new Map<string, string>();
    return {
      frasco,
      async pedir(accion, cuerpo = {}, { enlace: otro = enlace, metodo = 'POST', cabeceras: mas = {} } = {}) {
        const cabeceras: Record<string, string | null> = {
          'content-type': 'application/json',
          'content-length': String(JSON.stringify(cuerpo).length),
          'x-morphiqpos-request': '1',
          origin: ORIGEN,
          'x-forwarded-for': red,
          cookie: [...frasco].map(([nombre, valor]) => `${nombre}=${valor}`).join('; '),
          ...mas,
        };
        const respuesta = await puerta(accion, otro, {
          metodo,
          cabeceras: { get: (nombre) => cabeceras[nombre] ?? null },
          leerCuerpo: async () => cuerpo,
        });
        for (const cookie of [respuesta.cabeceras['set-cookie'] ?? []].flat()) {
          const [par = '', ...banderas] = cookie.split('; ');
          const [nombre = '', valor = ''] = par.split('=');
          if (banderas.includes('Max-Age=0')) frasco.delete(nombre);
          else frasco.set(nombre, valor);
        }
        return respuesta;
      },
    };
  };

  /** El código que le llegó al último. */
  const elCodigo = () => /\d{6}/.exec(recados.at(-1)?.texto ?? '')?.[0] ?? '';
  /** Un celular con su teléfono ya comprobado. */
  const comprobado = async (telefono: string): Promise<Celular> => {
    const suyo = celular();
    const { cuerpo } = await suyo.pedir('telefono-codigo', { telefono, reto: 'reto', intento: randomUUID() });
    const { envio } = cuerpo as { envio?: string };
    const hecho = await suyo.pedir('telefono-comprobar', { envio, codigo: elCodigo() });
    if (!hecho.cuerpo.ok) throw new Error(`No se comprobó: ${JSON.stringify([cuerpo, hecho.cuerpo])}`);
    return suyo;
  };
  /** Como si ya hubiera pasado el medio minuto entre un código y otro: esa cuenta la lleva el reloj de la base. */
  const otroRato = async (telefono: string): Promise<void> => {
    await sql`delete from limite_tasa where clave = ${claveDe(`telefono:${telefono}`, 30)}`.execute(obtenerDb());
  };
  const claveDe = (de: string, ventanaSegundos: number): string => {
    const { organizacionId } = s.negocio;
    const negocio = { organizacionId, sucursalId: '', nombre: '', direccion: null, telefono: null, zona: '' };
    return clavesDe({ secreto: SECRETO, negocio }, [{ de, intentos: 1, ventanaSegundos }])[0]?.clave ?? '';
  };
  /** Cuántos van en esa cuenta. */
  const llevan = async (de: string, ventanaSegundos: number): Promise<number> => {
    const { rows } = await sql<{ intentos: number }>`
      select intentos from limite_tasa where clave = ${claveDe(de, ventanaSegundos)}`.execute(obtenerDb());
    return rows[0]?.intentos ?? 0;
  };
  /** Como si ya hubieran pasado tantos. */
  const gastar = async (de: string, ventanaSegundos: number, cuantos: number): Promise<void> => {
    await sql`
      insert into limite_tasa (clave, ventana_en, intentos) values (${claveDe(de, ventanaSegundos)}, now(), ${cuantos})
      on conflict (clave) do update set intentos = excluded.intentos`.execute(obtenerDb());
  };
  /** Tantos códigos mandados hoy, directo en la base. */
  const enLaBase = async (cuantos: number): Promise<void> => {
    await sql`
      insert into telefono_codigos (organizacion_id, telefono_huella, codigo_huella, intento_huella, termina, vence_en)
      select ${s.negocio.organizacionId}, repeat('a', 64), repeat('b', 64), encode(sha256(n::text::bytea), 'hex'), '00', now()
        from generate_series(1, ${cuantos}::int) n`.execute(obtenerDb());
  };
  return { enlace, recados, celular, elCodigo, comprobado, otroRato, llevan, gastar, enLaBase };
}

export type Paginas = Awaited<ReturnType<typeof paginasDe>>;

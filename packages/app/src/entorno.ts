import { z } from 'zod';

import type { AlmacenDeImagenes } from './imagenes/almacen.ts';

/** La configuración del servidor. Se comprueba entera al primer uso: es mejor no abrir que abrir a medias. */
export interface Entorno {
  /** Firma las cookies de sesión. */
  readonly secretoSesion: string;
  /** Lo que le falta a quien se robe la base para probar PIN. Vive sólo en el servidor. */
  readonly pimienta: string;
  /** Con qué se guarda la copia de cada PIN para que la dueña lo pueda ver. Nula: no se guarda y nadie lo ve. */
  readonly clavePines: Buffer | null;
  /** El `slug` del negocio que atiende este servidor. */
  readonly organizacion: string;
  /** Las direcciones propias desde las que se acepta escribir. */
  readonly origenes: readonly string[];
  readonly cookiesSeguras: boolean;
  /** De aquí salen las llaves de lo que usan los clientes, como el código de su tarjeta. Nulo: apagado. */
  readonly secretoDeClientes: string | null;
  /** La dirección de las páginas de los clientes, que no es la del punto de venta. Nulo: ninguna está abierta. */
  readonly origenDeClientes: string | null;
  /** Si la página de reservaciones se abre ahí. Apagada mientras no se pida. */
  readonly reservasAbiertas: boolean;
  /** Dónde se guardan las imágenes de los negocios. Nulo: en ningún lado, y cada una se queda en el aparato que la puso. */
  readonly almacenDeImagenes: AlmacenDeImagenes | null;
}

/** Lo que falta o está mal. Su mensaje nombra variables, nunca valores: se puede anotar. */
export class ErrorDeEntorno extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeEntorno';
  }
}

const DE_EJEMPLO = /cambia|ejemplo|example|change.?me|placeholder/i;

const secreto = z
  .string()
  .min(32)
  .refine((valor) => !DE_EJEMPLO.test(valor));

const direccion = z.url({ protocol: /^https?$/ }).transform((valor) => new URL(valor).origin);

const LARGO_DE_LA_CLAVE = 32;
/** Es opcional: una que no sirve cuenta como no tenerla, y el negocio abre igual. La misma que usa el motor viejo. */
const claveDePines = z
  .string()
  .default('')
  .transform((texto) => {
    const limpia = texto.trim();
    const clave = Buffer.from(/^[\w+/-]+={0,2}$/.test(limpia) ? limpia : '', 'base64');
    return clave.length === LARGO_DE_LA_CLAVE ? clave : null;
  });

const vacia = (valor: unknown) => (valor === '' ? undefined : valor);

/** Todo lo del almacén es opcional: si falta algo o no sirve, es como no tenerlo, y el negocio abre igual. */
const siSirve = <T extends z.ZodType>(que: T) => z.preprocess(vacia, que.optional()).catch(undefined);
const cubeta = siSirve(z.url({ protocol: /^https?$/ }).transform((valor) => valor.replace(/\/+$/, '')));

const esquema = z
  .object({
    DATABASE_URL: z.string().min(1),
    SESSION_SECRET: secreto,
    PIN_PEPPER: secreto,
    PIN_CIFRADO_CLAVE: claveDePines,
    APP_URL: direccion,
    APP_URL_ALTERNAS: z
      .string()
      .default('')
      .transform((lista) => lista.split(',').map((una) => una.trim()).filter((una) => una !== ''))
      .pipe(z.array(direccion)),
    ORGANIZACION: z.string().regex(/^[a-z0-9-]{2,60}$/),
    NODE_ENV: z.string().default('development'),
    CLIENTES_SECRET: z.preprocess(vacia, secreto.optional()),
    CLIENTES_URL: z.preprocess(vacia, direccion.optional()),
    RESERVAS_ABIERTAS: z.string().default(''),
    IMAGENES_ESCRIBE: cubeta,
    IMAGENES_SE_VEN: cubeta,
    IMAGENES_REGION: siSirve(z.string().regex(/^[a-z0-9-]{2,40}$/)),
    IMAGENES_LLAVE_ID: siSirve(z.string().min(8)),
    IMAGENES_LLAVE: siSirve(z.string().min(16)),
  })
  .refine((e) => e.PIN_PEPPER !== e.SESSION_SECRET, { path: ['PIN_PEPPER'] })
  .refine((e) => ![e.PIN_PEPPER, e.SESSION_SECRET].includes(e.CLIENTES_SECRET ?? ''), { path: ['CLIENTES_SECRET'] })
  // En la misma dirección, un descuido de la página pública trabajaría con la sesión de quien atiende.
  .refine((e) => ![e.APP_URL, ...e.APP_URL_ALTERNAS].includes(e.CLIENTES_URL ?? ''), { path: ['CLIENTES_URL'] })
  .refine((e) => e.CLIENTES_URL === undefined || e.CLIENTES_SECRET !== undefined, { path: ['CLIENTES_SECRET'] });

type Leido = z.infer<typeof esquema>;
function almacenDe(data: Leido): AlmacenDeImagenes | null {
  const { IMAGENES_ESCRIBE: escribe, IMAGENES_SE_VEN: seVen, IMAGENES_REGION: region, IMAGENES_LLAVE_ID: llaveId, IMAGENES_LLAVE: llave } = data;
  return escribe && seVen && region && llaveId && llave ? { escribe, seVen, region, llaveId, llave } : null;
}

export function leerEntorno(variables: Readonly<Record<string, string | undefined>>): Entorno {
  const leido = esquema.safeParse(variables);
  if (!leido.success) {
    const nombres = new Set(leido.error.issues.map((problema) => String(problema.path[0])));
    throw new ErrorDeEntorno(`Falta o no sirve la configuración: ${[...nombres].join(', ')}.`);
  }
  const { data } = leido;
  return {
    secretoSesion: data.SESSION_SECRET,
    pimienta: data.PIN_PEPPER,
    clavePines: data.PIN_CIFRADO_CLAVE,
    organizacion: data.ORGANIZACION,
    origenes: [data.APP_URL, ...data.APP_URL_ALTERNAS],
    // Sin https el navegador tira las cookies `Secure`: en la red local nadie podría entrar.
    cookiesSeguras: data.NODE_ENV === 'production' && data.APP_URL.startsWith('https:'),
    secretoDeClientes: data.CLIENTES_SECRET ?? null,
    origenDeClientes: data.CLIENTES_URL ?? null,
    reservasAbiertas: data.CLIENTES_URL !== undefined && data.RESERVAS_ABIERTAS === '1',
    almacenDeImagenes: almacenDe(data),
  };
}

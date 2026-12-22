import { z } from 'zod';

/** La configuración del servidor. Se comprueba entera al primer uso: es mejor no abrir que abrir a medias. */
export interface Entorno {
  /** Firma las cookies de sesión. */
  readonly secretoSesion: string;
  /** Lo que le falta a quien se robe la base para probar PIN. Vive sólo en el servidor. */
  readonly pimienta: string;
  /** El `slug` del negocio que atiende este servidor. */
  readonly organizacion: string;
  /** Las direcciones propias desde las que se acepta escribir. */
  readonly origenes: readonly string[];
  readonly cookiesSeguras: boolean;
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

const esquema = z
  .object({
    DATABASE_URL: z.string().min(1),
    SESSION_SECRET: secreto,
    PIN_PEPPER: secreto,
    APP_URL: direccion,
    APP_URL_ALTERNAS: z
      .string()
      .default('')
      .transform((lista) => lista.split(',').map((una) => una.trim()).filter((una) => una !== ''))
      .pipe(z.array(direccion)),
    ORGANIZACION: z.string().regex(/^[a-z0-9-]{2,60}$/),
    NODE_ENV: z.string().default('development'),
  })
  .refine((e) => e.PIN_PEPPER !== e.SESSION_SECRET, { path: ['PIN_PEPPER'] });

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
    organizacion: data.ORGANIZACION,
    origenes: [data.APP_URL, ...data.APP_URL_ALTERNAS],
    // Sin https el navegador tira las cookies `Secure`: en la red local nadie podría entrar.
    cookiesSeguras: data.NODE_ENV === 'production' && data.APP_URL.startsWith('https:'),
  };
}

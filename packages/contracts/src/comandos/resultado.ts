/**
 * Lo que devuelve una acción: una unión, no una excepción.
 *
 * Con `{ ok: false, error }` la pantalla no puede ignorar un fallo sin que el compilador lo diga. Si
 * lo que falla es la base, el envoltorio contesta `ERROR_INTERNO` y nunca el mensaje de Postgres,
 * que enseña nombres de tablas.
 */

/** Códigos estables de una acción que no se hizo. */
export const CODIGOS_COMANDO = {
  /** La entrada no pasó el esquema. */
  ENTRADA_INVALIDA: 'ENTRADA_INVALIDA',
  /** No hay sesión, o ya venció. */
  NO_AUTENTICADO: 'NO_AUTENTICADO',
  /** El puesto no puede hacer esto. */
  SIN_PERMISO: 'SIN_PERMISO',
  /** El negocio no tiene esta función: no es un restaurante o apagó el módulo. */
  PAQUETE_NO_INCLUYE: 'PAQUETE_NO_INCLUYE',
  /** Falta la clave que evita hacer lo mismo dos veces. */
  IDEMPOTENCIA_REQUERIDA: 'IDEMPOTENCIA_REQUERIDA',
  /** La misma clave con otros datos: es un error de la pantalla, no un reintento. */
  IDEMPOTENCIA_CONFLICTO: 'IDEMPOTENCIA_CONFLICTO',
  /** Otra petición con la misma clave sigue en curso. */
  COMANDO_EN_CURSO: 'COMANDO_EN_CURSO',
  /** No existe, o es de otro negocio, que se ve igual. */
  NO_ENCONTRADO: 'NO_ENCONTRADO',
  /** Alguien más lo cambió primero. */
  CONFLICTO_ESTADO: 'CONFLICTO_ESTADO',
  /** No cumple una regla del negocio. */
  REGLA_DE_NEGOCIO: 'REGLA_DE_NEGOCIO',
  /** Demasiados intentos seguidos. */
  DEMASIADOS_INTENTOS: 'DEMASIADOS_INTENTOS',
  /** Cualquier cosa inesperada. Sin detalle: sólo el número de correlación. */
  ERROR_INTERNO: 'ERROR_INTERNO',
} as const;

export type CodigoComando = (typeof CODIGOS_COMANDO)[keyof typeof CODIGOS_COMANDO];

/** El estado HTTP de cada código, en un solo sitio. */
export const ESTADO_HTTP: Readonly<Record<CodigoComando, number>> = {
  ENTRADA_INVALIDA: 400,
  NO_AUTENTICADO: 401,
  SIN_PERMISO: 403,
  PAQUETE_NO_INCLUYE: 403,
  IDEMPOTENCIA_REQUERIDA: 400,
  IDEMPOTENCIA_CONFLICTO: 409,
  COMANDO_EN_CURSO: 409,
  NO_ENCONTRADO: 404,
  CONFLICTO_ESTADO: 409,
  REGLA_DE_NEGOCIO: 422,
  DEMASIADOS_INTENTOS: 429,
  ERROR_INTERNO: 500,
};

/** Qué campo no pasó la validación y por qué. Nunca trae el valor recibido. */
export interface ProblemaDeCampo {
  readonly ruta: string;
  readonly problema: string;
}

export interface ErrorComando {
  readonly codigo: CodigoComando;
  /** Para la persona que está en la caja, en español. */
  readonly mensaje: string;
  /** Datos del fallo. Nunca lleva secretos ni datos de clientes. */
  readonly datos?: Readonly<Record<string, string | number | boolean | null>>;
  /** Sólo con `ENTRADA_INVALIDA`. */
  readonly problemas?: readonly ProblemaDeCampo[];
}

export type Resultado<T> =
  | {
      readonly ok: true;
      readonly datos: T;
      readonly correlationId: string;
      /** `true` si es la respuesta guardada de una petición repetida: no se ejecutó otra vez. */
      readonly reintento: boolean;
    }
  | {
      readonly ok: false;
      readonly error: ErrorComando;
      readonly correlationId: string;
    };

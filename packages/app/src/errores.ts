import type { CodigoComando, ErrorComando } from '@morphiqpos/contracts';
import type { ZodType } from 'zod';

/**
 * Los mensajes que ve la persona en la caja, y la validación de lo que llega. Nunca sale el mensaje de
 * Postgres (enseña tablas) ni el valor recibido (puede ser un teléfono o un PIN en el campo equivocado).
 */
const MENSAJES: Readonly<Record<CodigoComando, string>> = {
  ENTRADA_INVALIDA: 'Hay datos incompletos o mal escritos.',
  NO_AUTENTICADO: 'La sesión terminó. Vuelve a entrar.',
  SIN_PERMISO: 'Tu puesto no tiene permiso para hacer esto.',
  PAQUETE_NO_INCLUYE: 'Esta función no está activa en este negocio.',
  IDEMPOTENCIA_REQUERIDA: 'Falta la clave que evita cobrar dos veces. Recarga e intenta de nuevo.',
  IDEMPOTENCIA_CONFLICTO: 'Los datos cambiaron a medio camino. Recarga antes de reintentar.',
  COMANDO_EN_CURSO: 'La operación anterior sigue en curso. Espera un momento y reintenta.',
  NO_ENCONTRADO: 'No se encontró lo que buscabas.',
  CONFLICTO_ESTADO: 'Alguien más cambió esto mientras trabajabas. Recarga y revisa.',
  REGLA_DE_NEGOCIO: 'La operación no cumple una regla del negocio.',
  DEMASIADOS_INTENTOS: 'Demasiados intentos. Espera un momento.',
  ERROR_INTERNO: 'Algo falló de nuestro lado. Nada se guardó a medias.',
};

export function fallo(codigo: CodigoComando): ErrorComando {
  return { codigo, mensaje: MENSAJES[codigo] };
}

export type Validacion<T> =
  | { readonly ok: true; readonly datos: T }
  | { readonly ok: false; readonly error: ErrorComando };

/**
 * Valida lo que llegó. Un campo que el esquema no declara se rechaza en vez de ignorarse: así nadie
 * acaba leyendo un `totalCentavos` que mandó la pantalla «porque ya venía».
 */
export function validar<T>(esquema: ZodType<T>, valor: unknown): Validacion<T> {
  const posible = esquema as { strict?: () => ZodType<T> };
  const estricto = typeof posible.strict === 'function' ? posible.strict() : esquema;
  const resultado = estricto.safeParse(valor);
  if (resultado.success) return { ok: true, datos: resultado.data };
  const problemas = resultado.error.issues.map((problema) => ({
    ruta: problema.path.map(String).join('.') || '(raíz)',
    problema: problema.code,
  }));
  return { ok: false, error: { ...fallo('ENTRADA_INVALIDA'), problemas } };
}

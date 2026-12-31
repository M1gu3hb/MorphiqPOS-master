import { createHash, createHmac } from 'node:crypto';

/**
 * Lo que se guarda en la auditoría no lleva secretos ni el teléfono de un cliente: alguien la va a leer,
 * exportar y mandar por correo. Se tapa por el NOMBRE de la clave, a cualquier profundidad; adivinar por la
 * forma del valor falla en silencio. «Propina» contiene «pin» y no es un secreto.
 */
const CLAVES_SENSIBLES =
  /((?<!pro)pin|hash|password|contrase|token|secret|authorization|cookie|pepper|pimienta|^dispositivo$|^telefono$)/i;

/**
 * `autorizacion` es a veces la firma del supervisor (`cuerpo.firma`, una credencial) y a veces su
 * número de un solo uso, que hay que conservar porque prueba que ya se gastó.
 */
const CLAVE_DE_AUTORIZACION = /^autorizacion$/i;
const LARGO_DE_UN_NUMERO_DE_USO = 64;

function esSensible(clave: string, contenido: unknown): boolean {
  if (CLAVES_SENSIBLES.test(clave)) return true;
  if (!CLAVE_DE_AUTORIZACION.test(clave)) return false;
  const esNumeroDeUso =
    typeof contenido === 'string' &&
    !contenido.includes('.') &&
    contenido.length <= LARGO_DE_UN_NUMERO_DE_USO;
  return !esNumeroDeUso;
}

const MAXIMO_BYTES = 32 * 1024;
const PROFUNDIDAD_MAXIMA = 12;

/** Una copia sin secretos. Los centavos (`bigint`) pasan a texto, porque JSON no los sabe escribir. */
export function sanear(valor: unknown, profundidad = 0): unknown {
  if (profundidad > PROFUNDIDAD_MAXIMA) return '[demasiado profundo]';
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'bigint') return valor.toString();
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean') {
    return valor;
  }
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map((elemento) => sanear(elemento, profundidad + 1));
  if (typeof valor !== 'object') return '[no serializable]';
  return Object.fromEntries(
    Object.entries(valor).map(([clave, contenido]) => [
      clave,
      esSensible(clave, contenido) ? '[redactado]' : sanear(contenido, profundidad + 1),
    ]),
  );
}

/** Sin secretos y de tamaño razonable: si se pasa, queda sólo la constancia y su huella. */
export function payloadDeAuditoria(
  valor: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const saneado = sanear(valor) as Record<string, unknown>;
  const bytes = Buffer.byteLength(JSON.stringify(saneado), 'utf8');
  return bytes <= MAXIMO_BYTES ? saneado : { truncado: true, bytes, huella: huella(saneado) };
}

/** La huella de una entrada. `{a,b}` y `{b,a}` son la misma petición y dan la misma. */
export function huella(valor: unknown): string {
  return createHash('sha256').update(canonico(valor)).digest('hex');
}

/**
 * La que se guarda en la base: sellada con el secreto del servidor. Lo que se teclea cabe en pocas
 * combinaciones, y sin sello la huella se podría cotejar con cada una.
 */
export function huellaSellada(valor: unknown, pimienta: string): string {
  const llave = createHmac('sha256', pimienta).update('huella-de-accion').digest();
  return createHmac('sha256', llave).update(canonico(valor)).digest('hex');
}

function canonico(valor: unknown): string {
  if (valor === null || valor === undefined) return 'null';
  if (typeof valor === 'bigint') return `"${valor.toString()}"`;
  if (typeof valor !== 'object') return JSON.stringify(valor);
  if (valor instanceof Date) return JSON.stringify(valor.toISOString());
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  const entradas = Object.entries(valor)
    .filter(([, contenido]) => contenido !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([clave, contenido]) => `${JSON.stringify(clave)}:${canonico(contenido)}`);
  return `{${entradas.join(',')}}`;
}

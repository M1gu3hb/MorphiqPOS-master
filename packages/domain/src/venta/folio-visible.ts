/**
 * El folio como se lee: «MP-4177» una cuenta y «MP-C-0214» un corte. La base guarda la serie y el
 * número; las letras de adelante las elige el negocio. Es el único lugar que arma un folio y el
 * único que entiende lo que se teclea para buscarlo.
 */

/** Las series de la base (`folios.serie`). */
export const SERIE_DE_CUENTAS = 'A';
export const SERIE_DE_CORTES = 'CC';
/** El papel de una devolución. */
export const SERIE_DE_DEVOLUCIONES = 'D';

/** El corte se lee con cuatro cifras; la cuenta, sin ceros. */
const CIFRAS_DEL_CORTE = 4;

const PREFIJO = /^[A-Z]{2,4}$/;
const NUMERO = /^\d+$/;

/** El prefijo listo para guardar, o `null` si no sirve: de 2 a 4 letras, sin acentos ni números. */
export function prefijoDeFolio(texto: string): string | null {
  const limpio = texto.trim().toUpperCase();
  return PREFIJO.test(limpio) ? limpio : null;
}

/**
 * El folio listo para pintar. Vacío si la cuenta aún no tiene (lo recibe al cobrarse). Lo que ya
 * viene armado se queda igual: nunca sale «MP-MP-4177». Sin prefijo, sale sin él.
 */
export function folioVisible(
  serie: string,
  folio: string | number | bigint | null | undefined,
  prefijo: string | null,
): string {
  const texto = String(folio ?? '').trim();
  if (!NUMERO.test(texto)) return texto;
  const sigla = serie === SERIE_DE_CUENTAS ? '' : serie === SERIE_DE_CORTES ? 'C' : serie;
  const numero = String(BigInt(texto)).padStart(serie === SERIE_DE_CORTES ? CIFRAS_DEL_CORTE : 1, '0');
  return [prefijo ?? '', sigla, numero].filter((parte) => parte !== '').join('-');
}

export interface FolioEntendido {
  /** La serie que nombra lo tecleado, o `null` si sólo se tecleó el número. */
  readonly serie: string | null;
  /** Sin ceros a la izquierda. */
  readonly numero: string;
}

/**
 * Lo que se teclea para buscar («4177», «mp4177», «MP-C-214»), entendido. Es el camino de regreso de
 * `folioVisible`. Lo que no termina en un número, o lleva letras de otro lado, no es un folio de aquí.
 */
export function entenderElFolio(texto: string, prefijo: string | null): FolioEntendido | null {
  const partes = /^([A-Z]*)(\d+)$/.exec(texto.toUpperCase().replace(/[\s-]+/g, ''));
  if (partes === null) return null;
  const letras = partes[1] ?? '';
  const numero = String(BigInt(partes[2] ?? '0'));
  if (letras === '') return { serie: null, numero };
  const conPrefijo = prefijo !== null && letras.startsWith(prefijo);
  const sigla = conPrefijo ? letras.slice(prefijo.length) : letras;
  if (sigla === '') return { serie: SERIE_DE_CUENTAS, numero };
  if (sigla === 'C') return { serie: SERIE_DE_CORTES, numero };
  return conPrefijo ? { serie: sigla, numero } : null;
}

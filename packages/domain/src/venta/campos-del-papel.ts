/**
 * Qué lleva cada papel y cuántas copias salen. Lo decide el negocio en «Ticket y folios»; lo leen el
 * servidor al guardarlo y todo lo que imprime o enseña un papel.
 *
 * Mesa, folio, fecha, platillos y total no se pueden quitar, y por eso no están: sin eso el papel no
 * sirve para reclamar. Los números de folio tampoco: salen de la base, no de aquí.
 */

export const PAPELES = ['ticket', 'precuenta', 'comanda', 'corte'] as const;
export type Papel = (typeof PAPELES)[number];

/** Los renglones que cada papel puede llevar o no, en el orden en que salen. */
export const RENGLONES_DEL_PAPEL = {
  ticket: ['logo', 'sucursal', 'direccion', 'telefono', 'rfc', 'atendio', 'cliente', 'desglose', 'pago', 'qr', 'mensaje'],
  // Sin «pago»: todavía no se cobra.
  precuenta: ['logo', 'sucursal', 'direccion', 'telefono', 'rfc', 'atendio', 'cliente', 'desglose', 'qr', 'mensaje'],
  comanda: ['atendio'],
  corte: ['logo', 'sucursal', 'entrega'],
} as const satisfies Readonly<Record<Papel, readonly string[]>>;
export type RenglonDelPapel = (typeof RENGLONES_DEL_PAPEL)[Papel][number];

export const LARGO_DEL_MENSAJE = 48;
export const COPIAS_MAXIMAS = 3;

export interface AjustesDelPapel {
  /** Lo que se quitó de cada papel. */
  readonly fuera: Readonly<Record<Papel, readonly RenglonDelPapel[]>>;
  readonly copias: Readonly<Record<Papel, number>>;
  readonly mensaje: string;
}

const SIN_DATOS = ['direccion', 'telefono', 'rfc'] as const;

export const PAPEL_DE_FABRICA: AjustesDelPapel = {
  fuera: { ticket: SIN_DATOS, precuenta: SIN_DATOS, comanda: [], corte: [] },
  copias: { ticket: 1, precuenta: 1, comanda: 1, corte: 1 },
  mensaje: '¡Gracias por tu visita!',
};

/** Los renglones que sí salen en ese papel, en su orden. */
export function renglonesQueSalen(ajustes: AjustesDelPapel, papel: Papel): readonly RenglonDelPapel[] {
  return RENGLONES_DEL_PAPEL[papel].filter((renglon) => !ajustes.fuera[papel].includes(renglon));
}

/** Lo guardado, revisado: lo que falta o no se entiende vuelve a lo de fábrica, papel por papel. */
export function leerAjustesDelPapel(guardado: unknown): AjustesDelPapel {
  const { fuera, copias, mensaje } = comoObjeto(guardado);
  const quitados = comoObjeto(fuera);
  const cuantas = comoObjeto(copias);
  return {
    fuera: porPapel((papel) => {
      const lista: unknown = quitados[papel];
      if (!Array.isArray(lista)) return PAPEL_DE_FABRICA.fuera[papel];
      // Se recorren los del papel y no la lista: así no entran repetidos ni los de otro papel.
      return RENGLONES_DEL_PAPEL[papel].filter((renglon) => lista.includes(renglon));
    }),
    copias: porPapel((papel) => {
      const n = cuantas[papel];
      if (typeof n !== 'number' || !Number.isInteger(n)) return PAPEL_DE_FABRICA.copias[papel];
      return Math.min(COPIAS_MAXIMAS, Math.max(1, n));
    }),
    mensaje: typeof mensaje === 'string' ? enUnRenglon(mensaje) : PAPEL_DE_FABRICA.mensaje,
  };
}

/**
 * El mensaje va a la impresora: los saltos y los caracteres de control, que para ella son órdenes, se
 * vuelven espacios. Se corta por caracteres completos, para no partir un emoji. Vacío es sin mensaje.
 */
function enUnRenglon(texto: string): string {
  const limpio = texto.replace(/[\p{Cc}\s]+/gu, ' ').trim();
  return Array.from(limpio).slice(0, LARGO_DEL_MENSAJE).join('');
}

function comoObjeto(valor: unknown): Readonly<Partial<Record<string, unknown>>> {
  return typeof valor === 'object' && valor !== null ? { ...valor } : {};
}

function porPapel<T>(de: (papel: Papel) => T): Readonly<Record<Papel, T>> {
  return { ticket: de('ticket'), precuenta: de('precuenta'), comanda: de('comanda'), corte: de('corte') };
}

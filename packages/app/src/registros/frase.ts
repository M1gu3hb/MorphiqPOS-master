import type { FamiliaDeHecho, TipoDeHilo } from '@morphiqpos/contracts';
import type { repoRegistros } from '@morphiqpos/data';
import { loQueLleva } from '@morphiqpos/domain/venta';

import { enPesos } from '../entradas.ts';
import { ids, type Payload } from './leer-rastro.ts';
import type { Nombres } from './nombres.ts';

/** Lo que una acción anotada dice en palabras. */
export interface Frase {
  readonly familia: FamiliaDeHecho;
  readonly que: string;
  readonly dice: string;
  readonly detalle?: string | null;
  readonly motivo?: string | null;
  readonly centavos?: bigint | null;
  readonly hilos?: readonly (Hilo | null)[];
  readonly ojo?: string | null;
  /** Con qué se le reconoce a lo que después lo deshaga. */
  readonly hizo?: string | null;
  readonly deshace?: string | null;
}

export interface Hilo {
  readonly tipo: TipoDeHilo;
  readonly id: string;
  readonly nombre: string;
}

export interface ParaEscribir {
  readonly rastro: repoRegistros.RastroLeido;
  /** Su payload: lo que de verdad pasó. En `entrada`, lo que se pidió. */
  readonly p: Payload;
  readonly n: Nombres;
  /** Falso para la caja: lo que falta o sobra sólo lo ve gerencia. */
  readonly deGerencia: boolean;
}

/** Nula: esa vez no pasó nada que contar. */
export type Escribir = (una: ParaEscribir) => Frase | null;
export type Frases = Readonly<Record<string, Escribir>>;

export const junto = (...partes: readonly (string | null | false | undefined)[]): string | null => {
  const dichas = partes.filter((parte): parte is string => typeof parte === 'string' && parte !== '');
  return dichas.length === 0 ? null : dichas.join(' · ');
};

const EN_FRASE: readonly (readonly [RegExp, string])[] = [
  [/^Mesa /, 'la mesa '],
  [/^Pedido /, 'el pedido '],
];
/** «Mesa 7» dentro de una frase: «la mesa 7». */
export const enFrase = (nombre: string): string =>
  EN_FRASE.reduce((dicho, [forma, queda]) => dicho.replace(forma, queda), nombre);

/** De qué cuenta se habla, y su hilo. */
export function laCuenta({ n }: ParaEscribir, id: string | null) {
  const cuenta = n.de('cuenta', id);
  const nombre = cuenta?.nombre ?? 'Cuenta';
  const hilo: Hilo | null = id === null ? null : { tipo: 'cuenta', id, nombre };
  return { hilo, folio: cuenta?.extra ?? null, dicha: nombre === 'Cuenta' ? 'una cuenta' : enFrase(nombre) };
}

export function laCaja({ n }: ParaEscribir, id: string | null) {
  const nombre = n.de('caja', id)?.nombre ?? 'la caja';
  const hilo: Hilo | null = id === null ? null : { tipo: 'caja', id, nombre };
  return { hilo, nombre };
}

export const conSigno = (centavos: bigint | null): string | null => (centavos === null ? null : enPesos(centavos));

const FORMAS: Readonly<Record<string, string>> = {
  efectivo: 'en efectivo',
  tarjeta: 'con tarjeta',
  transferencia: 'por transferencia',
  anticipo: 'con su anticipo',
};
/** «en efectivo», o «en partes» si fue de varias maneras. Vacío si no se sabe. */
export function comoPago(metodos: readonly (string | null)[]): string {
  const distintos = [...new Set(metodos.filter((uno) => uno !== null))];
  if (distintos.length > 1) return 'en partes';
  return FORMAS[distintos[0] ?? ''] ?? '';
}

/** «2 Arrachera, Agua». */
export const platillos = (
  cuales: readonly { readonly nombre: string | null; readonly cantidad: number | null }[],
  cuantos?: number,
): string =>
  loQueLleva(
    cuales.flatMap(({ nombre, cantidad }) => (nombre === null ? [] : [{ nombre, cantidad: cantidad ?? 1 }])),
    cuantos,
  );

/** Lo que se mandó a cocina. Lo que llevaba opciones o nota se dice siempre, y primero; de lo demás, lo justo para reconocerlo. */
export function loMandado({ p, n }: ParaEscribir): string {
  const todos = ids(p, 'renglones').map((id) => {
    const suyo = n.de('renglon', id);
    return { nombre: suyo?.nombre ?? null, cantidad: Number(suyo?.extra ?? 1), lleva: n.de('como_se_pidio', id)?.nombre ?? null };
  });
  const conLoSuyo = todos.flatMap(({ nombre, cantidad, lleva }) =>
    nombre === null || lleva === null ? [] : [{ nombre: `${nombre} (${lleva})`, cantidad }],
  );
  const solos = platillos(todos.filter(({ lleva }) => lleva === null));
  return [platillos(conLoSuyo, Infinity), solos].filter((parte) => parte !== '').join(', ');
}

/** «las mesas 4 y 5». */
export function lasMesas(cuales: readonly number[]): string {
  if (cuales.length === 0) return 'una mesa';
  if (cuales.length === 1) return `la mesa ${String(cuales[0])}`;
  return `las mesas ${cuales.slice(0, -1).join(', ')} y ${String(cuales.at(-1))}`;
}

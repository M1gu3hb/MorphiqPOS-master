import type { FaseDelPedido, OpcionesDelPortal } from '@morphiqpos/contracts';

/** Las reglas del portal del comensal. No leen ni guardan nada. */

/**
 * En una mesa sin abrir sólo está quien la tocó hace poco, y lo que se pide y nadie confirma deja de valer: después puede
 * ser de gente que ya se fue. Con cuenta abierta nada de esto se vence.
 */
export const VALE_SIN_ABRIR_MS = 15 * 60_000;

/** Lo que pasó antes de esto, en una mesa sin abrir, ya no vale. */
export const valeDesde = (ahora: Date): Date => new Date(ahora.getTime() - VALE_SIN_ABRIR_MS);

/** Las sillas por orden de llegada: primero repartidas, luego los huecos. */
const REPARTIDAS = [4, 0, 2, 3, 1, 5];

/** Qué silla le toca al siguiente, desde 0. `-1` si ya no quedan. */
export function sillaLibre(ocupadas: readonly number[], sillas: number): number {
  const todas = [...REPARTIDAS, ...Array.from({ length: sillas }, (_, i) => i)];
  return todas.find((silla) => silla < sillas && !ocupadas.includes(silla)) ?? -1;
}

const TERMINADO = ['listo', 'entregado'];

/** En qué va un pedido, según lo que sigue vivo de él en la comanda. */
export function faseDelPedido(
  platillos: readonly { readonly estado: string; readonly enviado: boolean }[],
): FaseDelPedido {
  const enviados = platillos.filter((platillo) => platillo.enviado);
  if (enviados.length === 0) return 'enviando';
  if (platillos.every(({ enviado, estado }) => enviado && TERMINADO.includes(estado))) return 'listo';
  return enviados.some(({ estado }) => estado !== 'pendiente') ? 'encurso' : 'recibido';
}

interface GrupoQueSeElige {
  readonly id: string;
  readonly tipo: 'unica' | 'multiple';
  readonly obligatorio: boolean;
  readonly minimo: number | null;
  readonly maximo: number | null;
  readonly opciones: readonly { readonly id: string }[];
}

/**
 * Sólo lo que ese platillo ofrece. Un teléfono puede traer la carta de hace un rato: lo que ya no existe se cae, y
 * donde hay que elegir va la primera, que es la que él ve puesta.
 */
export function opcionesDelTelefono(
  grupos: readonly GrupoQueSeElige[],
  elegidas: OpcionesDelPortal,
): readonly string[] {
  return grupos.flatMap((grupo) => {
    const hay = grupo.opciones.map((opcion) => opcion.id);
    const maximo = grupo.tipo === 'unica' ? 1 : (grupo.maximo ?? Infinity);
    const minimo = Math.max(grupo.minimo ?? 0, grupo.obligatorio ? 1 : 0);
    const suyas = Object.hasOwn(elegidas, grupo.id) ? (elegidas[grupo.id] ?? []) : [];
    const valen = [...new Set(suyas)].filter((id) => hay.includes(id)).slice(0, maximo);
    const faltan = Math.max(0, minimo - valen.length);
    return [...valen, ...hay.filter((id) => !valen.includes(id)).slice(0, faltan)];
  });
}

/** Lo que escribió una persona: en un renglón, sin caracteres que no se ven y cortado. Nulo si no dice nada. */
export function textoDelTelefono(texto: string, tope: number): string | null {
  const limpio = texto.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim();
  return [...limpio].slice(0, tope).join('').trim() || null;
}

const antepuesta = (alergia: string) => `Alergia: ${alergia}.`;

/**
 * Lo que lee la cocina: la alergia adelante y luego lo que pidió. `antes` es la que traía escrita: se quita sólo ésa, para
 * no llevarse lo que el mesero haya escrito.
 */
export function notaConAlergia(
  nota: string | null,
  alergia: string | null,
  antes: string | null = null,
): string | null {
  const suya = antes === null ? '' : antepuesta(antes);
  const resto = suya !== '' && nota?.startsWith(suya) === true ? nota.slice(suya.length).trim() : (nota ?? '');
  return [alergia === null ? '' : antepuesta(alergia), resto].filter((parte) => parte !== '').join(' ') || null;
}

/** ¿Va escrita en lo que se mandó? */
export const llevaSuAlergia = (nota: string | null, alergia: string): boolean =>
  nota?.startsWith(antepuesta(alergia)) === true;

/** De quien atiende, al cliente sólo se le dice cómo se llama. */
export const nombreCorto = (nombre: string | null): string | null =>
  nombre?.trim().split(/\s+/)[0] || null;

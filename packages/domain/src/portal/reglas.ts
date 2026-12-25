import type { FaseDelPedido, OpcionesDelPortal } from '@morphiqpos/contracts';

/** Las reglas del portal del comensal. No leen ni guardan nada. */

const MINUTO_MS = 60_000;

/**
 * En una mesa sin abrir sólo está quien la tocó hace poco, y lo que se pide y nadie confirma deja de valer: después puede
 * ser de gente que ya se fue. Con cuenta abierta nada de esto se vence hasta que se cobra.
 */
export const VALE_SIN_ABRIR_MS = 15 * MINUTO_MS;
/** Lo que dura un lugar en una mesa sin abrir, desde que se leyó el código y aunque se siga tocando. */
export const SENTADO_SIN_ABRIR_MS = 30 * MINUTO_MS;
/** Ya cobrada su cuenta, el teléfono todavía la ve y dice cómo estuvo. */
export const VALE_YA_COBRADA_MS = 3 * 60 * MINUTO_MS;

/** Desde cuándo vale lo de un teléfono. */
export interface ValeDesde {
  /** Mesa sin abrir: lo último que tocó, y lo pedido que nadie confirmó. */
  readonly toco: Date;
  /** Mesa sin abrir: cuándo se sentó. */
  readonly seSento: Date;
  /** Cuándo se cobró su cuenta. */
  readonly seCobro: Date;
}

export const valeDesde = (ahora: Date): ValeDesde => ({
  toco: new Date(ahora.getTime() - VALE_SIN_ABRIR_MS),
  seSento: new Date(ahora.getTime() - SENTADO_SIN_ABRIR_MS),
  seCobro: new Date(ahora.getTime() - VALE_YA_COBRADA_MS),
});

/** Lo más que una mesa manda a la cocina, en uno o en varios envíos, sin que pase el mesero. */
export const SIN_CONFIRMAR = { piezas: 20, centavos: 200_000n } as const;

/**
 * ¿Este pedido lo confirma el mesero? Siempre, si el negocio así lo eligió. Si deja que confirme la mesa, también cuando es lo
 * primero de alguno de esos teléfonos, cuando la cuenta trae descuento y cuando ya es mucho desde que pasó.
 */
export function confirmaElMesero(pedido: {
  readonly confirma: 'mesero' | 'mesa';
  /** Alguno todavía no ha pedido nada que el restaurante haya mandado. */
  readonly estrena: boolean;
  readonly conDescuento: boolean;
  /** Con lo que la mesa ya mandó desde la última vez que pasó el mesero. */
  readonly piezas: number;
  readonly centavos: bigint;
}): boolean {
  return (
    pedido.confirma === 'mesero' ||
    pedido.estrena ||
    pedido.conDescuento ||
    pedido.piezas > SIN_CONFIRMAR.piezas ||
    pedido.centavos > SIN_CONFIRMAR.centavos
  );
}

/** Cuánto se guardan los nombres, los comentarios y las notas de los clientes, si el negocio no dice otra cosa. */
export const GUARDA_DIAS = 90;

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
    const minimo = Math.min(maximo, Math.max(grupo.minimo ?? 0, grupo.obligatorio ? 1 : 0));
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

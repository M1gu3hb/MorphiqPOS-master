/**
 * El teléfono de un pedido para llevar, para avisar cuando esté listo. Es opcional y es una etiqueta
 * del pedido, como el nombre; no el de un cliente registrado.
 *
 * Única definición: el servidor la aplica a lo que llega y la pantalla la usa para avisar antes de
 * enviar. La base repite el mismo contorno en un `check`.
 */

export const DIGITOS_MINIMOS_DEL_TELEFONO = 7;
/** Los que admite un número internacional (E.164). */
export const DIGITOS_MAXIMOS_DEL_TELEFONO = 15;
export const LARGO_MAXIMO_DEL_TELEFONO = 20;

/** Dígitos, espacios y guiones, con un «+» sólo al inicio: lo que de verdad se puede marcar. */
const SOLO_LO_DE_UN_TELEFONO = /^\+?[0-9][0-9 -]*$/;

export type TelefonoDelPedido =
  | {
      readonly ok: true;
      /** Ya limpio, o `null` si no se capturó. */
      readonly telefono: string | null;
    }
  | { readonly ok: false; readonly motivo: string };

export function normalizarTelefonoDelPedido(crudo: string | null | undefined): TelefonoDelPedido {
  const limpio = (crudo ?? '').trim().replace(/\s+/g, ' ');
  if (limpio === '') return { ok: true, telefono: null };
  if (limpio.length > LARGO_MAXIMO_DEL_TELEFONO) {
    return { ok: false, motivo: `El teléfono es muy largo: hasta ${String(LARGO_MAXIMO_DEL_TELEFONO)} caracteres.` };
  }
  if (!SOLO_LO_DE_UN_TELEFONO.test(limpio)) {
    return { ok: false, motivo: 'El teléfono sólo lleva números, espacios, guiones y un + al inicio.' };
  }
  const digitos = limpio.replace(/[^0-9]/g, '').length;
  if (digitos < DIGITOS_MINIMOS_DEL_TELEFONO || digitos > DIGITOS_MAXIMOS_DEL_TELEFONO) {
    const entre = `${String(DIGITOS_MINIMOS_DEL_TELEFONO)} a ${String(DIGITOS_MAXIMOS_DEL_TELEFONO)}`;
    return { ok: false, motivo: `El teléfono debe tener de ${entre} dígitos.` };
  }
  return { ok: true, telefono: limpio };
}

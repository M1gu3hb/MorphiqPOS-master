import { describe, expect, it } from 'vitest';

import {
  DIGITOS_MAXIMOS_DEL_TELEFONO,
  DIGITOS_MINIMOS_DEL_TELEFONO,
  normalizarTelefonoDelPedido,
} from './telefono-del-pedido.ts';

const valido = (telefono: string | null) => ({ ok: true, telefono });
const rechazo = (motivo: RegExp) => ({ ok: false, motivo: expect.stringMatching(motivo) as string });

describe('el teléfono de un pedido para llevar', () => {
  it.each([undefined, null, '', '   '])('es opcional: %j es «sin teléfono»', (crudo) => {
    expect(normalizarTelefonoDelPedido(crudo)).toEqual(valido(null));
  });

  it.each(['5500000000', '55 0000 0000', '55-0000-0000', '+52 55 0000 0000', '0000000'])('acepta %s', (crudo) => {
    expect(normalizarTelefonoDelPedido(crudo)).toEqual(valido(crudo));
  });

  it('lo guarda limpio', () => {
    expect(normalizarTelefonoDelPedido('  55   0000    0000  ')).toEqual(valido('55 0000 0000'));
  });

  it('justo en los límites entra', () => {
    for (const digitos of [DIGITOS_MINIMOS_DEL_TELEFONO, DIGITOS_MAXIMOS_DEL_TELEFONO]) {
      expect(normalizarTelefonoDelPedido('1'.repeat(digitos)).ok).toBe(true);
    }
  });

  it.each([
    ['letras', 'abcdefghij', /sólo lleva/],
    ['una extensión', '55 0000 0000 x8', /sólo lleva/],
    ['paréntesis', '(55) 0000 0000', /sólo lleva/],
    ['puntos', '55.0000.0000', /sólo lleva/],
    ['un + en medio', '55+00000000', /sólo lleva/],
    ['dos +', '++525500000000', /sólo lleva/],
    ['puros guiones', '--- ---', /sólo lleva/],
    ['números de otro alfabeto', '٥٥٠٠٠٠٠٠٠٠', /sólo lleva/],
    ['pocos dígitos', '1'.repeat(DIGITOS_MINIMOS_DEL_TELEFONO - 1), /dígitos/],
    ['muchos dígitos', '1'.repeat(DIGITOS_MAXIMOS_DEL_TELEFONO + 1), /dígitos/],
    ['muchos caracteres', `${'1 '.repeat(DIGITOS_MINIMOS_DEL_TELEFONO)}${'-'.repeat(20)}`, /largo/],
  ])('rechaza %s', (_, crudo, motivo) => {
    expect(normalizarTelefonoDelPedido(crudo)).toEqual(rechazo(motivo));
  });
});

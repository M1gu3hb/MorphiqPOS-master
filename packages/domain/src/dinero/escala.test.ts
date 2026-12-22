import { describe, expect, it } from 'vitest';

import { aDiezmilesimas, deDiezmilesimas, porCantidad } from './index.ts';

/** La pieza vieja no traía prueba propia, y aceptaba textos que no son una cantidad. */
describe('cantidades con decimales', () => {
  it.each([
    ['0.350', 3500n],
    ['1', 10_000n],
    ['.5', 5000n],
    ['-0.5', -5000n],
    ['12.3456', 123_456n],
    ['1.23456', 12_345n],
  ])('%s son %s diezmilésimas', (texto, valor) => {
    expect(aDiezmilesimas(texto)).toBe(valor);
  });

  it.each(['', ' ', '.', '-', '1.2.3', '1.-5', '0x10', '1e3', '1,5', '+2', 'abc'])(
    'rechaza %j en vez de cobrar otra cosa',
    (texto) => {
      expect(() => porCantidad(10_000n, texto)).toThrowError(
        expect.objectContaining({ name: 'ErrorDominio', codigo: 'CANTIDAD_INVALIDA' }) as Error,
      );
    },
  );

  it('va y vuelve sin perder nada', () => {
    for (const v of [0n, 1n, 9_999n, 10_000n, -3500n, 123_456_789n]) expect(aDiezmilesimas(deDiezmilesimas(v))).toBe(v);
  });

  it('media res no cuesta cero, y una devolución es el espejo de la venta', () => {
    expect(porCantidad(1n, '0.5')).toBe(1n);
    expect(porCantidad(43_700n, '0.3333')).toBe(14_565n);
    expect(porCantidad(43_700n, '-0.3333')).toBe(-14_565n);
  });
});

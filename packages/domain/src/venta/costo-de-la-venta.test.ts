import { describe, expect, it } from 'vitest';

import { costoDeLaVentaEsDesconocido } from './costo-de-la-venta.ts';

describe('el costo de una venta', () => {
  it.each([
    [200, 0],
    [20_000n, 0n],
    [200, null],
    ['200', '0'],
    [200, 'sin dato'],
  ])('venta de %s con costo %s: no se sabe', (total, costo) => {
    expect(costoDeLaVentaEsDesconocido(total, costo)).toBe(true);
  });

  it.each([
    ['con costo, por chico que sea', 200, 0.01],
    ['una venta en ceros no tiene margen que esconder', 0, 0],
    ['sin total', null, 0],
    ['un total que no es número', 'abc', 0],
    ['quien no ve costos no ve «sin receta»', 200, undefined],
  ])('%s: no se avisa nada', (_, total, costo) => {
    expect(costoDeLaVentaEsDesconocido(total, costo)).toBe(false);
  });
});

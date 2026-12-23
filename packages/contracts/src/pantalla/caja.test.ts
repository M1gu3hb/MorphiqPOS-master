import { describe, expect, it } from 'vitest';

import { cuadra } from './caja.ts';

describe('si el corte cuadra', () => {
  it.each([0, 1, 49, -49, 49n, -49n])('%s centavos son menos que la moneda más chica: cuadra', (diferencia) => {
    expect(cuadra(diferencia)).toBe(true);
  });

  it.each([50, -50, 51, -400, 50n, -50n])('%s centavos ya son una moneda: no cuadra', (diferencia) => {
    expect(cuadra(diferencia)).toBe(false);
  });
});

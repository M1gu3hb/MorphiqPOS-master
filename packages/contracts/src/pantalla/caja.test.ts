import { describe, expect, it } from 'vitest';

import { cuadra, MOTIVOS_DE_DIFERENCIA } from './caja.ts';

it('los motivos que se ofrecen caben en lo que acepta el servidor, y no se repiten', () => {
  expect(new Set(MOTIVOS_DE_DIFERENCIA).size).toBe(MOTIVOS_DE_DIFERENCIA.length);
  for (const motivo of MOTIVOS_DE_DIFERENCIA) {
    expect(motivo.trim()).toBe(motivo);
    expect(motivo.length).toBeGreaterThanOrEqual(3);
    expect(motivo.length).toBeLessThanOrEqual(60);
  }
});

describe('si el corte cuadra', () => {
  it.each([0, 1, 49, -49, 49n, -49n])('%s centavos son menos que la moneda más chica: cuadra', (diferencia) => {
    expect(cuadra(diferencia)).toBe(true);
  });

  it.each([50, -50, 51, -400, 50n, -50n])('%s centavos ya son una moneda: no cuadra', (diferencia) => {
    expect(cuadra(diferencia)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';

import { armarEsquema } from './tipos.ts';

describe('los tipos de la base', () => {
  it('un tipo de Postgres sin equivalente detiene el guion y dice cuál', () => {
    expect(() => armarEsquema('a: __SIN_MAPEAR_money__; b: __SIN_MAPEAR_money__;')).toThrow(
      /equivalente: money\./,
    );
  });

  it('una base vacía no deja un archivo a medias', () => {
    expect(() => armarEsquema(null)).toThrow(/no tiene tablas/);
  });
});

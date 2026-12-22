import { describe, expect, it } from 'vitest';

import {
  SERIE_DE_CORTES,
  SERIE_DE_CUENTAS,
  entenderElFolio,
  folioVisible,
  prefijoDeFolio,
} from './folio-visible.ts';

describe('el folio como se lee', () => {
  it.each([
    [SERIE_DE_CUENTAS, 4177, 'MP', 'MP-4177'],
    [SERIE_DE_CUENTAS, 7n, 'MP', 'MP-7'],
    [SERIE_DE_CORTES, '214', 'MP', 'MP-C-0214'],
    [SERIE_DE_CORTES, 12_345, 'MP', 'MP-C-12345'],
    ['LIQ', 8, 'MP', 'MP-LIQ-8'],
    [SERIE_DE_CUENTAS, 4177, null, '4177'],
    [SERIE_DE_CORTES, 214, null, 'C-0214'],
  ])('serie %s, número %s y prefijo %s: %s', (serie, folio, prefijo, visible) => {
    expect(folioVisible(serie, folio, prefijo)).toBe(visible);
  });

  it('una cuenta sin cobrar aún no tiene', () => {
    expect(folioVisible(SERIE_DE_CUENTAS, null, 'MP')).toBe('');
    expect(folioVisible(SERIE_DE_CUENTAS, undefined, 'MP')).toBe('');
  });

  it('armarlo dos veces no le repite las letras', () => {
    for (const serie of [SERIE_DE_CUENTAS, SERIE_DE_CORTES]) {
      const unaVez = folioVisible(serie, 4177, 'MP');
      expect(folioVisible(serie, unaVez, 'MP')).toBe(unaVez);
    }
  });
});

describe('lo que se teclea para buscarlo', () => {
  it.each([
    ['4177', null, '4177'],
    ['0004177', null, '4177'],
    ['MP-4177', SERIE_DE_CUENTAS, '4177'],
    [' mp 4177 ', SERIE_DE_CUENTAS, '4177'],
    ['mpc214', SERIE_DE_CORTES, '214'],
    ['C-0214', SERIE_DE_CORTES, '214'],
    ['MP-LIQ-8', 'LIQ', '8'],
  ])('%j', (texto, serie, numero) => {
    expect(entenderElFolio(texto, 'MP')).toEqual({ serie, numero });
  });

  it.each(['', 'MP', 'mesa 4 B', '41.77', 'ZZ-4177'])('%j no es un folio de este negocio', (texto) => {
    expect(entenderElFolio(texto, 'MP')).toBeNull();
  });

  it('lo que se pinta se puede volver a buscar, aunque el prefijo termine en C', () => {
    for (const prefijo of ['MP', 'ZZC', 'CC', null]) {
      expect(entenderElFolio(folioVisible(SERIE_DE_CORTES, 214, prefijo), prefijo)).toEqual({ serie: SERIE_DE_CORTES, numero: '214' });
    }
    for (const prefijo of ['MP', 'ZZC', 'CC']) {
      expect(entenderElFolio(folioVisible(SERIE_DE_CUENTAS, 4177, prefijo), prefijo)).toEqual({ serie: SERIE_DE_CUENTAS, numero: '4177' });
    }
  });
});

describe('las letras que elige el negocio', () => {
  it('de 2 a 4, en mayúsculas', () => {
    expect(prefijoDeFolio(' mp ')).toBe('MP');
    expect(prefijoDeFolio('ZZZZ')).toBe('ZZZZ');
  });

  it.each(['', 'M', 'MORPH', 'M1', 'ÑU', 'M P'])('%j no sirve', (texto) => {
    expect(prefijoDeFolio(texto)).toBeNull();
  });
});

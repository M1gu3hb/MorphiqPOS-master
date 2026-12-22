import { describe, expect, it } from 'vitest';

import { esParaLlevar, notaParaLlevar } from './para-llevar-en-la-cuenta.ts';

describe('un platillo para llevar en la cuenta de una mesa', () => {
  it.each([
    [null, 'PARA LLEVAR'],
    ['   ', 'PARA LLEVAR'],
    ['sin cebolla', 'PARA LLEVAR · sin cebolla'],
    ['PARA LLEVAR', 'PARA LLEVAR'],
    ['PARA LLEVAR · sin cebolla', 'PARA LLEVAR · sin cebolla'],
  ])('la nota %j se marca una sola vez: %s', (nota, marcada) => {
    expect(notaParaLlevar(nota)).toBe(marcada);
  });

  it.each(['PARA LLEVAR', '  PARA LLEVAR · Prepárala: Michelado '])('%j está marcado', (nota) => {
    expect(esParaLlevar(nota)).toBe(true);
  });

  it.each(['la salsa PARA LLEVAR', 'PARA LLEVARSE', 'para llevar', '', null, undefined])('%j sólo lo menciona', (nota) => {
    expect(esParaLlevar(nota)).toBe(false);
  });
});

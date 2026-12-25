import { describe, expect, it } from 'vitest';

import { limpiarNombre, limpiarTelefono, sirveEnlace, sirveTelefono } from './index.ts';

describe('el teléfono', () => {
  it.each([
    '5527184406', '55 2718 4406', '+52 55 2718 4406', '+52 1 55 2718 4406', '044 55 2718 4406', '(55) 2718-4406',
  ])('«%s» es el mismo', (texto) => {
    expect(limpiarTelefono(texto)).toBe('5527184406');
    expect(sirveTelefono(limpiarTelefono(texto))).toBe(true);
  });

  it.each(['', '552718440', '55271844066', '0527184406', '1527184406', '5555555555', '+1 212 555 0100 99', '+34 612 345 678'])(
    '«%s» no sirve',
    (texto) => expect(sirveTelefono(limpiarTelefono(texto))).toBe(false),
  );

  it('uno que empieza con 52 y ya tiene diez cifras se queda como está', () => {
    expect(limpiarTelefono('5221234567')).toBe('5221234567');
  });
});

describe('el nombre', () => {
  it('sin lo que no se ve, sin espacios de más y sin pasarse', () => {
    expect(limpiarNombre('  Ana \u202E  Pérez\u0000 <b>', 40)).toBe('Ana Pérez b');
    expect(limpiarNombre('👩‍🍳'.repeat(30), 5)).not.toMatch(/\uFFFD/);
    expect(limpiarNombre('\u200B\u200B', 40)).toBe('');
  });
});

describe('la dirección pública', () => {
  it.each(['la-esquina', 'cafe', 'taqueria-22'])('«%s» sirve', (uno) => expect(sirveEnlace(uno)).toBe(true));
  it.each(['', 'abc', 'Cafe', 'café', '-cafe', 'cafe-', 'ca--fe', 'a/b/c/d', 'admin', 'morphiq', 'x'.repeat(41), 'cafe\n'])(
    '«%s» no',
    (uno) => expect(sirveEnlace(uno)).toBe(false),
  );
});

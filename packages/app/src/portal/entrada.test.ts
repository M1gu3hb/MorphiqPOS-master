import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { FORMA_DEL_CODIGO, gestoEntrada } from './entrada.ts';

const id = randomUUID();
const leer = (gesto: object) => gestoEntrada.safeParse({ intento: 'uno-1', ...gesto });

describe('lo que se le acepta a un teléfono', () => {
  it('lo que no es suyo decir se tira sin leerlo', () => {
    const { data } = leer({
      que: 'sumar',
      platillo: id,
      cantidad: 2,
      precio: 1,
      mesaId: id,
      organizacionId: id,
      sucursalId: id,
      de: id,
    });
    expect(data).toEqual({
      intento: 'uno-1',
      que: 'sumar',
      platillo: id,
      cantidad: 2,
      opciones: {},
      nota: null,
    });
  });

  it('un texto larguísimo se corta donde dice su tope', () => {
    const { data } = leer({ que: 'alergia', texto: 'nuez '.repeat(100) });
    expect(data).toMatchObject({ que: 'alergia' });
    expect(data?.que === 'alergia' ? data.texto?.length : 0).toBeLessThanOrEqual(60);
    expect(leer({ que: 'alergia', texto: 'n'.repeat(2001) }).success).toBe(false);
  });

  it.each([
    { que: 'pedir', intento: '' },
    { que: 'pedir', intento: 'x'.repeat(65) },
    { que: 'pedir', intento: 7 },
    { que: 'sumar', platillo: id, cantidad: 0 },
    { que: 'sumar', platillo: id, cantidad: 21 },
    { que: 'sumar', platillo: 'sopa', cantidad: 1 },
    { que: 'sumar', platillo: id, cantidad: 1, opciones: { g: Array(41).fill('x') } },
    {
      que: 'sumar',
      platillo: id,
      cantidad: 1,
      opciones: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [String(i), []])),
    },
    { que: 'quitar', linea: '1' },
    { que: 'nombre', nombre: '   ' },
    { que: 'llamar', si: 'no' },
    { que: 'cuenta', propina: { modo: 'pct', valor: 0 } },
    { que: 'cuenta', propina: { modo: 'pct', valor: 12.5 } },
    { que: 'cuenta', propina: { modo: 'monto', valor: -1 } },
    { que: 'cuenta', propina: { modo: 'otro', valor: 1 } },
    { que: 'calificar', nota: 0 },
    { que: 'calificar', nota: 6 },
    { que: 'cobrar' },
    {},
  ])('no se entiende: %j', (gesto) => {
    expect(leer(gesto).success).toBe(false);
  });

  it('sin decirla, la propina se deja para la caja', () => {
    expect(leer({ que: 'cuenta' }).data).toEqual({ intento: 'uno-1', que: 'cuenta', propina: null });
  });

  it('un código son de 8 a 64 letras o números', () => {
    for (const bien of ['abcdefgh', 'a-b_C9'.repeat(10)]) expect(bien).toMatch(FORMA_DEL_CODIGO);
    for (const mal of ['', 'corta', 'x'.repeat(65), 'con espacio', "abcdefgh'"]) {
      expect(mal).not.toMatch(FORMA_DEL_CODIGO);
    }
  });
});

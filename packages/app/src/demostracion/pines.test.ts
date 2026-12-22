import { expect, it } from 'vitest';

import { generarPines } from './pines.ts';

it('da PIN distintos, del largo pedido y ninguno de los que se prueban primero', () => {
  // Casi todos los que hay: si no se quitaran los fáciles, saldrían.
  const pines = generarPines(9500, 4);
  expect(new Set(pines).size).toBe(9500);
  expect(pines.every((pin) => /^\d{4}$/.test(pin))).toBe(true);
  const faciles = ['0000', '1111', '1234', '4321', '6789', '1212', '1990', '2001'];
  expect(pines.filter((pin) => faciles.includes(pin))).toEqual([]);
});

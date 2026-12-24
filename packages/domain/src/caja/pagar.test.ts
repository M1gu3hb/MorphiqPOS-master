import { expect, it } from 'vitest';

import { permisoParaPagar } from './pagar.ts';
import type { QuienPaga } from './quien-puede.ts';

const LIMITE = 50_000n;
const pide = (rol: string, pagaProveedores: QuienPaga, monto: bigint, demas = {}) =>
  permisoParaPagar(rol, monto, { pagaProveedores, retiroConPinDesde: LIMITE, ...demas });

it('gerencia paga siempre; el mesero, con el PIN; la cocina, nunca', () => {
  for (const rol of ['gerente', 'administrador', 'dueno']) {
    expect(pide(rol, 'gerencia', 900_000n)).toBe('libre');
  }
  expect(pide('mesero', 'ambos', 1n)).toBe('con_pin');
  expect(pide('cocina', 'ambos', 1n)).toBe('no');
});

it('paga solo a quien le toca, y a él cualquier cantidad: así se decidió', () => {
  expect(pide('cajero', 'caja', 900_000n)).toBe('libre');
  expect(pide('almacen', 'almacen', 900_000n)).toBe('libre');
  expect(pide('cajero', 'almacen', 1n)).toBe('con_pin');
  expect(pide('almacen', 'caja', 1n)).toBe('con_pin');
  for (const rol of ['cajero', 'almacen']) expect(pide(rol, 'gerencia', 1n)).toBe('con_pin');
});

it('si les toca a los dos, cuenta para el límite de lo que se saca de esa caja', () => {
  for (const rol of ['cajero', 'almacen']) {
    expect(pide(rol, 'ambos', LIMITE - 1n)).toBe('libre');
    expect(pide(rol, 'ambos', LIMITE)).toBe('con_pin');
    expect(pide(rol, 'ambos', 10_000n, { sacadoSinPin: 39_999n })).toBe('libre');
    expect(pide(rol, 'ambos', 10_000n, { sacadoSinPin: 40_000n })).toBe('con_pin');
    expect(pide(rol, 'ambos', 900_000n, { retiroConPinDesde: null })).toBe('libre');
  }
});

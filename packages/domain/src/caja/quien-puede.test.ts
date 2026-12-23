import { describe, expect, it } from 'vitest';

import { autorizaEnLaCaja, permisoEnLaCaja, permisoParaMover, type QuienPaga } from './quien-puede.ts';

const GERENCIA = ['gerente', 'administrador', 'dueno'];
const SIN_CAJA = ['cocina', 'almacen', 'contador', ''];

describe('permisoEnLaCaja', () => {
  it('abren y cierran la caja y gerencia; el mesero abre con PIN y no cierra', () => {
    for (const rol of ['cajero', ...GERENCIA]) {
      expect(permisoEnLaCaja(rol, 'abrir')).toBe('libre');
      expect(permisoEnLaCaja(rol, 'cerrar')).toBe('libre');
    }
    expect(permisoEnLaCaja('mesero', 'abrir')).toBe('con_pin');
    expect(permisoEnLaCaja('mesero', 'cerrar')).toBe('no');
  });

  it('reabrir lleva siempre el PIN de la dueña, y sólo el suyo sirve', () => {
    for (const rol of ['cajero', ...GERENCIA]) expect(permisoEnLaCaja(rol, 'reabrir')).toBe('con_pin');
    expect(permisoEnLaCaja('mesero', 'reabrir')).toBe('no');
    expect(autorizaEnLaCaja('dueno', 'reabrir')).toBe(true);
    for (const rol of ['gerente', 'administrador', 'cajero']) expect(autorizaEnLaCaja(rol, 'reabrir')).toBe(false);
  });

  it('cancelar un cobro: gerencia sola; mesero y caja con PIN de gerencia', () => {
    for (const rol of GERENCIA) {
      expect(permisoEnLaCaja(rol, 'cancelar_un_cobro')).toBe('libre');
      expect(autorizaEnLaCaja(rol, 'cancelar_un_cobro')).toBe(true);
    }
    for (const rol of ['mesero', 'cajero']) {
      expect(permisoEnLaCaja(rol, 'cancelar_un_cobro')).toBe('con_pin');
      expect(autorizaEnLaCaja(rol, 'cancelar_un_cobro')).toBe(false);
    }
  });

  it.each(SIN_CAJA)('«%s» no toca la caja', (rol) => {
    for (const accion of ['abrir', 'cerrar', 'reabrir', 'cancelar_un_cobro'] as const) {
      expect(permisoEnLaCaja(rol, accion)).toBe('no');
    }
    expect(permisoParaMover(rol, 'retiro', 100n)).toBe('no');
  });
});

describe('permisoParaMover', () => {
  it('la cajera hace sola su retiro y mete cambio; lo demás, con PIN', () => {
    expect(permisoParaMover('cajero', 'retiro', -900_000n)).toBe('libre');
    expect(permisoParaMover('cajero', 'entrada_cambio', 900_000n)).toBe('libre');
    for (const tipo of ['gasto', 'deposito', 'ajuste', 'propina_entregada'] as const) {
      expect(permisoParaMover('cajero', tipo, 1n)).toBe('con_pin');
    }
  });

  it('desde la cantidad que puso el negocio, el retiro de la caja lleva PIN', () => {
    const desde500 = { retiroConPinDesde: 50_000n };
    for (const signo of [1n, -1n]) {
      expect(permisoParaMover('cajero', 'retiro', signo * 49_999n, desde500)).toBe('libre');
      expect(permisoParaMover('cajero', 'retiro', signo * 50_000n, desde500)).toBe('con_pin');
      expect(permisoParaMover('cajero', 'retiro', signo * 50_001n, desde500)).toBe('con_pin');
    }
    expect(permisoParaMover('gerente', 'retiro', -50_000n, desde500)).toBe('libre');
    expect(permisoParaMover('cajero', 'entrada_cambio', 50_000n, desde500)).toBe('libre');
  });

  it('desde $0 es siempre; sin cantidad, nunca', () => {
    expect(permisoParaMover('cajero', 'retiro', -1n, { retiroConPinDesde: 0n })).toBe('con_pin');
    expect(permisoParaMover('cajero', 'retiro', -900_000n, { retiroConPinDesde: null })).toBe('libre');
  });

  it('a proveedores les paga la caja sola sólo si el negocio lo dijo', () => {
    const pagar = (rol: string, pagaProveedores: QuienPaga) =>
      permisoParaMover(rol, 'gasto', -80_000n, { pagaProveedores });
    for (const quien of ['caja', 'ambos'] as const) expect(pagar('cajero', quien)).toBe('libre');
    for (const quien of ['almacen', 'gerencia'] as const) expect(pagar('cajero', quien)).toBe('con_pin');
    expect(permisoParaMover('cajero', 'gasto', -80_000n)).toBe('con_pin');
    for (const rol of GERENCIA) expect(pagar(rol, 'gerencia')).toBe('libre');
    expect(pagar('mesero', 'caja')).toBe('no');
    // Lo demás sigue con PIN: esa regla sólo es de los pagos.
    for (const tipo of ['deposito', 'ajuste', 'propina_entregada'] as const) {
      expect(permisoParaMover('cajero', tipo, 1n, { pagaProveedores: 'caja' })).toBe('con_pin');
    }
  });

  it('el mesero no mueve el cajón ni con PIN', () => {
    expect(permisoParaMover('mesero', 'propina_entregada', 1n)).toBe('no');
    expect(permisoParaMover('mesero', 'entrada_cambio', 1n)).toBe('no');
  });
});

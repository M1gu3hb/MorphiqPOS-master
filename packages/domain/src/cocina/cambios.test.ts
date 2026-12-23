import { describe, expect, it } from 'vitest';

import {
  aQuienAvisar,
  cuentaAbierta,
  cuentaPorCobrar,
  permisoParaCambiar,
  porMandar,
  type CambioALaOrden,
} from './index.ts';

const yaNo = expect.objectContaining({ name: 'ErrorDominio', codigo: 'ORDEN_NO_EDITABLE' }) as Error;
const nuevo = { estadoDeLaCuenta: 'confirmada', enviado: false, esCortesia: false };
const enviado = { ...nuevo, enviado: true };
const cortesia = { ...enviado, esCortesia: true };

const TODOS: readonly CambioALaOrden[] = ['agregar', 'editar', 'quitar', 'cancelar', 'cortesia', 'quitar_cortesia'];

describe('hasta cuándo se cambia la orden', () => {
  it.each(['agregar', 'editar', 'quitar', 'cancelar'] as const)('sin mandar, el mesero puede solo: %s', (cambio) => {
    expect(permisoParaCambiar('mesero', cambio, nuevo)).toBe('libre');
  });

  it.each(['editar', 'quitar'] as const)('mandado, ya no se puede %s, ni la dueña', (cambio) => {
    for (const rol of ['mesero', 'dueno']) expect(() => permisoParaCambiar(rol, cambio, enviado)).toThrow(yaNo);
  });

  it.each([
    ['mesero', 'con_pin'],
    ['cajero', 'con_pin'],
    ['gerente', 'libre'],
    ['administrador', 'libre'],
    ['dueno', 'libre'],
    ['cocina', 'no'],
    ['almacen', 'no'],
  ] as const)('cancelar o regalar lo mandado, %s: %s', (rol, permiso) => {
    expect(permisoParaCambiar(rol, 'cancelar', enviado)).toBe(permiso);
    expect(permisoParaCambiar(rol, 'cortesia', enviado)).toBe(permiso);
  });

  it('la cocina no toca la orden', () => {
    expect(permisoParaCambiar('cocina', 'agregar', nuevo)).toBe('no');
  });

  it.each(['pagada', 'dividida', 'cancelada', 'reembolsada', 'absorbida', 'algo_nuevo'])(
    'con la cuenta %s no se cambia nada',
    (estadoDeLaCuenta) => {
      expect(cuentaPorCobrar(estadoDeLaCuenta)).toBe(false);
      for (const cambio of TODOS) {
        expect(() => permisoParaCambiar('dueno', cambio, { ...enviado, estadoDeLaCuenta })).toThrow(yaNo);
      }
    },
  );

  it('a medio pagar todavía se le cambia: uno paga y se va, los demás piden otra ronda', () => {
    const estadoDeLaCuenta = 'parcialmente_pagada';
    expect([cuentaAbierta(estadoDeLaCuenta), cuentaPorCobrar(estadoDeLaCuenta)]).toEqual([false, true]);
    expect(permisoParaCambiar('mesero', 'agregar', { ...nuevo, estadoDeLaCuenta })).toBe('libre');
    // Con los mismos permisos que una abierta.
    expect(permisoParaCambiar('mesero', 'cancelar', { ...enviado, estadoDeLaCuenta })).toBe(
      permisoParaCambiar('mesero', 'cancelar', enviado),
    );
  });

  it('con la cuenta ya pedida todavía se puede pedir otra cosa', () => {
    expect(permisoParaCambiar('mesero', 'agregar', { ...nuevo, estadoDeLaCuenta: 'cuenta_solicitada' })).toBe('libre');
  });
});

describe('cortesía por platillo', () => {
  it('sin mandar no se regala: el renglón todavía puede crecer', () => {
    expect(() => permisoParaCambiar('dueno', 'cortesia', nuevo)).toThrow(yaNo);
  });

  it('quitarla la hace quien atiende, sin PIN: la cuenta sube', () => {
    expect(permisoParaCambiar('mesero', 'quitar_cortesia', cortesia)).toBe('libre');
    expect(permisoParaCambiar('cocina', 'quitar_cortesia', cortesia)).toBe('no');
  });

  it('no se cancela sin quitársela antes', () => {
    expect(() => permisoParaCambiar('dueno', 'cancelar', cortesia)).toThrow(yaNo);
  });
});

describe('lo que sale en el siguiente envío', () => {
  const p = (id: string, enviado: boolean, vaDespues: boolean) => ({ id, enviado, vaDespues });
  const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

  it('lo nuevo, menos lo que va después', () => {
    expect(ids(porMandar([p('a', true, false), p('b', false, false), p('c', false, true)]))).toEqual(['b']);
  });

  it('si sólo queda lo que va después, sale eso', () => {
    expect(ids(porMandar([p('a', true, false), p('c', false, true), p('d', false, true)]))).toEqual(['c', 'd']);
  });

  it('un segundo toque en Enviar no manda nada', () => {
    expect(porMandar([p('a', true, false), p('c', true, true)])).toEqual([]);
  });
});

describe('a quién se le avisa que ya está listo', () => {
  it.each([
    [{ asignadoId: 'ana', atiendeId: 'beto', mandoId: 'ana' }, ['ana']],
    [{ asignadoId: 'ana', atiendeId: 'beto', mandoId: 'caro' }, ['ana', 'caro']],
    [{ asignadoId: null, atiendeId: 'beto', mandoId: null }, ['beto']],
    [{ asignadoId: null, atiendeId: null, mandoId: null }, []],
  ])('%j → %j', (mesa, quienes) => {
    expect(aQuienAvisar(mesa)).toEqual(quienes);
  });
});

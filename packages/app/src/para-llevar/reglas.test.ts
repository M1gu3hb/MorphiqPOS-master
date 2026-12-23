import { describe, expect, it } from 'vitest';

import { comoSePago, comoVa, exigirQueSePuedaEntregar } from './reglas.ts';

describe('cómo va un pedido para llevar', () => {
  const va = (pendientes: number, sinMandar: number, renglones: number) =>
    comoVa({ pendientes, sinMandar, renglones });

  it('vacío o con algo sin mandar, se está armando; en el fuego, en cocina; sin nada pendiente, listo', () => {
    expect(va(0, 0, 0)).toBe('armando');
    expect(va(0, 2, 2)).toBe('armando');
    expect(va(1, 0, 2)).toBe('en_cocina');
    // Se le agregó algo mientras lo demás se hace.
    expect(va(1, 1, 3)).toBe('en_cocina');
    expect(va(0, 1, 3)).toBe('armando');
    expect(va(0, 0, 2)).toBe('listo');
  });

  it('pagado, por cobrar o devuelto', () => {
    expect(['confirmada', 'cuenta_solicitada', 'parcialmente_pagada'].map(comoSePago)).toEqual([
      'falta',
      'falta',
      'falta',
    ]);
    expect(comoSePago('pagada')).toBe('pagado');
    expect(comoSePago('reembolsada')).toBe('devuelto');
  });

  it('sin pagar no se entrega; a una mesa se le sirve igual', () => {
    const entregar = (paraLlevar: boolean, estado: string) => () => {
      exigirQueSePuedaEntregar({ paraLlevar, estado });
    };
    for (const estado of ['confirmada', 'cuenta_solicitada', 'parcialmente_pagada']) {
      expect(entregar(true, estado), estado).toThrow('Falta cobrarlo');
      expect(entregar(false, estado), estado).not.toThrow();
    }
    expect(entregar(true, 'pagada')).not.toThrow();
    expect(entregar(true, 'reembolsada')).not.toThrow();
  });
});

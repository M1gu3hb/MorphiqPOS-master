import { ROLES } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { pideSuPin, puedeCambiarA, puestosQueDa } from './puestos.ts';

describe('quién da qué puesto', () => {
  it('la dueña, todos menos almacén; administración, hasta gerente; los demás, ninguno', () => {
    expect(puestosQueDa('dueno')).toEqual(['dueno', 'administrador', 'gerente', 'cajero', 'mesero', 'cocina']);
    expect(puestosQueDa('administrador')).toEqual(['gerente', 'cajero', 'mesero', 'cocina']);
    for (const rol of ROLES.filter((uno) => uno !== 'dueno' && uno !== 'administrador')) {
      expect(puestosQueDa(rol)).toEqual([]);
    }
  });

  it('se cambia a quien tiene un puesto que se da, y a quien está en almacén', () => {
    expect(ROLES.filter((rol) => puedeCambiarA('dueno', rol))).toEqual([...ROLES]);
    expect(ROLES.filter((rol) => puedeCambiarA('administrador', rol))).toEqual(['gerente', 'cajero', 'mesero', 'cocina', 'almacen']);
    expect(ROLES.filter((rol) => puedeCambiarA('gerente', rol))).toEqual([]);
  });

  it('pide el PIN si alguno de los puestos manda', () => {
    expect(pideSuPin('mesero', 'cajero', 'cocina', 'almacen')).toBe(false);
    for (const manda of ['gerente', 'administrador', 'dueno'] as const) {
      expect(pideSuPin('mesero', manda)).toBe(true);
      expect(pideSuPin(manda)).toBe(true);
    }
  });
});

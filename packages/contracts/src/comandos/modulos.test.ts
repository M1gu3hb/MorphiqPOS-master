import { describe, expect, it } from 'vitest';

import { MODULOS, modulosActivos } from './modulos.ts';

describe('módulos del restaurante', () => {
  it('sin perillas están todos prendidos', () => {
    expect(modulosActivos([]).size).toBe(MODULOS.length);
  });

  it('apagar uno quita ése y ningún otro', () => {
    const activos = modulosActivos([{ modulo: 'propinas', activo: false }]);
    expect(activos.has('propinas')).toBe(false);
    expect(activos.size).toBe(MODULOS.length - 1);
  });

  it('una perilla de un módulo que ya no existe no cambia nada', () => {
    const activos = modulosActivos([
      { modulo: 'agenda', activo: true },
      { modulo: 'agenda', activo: false },
    ]);
    expect(activos.size).toBe(MODULOS.length);
  });
});

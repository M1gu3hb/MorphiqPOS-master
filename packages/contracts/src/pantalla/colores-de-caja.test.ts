import { describe, expect, it } from 'vitest';

import { colorDeCaja, COLORES_DE_CAJA, nombreDelColor } from './colores-de-caja.ts';

describe('los colores de las cajas', () => {
  const todos = Object.entries(COLORES_DE_CAJA);

  it('van y vuelven: del color a su nombre y del nombre a su color', () => {
    expect(todos).toHaveLength(8);
    for (const [nombre, color] of todos) {
      expect(nombreDelColor(color), color).toBe(nombre);
      expect(colorDeCaja(nombre), nombre).toBe(color);
      expect(nombreDelColor(color.toUpperCase())).toBe(nombre);
    }
    expect(new Set(todos.map(([, color]) => color)).size).toBe(8);
  });

  it('los nombres caben en la base (el check de la 503) y los colores son los de la pantalla', () => {
    for (const [nombre, color] of todos) {
      expect(nombre).toMatch(/^[a-z][a-z0-9-]{0,23}$/);
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('uno que no está en la lista no se inventa', () => {
    for (const malo of ['#ffffff', 'verde', '', '#2f7d74;', 'constructor']) {
      expect(nombreDelColor(malo), malo).toBeNull();
    }
    for (const malo of ['coral', '#2f7d74', '', 'constructor', '__proto__', null]) {
      expect(colorDeCaja(malo), String(malo)).toBeNull();
    }
  });
});

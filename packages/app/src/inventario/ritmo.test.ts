import { describe, expect, it } from 'vitest';

import { diaDeLaSemana, gastoDiario, masDias, pasaEn } from './ritmo.ts';

describe('cuándo pasa el proveedor', () => {
  // Martes.
  const HOY = '2026-03-10';
  it('cuenta desde hoy, o desde la vez que sigue', () => {
    expect(diaDeLaSemana(HOY)).toBe(2);
    expect(diaDeLaSemana('2026-03-15')).toBe(7);
    expect(pasaEn([2, 5], HOY)).toBe(0);
    expect(pasaEn([2, 5], HOY, 1)).toBe(3);
    expect(pasaEn([2], HOY, 1)).toBe(7);
    expect(pasaEn([1], HOY)).toBe(6);
    expect(pasaEn([7], HOY)).toBe(5);
  });
  it('sin día fijo, una vez por semana', () => {
    expect(pasaEn([], HOY)).toBe(7);
    expect(pasaEn(undefined, HOY, 1)).toBe(7);
  });
  it('suma días sin que el horario de verano lo mueva', () => {
    expect(masDias('2026-02-27', 2)).toBe('2026-03-01');
  });
});

describe('lo que se va en un día normal', () => {
  it('es nulo sin una semana de datos, y cero si no se ha gastado', () => {
    expect(gastoDiario('700', { dias: 6, desdeHace: 6 })).toBeNull();
    expect(gastoDiario('700', { dias: 7, desdeHace: 8 })).toBe('100');
    expect(gastoDiario('100', { dias: 3, desdeHace: 9 })).toBe('33.3333');
    expect(gastoDiario(undefined, { dias: 7, desdeHace: 8 })).toBe('0');
  });
});

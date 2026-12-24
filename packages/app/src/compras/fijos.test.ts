import { describe, expect, it } from 'vitest';

import { laUltimaQueToco, toca } from './fijos.ts';

const renta = { cada: 'mes', dia: 1, desde: '2026-01-01', pagadoEl: null } as const;
const gas = { cada: 'semana', dia: 3, desde: '2026-01-01', pagadoEl: null } as const;

describe('cuándo toca un gasto fijo', () => {
  it('cada mes: el día que dice, o el último si el mes es corto', () => {
    expect(laUltimaQueToco({ cada: 'mes', dia: 15 }, '2026-03-15')).toBe('2026-03-15');
    expect(laUltimaQueToco({ cada: 'mes', dia: 15 }, '2026-03-14')).toBe('2026-02-15');
    expect(laUltimaQueToco({ cada: 'mes', dia: 31 }, '2026-02-28')).toBe('2026-02-28');
    expect(laUltimaQueToco({ cada: 'mes', dia: 31 }, '2026-03-30')).toBe('2026-02-28');
    expect(laUltimaQueToco({ cada: 'mes', dia: 20 }, '2027-01-05')).toBe('2026-12-20');
  });

  it('cada semana: el miércoles pasado, u hoy si es miércoles', () => {
    expect(laUltimaQueToco(gas, '2026-12-23')).toBe('2026-12-23');
    expect(laUltimaQueToco(gas, '2026-12-22')).toBe('2026-12-16');
    expect(laUltimaQueToco({ cada: 'semana', dia: 7 }, '2026-12-21')).toBe('2026-12-20');
  });

  it('toca hasta que se anota, y lo pagado unos días antes ya cuenta', () => {
    expect(toca(renta, '2026-12-01')).toBe(true);
    expect(toca(renta, '2026-12-20')).toBe(true);
    expect(toca({ ...renta, pagadoEl: '2026-12-01' }, '2026-12-20')).toBe(false);
    expect(toca({ ...renta, pagadoEl: '2026-11-28' }, '2026-12-02')).toBe(false);
    expect(toca({ ...renta, pagadoEl: '2026-11-03' }, '2026-12-02')).toBe(true);
    expect(toca({ ...gas, pagadoEl: '2026-12-21' }, '2026-12-23')).toBe(false);
    expect(toca({ ...gas, pagadoEl: '2026-12-16' }, '2026-12-23')).toBe(true);
  });

  it('recién dado de alta no debe lo de antes', () => {
    expect(toca({ ...renta, desde: '2026-12-10' }, '2026-12-20')).toBe(false);
    expect(toca({ ...renta, desde: '2026-12-10' }, '2027-01-01')).toBe(true);
  });
});

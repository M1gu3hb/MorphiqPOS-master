import { describe, expect, it } from 'vitest';

import {
  avisoDeCajaPendiente,
  cajaPendienteDeCorte,
  diaDeTrabajo,
  esHoraCambioDeDia,
  horaCambioDeDia,
  zonaUsable,
} from './dia-de-trabajo.ts';

/** Una hora de la Ciudad de México (UTC−6 todo el año desde 2022). */
const cdmx = (local: string) => new Date(`${local}-06:00`);

describe('el día de trabajo', () => {
  it.each([
    ['2026-11-28T04:59:59.999', '2026-11-27'],
    ['2026-11-28T05:00:00', '2026-11-28'],
    ['2026-11-28T00:00:00', '2026-11-27'],
    ['2026-11-27T23:59:00', '2026-11-27'],
    ['2026-12-01T03:00:00', '2026-11-30'],
    ['2027-01-01T04:00:00', '2026-12-31'],
    ['2028-03-01T04:00:00', '2028-02-29'],
  ])('%s en México es del %s', (local, dia) => {
    expect(diaDeTrabajo(cdmx(local))).toBe(dia);
  });

  it('va con la hora del negocio, no con la de Londres: las 19:00 de México todavía son hoy', () => {
    expect(diaDeTrabajo(new Date('2026-11-28T01:00:00Z'))).toBe('2026-11-27');
  });

  it('la hora de cambio la elige el negocio; una rota vale 05:00', () => {
    expect(diaDeTrabajo(cdmx('2026-11-28T02:30:00'), { horaCambio: '02:00' })).toBe('2026-11-28');
    expect(diaDeTrabajo(cdmx('2026-11-28T00:00:00'), { horaCambio: '00:00' })).toBe('2026-11-28');
    expect(horaCambioDeDia(' 06:30 ')).toBe('06:30');
    for (const rota of ['25:00', '6:30', '', null, undefined, 5]) expect(horaCambioDeDia(rota)).toBe('05:00');
    expect([esHoraCambioDeDia('06:30'), esHoraCambioDeDia('6:30'), esHoraCambioDeDia('24:00')]).toEqual([true, false, false]);
  });

  it('en una zona con horario de verano, el cambio sigue siendo a las 05:00 de la pared', () => {
    const zona = 'America/Tijuana';
    // La noche en que el reloj se adelanta (8 de marzo de 2026) y la noche en que se atrasa (1 de noviembre).
    expect(diaDeTrabajo(new Date('2026-03-08T11:59:00Z'), { zona })).toBe('2026-03-07');
    expect(diaDeTrabajo(new Date('2026-03-08T12:00:00Z'), { zona })).toBe('2026-03-08');
    expect(diaDeTrabajo(new Date('2026-11-01T12:59:00Z'), { zona })).toBe('2026-10-31');
    expect(diaDeTrabajo(new Date('2026-11-01T13:00:00Z'), { zona })).toBe('2026-11-01');
  });

  it('una zona que no se entiende vale la de fábrica, sin tumbar el cobro', () => {
    expect(zonaUsable(' America/Tijuana ')).toBe('America/Tijuana');
    for (const rara of ['Zona/Inexistente', '', null, 7]) expect(zonaUsable(rara)).toBe('America/Mexico_City');
    expect(diaDeTrabajo(cdmx('2026-11-28T05:00:00'), { zona: 'Zona/Inexistente' })).toBe('2026-11-28');
  });
});

describe('la caja que se quedó abierta', () => {
  const viernes = cdmx('2026-11-27T10:00:00');

  it('cobra hasta la madrugada; a las 05:00 ya pide su corte', () => {
    expect(cajaPendienteDeCorte(viernes, cdmx('2026-11-28T01:30:00'))).toBe(false);
    expect(cajaPendienteDeCorte(viernes, cdmx('2026-11-28T04:59:00'))).toBe(false);
    expect(cajaPendienteDeCorte(viernes, cdmx('2026-11-28T05:00:00'))).toBe(true);
    expect(cajaPendienteDeCorte(viernes, cdmx('2026-12-03T14:00:00'))).toBe(true);
  });

  it('abierta de madrugada es del día anterior: a las 05:00 también pide su corte', () => {
    expect(cajaPendienteDeCorte(cdmx('2026-11-28T04:30:00'), cdmx('2026-11-28T05:00:00'))).toBe(true);
  });

  it('con un reloj adelantado (abierta «mañana») no se bloquea', () => {
    expect(cajaPendienteDeCorte(cdmx('2026-11-29T10:00:00'), viernes)).toBe(false);
  });

  it('si la hora no se entiende, no se bloquea', () => {
    const ilegible = new Date(Number.NaN);
    expect(diaDeTrabajo(ilegible)).toBeNull();
    expect(cajaPendienteDeCorte(ilegible, viernes)).toBe(false);
    expect(cajaPendienteDeCorte(viernes, ilegible)).toBe(false);
  });

  it('el aviso se lee bien con cualquier nombre de caja', () => {
    expect(avisoDeCajaPendiente('Mostrador', '2026-11-22')).toBe(
      '«Mostrador» sigue abierta desde el domingo 22-11. Haz su corte antes de cobrar.',
    );
  });
});

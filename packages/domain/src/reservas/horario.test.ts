import { describe, expect, it } from 'vitest';

import { abiertoEn, estaAbierto, RESERVAS_DE_FABRICA } from './index.ts';

/** El 4 de marzo de 2027 es jueves. */
const JUEVES = '2027-03-04';
const h = (horas: number, minutos = 0) => horas * 60 + minutos;
const semana = (cuales: Readonly<Record<number, readonly { desde: number; hasta: number }[]>>) =>
  Array.from({ length: 7 }, (_, dia) => cuales[dia] ?? []);

describe('a qué horas abre un día de trabajo', () => {
  it('las de ese día de la semana', () => {
    expect(abiertoEn(RESERVAS_DE_FABRICA, JUEVES)).toEqual([{ desde: h(13), hasta: h(23) }]);
    const partido = semana({ 4: [{ desde: h(8), hasta: h(12) }, { desde: h(14), hasta: h(22) }], 5: [{ desde: h(9), hasta: h(10) }] });
    expect(abiertoEn({ semana: partido, cerrados: [] }, JUEVES)).toEqual([{ desde: h(8), hasta: h(12) }, { desde: h(14), hasta: h(22) }]);
  });

  it('el día que cierra, nada; y cerrar el de al lado no le quita las suyas', () => {
    const sin = (cerrados: readonly string[]) => abiertoEn({ ...RESERVAS_DE_FABRICA, cerrados }, JUEVES);
    expect(sin([JUEVES])).toEqual([]);
    expect(sin(['2027-03-03', '2027-03-05'])).toEqual([{ desde: h(13), hasta: h(23) }]);
  });

  it('un día acaba a su hora de cambio: lo de anoche y lo de mañana temprano entran donde les toca', () => {
    const veinticuatro = Array.from({ length: 7 }, () => [{ desde: 0, hasta: h(24) }]);
    expect(abiertoEn({ semana: veinticuatro, cerrados: [] }, JUEVES, '05:00')).toEqual([{ desde: h(5), hasta: h(29) }]);
    // Abre de madrugada el viernes: antes del cambio, es todavía la noche del jueves.
    const madrugada = semana({ 5: [{ desde: h(1), hasta: h(3) }] });
    expect(abiertoEn({ semana: madrugada, cerrados: [] }, JUEVES, '05:00')).toEqual([{ desde: h(25), hasta: h(27) }]);
    // La noche del miércoles que se alarga más allá del cambio.
    const larga = semana({ 3: [{ desde: h(20), hasta: h(31) }] });
    expect(abiertoEn({ semana: larga, cerrados: [] }, JUEVES, '05:00')).toEqual([{ desde: h(5), hasta: h(7) }]);
  });

  it('a la hora en que cierra ya no', () => {
    const abre = [{ desde: h(13), hasta: h(23) }];
    expect([h(12, 59), h(13), h(22, 59), h(23)].map((min) => estaAbierto(abre, min))).toEqual([false, true, true, false]);
  });
});

import { randomUUID } from 'node:crypto';

import { repoIgualar, type repoDemostracion } from '@morphiqpos/data';
import { describe, expect, it } from 'vitest';

import { azarDe } from './azar.ts';
import { loQueSeCompra } from './caja.ts';
import { dondeSentar, esperaDe, llegaLaSiguiente } from './plan.ts';
import { esDeOtra, leToca, yaEsHora } from './turno.ts';

/** Lo que el modo automático decide en vivo, sin la base. */

const SALON: readonly repoDemostracion.MesaDelSalon[] = Array.from({ length: 10 }, (_, i) => ({
  id: `mesa-${String(i)}`,
  numero: i + 1,
  capacidad: 4,
  zona: 'Salón',
  sePuede: true,
  deFijoId: null,
}));

describe('el salón', () => {
  it('deja más de la mitad para la gente, y nunca una mesa que alguien usa', () => {
    const azar = azarDe('salon');
    expect(dondeSentar(azar, SALON, 4)).toBeNull();
    const una = SALON.map((mesa, i) => ({ ...mesa, sePuede: i < 3 }));
    expect(Array.from({ length: 50 }, () => dondeSentar(azar, una, 0)?.sePuede)).not.toContain(false);
    expect(dondeSentar(azar, SALON.map((mesa, i) => ({ ...mesa, sePuede: i < 2 })), 0)).toBeNull();
  });

  it('a ritmo real la gente llega más despacio, y con muchas en el día también', () => {
    const cada = (ritmo: 'demo' | 'real', deHoy: number) => llegaLaSiguiente(azarDe('x'), ritmo, { deHoy, mesas: 5 });
    expect(cada('demo', 0)).toBeLessThan(cada('real', 0));
    expect(cada('demo', 200)).toBe(cada('real', 0));
  });

  it('sin decir el ritmo, una cuenta dura lo de un restaurante', () => {
    expect(esperaDe(azarDe('x'), 'cobrar')).toBe(esperaDe(azarDe('x'), 'cobrar', 'real'));
    expect(esperaDe(azarDe('x'), 'cobrar', 'demo')).toBeLessThan(esperaDe(azarDe('x'), 'cobrar'));
  });
});

describe('el turno', () => {
  const ahora = new Date('2026-12-30T12:00:00-06:00');
  const dentroDe = (segundos: number) => new Date(ahora.getTime() + segundos * 1000);
  const marcha = { pantalla: 'a', turnoHasta: dentroDe(10), siguienteEn: dentroDe(-1) };

  it('es de quien lo lleva hasta que se le pasa la hora', () => {
    expect([leToca(marcha, 'a', ahora), leToca(marcha, 'b', ahora), leToca(marcha, 'b', dentroDe(10))]).toEqual([true, false, true]);
  });
  it('de nadie: lo toma la primera', () => {
    const libre = { pantalla: null, turnoHasta: null, siguienteEn: null };
    expect([esDeOtra(libre, 'b', ahora), yaEsHora(libre, ahora)]).toEqual([false, true]);
  });
});

describe('el almacén', () => {
  it('compra lo que se acaba, en números redondos, y nada de lo que alcanza', () => {
    expect(loQueSeCompra([
      { insumoId: 'poco', alDia: 130, hay: 0 },
      { insumoId: 'debe', alDia: 1, hay: -3 },
      { insumoId: 'sobra', alDia: 10, hay: 500 },
      { insumoId: 'quieto', alDia: 0, hay: 0 },
    ])).toEqual([{ insumoId: 'poco', cantidad: '1100' }, { insumoId: 'debe', cantidad: '11' }]);
  });
});

describe('el id de lo mismo en la pareja', () => {
  it('va y regresa, sirve como uuid y no se repite', () => {
    const [uno, otro] = [randomUUID(), randomUUID()];
    const hermano = repoIgualar.hermanoEn(uno, otro);
    const ids = Array.from({ length: 500 }, () => randomUUID());
    const suyos = ids.map(hermano);
    expect(suyos.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true);
    expect(suyos.map(repoIgualar.hermanoEn(otro, uno))).toEqual(ids);
    expect(new Set([...ids, ...suyos]).size).toBe(1000);
    expect([hermano(uno), hermano(otro)]).toEqual([otro, uno]);
  });
});

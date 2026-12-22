import { describe, expect, it } from 'vitest';

import { ESTADOS_ESPERA, esTransicionDeEsperaValida, estimarEspera } from './espera.ts';

const LLENO = { medianaMinutos: 50, gruposDelante: 0, mesasCompatibles: 4, mesasLibres: 0 };

describe('cuánto falta', () => {
  it.each([
    ['hay mesa: se sienta ya', { mesasLibres: 2 }, 0],
    ['hay mesa en un negocio que apenas abre, sin historial', { mesasLibres: 2, medianaMinutos: 0 }, 0],
    ['lleno y es el primero', {}, 50],
    ['tres adelante y cuatro mesas: misma tanda', { gruposDelante: 3 }, 50],
    ['cuatro adelante: ya son dos tandas', { gruposDelante: 4 }, 100],
    ['las libres se descuentan de la fila', { gruposDelante: 4, mesasLibres: 2 }, 50],
    ['dos libres y dos adelante: no alcanza para él', { gruposDelante: 2, mesasLibres: 2 }, 50],
  ])('%s', (_, cambio, minutos) => {
    expect(estimarEspera({ ...LLENO, ...cambio })).toBe(minutos);
  });

  it.each([
    ['todavía no hay historial', { medianaMinutos: 0 }],
    ['el historial no es un número', { medianaMinutos: Number.NaN }],
    ['no caben en ninguna mesa', { mesasCompatibles: 0 }],
  ])('si %s, dice «no se sabe» en vez de inventar', (_, cambio) => {
    expect(estimarEspera({ ...LLENO, ...cambio })).toBeNull();
  });

  it('con más gente adelante nunca se espera menos', () => {
    const minutos = Array.from({ length: 31 }, (_, n) => estimarEspera({ ...LLENO, gruposDelante: n }) ?? -1);
    expect(minutos).toEqual([...minutos].sort((a, b) => a - b));
  });
});

describe('por dónde pasa un grupo', () => {
  it('sólo hacia adelante; sentado y abandono son el final', () => {
    const validas = ESTADOS_ESPERA.flatMap((de) =>
      ESTADOS_ESPERA.filter((a) => esTransicionDeEsperaValida(de, a)).map((a) => `${de} → ${a}`),
    );
    expect(validas).toEqual([
      'esperando → avisado',
      'esperando → sentado',
      'esperando → abandono',
      'avisado → sentado',
      'avisado → abandono',
    ]);
  });

  it.each(['inventado', '', 'constructor'])('desde %j no se va a ningún lado', (desde) => {
    expect(esTransicionDeEsperaValida(desde, 'sentado')).toBe(false);
  });
});

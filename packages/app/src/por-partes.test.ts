import { describe, expect, it } from 'vitest';

import { alCambiar, historialGuardado, loQueChoca, SIN_CAMBIOS } from './por-partes.ts';

const ana = { de: 'ana', cuando: 'hoy' };
const beto = { de: 'beto', cuando: 'ayer' };

describe('ajustes que cambian varias personas a la vez', () => {
  it('cada parte anota en qué versión cambió, y quién', () => {
    const uno = alCambiar(SIN_CAMBIOS, ['pide'], ana);
    expect(uno).toEqual({ version: 1, desde: { pide: { version: 1, de: 'ana' } }, ultimo: ana });
    expect(alCambiar(uno, ['llamar', 'cuenta'], beto)).toEqual({
      version: 2,
      desde: {
        pide: { version: 1, de: 'ana' },
        llamar: { version: 2, de: 'beto' },
        cuenta: { version: 2, de: 'beto' },
      },
      ultimo: beto,
    });
    expect(SIN_CAMBIOS).toEqual({ version: 0, desde: {}, ultimo: null });
  });

  it('sólo choca lo que otro cambió después de lo que se vio', () => {
    const hay = {
      version: 5,
      desde: { pide: { version: 3, de: 'ana' }, llamar: { version: 5, de: 'beto' } },
      ultimo: beto,
    };
    expect(loQueChoca(hay, 5, ['pide', 'llamar'])).toEqual([]);
    expect(loQueChoca(hay, 4, ['pide', 'llamar', 'cuenta'])).toEqual(['llamar']);
    expect(loQueChoca(hay, 0, ['pide', 'llamar', 'cuenta'])).toEqual(['pide', 'llamar']);
  });

  it.each([undefined, null, 'x', { version: 'a' }, { version: 2, desde: [], ultimo: null }])(
    'dañado, empieza de nuevo: %j',
    (guardado) => {
      expect(historialGuardado.parse(guardado)).toEqual(SIN_CAMBIOS);
    },
  );
});

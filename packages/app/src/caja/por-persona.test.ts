import { describe, expect, it } from 'vitest';

import { cobradoPorPersona } from './por-persona.ts';

const pago = (cobra: string | null, ordenId: string, montoCentavos: bigint, propinaCentavos = 0n) => ({
  ordenId,
  montoCentavos,
  propinaCentavos,
  cobraId: cobra,
  cobra,
});

describe('lo que cobró cada quien', () => {
  it('suma lo suyo, y una cuenta con dos pagos es una; primero quien cobró más', () => {
    expect(
      cobradoPorPersona(
        [pago('Ana', 'a', 100n, 10n), pago('Ana', 'a', 50n), pago('Beto', 'a', 500n), pago('Ana', 'b', 20n)],
        [],
      ),
    ).toEqual([
      { empleoId: 'Beto', nombre: 'Beto', cuentas: 1, ventaCentavos: 500, propinaCobradaCentavos: 0 },
      { empleoId: 'Ana', nombre: 'Ana', cuentas: 2, ventaCentavos: 170, propinaCobradaCentavos: 10 },
    ]);
  });

  it('lo devuelto se le resta a quien lo cobró, aunque aquí no haya cobrado nada', () => {
    expect(cobradoPorPersona([pago('Ana', 'a', 100n, 10n)], [pago('Ana', 'a', 100n, 10n)])).toEqual([
      { empleoId: 'Ana', nombre: 'Ana', cuentas: 1, ventaCentavos: 0, propinaCobradaCentavos: 0 },
    ]);
    expect(cobradoPorPersona([], [pago('Ana', 'a', 100n, 10n)])).toEqual([
      { empleoId: 'Ana', nombre: 'Ana', cuentas: 0, ventaCentavos: -100, propinaCobradaCentavos: -10 },
    ]);
  });

  it('lo que nadie sabe quién cobró va en su propio renglón: la suma siempre es la del corte', () => {
    expect(cobradoPorPersona([pago(null, 'a', 100n), pago(null, 'b', 1n)], [])).toEqual([
      { empleoId: null, nombre: null, cuentas: 2, ventaCentavos: 101, propinaCobradaCentavos: 0 },
    ]);
    expect(cobradoPorPersona([], [])).toEqual([]);
  });
});

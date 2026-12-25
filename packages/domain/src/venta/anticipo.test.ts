import { describe, expect, it } from 'vitest';

import { repartirAnticipo } from './anticipo.ts';

const ana = { reservaId: 'ana', centavos: 20_000 };
const beto = { reservaId: 'beto', centavos: 5_000 };

describe('repartirAnticipo', () => {
  it('paga hasta donde alcanza, y lo que sobra queda dicho', () => {
    expect(repartirAnticipo([ana], 38_401n)).toEqual({ cada: [{ reservaId: 'ana', usadoCentavos: 20_000 }], usadoCentavos: 20_000n, sobraCentavos: 0n });
    expect(repartirAnticipo([ana], 9_633n)).toEqual({ cada: [{ reservaId: 'ana', usadoCentavos: 9_633 }], usadoCentavos: 9_633n, sobraCentavos: 10_367n });
    expect(repartirAnticipo([], 9_633n)).toEqual({ cada: [], usadoCentavos: 0n, sobraCentavos: 0n });
  });

  it('con dos, primero el que llegó primero', () => {
    expect(repartirAnticipo([ana, beto], 21_000n)).toEqual({
      cada: [{ reservaId: 'ana', usadoCentavos: 20_000 }, { reservaId: 'beto', usadoCentavos: 1_000 }],
      usadoCentavos: 21_000n,
      sobraCentavos: 4_000n,
    });
  });

  it('en una cuenta en ceros, o ya cobrada, no pone nada', () => {
    for (const nada of [0n, -100n]) expect(repartirAnticipo([ana], nada)).toMatchObject({ usadoCentavos: 0n, sobraCentavos: 20_000n });
  });
});

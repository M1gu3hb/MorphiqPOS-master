import { centavos } from '@morphiqpos/domain/dinero';
import { calcularTotales } from '@morphiqpos/domain/venta';
import { describe, expect, it } from 'vitest';

import { ivaDeLaVenta, ivaDentroDe } from './iva.ts';

describe('el IVA dentro de lo cobrado', () => {
  it('es el mismo de la cuenta, al centavo, lo trajera el precio o se sumara aparte', () => {
    for (const tasaPuntosBase of [0, 800, 1600]) {
      for (const incluidoEnPrecio of [true, false]) {
        for (let consumo = 1n; consumo < 3_000n; consumo += 1n) {
          const { totalCentavos, impuestosCentavos } = calcularTotales(
            [{ subtotalCentavos: centavos(consumo) }],
            { tasaPuntosBase, incluidoEnPrecio },
          );
          if (ivaDentroDe(totalCentavos, tasaPuntosBase) !== impuestosCentavos) {
            expect.fail(`${String(consumo)} al ${String(tasaPuntosBase)}: no da ${String(impuestosCentavos)}`);
          }
        }
      }
    }
  });
});

describe('el IVA de la venta de una caja', () => {
  const pago = (ordenId: string, montoCentavos: bigint, ivaBp: number | null = 1600) => ({
    ordenId,
    montoCentavos,
    ivaBp,
  });

  it('va por cuenta: entre tres da lo mismo que su ticket', () => {
    // Pago por pago serían 4.60 tres veces: un centavo de más.
    const tres = [pago('a', 3_334n), pago('a', 3_334n), pago('a', 3_333n)];
    expect(ivaDeLaVenta(tres, [], 1600)).toEqual([
      { puntosBase: 1600, ventaCentavos: 10_001, impuestosCentavos: 1_379 },
    ]);
  });

  it('lo que se devuelve de otra caja va en negativo; lo que se devuelve en la misma no deja nada', () => {
    expect(ivaDeLaVenta([], [pago('a', 10_000n)], 1600)).toEqual([
      { puntosBase: 1600, ventaCentavos: -10_000, impuestosCentavos: -1_379 },
    ]);
    expect(ivaDeLaVenta([pago('a', 10_000n)], [pago('a', 10_000n)], 1600)).toEqual([]);
    expect(ivaDeLaVenta([], [], 1600)).toEqual([]);
  });

  it('de mayor a menor; la que no trae el suyo cuenta con el del negocio', () => {
    const cobros = [pago('a', 1_080n, 800), pago('b', 500n, 0), pago('c', 1_160n), pago('d', 1_160n, null)];
    expect(ivaDeLaVenta(cobros, [], 1600)).toEqual([
      { puntosBase: 1600, ventaCentavos: 2_320, impuestosCentavos: 320 },
      { puntosBase: 800, ventaCentavos: 1_080, impuestosCentavos: 80 },
      { puntosBase: 0, ventaCentavos: 500, impuestosCentavos: 0 },
    ]);
  });
});

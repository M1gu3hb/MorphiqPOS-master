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
  const pago = (ordenId: string, montoCentavos: bigint, ivaBp = 1600, yaPagadoCentavos = 0n) => ({
    ordenId,
    montoCentavos,
    ivaBp,
    yaPagadoCentavos,
    impuestosDeLaCuentaCentavos: 0n,
    totalDeLaCuentaCentavos: 0n,
  });
  /** De una cuenta que no trae su tasa: sólo se sabe cuánto IVA se le cobró. */
  const sinTasa = (
    ordenId: string,
    montoCentavos: bigint,
    impuestos: bigint,
    total: bigint,
    yaPagadoCentavos = 0n,
  ) => ({
    ordenId,
    montoCentavos,
    ivaBp: null,
    yaPagadoCentavos,
    impuestosDeLaCuentaCentavos: impuestos,
    totalDeLaCuentaCentavos: total,
  });

  it('va por cuenta: entre tres da lo mismo que su ticket', () => {
    // Pago por pago serían 4.60 tres veces: un centavo de más.
    const tres = [pago('a', 3_334n), pago('a', 3_334n, 1600, 3_334n), pago('a', 3_333n, 1600, 6_668n)];
    expect(ivaDeLaVenta(tres, [])).toEqual([
      { puntosBase: 1600, ventaCentavos: 10_001, impuestosCentavos: 1_379 },
    ]);
  });

  it('lo que se devuelve de otra caja va en negativo; lo que se devuelve en la misma no deja nada', () => {
    expect(ivaDeLaVenta([], [pago('a', 10_000n, 1600, 10_000n)])).toEqual([
      { puntosBase: 1600, ventaCentavos: -10_000, impuestosCentavos: -1_379 },
    ]);
    expect(ivaDeLaVenta([pago('a', 10_000n)], [pago('a', 10_000n, 1600, 10_000n)])).toEqual([]);
    expect(ivaDeLaVenta([], [])).toEqual([]);
  });

  it('entre varias cajas suma el del ticket: el centavo lo toma la que cobra al último', () => {
    const iva = (...cobros: Parameters<typeof ivaDeLaVenta>[0][number][]) =>
      ivaDeLaVenta(cobros, [])[0]?.impuestosCentavos ?? 0;
    // $100.01 lleva 13.79; cada tercio, por su lado, 4.60.
    expect(iva(pago('a', 3_334n))).toBe(460);
    expect(iva(pago('a', 3_334n, 1600, 3_334n)) + iva(pago('a', 3_333n, 1600, 6_668n))).toBe(1_379 - 460);
    for (let primero = 1n; primero < 10_001n; primero += 7n) {
      const otra = pago('a', 10_001n - primero, 1600, primero);
      expect(iva(pago('a', primero)) + iva(otra)).toBe(1_379);
      // Y al devolverlos desde otra, en el orden que sea, no queda nada.
      const devueltos = [
        { ...otra, yaPagadoCentavos: 10_001n },
        { ...pago('a', primero), yaPagadoCentavos: primero },
      ];
      expect(ivaDeLaVenta([], devueltos)[0]?.impuestosCentavos).toBe(-1_379);
    }
  });

  it('de mayor a menor; la que no trae su tasa cuenta con el IVA que se le cobró', () => {
    const cobros = [
      pago('a', 1_080n, 800),
      pago('b', 500n, 0),
      pago('c', 1_160n),
      sinTasa('d', 1_160n, 160n, 1_160n),
    ];
    expect(ivaDeLaVenta(cobros, [])).toEqual([
      { puntosBase: 1600, ventaCentavos: 2_320, impuestosCentavos: 320 },
      { puntosBase: 800, ventaCentavos: 1_080, impuestosCentavos: 80 },
      { puntosBase: 0, ventaCentavos: 500, impuestosCentavos: 0 },
    ]);
  });

  it('sin su tasa: si se cobró una parte, lo que le toca; sin IVA, en cero; con otra tasa, la que sale', () => {
    const uno = (...datos: Parameters<typeof sinTasa>) => ivaDeLaVenta([sinTasa(...datos)], []);
    expect(uno('a', 5_800n, 1_600n, 11_600n)).toEqual([
      { puntosBase: 1600, ventaCentavos: 5_800, impuestosCentavos: 800 },
    ]);
    expect(uno('a', 5_800n, 0n, 11_600n)).toEqual([
      { puntosBase: 0, ventaCentavos: 5_800, impuestosCentavos: 0 },
    ]);
    expect(uno('a', 11_100n, 1_100n, 11_100n)).toEqual([
      { puntosBase: 1100, ventaCentavos: 11_100, impuestosCentavos: 1_100 },
    ]);
    // Tan chica que ni el 16 % llega a un centavo: sigue sin IVA.
    expect(uno('a', 3n, 0n, 3n)).toEqual([{ puntosBase: 0, ventaCentavos: 3, impuestosCentavos: 0 }]);
    // Con una tasa que no es exacta, el IVA es el que se le cobró y no el que da la tasa redondeada.
    const rara = sinTasa('a', 1_000_000n, 110_007n, 1_000_000n);
    expect(ivaDeLaVenta([rara], [])).toEqual([
      { puntosBase: 1236, ventaCentavos: 1_000_000, impuestosCentavos: 110_007 },
    ]);
    expect(ivaDeLaVenta([], [{ ...rara, yaPagadoCentavos: 1_000_000n }])).toEqual([
      { puntosBase: 1236, ventaCentavos: -1_000_000, impuestosCentavos: -110_007 },
    ]);
    // Lo que se devuelve, en negativo y al mismo centavo.
    expect(ivaDeLaVenta([], [sinTasa('a', 9_633n, 1_329n, 9_633n, 9_633n)])).toEqual([
      { puntosBase: 1600, ventaCentavos: -9_633, impuestosCentavos: -1_329 },
    ]);
    // Una cuenta en ceros no se divide entre nada.
    expect(uno('a', 0n, 0n, 0n)).toEqual([]);
  });
});

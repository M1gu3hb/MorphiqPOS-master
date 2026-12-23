import { describe, expect, it } from 'vitest';

import { propinaPorApartar, repartirLoContado } from './reparto.ts';

/** Equipo, se quedan, banco y lo que falta para el fondo. */
const reparto = (contado: number, propinas: number, fondo: number) => {
  const { equipoCentavos, seQuedanCentavos, bancoCentavos, faltaParaElFondoCentavos, faltaAlEquipoCentavos } =
    repartirLoContado({
      contadoCentavos: contado,
      propinasEnEfectivoCentavos: propinas,
      fondoDeMananaCentavos: fondo,
    });
  expect(Number(faltaAlEquipoCentavos)).toBe(Math.max(0, propinas - Number(equipoCentavos)));
  return [equipoCentavos, seQuedanCentavos, bancoCentavos, faltaParaElFondoCentavos].map(Number);
};

describe('cuánta propina hay que apartar de un cajón', () => {
  const aqui = (centavos: bigint) => ({ metodo: 'efectivo', deEsteCajon: true, centavos }) as const;

  it('la que entró en efectivo en ese cajón y todavía se debe', () => {
    expect(propinaPorApartar([aqui(1_000n), aqui(3_000n)])).toBe(4_000n);
    expect(propinaPorApartar([])).toBe(0n);
  });

  it('la de otro cajón, la de tarjeta y la de transferencia no están en él', () => {
    expect(
      propinaPorApartar([
        aqui(3_000n),
        { metodo: 'efectivo', deEsteCajon: false, centavos: 700n },
        { metodo: 'tarjeta', deEsteCajon: true, centavos: 5_000n },
        { metodo: 'transferencia', deEsteCajon: true, centavos: 900n },
      ]),
    ).toBe(3_000n);
  });
});

describe('cómo se reparte lo contado', () => {
  it('primero la propina del equipo, luego el fondo de mañana y lo demás al banco', () => {
    expect(reparto(500_000, 140_750, 200_000)).toEqual([140_750, 200_000, 159_250, 0]);
  });

  it('si no alcanza, lo primero que falta es el banco y luego el fondo', () => {
    expect(reparto(300_000, 140_750, 200_000)).toEqual([140_750, 159_250, 0, 40_750]);
    expect(reparto(340_750, 140_750, 200_000)).toEqual([140_750, 200_000, 0, 0]);
    expect(reparto(340_751, 140_750, 200_000)).toEqual([140_750, 200_000, 1, 0]);
  });

  it('si no alcanza ni para la propina, todo es del equipo', () => {
    expect(reparto(100_000, 140_750, 200_000)).toEqual([100_000, 0, 0, 200_000]);
    expect(reparto(0, 140_750, 200_000)).toEqual([0, 0, 0, 200_000]);
  });

  it('y dice cuánto le falta al equipo', () => {
    const faltaAlEquipo = (contado: number, propinas: number) =>
      Number(
        repartirLoContado({
          contadoCentavos: contado,
          propinasEnEfectivoCentavos: propinas,
          fondoDeMananaCentavos: 0,
        }).faltaAlEquipoCentavos,
      );
    expect(faltaAlEquipo(100_000, 140_750)).toBe(40_750);
    expect(faltaAlEquipo(140_750, 140_750)).toBe(0);
    expect(faltaAlEquipo(100_000, -5_000)).toBe(0);
  });

  it('sin propinas, o si ya se entregó de más, no se aparta nada', () => {
    expect(reparto(300_000, 0, 200_000)).toEqual([0, 200_000, 100_000, 0]);
    expect(reparto(300_000, -5_000, 200_000)).toEqual([0, 200_000, 100_000, 0]);
  });

  it('nunca hay negativos y las tres suman lo contado, al centavo', () => {
    const montos = [0, 1, 49, 9_633, 140_750, 200_000, 300_001];
    for (const contado of montos) {
      for (const propinas of montos) {
        for (const fondo of montos) {
          const [equipo = NaN, seQuedan = NaN, banco = NaN, falta = NaN] = reparto(contado, propinas, fondo);
          expect(Math.min(equipo, seQuedan, banco, falta)).toBeGreaterThanOrEqual(0);
          expect(equipo + seQuedan + banco).toBe(contado);
          expect(seQuedan + falta).toBe(fondo);
        }
      }
    }
  });

  it('lo contado y el fondo no pueden ser negativos', () => {
    expect(() => reparto(-1, 0, 0)).toThrow('Lo contado no puede ser negativo.');
    expect(() => reparto(0, 0, -1)).toThrow('El fondo de mañana no puede ser negativo.');
  });
});

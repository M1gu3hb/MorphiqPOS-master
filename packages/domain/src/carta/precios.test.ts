import { describe, expect, it } from 'vitest';

import { loMenosQueSuma, precioNuevo, quedaSinPrecio } from './precios.ts';

describe('precioNuevo', () => {
  const sube = (antes: number, puntosBase: number, redondeo = 100n) =>
    Number(precioNuevo(BigInt(antes), { puntosBase }, redondeo));
  const mas = (antes: number, centavos: number, redondeo = 100n) =>
    Number(precioNuevo(BigInt(antes), { centavos }, redondeo));

  it('sube o baja en por ciento o en pesos, y termina en lo que se pidió', () => {
    expect(sube(11_800, 800)).toBe(12_700);
    expect(sube(11_800, 800, 500n)).toBe(12_500);
    expect(sube(11_800, 800, 1_000n)).toBe(13_000);
    expect(sube(17_201, -1_000)).toBe(15_500);
    expect(mas(16_800, 1_500)).toBe(18_300);
    expect(mas(16_800, -1_500, 500n)).toBe(15_500);
  });

  it('una subida nunca baja un precio, ni una bajada lo sube', () => {
    expect(sube(12_300, 100, 1_000n)).toBe(12_300);
    expect(sube(12_700, -100, 1_000n)).toBe(12_700);
    expect(mas(14_900, 100, 1_000n)).toBe(15_000);
  });

  it('nunca queda en cero; y lo que ya era gratis sigue gratis', () => {
    expect(mas(1_000, -5_000)).toBe(100);
    expect(sube(1_000, -9_900, 500n)).toBe(500);
    expect(mas(0, 1_000)).toBe(0);
  });

  it('el mínimo no le sube el precio a lo que ya costaba menos', () => {
    expect(mas(300, -100, 1_000n)).toBe(300);
  });

  it('la mitad sube; un poco menos, no', () => {
    expect(sube(5_000, 100)).toBe(5_100);
    expect(sube(5_000, 99)).toBe(5_000);
  });
});

describe('lo que hacen las opciones con el precio', () => {
  const grupo = (precios: readonly number[], minimo = 0, maximo: number | null = null) => ({ minimo, maximo, precios });

  it('cuenta las que más bajan, hasta donde deja el grupo', () => {
    expect(loMenosQueSuma(grupo([3_550, 3_000]))).toBe(0n);
    expect(loMenosQueSuma(grupo([-500, -300, 200]))).toBe(-800n);
    expect(loMenosQueSuma(grupo([-500, -300, 200], 0, 1))).toBe(-500n);
    // Hay que elegir dos: la que baja y la que menos sube.
    expect(loMenosQueSuma(grupo([-500, 900, 200], 2))).toBe(-300n);
    expect(loMenosQueSuma(grupo([]))).toBe(0n);
  });

  it('ningún platillo se queda en cero por lo que se elija', () => {
    expect(quedaSinPrecio(5_000n, [grupo([-4_999])])).toBe(false);
    expect(quedaSinPrecio(5_000n, [grupo([-5_000])])).toBe(true);
    expect(quedaSinPrecio(5_000n, [grupo([-3_000], 0, 1), grupo([-2_000, 700])])).toBe(true);
    // Lo que sube en un grupo obligatorio cuenta a favor.
    expect(quedaSinPrecio(5_000n, [grupo([-5_000]), grupo([1_000, 2_000], 1, 1)])).toBe(false);
    // Lo que ya es gratis, sin nada que baje, se puede pedir.
    expect(quedaSinPrecio(0n, [grupo([0, 500])])).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';

import { centavos, repartirPorPesos } from '../dinero/index.ts';
import { calcularTotales, impuestoDe, type LineaValorada, type ReglaImpuesto } from './totales.ts';

const INCLUIDO: ReglaImpuesto = { tasaPuntosBase: 1600, incluidoEnPrecio: true };
const APARTE: ReglaImpuesto = { tasaPuntosBase: 1600, incluidoEnPrecio: false };
const SIN_IVA: ReglaImpuesto = { tasaPuntosBase: 0, incluidoEnPrecio: true };

const linea = (subtotal: number, descuento = 0, costo = 0): LineaValorada => ({
  subtotalCentavos: centavos(subtotal),
  descuentoCentavos: centavos(descuento),
  costoCentavos: centavos(costo),
});
const conCodigo = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('la suma', () => {
  it('una cuenta sin nada da ceros', () => {
    expect(calcularTotales([], INCLUIDO)).toEqual({
      subtotalCentavos: 0n,
      descuentoCentavos: 0n,
      impuestosCentavos: 0n,
      totalCentavos: 0n,
      costoTotalCentavos: 0n,
      utilidadCentavos: 0n,
      margenBp: 0,
    });
  });

  it('suma los renglones; sin descuento ni costo también', () => {
    const r = calcularTotales([{ subtotalCentavos: centavos(18_900) }, linea(4_550), linea(1_200)], SIN_IVA);
    expect(r).toMatchObject({ subtotalCentavos: 24_650n, totalCentavos: 24_650n });
  });

  it('un renglón negativo se rechaza en vez de bajar la cuenta', () => {
    expect(() => calcularTotales([linea(5_000), linea(-1_000)], INCLUIDO)).toThrowError(conCodigo('IMPORTE_INVALIDO'));
    expect(() => calcularTotales([linea(5_000, 0, -1)], INCLUIDO)).toThrowError(conCodigo('IMPORTE_INVALIDO'));
  });
});

describe('el IVA', () => {
  it('incluido: se separa y el total no cambia', () => {
    expect(calcularTotales([linea(11_600)], INCLUIDO)).toMatchObject({ impuestosCentavos: 1_600n, totalCentavos: 11_600n });
    expect(calcularTotales([linea(9_999)], INCLUIDO)).toMatchObject({ impuestosCentavos: 1_379n, totalCentavos: 9_999n });
  });

  it('aparte: se suma encima', () => {
    expect(calcularTotales([linea(10_000)], APARTE)).toMatchObject({ impuestosCentavos: 1_600n, totalCentavos: 11_600n });
  });

  it('los dos caminos son el mismo impuesto: ponerlo y luego separarlo da lo que se puso', () => {
    for (let base = 0n; base <= 3_000n; base += 1n) {
      const puesto = impuestoDe(centavos(base), APARTE);
      expect(impuestoDe(centavos(base + puesto), INCLUIDO)).toBe(puesto);
    }
  });

  it('el de una devolución es el espejo del de la venta', () => {
    for (const monto of [1n, 50n, 1_000n, 9_999n]) {
      expect(impuestoDe(centavos(-monto), INCLUIDO)).toBe(-impuestoDe(centavos(monto), INCLUIDO));
      expect(impuestoDe(centavos(-monto), APARTE)).toBe(-impuestoDe(centavos(monto), APARTE));
    }
  });

  it.each([0.16, -1, Number.NaN, 16.5])('una tasa de %s se rechaza', (tasaPuntosBase) => {
    expect(() => calcularTotales([linea(100)], { tasaPuntosBase, incluidoEnPrecio: true })).toThrowError(
      conCodigo('DINERO_PORCENTAJE_INVALIDO'),
    );
  });
});

describe('el descuento', () => {
  it('se resta antes del impuesto', () => {
    expect(calcularTotales([linea(11_600, 1_160)], INCLUIDO)).toMatchObject({ totalCentavos: 10_440n, impuestosCentavos: 1_440n });
    expect(calcularTotales([linea(10_000, 1_000)], APARTE)).toMatchObject({ totalCentavos: 10_440n, impuestosCentavos: 1_440n });
  });

  it('mayor que la cuenta: la deja en cero, nunca en negativo', () => {
    expect(calcularTotales([linea(5_000, 9_999)], SIN_IVA)).toMatchObject({ totalCentavos: 0n, descuentoCentavos: 5_000n });
  });

  it('mayor que su renglón: no se come el platillo de al lado', () => {
    expect(calcularTotales([linea(5_000, 9_999), linea(10_000)], SIN_IVA)).toMatchObject({
      totalCentavos: 10_000n,
      descuentoCentavos: 5_000n,
    });
  });

  it('negativo se rechaza: subiría la cuenta', () => {
    expect(() => calcularTotales([linea(5_000, -100)], SIN_IVA)).toThrowError(conCodigo('DESCUENTO_INVALIDO'));
  });

  it('repartido entre los renglones, los renglones suman la cuenta', () => {
    const importes = [18_900, 4_550, 1_233, 1];
    for (const descuento of [1n, 2_469n, 24_683n]) {
      const partes = repartirPorPesos(centavos(descuento), importes);
      const lineas = importes.map((m, i) => linea(m, Number(partes[i])));
      const renglones = lineas.reduce((t, l) => t + l.subtotalCentavos - (l.descuentoCentavos ?? 0n), 0n);
      expect(calcularTotales(lineas, INCLUIDO).totalCentavos).toBe(renglones);
    }
  });
});

describe('la utilidad', () => {
  it('es total menos costo; vender perdiendo se ve, no se esconde en cero', () => {
    expect(calcularTotales([linea(10_000, 0, 6_000)], SIN_IVA)).toMatchObject({ utilidadCentavos: 4_000n, margenBp: 4_000 });
    expect(calcularTotales([linea(5_000, 0, 8_000)], SIN_IVA)).toMatchObject({ utilidadCentavos: -3_000n, margenBp: -6_000 });
    expect(calcularTotales([linea(0, 0, 100)], SIN_IVA).margenBp).toBe(0);
  });

  it('trae el IVA adentro: para saber lo que de verdad ganó se le restan los impuestos', () => {
    for (const r of [calcularTotales([linea(11_600, 0, 6_000)], INCLUIDO), calcularTotales([linea(10_000, 0, 6_000)], APARTE)]) {
      expect(r.utilidadCentavos).toBe(5_600n);
      expect(r.utilidadCentavos - r.impuestosCentavos).toBe(4_000n);
    }
  });
});

it('una cuenta completa: tres renglones, descuento, IVA incluido y costo', () => {
  expect(calcularTotales([linea(18_900, 0, 11_000), linea(4_550, 0, 2_800), linea(1_200, 200, 700)], INCLUIDO)).toEqual({
    subtotalCentavos: 24_650n,
    descuentoCentavos: 200n,
    totalCentavos: 24_450n,
    impuestosCentavos: 3_372n,
    costoTotalCentavos: 14_500n,
    utilidadCentavos: 9_950n,
    margenBp: 4_069,
  });
});

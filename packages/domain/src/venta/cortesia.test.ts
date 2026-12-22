import { describe, expect, it } from 'vitest';

import { centavos } from '../dinero/index.ts';
import {
  calcularTotales,
  darCortesia,
  importeACobrar,
  repartirDescuento,
  valorDeLasCortesias,
  type RenglonDeLaCuenta,
} from './index.ts';

const IVA = { tasaPuntosBase: 1_600, incluidoEnPrecio: true };
const CORTESIA = { motivo: 'Cumpleaños', autorizoId: 'gerente-1' };
const renglon = (valor: number, cortesia: RenglonDeLaCuenta['cortesia'] = null): RenglonDeLaCuenta => ({
  valorCentavos: centavos(valor),
  cortesia,
});

describe('cortesía por platillo', () => {
  it('se sirve y no se cobra, y sigue costando', () => {
    const renglones = [renglon(20_000), renglon(9_500, CORTESIA)];
    const totales = calcularTotales(
      renglones.map((r) => ({ subtotalCentavos: importeACobrar(r), costoCentavos: centavos(3_000) })),
      IVA,
    );
    expect(totales.totalCentavos).toBe(20_000n);
    expect(totales.costoTotalCentavos).toBe(6_000n);
    expect(valorDeLasCortesias(renglones)).toBe(9_500n);
  });

  it('no carga con el descuento de los demás', () => {
    const importes = [renglon(20_000), renglon(9_500, CORTESIA), renglon(10_000)].map(importeACobrar);
    expect(repartirDescuento(centavos(3_000), importes)).toEqual([2_000n, 0n, 1_000n]);
  });

  it('al quitarla vuelve a cobrarse y sale del reporte', () => {
    expect(importeACobrar(renglon(9_500))).toBe(9_500n);
    expect(valorDeLasCortesias([renglon(9_500)])).toBe(0n);
  });

  it('dos toques, o dos aparatos: se queda la primera', () => {
    expect(darCortesia(CORTESIA, { motivo: 'Compensar un error', autorizoId: 'gerente-2' })).toBe(CORTESIA);
  });

  it('pide el motivo', () => {
    const falta = expect.objectContaining({ name: 'ErrorDominio', codigo: 'MOTIVO_OBLIGATORIO' }) as Error;
    expect(() => darCortesia(null, { ...CORTESIA, motivo: ' ' })).toThrow(falta);
    expect(darCortesia(null, { ...CORTESIA, motivo: ' Cumpleaños ' })).toEqual(CORTESIA);
  });
});

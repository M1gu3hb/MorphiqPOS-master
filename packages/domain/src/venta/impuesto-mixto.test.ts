import { describe, expect, it } from 'vitest';

import { centavos } from '../dinero/index.ts';
import { desglosarIva } from './impuesto-mixto.ts';
import { calcularTotales } from './totales.ts';

const de = (importe: number, tasaPuntosBase: number) => ({ importeCentavos: centavos(importe), tasaPuntosBase });

describe('una cuenta con tasas distintas', () => {
  it('cada tasa en su renglón, y el 0 % también se dice', () => {
    expect(desglosarIva([de(1_160, 1600), de(2_500, 0)], true)).toEqual({
      porTasa: [
        { tasaPuntosBase: 0, baseCentavos: 2_500n, ivaCentavos: 0n },
        { tasaPuntosBase: 1600, baseCentavos: 1_000n, ivaCentavos: 160n },
      ],
      baseCentavos: 3_500n,
      ivaCentavos: 160n,
      totalCentavos: 3_660n,
    });
  });

  it('aparte, el IVA se suma sólo a lo que lo lleva', () => {
    expect(desglosarIva([de(1_000, 1600), de(2_500, 0)], false)).toMatchObject({
      baseCentavos: 3_500n,
      ivaCentavos: 160n,
      totalCentavos: 3_660n,
    });
  });

  it('se redondea una vez por tasa, no por renglón', () => {
    const catorce = Array.from({ length: 14 }, () => de(1_999, 1600));
    const { ivaCentavos } = desglosarIva(catorce, true);
    expect(ivaCentavos).toBe(desglosarIva([de(1_999 * 14, 1600)], true).ivaCentavos);
    expect(ivaCentavos).not.toBe(desglosarIva([de(1_999, 1600)], true).ivaCentavos * 14n);
  });

  it('con una sola tasa es la misma cuenta que los totales', () => {
    for (let monto = 0; monto <= 2_000; monto += 1) {
      for (const incluidoEnPrecio of [true, false]) {
        const { impuestosCentavos, totalCentavos } = calcularTotales([{ subtotalCentavos: centavos(monto) }], {
          tasaPuntosBase: 1600,
          incluidoEnPrecio,
        });
        expect(desglosarIva([de(monto, 1600)], incluidoEnPrecio)).toMatchObject({
          ivaCentavos: impuestosCentavos,
          totalCentavos,
        });
      }
    }
  });

  it('sin renglones, ceros; con uno negativo o una tasa rara, falla', () => {
    expect(desglosarIva([], true)).toEqual({ porTasa: [], baseCentavos: 0n, ivaCentavos: 0n, totalCentavos: 0n });
    expect(() => desglosarIva([de(-100, 1600)], true)).toThrowError(expect.objectContaining({ codigo: 'IMPORTE_INVALIDO' }) as Error);
    expect(() => desglosarIva([de(100, 0.16)], true)).toThrowError(
      expect.objectContaining({ codigo: 'DINERO_PORCENTAJE_INVALIDO' }) as Error,
    );
  });
});

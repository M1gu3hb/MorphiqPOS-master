import { describe, expect, it } from 'vitest';

import { exigirCuentaCubierta, exigirTotalVigente, repartirAbono, repartirPagos, type PagoEntrante } from './pagos.ts';

const conCodigo = (codigo: string, detalles?: Record<string, string>) =>
  expect.objectContaining({ name: 'ErrorDominio', codigo, ...(detalles && { detalles }) }) as Error;

describe('los pagos suman la cuenta', () => {
  it('efectivo justo, sin cambio', () => {
    expect(repartirPagos([{ metodo: 'efectivo', montoCentavos: 15_000 }], 15_000n)).toEqual([
      { metodo: 'efectivo', montoCentavos: 15_000n, propinaCentavos: 0n, recibidoCentavos: null, cambioCentavos: 0n, referencia: null },
    ]);
  });

  it('el cambio sale del billete, ya con la propina', () => {
    const [pago] = repartirPagos(
      [{ metodo: 'efectivo', montoCentavos: 15_000, propinaCentavos: 1_500, recibidoCentavos: 20_000 }],
      15_000n,
    );
    expect(pago).toMatchObject({ recibidoCentavos: 20_000n, cambioCentavos: 3_500n });
  });

  it('mixto: cada forma de pago en su renglón, con su propina', () => {
    const pagos = repartirPagos(
      [
        { metodo: 'tarjeta', montoCentavos: 10_000, propinaCentavos: 1_000, referencia: '4242' },
        { metodo: 'efectivo', montoCentavos: 5_000, recibidoCentavos: 5_000 },
      ],
      15_000n,
    );
    expect(pagos).toMatchObject([
      { metodo: 'tarjeta', montoCentavos: 10_000n, propinaCentavos: 1_000n, referencia: '4242' },
      { metodo: 'efectivo', montoCentavos: 5_000n, propinaCentavos: 0n, cambioCentavos: 0n },
    ]);
  });

  it('la cuenta con tarjeta y la propina en billete', () => {
    const pagos = repartirPagos(
      [
        { metodo: 'tarjeta', montoCentavos: 20_000 },
        { metodo: 'efectivo', montoCentavos: 0, propinaCentavos: 3_000 },
      ],
      20_000n,
    );
    expect(pagos.map((p) => [p.montoCentavos, p.propinaCentavos])).toEqual([[20_000n, 0n], [0n, 3_000n]]);
  });

  it('sólo el efectivo da cambio', () => {
    for (const metodo of ['tarjeta', 'transferencia'] as const) {
      expect(repartirPagos([{ metodo, montoCentavos: 5_000, recibidoCentavos: 9_999 }], 5_000n)).toMatchObject([
        { recibidoCentavos: null, cambioCentavos: 0n },
      ]);
    }
  });

  it('una cuenta en ceros, toda de cortesía, se cierra sin pagos o con pura propina', () => {
    expect(repartirPagos([], 0n)).toEqual([]);
    expect(repartirPagos([{ metodo: 'efectivo', montoCentavos: 0, propinaCentavos: 5_000 }], 0n)).toHaveLength(1);
  });

  it('exacto también con importes enormes', () => {
    const mitad = 4_503_599_627_370_496;
    expect(
      repartirPagos([{ metodo: 'tarjeta', montoCentavos: mitad }, { metodo: 'tarjeta', montoCentavos: mitad + 1 }], 9_007_199_254_740_993n),
    ).toHaveLength(2);
  });
});

describe('lo que no deja pasar', () => {
  it.each<[string, readonly PagoEntrante[]]>([
    ['sin pagos', []],
    ['un centavo menos', [{ metodo: 'efectivo', montoCentavos: 14_999 }]],
    ['un centavo de más', [{ metodo: 'tarjeta', montoCentavos: 15_001 }]],
    ['la propina no cubre lo que falta', [{ metodo: 'tarjeta', montoCentavos: 14_000, propinaCentavos: 1_000 }]],
    ['un renglón sin nada', [{ metodo: 'tarjeta', montoCentavos: 15_000 }, { metodo: 'efectivo', montoCentavos: 0 }]],
    [
      'un renglón negativo compensado con otro',
      [{ metodo: 'tarjeta', montoCentavos: 15_100 }, { metodo: 'efectivo', montoCentavos: -100, propinaCentavos: 3_000 }],
    ],
    ['una propina negativa', [{ metodo: 'tarjeta', montoCentavos: 15_000, propinaCentavos: -1 }]],
  ])('%s', (_, pagos) => {
    expect(() => repartirPagos(pagos, 15_000n)).toThrowError(conCodigo('PAGO_NO_CUADRA'));
  });

  it('un billete que no alcanza, y dice cuánto falta de verdad', () => {
    const pagar = (recibidoCentavos: number, propinaCentavos: number) => () =>
      repartirPagos([{ metodo: 'efectivo', montoCentavos: 15_000, propinaCentavos, recibidoCentavos }], 15_000n);
    expect(pagar(10_000, 0)).toThrowError(conCodigo('EFECTIVO_INSUFICIENTE', { faltanCentavos: '5000' }));
    expect(pagar(15_000, 1_500)).toThrowError(conCodigo('EFECTIVO_INSUFICIENTE', { faltanCentavos: '1500' }));
    expect(pagar(10_000, 1_500)).toThrowError(conCodigo('EFECTIVO_INSUFICIENTE', { faltanCentavos: '6500' }));
  });

  it('centavos partidos', () => {
    expect(() => repartirPagos([{ metodo: 'efectivo', montoCentavos: 0.5 }], 1n)).toThrowError(conCodigo('DINERO_NO_ENTERO'));
  });
});

describe('el total que se enseñó', () => {
  it('igual al del servidor, se cobra; distinto, se devuelve el bueno', () => {
    expect(() => { exigirTotalVigente(15_000n, 15_000); }).not.toThrow();
    expect(() => { exigirTotalVigente(15_000n, 14_500); }).toThrowError(
      conCodigo('TOTAL_DESACTUALIZADO', { totalCentavos: '15000' }),
    );
  });
});

describe('cerrar una cuenta', () => {
  it('sólo si lo pagado es justo su total', () => {
    expect(() => exigirCuentaCubierta(9_633n, 9_633n)).not.toThrow();
    expect(() => exigirCuentaCubierta(0n, 0n)).not.toThrow();
    const detalles = (pagadoCentavos: string) => ({ totalCentavos: '9633', pagadoCentavos });
    expect(() => exigirCuentaCubierta(9_633n, 4_633n)).toThrow(conCodigo('PAGO_NO_CUADRA', detalles('4633')));
    expect(() => exigirCuentaCubierta(9_633n, 9_632n)).toThrow('$0.01');
    expect(() => exigirCuentaCubierta(9_633n, 9_634n)).toThrow(conCodigo('PAGO_NO_CUADRA', detalles('9634')));
  });
});

describe('repartirAbono', () => {
  const abono = (montoCentavos: number, mas: object = {}) => [{ metodo: 'tarjeta', montoCentavos, ...mas } as const];
  const noCuadra = expect.objectContaining({ codigo: 'PAGO_NO_CUADRA' }) as Error;

  it('lleva algo de la cuenta y no llega a lo que falta', () => {
    expect(repartirAbono(abono(9_999, { propinaCentavos: 5_000 }), 10_000n)).toMatchObject([
      { montoCentavos: 9_999n, propinaCentavos: 5_000n },
    ]);
    expect(repartirAbono(abono(1), 10_000n)).toHaveLength(1);
    for (const monto of [10_000, 10_001]) {
      expect(() => repartirAbono(abono(monto), 10_000n)).toThrow(noCuadra);
    }
    expect(() => repartirAbono([], 10_000n)).toThrow(noCuadra);
    expect(() => repartirAbono(abono(0, { propinaCentavos: 100 }), 10_000n)).toThrow(noCuadra);
    expect(() => repartirAbono(abono(1), 0n)).toThrow(noCuadra);
  });

  it('varias formas suman; el billete tiene que alcanzar', () => {
    const dos = [...abono(4_000), { metodo: 'efectivo', montoCentavos: 5_000, recibidoCentavos: 5_500 } as const];
    expect(repartirAbono(dos, 10_000n)).toMatchObject([{ cambioCentavos: 0n }, { cambioCentavos: 500n }]);
    expect(() => repartirAbono(dos, 9_000n)).toThrow(noCuadra);
  });
});

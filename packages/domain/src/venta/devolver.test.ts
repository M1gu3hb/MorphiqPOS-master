import { CODIGOS_ERROR } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { lasQueFaltan, loInvitado, loQueQueda, loQueVale, porDondeRegresa, propinaYaEntregadaDe } from './devolver.ts';

const codigo = (hace: () => unknown) => {
  try {
    hace();
  } catch (error) {
    return (error as { codigo?: string }).codigo;
  }
  return null;
};
const renglon = (id: string, cantidad: string, importeCentavos: bigint, devuelta = '0') => ({
  id,
  cantidad,
  importeCentavos,
  devuelta,
});
const TRES = [renglon('tacos', '3', 10_000n), renglon('agua', '1', 2_500n), renglon('pastel', '1', 0n)];

describe('lo que queda por devolver', () => {
  it('suma el total al centavo, y lo de cortesía no sale', () => {
    expect(loQueQueda(TRES, 12_500n)).toEqual([
      { id: 'tacos', cantidad: '3.0000', importeCentavos: 10_000n },
      { id: 'agua', cantidad: '1.0000', importeCentavos: 2_500n },
    ]);
  });

  it('con el IVA aparte, cada renglón lleva su parte', () => {
    const quedan = loQueQueda(TRES, 14_501n);
    expect(quedan.map((uno) => uno.importeCentavos)).toEqual([11_601n, 2_900n]);
  });

  it('reparte igual que la pantalla: el centavo que sobra cae donde lo pone el acumulado', () => {
    const iguales = ['uno', 'dos', 'tres'].map((id) => renglon(id, '1', 100n));
    expect(loQueQueda(iguales, 100n).map((uno) => uno.importeCentavos)).toEqual([33n, 34n, 33n]);
  });

  it('quita lo que ya se regresó, y un renglón que se regresó entero ya no sale', () => {
    const quedan = loQueQueda([renglon('tacos', '3', 10_000n, '1'), renglon('agua', '1', 2_500n, '1')], 12_500n);
    expect(quedan).toEqual([{ id: 'tacos', cantidad: '2.0000', importeCentavos: 6_667n }]);
  });
});

describe('las piezas que faltan por regresar', () => {
  it('cuenta también las de cortesía, y no las que ya se regresaron', () => {
    const vendido = [renglon('tacos', '3', 10_000n, '1'), renglon('agua', '1', 2_500n, '1'), renglon('pastel', '1', 0n), renglon('queso', '0.2500', 900n)];
    expect(lasQueFaltan(vendido)).toEqual([
      { id: 'tacos', cantidad: '2.0000', importeCentavos: 0n },
      { id: 'pastel', cantidad: '1.0000', importeCentavos: 0n },
      { id: 'queso', cantidad: '0.2500', importeCentavos: 0n },
    ]);
  });
});

describe('lo que se dio sin cobrar', () => {
  it('sale con lo que falta por regresar, sin precio, y lo cobrado no', () => {
    const vendido = [...TRES, renglon('refresco', '3', 0n, '1'), renglon('postre', '1', 0n, '1')];
    expect(loInvitado(vendido)).toEqual([
      { id: 'pastel', cantidad: '1.0000', importeCentavos: 0n },
      { id: 'refresco', cantidad: '2.0000', importeCentavos: 0n },
    ]);
    expect(loInvitado([renglon('tacos', '3', 10_000n)])).toEqual([]);
  });
});

describe('lo que vale lo que se regresa', () => {
  it('pieza por pieza suma lo mismo que todas juntas', () => {
    const una = (devuelta: string) =>
      loQueVale([renglon('tacos', '3', 10_000n, devuelta)], 10_000n, [{ id: 'tacos', cantidad: '1' }])[0]
        ?.importeCentavos ?? 0n;
    expect([una('0'), una('1'), una('2')]).toEqual([3_333n, 3_334n, 3_333n]);
  });

  it('también lo que se vendió por peso', () => {
    expect(loQueVale([renglon('queso', '0.75', 9_000n)], 9_000n, [{ id: 'queso', cantidad: '0.25' }])).toEqual([
      { id: 'queso', cantidad: '0.25', importeCentavos: 3_000n },
    ]);
  });

  it.each([
    ['más de lo que queda', [renglon('tacos', '3', 10_000n, '2')], [{ id: 'tacos', cantidad: '2' }]],
    ['nada', TRES, [{ id: 'tacos', cantidad: '0' }]],
    ['una cortesía', TRES, [{ id: 'pastel', cantidad: '1' }]],
    ['uno de otra cuenta', TRES, [{ id: 'otro', cantidad: '1' }]],
    ['el mismo dos veces', TRES, [{ id: 'tacos', cantidad: '2' }, { id: 'tacos', cantidad: '2' }]],
  ])('no regresa %s', (_, renglones, pedidos) => {
    expect(codigo(() => loQueVale(renglones, 12_500n, pedidos))).toBe(CODIGOS_ERROR.IMPORTE_INVALIDO);
  });
});

describe('por dónde sale', () => {
  const TARJETA = { id: 't', metodo: 'tarjeta', montoCentavos: 30_000n, propinaCentavos: 3_000n } as const;
  const EFECTIVO = { id: 'e', metodo: 'efectivo', montoCentavos: 10_000n, propinaCentavos: 1_000n } as const;
  const QUEDAN = [TARJETA, EFECTIVO];
  const sale = (consumoCentavos: bigint, propinaCentavos = 0n, por: [string, bigint][] = []) =>
    porDondeRegresa(
      QUEDAN,
      { consumoCentavos, propinaCentavos },
      por.map(([pagoId, centavos]) => ({ pagoId, centavos })),
    ).map((pago) => [pago.id, pago.montoCentavos, pago.propinaCentavos]);

  it('sin decir por cuál, primero el efectivo, y nunca más de lo que entró por ahí', () => {
    expect(sale(4_000n)).toEqual([['e', 4_000n, 0n]]);
    expect(sale(12_000n, 1_500n)).toEqual([
      ['e', 10_000n, 1_000n],
      ['t', 2_000n, 500n],
    ]);
    expect(sale(40_000n, 4_000n)).toEqual([
      ['e', 10_000n, 1_000n],
      ['t', 30_000n, 3_000n],
    ]);
  });

  it('su anticipo, al último: sólo cuando con lo que entró aquí no alcanza, aunque se pida', () => {
    const quedan = [{ id: 'a', metodo: 'anticipo', montoCentavos: 20_000n, propinaCentavos: 0n } as const, EFECTIVO];
    const conAnticipo = (consumoCentavos: bigint, por: { pagoId: string; centavos: bigint }[] = []) =>
      porDondeRegresa(quedan, { consumoCentavos, propinaCentavos: 0n }, por).map((pago) => [pago.id, pago.montoCentavos]);
    expect(conAnticipo(10_000n)).toEqual([['e', 10_000n]]);
    expect(conAnticipo(12_000n)).toEqual([['e', 10_000n], ['a', 2_000n]]);
    expect(codigo(() => conAnticipo(5_000n, [{ pagoId: 'a', centavos: 5_000n }]))).toBe(CODIGOS_ERROR.IMPORTE_INVALIDO);
  });

  it('una propina sola también se regresa', () => {
    expect(sale(0n, 1_200n)).toEqual([
      ['e', 0n, 1_000n],
      ['t', 0n, 200n],
    ]);
  });

  it('por el que se diga, y acomoda la propina donde la hay', () => {
    expect(sale(5_000n, 0n, [['t', 5_000n]])).toEqual([['t', 5_000n, 0n]]);
    // Cinco del efectivo tienen que ser propina: de consumo entraron cien. Los otros quince, la que quepa.
    expect(sale(12_000n, 2_000n, [['e', 10_500n], ['t', 3_500n]])).toEqual([
      ['e', 9_500n, 1_000n],
      ['t', 2_500n, 1_000n],
    ]);
  });

  it.each([
    ['no suma', () => sale(5_000n, 0n, [['t', 4_000n]]), CODIGOS_ERROR.PAGO_NO_CUADRA],
    ['el mismo dos veces', () => sale(5_000n, 0n, [['t', 2_500n], ['t', 2_500n]]), CODIGOS_ERROR.PAGO_NO_CUADRA],
    // Al efectivo le entraron 100 de consumo: los otros 5 tendrían que ser propina, y no se regresa propina.
    ['consumo que no entró por ahí', () => sale(10_500n, 0n, [['e', 10_500n]]), CODIGOS_ERROR.PAGO_NO_CUADRA],
    ['propina que no entró por ahí', () => sale(1_000n, 1_500n, [['e', 2_500n]]), CODIGOS_ERROR.PAGO_NO_CUADRA],
    ['más de lo que entró por ahí', () => sale(12_000n, 0n, [['e', 12_000n]]), CODIGOS_ERROR.IMPORTE_INVALIDO],
    ['un pago que no es', () => sale(1_000n, 0n, [['x', 1_000n]]), CODIGOS_ERROR.IMPORTE_INVALIDO],
    ['más consumo del que queda', () => sale(40_001n), CODIGOS_ERROR.IMPORTE_INVALIDO],
    ['más propina de la que queda', () => sale(1_000n, 4_001n), CODIGOS_ERROR.IMPORTE_INVALIDO],
    ['nada', () => sale(0n), CODIGOS_ERROR.IMPORTE_INVALIDO],
    ['menos que nada', () => sale(-1n, 1n), CODIGOS_ERROR.IMPORTE_INVALIDO],
  ])('no: %s', (_, hace, esperado) => {
    expect(codigo(hace)).toBe(esperado);
  });
});

describe('la propina que ya tiene el equipo', () => {
  it.each([
    ['nada entregado', 300n, 1_000n, 0n, 0n],
    ['todo entregado', 300n, 1_000n, 1_000n, 300n],
    ['sale primero la que no se ha entregado', 500n, 1_000n, 600n, 100n],
    ['alcanza con la que falta por entregar', 400n, 1_000n, 600n, 0n],
  ])('%s', (_, regresa, quedaCentavos, entregadaCentavos, ya) => {
    expect(propinaYaEntregadaDe(regresa, { quedaCentavos, entregadaCentavos })).toBe(ya);
  });
});

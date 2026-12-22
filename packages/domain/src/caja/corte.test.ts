import { describe, expect, it } from 'vitest';

import { centavos } from '../dinero/index.ts';
import type { MetodoDePago } from '../venta/index.ts';
import { calcularCorte, type DatosDelCorte, type PagoEnCaja } from './corte.ts';
import type { MovimientoDeCaja } from './movimientos.ts';

const falla = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

const pago = (ordenId: string, metodo: MetodoDePago, monto: bigint, propina = 0n): PagoEnCaja => ({
  ordenId,
  metodo,
  montoCentavos: monto,
  propinaCentavos: propina,
});
const movimiento = (tipo: MovimientoDeCaja['tipo'], monto: bigint): MovimientoDeCaja => ({
  tipo,
  montoCentavos: centavos(monto),
  motivo: 'Prueba',
});
const corte = (datos: Partial<DatosDelCorte>) =>
  calcularCorte({ fondoCentavos: 0n, cobros: [], devoluciones: [], movimientos: [], ...datos });

describe('calcularCorte', () => {
  it('una caja sin ventas espera su fondo, y las tres formas de pago salen en cero', () => {
    const vacio = corte({ fondoCentavos: 200_000n });
    expect(vacio.esperadoCentavos).toBe(200_000n);
    expect(vacio.cajon).toEqual([{ concepto: 'fondo', montoCentavos: 200_000n }]);
    expect(vacio.formasDePago.map((f) => [f.metodo, f.totalCentavos])).toEqual([
      ['efectivo', 0n],
      ['tarjeta', 0n],
      ['transferencia', 0n],
    ]);
  });

  it('la propina de cada forma de pago es la que se dejó con ella, no un reparto', () => {
    const c = corte({ cobros: [pago('A', 'efectivo', 30_000n, 5_000n), pago('A', 'tarjeta', 70_000n, 3_000n)] });
    expect(c.formasDePago.map((f) => f.propinaCentavos)).toEqual([5_000n, 3_000n, 0n]);
    expect(c.propinaCentavos).toBe(8_000n);
  });

  it('la propina no es venta', () => {
    const c = corte({ cobros: [pago('A', 'tarjeta', 70_000n, 3_000n)] });
    expect(c.ventaCentavos).toBe(70_000n);
    expect(c.formasDePago[1]?.totalCentavos).toBe(73_000n);
  });

  it('en el cajón cuenta la propina en billetes; la tarjeta y la transferencia no lo mueven', () => {
    const c = corte({
      cobros: [
        pago('A', 'efectivo', 74_200n, 7_400n),
        pago('B', 'tarjeta', 128_450n, 12_850n),
        pago('C', 'transferencia', 91_850n, 9_200n),
      ],
    });
    expect(c.esperadoCentavos).toBe(81_600n);
  });

  it('una cuenta pagada con tres pagos es una cuenta y tres cobros', () => {
    const c = corte({
      cobros: [pago('A', 'efectivo', 10n), pago('A', 'efectivo', 10n), pago('A', 'tarjeta', 10n), pago('B', 'tarjeta', 5n)],
    });
    expect(c.cuentasCobradas).toBe(2);
    expect(c.formasDePago.map((f) => f.cobros)).toEqual([2, 2, 0]);
  });

  it('cada movimiento sale en su renglón, y los renglones suman lo que debe haber', () => {
    const c = corte({
      fondoCentavos: 200_000n,
      cobros: [pago('A', 'efectivo', 50_000n, 5_000n)],
      devoluciones: [pago('Z', 'efectivo', 1_000n, 100n)],
      movimientos: [
        movimiento('gasto', -38_000n),
        movimiento('gasto', -2_000n),
        movimiento('retiro', -100_000n),
        movimiento('propina_entregada', -5_000n),
        movimiento('entrada_cambio', 30_000n),
        movimiento('deposito', 7_000n),
        movimiento('ajuste', -1n),
      ],
    });
    expect(c.cajon.map((r) => [r.concepto, r.montoCentavos])).toEqual([
      ['fondo', 200_000n],
      ['ventas', 50_000n],
      ['propinas', 5_000n],
      ['devoluciones', -1_100n],
      ['retiro', -100_000n],
      ['gasto', -40_000n],
      ['propina_entregada', -5_000n],
      ['deposito', 7_000n],
      ['entrada_cambio', 30_000n],
      ['ajuste', -1n],
    ]);
    expect(c.esperadoCentavos).toBe(145_899n);
  });

  it('el gasto, el retiro y la propina entregada no son menos venta', () => {
    const c = corte({
      cobros: [pago('A', 'efectivo', 50_000n, 5_000n)],
      movimientos: [movimiento('gasto', -10_000n), movimiento('propina_entregada', -5_000n)],
    });
    expect([c.ventaCentavos, c.propinaCentavos]).toEqual([50_000n, 5_000n]);
  });

  it('un cobro anotado también como movimiento detiene el corte: se contaría dos veces', () => {
    const gemelo = { ...movimiento('deposito', 50_000n), tipo: 'venta' } as unknown as MovimientoDeCaja;
    expect(() => corte({ movimientos: [gemelo] })).toThrow(falla('MOVIMIENTO_NO_PERMITIDO'));
  });

  it('un pago raro detiene el corte en vez de perderse', () => {
    expect(() => corte({ cobros: [pago('A', 'puntos' as MetodoDePago, 100n)] })).toThrow(falla('IMPORTE_INVALIDO'));
    expect(() => corte({ cobros: [pago('A', 'efectivo', -1n)] })).toThrow(falla('IMPORTE_INVALIDO'));
    expect(() => corte({ devoluciones: [pago('A', 'efectivo', 1n, -1n)] })).toThrow(falla('IMPORTE_INVALIDO'));
    expect(() => corte({ fondoCentavos: -1n })).toThrow(falla('IMPORTE_INVALIDO'));
  });
});

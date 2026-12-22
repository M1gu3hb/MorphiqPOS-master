import { describe, expect, it } from 'vitest';

import {
  deshacerMovimiento,
  prepararEntregaDePropina,
  prepararMovimiento,
  sumarMovimientos,
} from './movimientos.ts';

const falla = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;
const EN_CAJON = 500_000n;

describe('prepararMovimiento', () => {
  it.each([
    ['retiro', -20_000n],
    ['gasto', -20_000n],
    ['propina_entregada', -20_000n],
    ['deposito', 20_000n],
    ['entrada_cambio', 20_000n],
  ])('el signo de «%s» lo pone el tipo, se teclee como se teclee', (tipo, esperado) => {
    for (const montoCentavos of [20_000, -20_000]) {
      const hecho = prepararMovimiento({ tipo, montoCentavos, motivo: 'A la caja fuerte' }, EN_CAJON);
      expect(hecho).toEqual({ tipo, montoCentavos: esperado, motivo: 'A la caja fuerte' });
    }
  });

  it.each([300, -300])('el ajuste conserva el signo que trae: %i', (montoCentavos) => {
    const hecho = prepararMovimiento({ tipo: 'ajuste', montoCentavos, motivo: 'Conteo mal' }, EN_CAJON);
    expect(hecho.montoCentavos).toBe(BigInt(montoCentavos));
  });

  it.each(['venta', 'propina', 'apertura', 'cierre', 'devolucion', 'toString', ''])(
    'lo que ya sale de los pagos, o no existe, no se anota a mano: «%s»',
    (tipo) => {
      expect(() => prepararMovimiento({ tipo, montoCentavos: 100, motivo: 'Prueba' }, EN_CAJON)).toThrow(
        falla('MOVIMIENTO_NO_PERMITIDO'),
      );
    },
  );

  it('cero no es un movimiento, y con medios centavos tampoco', () => {
    const mover = (montoCentavos: number) => () =>
      prepararMovimiento({ tipo: 'gasto', montoCentavos, motivo: 'Hielo' }, EN_CAJON);
    expect(mover(0)).toThrow(falla('IMPORTE_INVALIDO'));
    expect(mover(10.5)).toThrow(falla('DINERO_NO_ENTERO'));
  });

  it('el motivo se escribe, y el del retiro dice a dónde va', () => {
    const mover = (tipo: string, motivo: string) => () =>
      prepararMovimiento({ tipo, montoCentavos: 100, motivo }, EN_CAJON);
    expect(mover('gasto', '  ab  ')).toThrow(falla('MOTIVO_OBLIGATORIO'));
    expect(mover('gasto', ' gas ')()).toMatchObject({ motivo: 'gas' });
    expect(mover('retiro', 'caja')).toThrow(falla('MOTIVO_OBLIGATORIO'));
    expect(mover('retiro', 'banco')()).toMatchObject({ motivo: 'banco' });
  });

  it('no sale más de lo que debería haber; justo eso, sí', () => {
    const retirar = (montoCentavos: bigint) => () =>
      prepararMovimiento({ tipo: 'retiro', montoCentavos, motivo: 'Al banco' }, EN_CAJON);
    expect(retirar(EN_CAJON)().montoCentavos).toBe(-EN_CAJON);
    expect(retirar(EN_CAJON + 1n)).toThrow(falla('EFECTIVO_INSUFICIENTE'));
  });

  it('meter dinero se puede con el cajón vacío', () => {
    const cambio = prepararMovimiento({ tipo: 'entrada_cambio', montoCentavos: 50_000, motivo: 'Monedas' }, 0n);
    expect(cambio.montoCentavos).toBe(50_000n);
  });
});

describe('deshacerMovimiento', () => {
  const gasto = { ...prepararMovimiento({ tipo: 'gasto', montoCentavos: 38_000, motivo: 'Hielo' }, EN_CAJON) };

  it('anota el contrario: los dos se ven y suman cero', () => {
    const contrario = deshacerMovimiento({ ...gasto, deshaceA: null }, false, EN_CAJON);
    expect(contrario).toEqual({ tipo: 'ajuste', montoCentavos: 38_000n, motivo: 'Se deshizo: Hielo' });
    expect(sumarMovimientos([gasto, contrario])).toBe(0n);
  });

  it('una sola vez, y lo que deshace no se deshace', () => {
    expect(() => deshacerMovimiento({ ...gasto, deshaceA: null }, true, EN_CAJON)).toThrow(
      falla('MOVIMIENTO_NO_PERMITIDO'),
    );
    expect(() => deshacerMovimiento({ ...gasto, deshaceA: 'otro' }, false, EN_CAJON)).toThrow(
      falla('MOVIMIENTO_NO_PERMITIDO'),
    );
  });

  it('deshacer una entrada saca ese dinero: tiene que estar', () => {
    const entrada = prepararMovimiento({ tipo: 'deposito', montoCentavos: 5_000, motivo: 'Anticipo' }, 0n);
    expect(() => deshacerMovimiento({ ...entrada, deshaceA: null }, false, 4_999n)).toThrow(
      falla('EFECTIVO_INSUFICIENTE'),
    );
    expect(deshacerMovimiento({ ...entrada, deshaceA: null }, false, 5_000n).montoCentavos).toBe(-5_000n);
  });
});

describe('prepararEntregaDePropina', () => {
  const propina = { cobradaCentavos: 30_000n, entregadaCentavos: 10_000n };

  it('sale del cajón lo que se entrega, hasta lo que se debe', () => {
    expect(prepararEntregaDePropina(20_000, propina, EN_CAJON)).toEqual({
      tipo: 'propina_entregada',
      montoCentavos: -20_000n,
      motivo: 'Propina entregada',
    });
  });

  it.each([0, -100, 20_001])('no se entrega %i: ni nada, ni más de lo que se debe', (monto) => {
    expect(() => prepararEntregaDePropina(monto, propina, EN_CAJON)).toThrow(falla('LIQUIDACION_INVALIDA'));
  });

  it('dos veces la misma propina, no: la segunda ya no se debe', () => {
    const entregada = { cobradaCentavos: 30_000n, entregadaCentavos: 30_000n };
    expect(() => prepararEntregaDePropina(20_000, entregada, EN_CAJON)).toThrow(falla('LIQUIDACION_INVALIDA'));
  });

  it('la de tarjeta también sale en billetes: si no los hay, no se entrega', () => {
    expect(() => prepararEntregaDePropina(20_000, propina, 19_999n)).toThrow(falla('EFECTIVO_INSUFICIENTE'));
  });
});

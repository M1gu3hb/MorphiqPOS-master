import { describe, expect, it } from 'vitest';

import { aplicarPorcentaje, centavos } from '../dinero/index.ts';
import {
  evaluarDescuento,
  porQueSeQuitaElDescuento,
  puedeAutorizar,
  repartirDescuento,
  type TopeDePuesto,
} from './descuento.ts';

const DIEZ: TopeDePuesto = { topeBp: 1000, topeCentavos: null };
const TREINTA: TopeDePuesto = { topeBp: 3000, topeCentavos: null };
const TODO: TopeDePuesto = { topeBp: 10_000, topeCentavos: null };
const DIEZ_Y_50_PESOS: TopeDePuesto = { topeBp: 1000, topeCentavos: 5_000n };

const evaluar = (descuentoCentavos: bigint, baseCentavos: bigint, tope: TopeDePuesto) =>
  evaluarDescuento({ baseCentavos, descuentoCentavos, tope });
const conCodigo = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('hasta dónde descuenta cada quien sin pedir permiso', () => {
  it('el tope es «hasta»: el 10 % justo cabe, un centavo más ya no', () => {
    expect(evaluar(3_000n, 30_000n, DIEZ)).toEqual({ veredicto: 'libre' });
    expect(evaluar(3_001n, 30_000n, DIEZ)).toEqual({ veredicto: 'requiere_autorizacion', porque: 'porcentaje' });
  });

  it('el 10 % de cualquier cuenta cabe en un tope de 10 %, aunque se haya redondeado hacia arriba', () => {
    for (let base = 5n; base <= 5_000n; base += 1n) {
      const diez = aplicarPorcentaje(centavos(base), 1000);
      expect(evaluar(diez, base, DIEZ).veredicto).toBe('libre');
      if (diez < base) expect(evaluar(diez + 1n, base, DIEZ).veredicto).toBe('requiere_autorizacion');
    }
  });

  it('con tope en dinero, se dice cuál de los dos se pasó', () => {
    expect(evaluar(5_000n, 50_000n, DIEZ_Y_50_PESOS)).toEqual({ veredicto: 'libre' });
    expect(evaluar(5_001n, 90_000n, DIEZ_Y_50_PESOS)).toMatchObject({ porque: 'importe' });
    expect(evaluar(10_000n, 200_000n, DIEZ_Y_50_PESOS)).toMatchObject({ porque: 'importe' });
    // Un café de $45 cabe en los $50, pero regalarlo entero no es un 10 %.
    expect(evaluar(4_500n, 4_500n, DIEZ_Y_50_PESOS)).toMatchObject({ porque: 'porcentaje' });
  });

  it('con tope de cero, todo descuento pide permiso', () => {
    expect(evaluar(1n, 30_000n, { topeBp: 0, topeCentavos: null }).veredicto).toBe('requiere_autorizacion');
  });

  it.each([0n, -500n, 10_001n])('%s centavos sobre $100 no es un descuento', (descuento) => {
    expect(() => evaluar(descuento, 10_000n, TODO)).toThrowError(conCodigo('DESCUENTO_INVALIDO'));
  });

  it('sobre una cuenta sin consumo no hay qué descontar', () => {
    expect(() => evaluar(100n, 0n, TODO)).toThrowError(conCodigo('ORDEN_VACIA'));
  });

  it.each([0.1, -1, Number.NaN])('un tope de %s puntos base se rechaza', (topeBp) => {
    expect(() => evaluar(100n, 10_000n, { topeBp, topeCentavos: null })).toThrowError(
      conCodigo('DINERO_PORCENTAJE_INVALIDO'),
    );
  });
});

describe('quién lo puede autorizar', () => {
  it('quien lo cubre entero con su propio tope; tener más que el otro no basta', () => {
    expect(puedeAutorizar(6_000n, 20_000n, TREINTA)).toBe(true);
    expect(puedeAutorizar(15_000n, 20_000n, TREINTA)).toBe(false);
    expect(puedeAutorizar(20_000n, 20_000n, TODO)).toBe(true);
    expect(puedeAutorizar(6_000n, 100_000n, DIEZ_Y_50_PESOS)).toBe(false);
  });

  it.each([0n, -500n, 1_001n])('%s centavos de $10 no los autoriza nadie', (descuento) => {
    expect(puedeAutorizar(descuento, 1_000n, TODO)).toBe(false);
  });

  it('ni sobre una cuenta en ceros', () => {
    expect(puedeAutorizar(100n, 0n, TODO)).toBe(false);
  });
});

describe('si la cuenta cambia, el descuento se vuelve a revisar', () => {
  it('si todavía cabe, se conserva; si la cuenta creció, también', () => {
    expect(porQueSeQuitaElDescuento(5_000n, 50_000n, [DIEZ])).toBeNull();
    expect(porQueSeQuitaElDescuento(5_000n, 90_000n, [DIEZ])).toBeNull();
  });

  it('$50 de $500 caben en el 10 %; los mismos $50 de $84, no', () => {
    expect(porQueSeQuitaElDescuento(5_000n, 8_400n, [DIEZ])).toBe('ya_no_cabe_en_el_tope');
  });

  it('si ya se lleva todo lo que queda, se quita aunque lo haya puesto la dueña', () => {
    expect(porQueSeQuitaElDescuento(5_000n, 5_000n, [TODO])).toBe('lleva_la_venta_entera');
    expect(porQueSeQuitaElDescuento(5_000n, 0n, [TODO])).toBe('lleva_la_venta_entera');
  });

  it('al juntar cuentas tiene que caber en el tope de todos los que lo autorizaron', () => {
    expect(porQueSeQuitaElDescuento(20_000n, 100_000n, [TREINTA])).toBeNull();
    expect(porQueSeQuitaElDescuento(20_000n, 100_000n, [TREINTA, DIEZ])).toBe('ya_no_cabe_en_el_tope');
  });

  it('sin saber quién lo autorizó no se conserva: una lista vacía no es «todos dijeron que sí»', () => {
    expect(porQueSeQuitaElDescuento(100n, 100_000n, [])).toBe('sin_quien_lo_respalde');
    expect(porQueSeQuitaElDescuento(100n, 100_000n, [TODO, null])).toBe('sin_quien_lo_respalde');
  });

  it('sin descuento no hay nada que quitar', () => {
    expect(porQueSeQuitaElDescuento(0n, 100_000n, [])).toBeNull();
  });
});

describe('el descuento repartido entre los renglones', () => {
  it('suma exacto y ningún renglón queda en negativo', () => {
    const importes = [18_900n, 4_550n, 1_233n, 1n, 0n];
    for (let descuento = 0n; descuento <= 24_684n; descuento += 7n) {
      const partes = repartirDescuento(descuento, importes);
      expect(partes.reduce((a, b) => a + b, 0n)).toBe(descuento);
      expect(partes.every((parte, i) => parte >= 0n && parte <= (importes[i] ?? 0n))).toBe(true);
    }
  });

  it('una cortesía (importe cero) no carga con parte del descuento', () => {
    expect(repartirDescuento(100n, [0n, 1_000n])).toEqual([0n, 100n]);
  });

  it('mayor que la cuenta, o negativo, se rechaza', () => {
    expect(() => repartirDescuento(1_001n, [1_000n])).toThrowError(conCodigo('DESCUENTO_INVALIDO'));
    expect(() => repartirDescuento(-1n, [1_000n])).toThrowError(conCodigo('DESCUENTO_INVALIDO'));
  });
});

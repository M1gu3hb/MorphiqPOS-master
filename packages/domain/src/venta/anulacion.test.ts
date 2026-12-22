import { describe, expect, it } from 'vitest';

import {
  MOTIVOS_ANULACION,
  elConsumoSePerdio,
  etiquetaDelMotivoDeAnulacion,
  partirLineaParaAnular,
  type LineaPartida,
  type PorcionDeLinea,
} from './anulacion.ts';

const linea = (cantidad: string, subtotalCentavos: bigint, descuentoCentavos = 0n): PorcionDeLinea => ({
  cantidad,
  subtotalCentavos,
  descuentoCentavos,
  totalCentavos: subtotalCentavos - descuentoCentavos,
});
const sumaDe = ({ anulada, restante }: LineaPartida, campo: 'subtotalCentavos' | 'descuentoCentavos' | 'totalCentavos') =>
  anulada[campo] + (restante?.[campo] ?? 0n);
const conCodigo = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('cancelar un platillo, o parte de él', () => {
  it('sin decir cuántos, entero: no queda nada que cobrar', () => {
    expect(partirLineaParaAnular(linea('3.0000', 30_000n))).toEqual({
      anulada: linea('3.0000', 30_000n),
      restante: null,
    });
  });

  it('una de tres hamburguesas', () => {
    expect(partirLineaParaAnular(linea('3.0000', 30_000n), '1')).toEqual({
      anulada: linea('1.0000', 10_000n),
      restante: linea('2.0000', 20_000n),
    });
  });

  it('por peso, con cuatro decimales exactos', () => {
    const r = partirLineaParaAnular(linea('0.3500', 43_210n), '0.1200');
    expect(r).toMatchObject({ anulada: { cantidad: '0.1200' }, restante: { cantidad: '0.2300' } });
    expect(sumaDe(r, 'subtotalCentavos')).toBe(43_210n);
  });

  it('con descuento, cada porción cuadra: la mitad de $1.00 menos $0.33', () => {
    expect(partirLineaParaAnular(linea('2', 100n, 33n), '1')).toEqual({
      anulada: linea('1.0000', 50n, 17n),
      restante: linea('1.0000', 50n, 16n),
    });
  });

  it('siempre suma el renglón, y ninguna porción queda en negativo', () => {
    const cortes = [['3', '1'], ['4', '3'], ['7', '2'], ['1', '0.5'], ['0.3500', '0.1200']] as const;
    for (let importe = 1n; importe <= 300n; importe += 1n) {
      for (const descuento of [0n, importe / 3n, importe - 1n, importe]) {
        for (const [cantidad, corte] of cortes) {
          const r = partirLineaParaAnular(linea(cantidad, importe, descuento), corte);
          expect(sumaDe(r, 'subtotalCentavos')).toBe(importe);
          expect(sumaDe(r, 'descuentoCentavos')).toBe(descuento);
          expect(sumaDe(r, 'totalCentavos')).toBe(importe - descuento);
          expect(r.anulada.totalCentavos).toBeGreaterThanOrEqual(0n);
          expect(r.restante?.totalCentavos).toBeGreaterThanOrEqual(0n);
        }
      }
    }
  });
});

describe('lo que no deja pasar', () => {
  it.each([
    ['más de lo que hay', '3'],
    ['cero', '0'],
    ['en negativo: inflaría la cuenta', '-1'],
    ['vacío', ''],
    ['1.99999 de 2: dejaría un platillo fantasma de 0.0001', '1.99999'],
  ])('%s', (_, cantidad) => {
    expect(() => partirLineaParaAnular(linea('2.0000', 20_000n), cantidad)).toThrowError(conCodigo('CANTIDAD_INVALIDA'));
  });

  it('los ceros de más no estorban', () => {
    expect(partirLineaParaAnular(linea('2.0000', 20_000n), '1.500000').anulada.cantidad).toBe('1.5000');
  });

  it('un renglón sin cantidad, o cuyo total no es su importe menos su descuento', () => {
    expect(() => partirLineaParaAnular(linea('0', 0n))).toThrowError(conCodigo('CANTIDAD_INVALIDA'));
    expect(() => partirLineaParaAnular({ ...linea('2', 100n, 10n), totalCentavos: 100n })).toThrowError(
      conCodigo('IMPORTE_INVALIDO'),
    );
  });
});

describe('qué pasa con lo que gastó', () => {
  it('si la cocina no lo ha tomado, vuelve al almacén; si ya lo tomó, no', () => {
    expect(elConsumoSePerdio('pendiente')).toBe(false);
    for (const estado of ['en_preparacion', 'listo', 'entregado']) expect(elConsumoSePerdio(estado)).toBe(true);
  });
});

describe('el motivo, con palabras', () => {
  it('cada uno se lee distinto y nunca con su clave', () => {
    const etiquetas = MOTIVOS_ANULACION.map(etiquetaDelMotivoDeAnulacion);
    expect(new Set(etiquetas).size).toBe(MOTIVOS_ANULACION.length);
    expect(etiquetas.join()).not.toMatch(/_/);
  });

  it('están los cuatro que ofrece la pantalla, y la cortesía', () => {
    expect(MOTIVOS_ANULACION.map(etiquetaDelMotivoDeAnulacion)).toEqual(
      expect.arrayContaining(['Cambió de opinión', 'Error al capturar', 'Tardó demasiado', 'Salió mal de cocina', 'Cortesía de la casa']),
    );
  });

  it('lo escrito a mano pasa tal cual, y lo vacío no se inventa', () => {
    expect(etiquetaDelMotivoDeAnulacion(' se fueron sin pagar ')).toBe('se fueron sin pagar');
    expect(etiquetaDelMotivoDeAnulacion('constructor')).toBe('constructor');
    expect(etiquetaDelMotivoDeAnulacion(null)).toBeNull();
    expect(etiquetaDelMotivoDeAnulacion('  ')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import {
  repartirPoolPorPuntos,
  repartirPropinaPorTramos,
  type BeneficiarioDePool,
  type TramoDeAtencion,
} from './propina-repartida.ts';

const tramo = (empleadoId: string, inicio: bigint, fin: bigint | null): TramoDeAtencion => ({
  empleadoId,
  consumoInicioCentavos: inicio,
  consumoFinCentavos: fin,
});
const puesto = (empleadoId: string, nombre: string, puntos: number): BeneficiarioDePool => ({
  empleadoId,
  puesto: nombre,
  puntosCentesimas: puntos * 100,
});
const montos = (partes: readonly { readonly propinaCentavos: bigint }[]) => partes.map((p) => p.propinaCentavos);
const conCodigo = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('la propina de una cuenta que cambió de mesero', () => {
  it('sin relevo, toda es de quien la atendió; sin nadie, no se inventa a quién darla', () => {
    expect(montos(repartirPropinaPorTramos(10_000n, [tramo('a', 0n, null)], 50_000n))).toEqual([10_000n]);
    expect(repartirPropinaPorTramos(1_000n, [], 0n)).toEqual([]);
  });

  it('va por lo que vendió cada quien', () => {
    const r = repartirPropinaPorTramos(4_000n, [tramo('a', 0n, 30_000n), tramo('b', 30_000n, null)], 40_000n);
    expect(montos(r)).toEqual([3_000n, 1_000n]);
  });

  it('quien recibió una mesa que ya no pidió nada no se lleva la propina', () => {
    const r = repartirPropinaPorTramos(4_000n, [tramo('a', 0n, 40_000n), tramo('b', 40_000n, null)], 40_000n);
    expect(montos(r)).toEqual([4_000n, 0n]);
  });

  it('si nadie vendió nada, partes iguales', () => {
    const r = repartirPropinaPorTramos(1_000n, [tramo('a', 40_000n, 40_000n), tramo('b', 40_000n, null)], 40_000n);
    expect(montos(r)).toEqual([500n, 500n]);
  });

  it('es exacta: un séptimo de la venta es un séptimo de la propina', () => {
    const r = repartirPropinaPorTramos(70_000n, [tramo('a', 0n, 10_000n), tramo('b', 10_000n, null)], 70_000n);
    expect(montos(r)).toEqual([10_000n, 60_000n]);
  });

  it('quien vendió muy poco también cobra lo suyo', () => {
    const r = repartirPropinaPorTramos(100_000n, [tramo('a', 0n, 999_500n), tramo('b', 999_500n, null)], 1_000_000n);
    expect(montos(r)).toEqual([99_950n, 50n]);
  });

  it('una cancelación no le deja propina negativa a nadie', () => {
    const r = repartirPropinaPorTramos(2_000n, [tramo('a', 0n, 30_000n), tramo('b', 30_000n, 20_000n)], 20_000n);
    expect(montos(r)).toEqual([2_000n, 0n]);
  });

  it('siempre suma lo que había', () => {
    for (let propina = 1n; propina <= 400n; propina += 1n) {
      for (const corte of [1n, 7n, 3_333n, 29_999n]) {
        const tramos = [tramo('a', 0n, corte), tramo('b', corte, null), tramo('c', corte, null)];
        const r = repartirPropinaPorTramos(propina, tramos, 30_000n);
        expect(montos(r).reduce((a, b) => a + b, 0n)).toBe(propina);
      }
    }
  });
});

describe('las propinas juntas del turno, por puntos', () => {
  const EQUIPO = [
    puesto('m1', 'mesero', 10),
    puesto('g1', 'garrotero', 5),
    puesto('c1', 'cocina', 4),
    puesto('l1', 'lavaloza', 1),
  ];
  const porId = (r: ReturnType<typeof repartirPoolPorPuntos>) =>
    Object.fromEntries(r.map((p) => [p.empleadoId, p.montoCentavos]));

  it('va en proporción a los puntos del puesto, y guarda con cuántos se repartió', () => {
    const r = repartirPoolPorPuntos(200_000n, EQUIPO);
    expect(porId(r)).toEqual({ m1: 100_000n, g1: 50_000n, c1: 40_000n, l1: 10_000n });
    expect(r[0]).toMatchObject({ puesto: 'mesero', puntosCentesimas: 1_000 });
  });

  it('siempre suma el total', () => {
    for (let total = 1n; total <= 600n; total += 1n) {
      expect(repartirPoolPorPuntos(total, EQUIPO).reduce((a, p) => a + p.montoCentavos, 0n)).toBe(total);
    }
  });

  it('el mismo equipo se reparte igual, venga en el orden que venga', () => {
    expect(repartirPoolPorPuntos(1_001n, [...EQUIPO].reverse())).toEqual(repartirPoolPorPuntos(1_001n, EQUIPO));
    expect(porId(repartirPoolPorPuntos(1_001n, EQUIPO))).toMatchObject({ m1: 501n });
  });

  it('con los mismos puntos decide el id, no el idioma del aparato', () => {
    const r = repartirPoolPorPuntos(3n, [puesto('a', 'cocina', 1), puesto('B', 'cocina', 1)]);
    expect(porId(r)).toEqual({ B: 2n, a: 1n });
  });

  it('con menos centavos que personas, a algunas les toca cero', () => {
    expect(porId(repartirPoolPorPuntos(2n, EQUIPO))).toEqual({ m1: 1n, g1: 1n, c1: 0n, l1: 0n });
  });

  it('sin personas o sin puntos, falla en vez de dejar dinero sin repartir', () => {
    expect(() => repartirPoolPorPuntos(1_000n, [])).toThrowError(conCodigo('LIQUIDACION_INVALIDA'));
    expect(() => repartirPoolPorPuntos(1_000n, [puesto('m1', 'mesero', 0)])).toThrowError(conCodigo('LIQUIDACION_INVALIDA'));
  });
});

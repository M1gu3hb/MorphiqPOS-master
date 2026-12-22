import { describe, expect, it } from 'vitest';

import { DISTANCIA_DE_LLAMADO, INCLINACION_MAXIMA, formaDeLaUnion, vecinaQueLlama } from './forma-de-la-union.ts';
import { IMAN } from './union.ts';

const redonda = (id: string, x: number, y: number) => ({ id, x, y, ancho: 80, alto: 80, forma: 'redonda' });
const cuadrada = (id: string, x: number, y: number) => ({ ...redonda(id, x, y), forma: 'cuadrada' });
const dosPorDos = (de: typeof redonda) => [de('a', 0, 0), de('b', 80, 0), de('c', 0, 80), de('d', 80, 80)];

describe('la forma depende de cómo quedaron', () => {
  it('dos redondas lado a lado: una cápsula acostada', () => {
    expect(formaDeLaUnion([redonda('a', 100, 100), redonda('b', 180, 100)])).toEqual({
      x: 100, y: 100, ancho: 160, alto: 80, radio: 40, figura: 'capsula-horizontal',
    });
  });

  it('una arriba de otra: una cápsula parada', () => {
    expect(formaDeLaUnion([redonda('a', 100, 100), redonda('b', 100, 180)])).toMatchObject({
      ancho: 80, alto: 160, radio: 40, figura: 'capsula-vertical',
    });
  });

  it('dos cuadradas, un rectángulo; cuatro en dos por dos, un cuadrado', () => {
    expect(formaDeLaUnion([cuadrada('a', 0, 0), cuadrada('b', 80, 0)])?.figura).toBe('rectangulo');
    expect(formaDeLaUnion(dosPorDos(cuadrada))).toMatchObject({ ancho: 160, alto: 160, radio: 12, figura: 'cuadrado' });
    expect(formaDeLaUnion(dosPorDos(redonda))).toMatchObject({ radio: 40, figura: 'cuadrado' });
  });

  it('una redonda con una cuadrada no es una cápsula', () => {
    expect(formaDeLaUnion([redonda('a', 0, 0), cuadrada('b', 80, 0)])?.figura).toBe('rectangulo');
  });

  it('sin mesas no hay forma', () => {
    expect(formaDeLaUnion([])).toBeNull();
  });
});

describe('la vecina que se inclina', () => {
  const fija = redonda('fija', 100, 100);

  it('lejos, ninguna', () => {
    expect(vecinaQueLlama(redonda('m', 180 + DISTANCIA_DE_LLAMADO + 1, 100), [fija])).toBeNull();
    expect(vecinaQueLlama(redonda('m', 0, 0), [])).toBeNull();
  });

  it('cuanto más cerca, más se inclina; y avisa cuándo se juntarían', () => {
    const lejos = vecinaQueLlama(redonda('m', 180 + DISTANCIA_DE_LLAMADO - 10, 100), [fija]);
    const cerca = vecinaQueLlama(redonda('m', 180 + IMAN - 1, 100), [fija]);
    expect(lejos).toMatchObject({ id: 'fija', seFunden: false });
    expect(cerca).toMatchObject({ id: 'fija', seFunden: true });
    expect(cerca?.dx ?? 0).toBeGreaterThan(lejos?.dx ?? 0);
    const pegada = vecinaQueLlama(redonda('m', 180, 100), [fija]);
    expect(pegada?.dx).toBeCloseTo(INCLINACION_MAXIMA);
    expect(pegada?.estiron).toBeGreaterThan(1);
  });

  it('se inclina hacia donde está la otra', () => {
    expect(vecinaQueLlama(redonda('m', 100, 0), [fija])?.dy ?? 0).toBeLessThan(0);
    expect(vecinaQueLlama(redonda('m', 0, 100), [fija])?.dx ?? 0).toBeLessThan(0);
  });

  it('encimadas centro con centro no divide entre cero', () => {
    expect(vecinaQueLlama(redonda('m', 100, 100), [fija])).toMatchObject({ dx: 0, dy: 0, seFunden: true });
  });
});

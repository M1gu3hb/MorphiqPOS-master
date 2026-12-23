import type { AcomodoDeMesa, FormaDeMesa } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { acomodoEntrada, acomodoVigente, paraElViejo } from './acomodo.ts';

const acomodo: AcomodoDeMesa = {
  x: 50,
  y: 20,
  ancho: 11,
  alto: 11,
  giro: 0,
  sillas: [1, 1, 1, 1],
  banco: false,
};
const mesa = (capacidad: number, forma: FormaDeMesa = 'redonda', mas = {}) => ({
  capacidad,
  forma,
  acomodo: { ...acomodo, ...mas },
});

describe('para el motor viejo', () => {
  it.each([
    [mesa(1), { x: 334, y: 115, tamano: 'chica' }],
    [mesa(2), { x: 334, y: 115, tamano: 'chica' }],
    [mesa(3), { x: 324, y: 105, tamano: 'mediana' }],
    [mesa(6), { x: 324, y: 105, tamano: 'mediana' }],
    [mesa(7), { x: 309, y: 90, tamano: 'grande' }],
    [mesa(4, 'rectangular'), { x: 304, y: 110, tamano: 'mediana' }],
    // Nunca se sale del plano por arriba ni por la izquierda.
    [mesa(4, 'cuadrada', { x: 0, y: 0 }), { x: 0, y: 0, tamano: 'mediana' }],
  ])('%#: su esquina y su tamaño', (una, esperado) => {
    expect(paraElViejo(una)).toEqual(esperado);
  });
});

describe('el acomodo guardado', () => {
  const guardada = { ...mesa(4), ...paraElViejo(mesa(4)) };

  it('vale mientras la mesa siga como se guardó', () => {
    expect(acomodoVigente(guardada, acomodo)).toEqual(acomodo);
  });

  it.each([
    ['la movió', { x: guardada.x + 1 }],
    ['la bajó', { y: guardada.y + 1 }],
    ['le cambió el tamaño', { tamano: 'grande' }],
    ['le cambió la gente', { capacidad: 5 }],
  ] as const)('si el motor viejo %s, ya no', (_, cambio) => {
    expect(acomodoVigente({ ...guardada, ...cambio }, acomodo)).toBeNull();
  });

  it.each([null, undefined, 'x', {}, { ...acomodo, x: 101 }, { ...acomodo, otra: 1 }])(
    'uno que no se entiende no vale: %j',
    (raro) => {
      expect(acomodoVigente(guardada, raro)).toBeNull();
    },
  );
});

it('las medidas se guardan con dos decimales, y volver a guardarlas no las mueve', () => {
  const leido = acomodoEntrada.parse({ ...acomodo, x: 33.333333, ancho: 7.005 });
  expect(leido).toMatchObject({ x: 33.33, ancho: 7.01 });
  expect(acomodoEntrada.parse(leido)).toEqual(leido);
});

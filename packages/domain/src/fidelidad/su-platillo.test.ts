import { expect, it } from 'vitest';

import { esOtroPlatillo } from './su-platillo.ts';

const CARTA = ['Café de olla', 'Café americano', 'Agua', 'Agua mineral', 'Té de manzanilla', 'Arrachera', 'Flan', 'Sopa'];
const sinPin = (premio: string, carta = CARTA) => carta.filter((platillo) => !esOtroPlatillo(premio, platillo, carta));

it('si en la carta hay uno que se llama igual, es ése y ninguno más', () => {
  expect(sinPin('Café de olla')).toEqual(['Café de olla']);
  expect(sinPin(' un CAFE de  Olla gratis')).toEqual(['Café de olla']);
  expect(sinPin('Agua')).toEqual(['Agua']);
});

it('si no, los que llevan sus palabras, o las suyas caben en las del premio', () => {
  expect(sinPin('Café')).toEqual(['Café de olla', 'Café americano']);
  expect(sinPin('2 cafés')).toEqual(['Café de olla', 'Café americano']);
  expect(sinPin('Sopa del día')).toEqual(['Sopa']);
});

it('si da a escoger, cualquiera de los que dice', () => {
  expect(sinPin('Café americano o té')).toEqual(['Café americano', 'Té de manzanilla']);
  expect(sinPin('Agua, flan')).toEqual(['Agua', 'Flan']);
});

it('si no dice un platillo de la carta, no hay con qué comparar', () => {
  expect(sinPin('Postre de la casa')).toEqual(CARTA);
  expect(sinPin('De la')).toEqual(CARTA);
  expect(sinPin('Cafetera')).toEqual(CARTA);
  expect(esOtroPlatillo('Café de olla', 'Sopa', [])).toBe(false);
});

it('el que ya no está en la carta sigue siendo el del premio', () => {
  expect(esOtroPlatillo('Café de olla', 'Café de olla', ['Sopa'])).toBe(false);
});

import { expect, it } from 'vitest';

import { minutosDeCocina } from './ajustes-guardados.ts';

const FABRICA = { apurar: 8, atrasada: 14 };

it('los minutos de cocina: los del negocio, o los de fábrica si no se entienden', () => {
  const leer = (apurar?: unknown, atrasada?: unknown) =>
    minutosDeCocina({ cocina_alerta_ambar_min: apurar, cocina_alerta_roja_min: atrasada });
  expect(minutosDeCocina(null)).toEqual(FABRICA);
  expect(leer()).toEqual(FABRICA);
  expect(leer(5, 9)).toEqual({ apurar: 5, atrasada: 9 });
  expect(leer('5', '9')).toEqual({ apurar: 5, atrasada: 9 });
  expect(leer(20)).toEqual(FABRICA);
  expect(leer(9, 9)).toEqual(FABRICA);
  expect(leer(0, 241)).toEqual(FABRICA);
  expect(leer(3, 'nada')).toEqual({ apurar: 3, atrasada: 14 });
});

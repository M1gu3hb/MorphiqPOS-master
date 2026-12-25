import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { cifrarPin, descifrarPin } from './pin-cifrado.ts';

const CLAVE = randomBytes(32);

describe('la copia de un PIN que la dueña puede ver', () => {
  it('se lee con la misma clave y para la misma persona; dos copias del mismo no se parecen', () => {
    const [una, otra] = [cifrarPin('4071', CLAVE, 'itzel'), cifrarPin('4071', CLAVE, 'itzel')];
    expect(una).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(una).not.toBe(otra);
    expect([una, otra].map((copia) => descifrarPin(copia, CLAVE, 'itzel'))).toEqual(['4071', '4071']);
  });

  it('con otra clave, para otra persona, cambiada o cortada, no da ningún PIN', () => {
    const copia = cifrarPin('4071', CLAVE, 'itzel');
    const [version = '', vector = '', etiqueta = '', cuerpo = ''] = copia.split('.');
    const otroCuerpo = Buffer.from(cuerpo, 'base64url').map((byte) => byte ^ 1);
    expect(descifrarPin(copia, randomBytes(32), 'itzel')).toBeNull();
    expect(descifrarPin(copia, CLAVE, 'saul')).toBeNull();
    const malas = [
      [version, vector, etiqueta, Buffer.from(otroCuerpo).toString('base64url')],
      // Una etiqueta de cuatro bytes se adivina.
      [version, vector, Buffer.from(etiqueta, 'base64url').subarray(0, 4).toString('base64url'), cuerpo],
      ['v2', vector, etiqueta, cuerpo],
      [version, vector, etiqueta],
      ['basura'],
      [''],
    ];
    for (const mala of malas) expect(descifrarPin(mala.join('.'), CLAVE, 'itzel'), mala.join('.')).toBeNull();
  });

  it('lee las que guardó el motor viejo: la misma forma', () => {
    const clave = Buffer.alloc(32, 7);
    const deAntes = 'v1.4TCnlELmScI2xtJA.k5BZefg93UaWbfWx0E0ycA.G0Pdiw';
    expect(descifrarPin(deAntes, clave, '0190a000-0000-7000-8000-000000000001')).toBe('4071');
  });
});

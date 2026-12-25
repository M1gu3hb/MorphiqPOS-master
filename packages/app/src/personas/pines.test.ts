import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { pinesCon, seAdivina } from './pines.ts';

const pimienta = 'p'.repeat(32);

describe('los PIN que se dan', () => {
  it('ni la misma cifra cuatro veces, ni seguidas para arriba o para abajo', () => {
    expect(['0000', '1111', '9999', '0123', '1234', '6789', '9876', '4321', '3210'].filter((pin) => !seAdivina(pin))).toEqual([]);
    expect(['4071', '1112', '1235', '2580', '8901', '0987'].filter(seAdivina)).toEqual([]);
  });

  it('sin clave no se guarda copia ni se ve ninguno', () => {
    const sin = pinesCon({ pimienta, clavePines: null });
    const con = pinesCon({ pimienta, clavePines: randomBytes(32) });
    expect([sin.seVen, sin.cifrar('4071', 'itzel'), sin.elegido]).toEqual([false, null, null]);
    const copia = con.cifrar('4071', 'itzel') ?? '';
    expect([con.seVen, con.descifrar(copia, 'itzel'), sin.descifrar(copia, 'itzel')]).toEqual([true, '4071', null]);
  });
});

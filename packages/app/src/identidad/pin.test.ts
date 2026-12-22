import { describe, expect, it } from 'vitest';

import { FORMA_PIN, hashearPin, huellaDelPin, verificarPin } from './pin.ts';

const PIMIENTA = 'p'.repeat(32);

describe('guardar y comparar un PIN', () => {
  it('lo que se guarda se reconoce; otro PIN u otra pimienta, no', async () => {
    const guardado = await hashearPin('4071', PIMIENTA);
    expect(await verificarPin('4071', guardado, PIMIENTA)).toBe(true);
    expect(await verificarPin('4072', guardado, PIMIENTA)).toBe(false);
    expect(await verificarPin('4071', guardado, 'x'.repeat(32))).toBe(false);
  });

  it('usa Argon2id con su costo, y el mismo PIN no se guarda igual dos veces', async () => {
    const [uno, dos] = await Promise.all([hashearPin('4071', PIMIENTA), hashearPin('4071', PIMIENTA)]);
    expect(uno).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(uno).not.toBe(dos);
  });

  it('un hash dañado es un PIN que no abre, no un error', async () => {
    expect(await verificarPin('4071', 'basura', PIMIENTA)).toBe(false);
    expect(await verificarPin('4071', '$argon2id$roto', PIMIENTA)).toBe(false);
  });

  it('de cuatro a ocho cifras, y nada más', () => {
    expect(['1234', '12345678'].every((pin) => FORMA_PIN.test(pin))).toBe(true);
    expect(['123', '123456789', '12a4', '', ' 1234', '1234\n', '１２３４'].some((p) => FORMA_PIN.test(p))).toBe(
      false,
    );
  });
});

describe('la huella que encuentra a la persona', () => {
  it('es la misma para el mismo PIN en el mismo negocio, y otra en otro negocio', () => {
    expect(huellaDelPin('4071', 'negocio-a', PIMIENTA)).toBe(huellaDelPin('4071', 'negocio-a', PIMIENTA));
    const otras = [
      huellaDelPin('4071', 'negocio-a', PIMIENTA),
      huellaDelPin('4071', 'negocio-b', PIMIENTA),
      huellaDelPin('4072', 'negocio-a', PIMIENTA),
      huellaDelPin('4071', 'negocio-a', 'x'.repeat(32)),
    ];
    expect(new Set(otras).size).toBe(4);
    expect(otras[0]).toMatch(/^[0-9a-f]{64}$/);
  });
});

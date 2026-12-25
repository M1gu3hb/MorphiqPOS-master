import { describe, expect, it } from 'vitest';

import { codigoDe, entender, pasoDe, pasoDelCodigo, secretoDe } from './codigo.ts';

const LLAVE = '0123456789ABCDEFGHJKMNPQRS';

describe('el código de la tarjeta', () => {
  // Los ejemplos del apéndice B de la RFC 6238.
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('a los %i segundos es %s, como dice el estándar', (segundos, codigo) => {
    const secreto = Buffer.from('12345678901234567890');
    expect(codigoDe(secreto, pasoDe(new Date(segundos * 1000)))).toBe(codigo);
  });

  it('se vale el de ahora y el de al lado, ninguno más', () => {
    const secreto = secretoDe('s'.repeat(32), 'negocio', 'tarjeta');
    const ahora = new Date(1_800_000_000_000);
    const paso = pasoDe(ahora);
    const vale = (cual: number) => pasoDelCodigo(secreto, codigoDe(secreto, cual), ahora);
    expect([-2, -1, 0, 1, 2].map((lado) => vale(paso + lado))).toEqual([null, paso - 1, paso, paso + 1, null]);
  });

  it('cada tarjeta, negocio y servidor tiene el suyo, siempre el mismo', () => {
    const suyo = (servidor: string, negocio: string, tarjeta: string) =>
      secretoDe(servidor, negocio, tarjeta).toString('hex');
    const todos = [suyo('a', 'b', 'c'), suyo('x', 'b', 'c'), suyo('a', 'x', 'c'), suyo('a', 'b', 'x')];
    expect(new Set(todos).size).toBe(4);
    expect(suyo('a', 'b', 'c')).toBe(todos[0]);
    expect(todos[0]).toHaveLength(40);
  });

  it('entiende lo que escribe un lector, y lo que no es de una tarjeta no', () => {
    expect(entender(` mf1.${LLAVE.toLowerCase()}.12345678\n`)).toEqual({ llave: LLAVE, codigo: '12345678' });
    expect(entender(`MF1.${LLAVE}.A`)).toEqual({ llave: LLAVE, codigo: null });
    for (const otro of ['', 'https://x.mx', `MF1.${LLAVE}.1234567`, `MF1.${LLAVE}`, `MF2.${LLAVE}.A`, `xMF1.${LLAVE}.A`]) {
      expect(entender(otro)).toBeNull();
    }
  });
});

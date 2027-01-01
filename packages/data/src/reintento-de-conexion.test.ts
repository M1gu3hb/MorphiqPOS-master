import { describe, expect, it } from 'vitest';

import { esFalloDeConexion, leyendoConReintento } from './reintento-de-conexion.ts';

const conCodigo = (code: string) => Object.assign(new Error('fallo'), { code });

/** Una lectura que falla las primeras veces y cuenta cuántas se llamó. */
function lecturaQueFalla(errores: readonly Error[]) {
  const pendientes = [...errores];
  const lectura = { veces: 0, correr: () => Promise.resolve('filas') };
  lectura.correr = () => {
    lectura.veces += 1;
    const error = pendientes.shift();
    return error === undefined ? Promise.resolve('filas') : Promise.reject(error);
  };
  return lectura;
}

describe('reconocer que se cayó la conexión', () => {
  it('por su código o por el texto de pg', () => {
    expect(esFalloDeConexion(conCodigo('ECONNRESET'))).toBe(true);
    expect(esFalloDeConexion(conCodigo('25P03'))).toBe(true);
    expect(esFalloDeConexion(new Error('Connection terminated unexpectedly'))).toBe(true);
  });

  it('un error de la consulta no lo es', () => {
    for (const otro of [conCodigo('23503'), conCodigo('42501'), null, 'ECONNRESET']) {
      expect(esFalloDeConexion(otro)).toBe(false);
    }
  });
});

describe('leer con un reintento', () => {
  it('repite una vez y devuelve lo segundo', async () => {
    const lectura = lecturaQueFalla([conCodigo('ECONNRESET')]);
    await expect(leyendoConReintento(lectura.correr)).resolves.toBe('filas');
    expect(lectura.veces).toBe(2);
  });

  it('una, no dos: si vuelve a caerse, el error sale', async () => {
    const lectura = lecturaQueFalla([conCodigo('ECONNRESET'), conCodigo('ECONNRESET')]);
    await expect(leyendoConReintento(lectura.correr)).rejects.toThrow('fallo');
    expect(lectura.veces).toBe(2);
  });

  it('un error de la consulta sale a la primera', async () => {
    const lectura = lecturaQueFalla([conCodigo('23503')]);
    await expect(leyendoConReintento(lectura.correr)).rejects.toThrow('fallo');
    expect(lectura.veces).toBe(1);
  });
});

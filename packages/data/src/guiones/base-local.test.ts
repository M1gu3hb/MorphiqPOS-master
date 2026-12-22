import { describe, expect, it } from 'vitest';

import { elegirBase } from './base-local.ts';

describe('a qué base va un guion', () => {
  it('la de esta computadora pasa, y su nombre no enseña la contraseña', () => {
    const base = elegirBase('postgresql://u:secreta@127.0.0.1:55433/prueba');
    expect(base).toMatchObject({ nombre: '127.0.0.1:55433/prueba', esLocal: true });
  });

  it.each([
    'postgresql://u@db.ejemplo.com:5432/postgres',
    'postgresql://u@localhost.ejemplo.com:5432/postgres',
    'postgresql://localhost@db.ejemplo.com:5432/localhost',
  ])('otra se niega: %s', (cadena) => {
    expect(() => elegirBase(cadena)).toThrow(/no se toca/);
  });

  it('otra sólo pasa si se escribió su nombre exacto', () => {
    const cadena = 'postgresql://u@db.ejemplo.com:5432/postgres';
    expect(elegirBase(cadena, 'db.ejemplo.com').esLocal).toBe(false);
    expect(() => elegirBase(cadena, 'ejemplo.com')).toThrow(/no se toca/);
  });

  it('no se deja colar otro servidor por los parámetros', () => {
    expect(() => elegirBase('postgresql://u@localhost/b?host=db.ejemplo.com')).toThrow(
      /parámetros/,
    );
  });

  it('sin dirección, o con una que no es de Postgres, lo dice', () => {
    expect(() => elegirBase(undefined)).toThrow(/Falta DATABASE_URL/);
    expect(() => elegirBase('https://localhost')).toThrow(/Postgres/);
    expect(() => elegirBase('hola')).toThrow(/Postgres/);
  });
});

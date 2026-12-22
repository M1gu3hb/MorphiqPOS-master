import { describe, expect, it } from 'vitest';

import { leerEntorno } from './entorno.ts';

const bueno = {
  DATABASE_URL: 'postgresql://postgres@127.0.0.1:5432/prueba',
  SESSION_SECRET: 's'.repeat(32),
  PIN_PEPPER: 'p'.repeat(32),
  APP_URL: 'https://pos.example',
  ORGANIZACION: 'mi-negocio',
};

describe('la configuración del servidor', () => {
  it('acepta una completa y junta las direcciones propias', () => {
    const entorno = leerEntorno({ ...bueno, APP_URL_ALTERNAS: 'https://b.example, https://c.example/x' });
    expect(entorno.origenes).toEqual(['https://pos.example', 'https://b.example', 'https://c.example']);
    expect(entorno.organizacion).toBe('mi-negocio');
  });

  it('las cookies son `Secure` en producción con https, y no en la red local', () => {
    expect(leerEntorno({ ...bueno, NODE_ENV: 'production' }).cookiesSeguras).toBe(true);
    const red = { ...bueno, NODE_ENV: 'production', APP_URL: 'http://192.168.0.10:4321' };
    expect(leerEntorno(red).cookiesSeguras).toBe(false);
    expect(leerEntorno(bueno).cookiesSeguras).toBe(false);
  });

  it.each(['DATABASE_URL', 'SESSION_SECRET', 'PIN_PEPPER', 'APP_URL', 'ORGANIZACION'])(
    'sin %s no arranca, y dice cuál falta sin enseñar ningún valor',
    (nombre) => {
      const leer = () => leerEntorno({ ...bueno, [nombre]: undefined });
      expect(leer).toThrow(nombre);
      expect(leer).not.toThrow(/ssss|pppp|postgres@/);
    },
  );

  it('no acepta un secreto corto, de ejemplo, ni el mismo para las dos cosas', () => {
    expect(() => leerEntorno({ ...bueno, PIN_PEPPER: 'corta' })).toThrow('PIN_PEPPER');
    expect(() => leerEntorno({ ...bueno, SESSION_SECRET: `cambia-esto-${'x'.repeat(30)}` })).toThrow(
      'SESSION_SECRET',
    );
    expect(() => leerEntorno({ ...bueno, PIN_PEPPER: bueno.SESSION_SECRET })).toThrow('PIN_PEPPER');
  });
});

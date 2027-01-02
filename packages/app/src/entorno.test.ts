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

  it('la clave para ver un PIN es opcional: sin ella, o si no sirve, abre igual y nadie los ve', () => {
    const clave = Buffer.alloc(32, 7);
    const con = (PIN_CIFRADO_CLAVE: string) => leerEntorno({ ...bueno, PIN_CIFRADO_CLAVE }).clavePines;
    expect([clave.toString('base64'), ` ${clave.toString('base64url')}\n`].map(con)).toEqual([clave, clave]);
    expect(leerEntorno(bueno).clavePines).toBeNull();
    const malas = ['', 'corta', Buffer.alloc(16, 7).toString('base64'), `${'x '.repeat(43)}`, `¿${clave.toString('base64')}`];
    expect(malas.map(con)).toEqual(malas.map(() => null));
  });

  it('no acepta un secreto corto, de ejemplo, ni el mismo para las dos cosas', () => {
    expect(() => leerEntorno({ ...bueno, PIN_PEPPER: 'corta' })).toThrow('PIN_PEPPER');
    expect(() => leerEntorno({ ...bueno, SESSION_SECRET: `cambia-esto-${'x'.repeat(30)}` })).toThrow(
      'SESSION_SECRET',
    );
    expect(() => leerEntorno({ ...bueno, PIN_PEPPER: bueno.SESSION_SECRET })).toThrow('PIN_PEPPER');
  });

  it('lo de los clientes está apagado mientras no tenga su secreto, y no puede ser uno de los otros', () => {
    const con = (secreto?: string) => leerEntorno({ ...bueno, CLIENTES_SECRET: secreto }).secretoDeClientes;
    expect([con(), con('')]).toEqual([null, null]);
    expect(con('c'.repeat(32))).toBe('c'.repeat(32));
    for (const malo of ['corto', bueno.SESSION_SECRET, bueno.PIN_PEPPER]) {
      expect(() => con(malo)).toThrow('CLIENTES_SECRET');
    }
  });

  it('las páginas de los clientes van en otra dirección que el punto de venta, y con su secreto', () => {
    const con = (mas: object) => leerEntorno({ ...bueno, CLIENTES_SECRET: 'c'.repeat(32), ...mas }).origenDeClientes;
    expect([con({}), con({ CLIENTES_URL: '' })]).toEqual([null, null]);
    expect(con({ CLIENTES_URL: 'https://clientes.example/t' })).toBe('https://clientes.example');
    const alterna = { APP_URL_ALTERNAS: 'https://b.example', CLIENTES_URL: 'https://b.example/t' };
    for (const mala of [{ CLIENTES_URL: 'https://pos.example/t' }, alterna]) expect(() => con(mala)).toThrow('CLIENTES_URL');
    expect(() => con({ CLIENTES_URL: 'https://clientes.example', CLIENTES_SECRET: '' })).toThrow('CLIENTES_SECRET');
  });

  it('las imágenes están apagadas mientras falte algo o no sirva: el negocio abre igual', () => {
    const suyo = {
      IMAGENES_ESCRIBE: 'https://x.storage.example/storage/v1/s3/fotos/', IMAGENES_SE_VEN: 'https://x.example/public/fotos', IMAGENES_REGION: 'us-east-1',
      IMAGENES_LLAVE_ID: 'i'.repeat(32), IMAGENES_LLAVE: 'l'.repeat(64),
    };
    const con = (mas: object) => leerEntorno({ ...bueno, ...mas }).almacenDeImagenes;
    expect(con(suyo)).toEqual({
      escribe: 'https://x.storage.example/storage/v1/s3/fotos', seVen: suyo.IMAGENES_SE_VEN, region: 'us-east-1', llaveId: suyo.IMAGENES_LLAVE_ID, llave: suyo.IMAGENES_LLAVE,
    });
    expect(con({})).toBeNull();
    for (const nombre of Object.keys(suyo)) for (const mal of [undefined, '', ' ', 'NO']) expect(con({ ...suyo, [nombre]: mal }), nombre).toBeNull();
  });

  it('la página de reservaciones no se abre sola: se pide, y necesita dónde', () => {
    const con = (mas: object) => leerEntorno({ ...bueno, CLIENTES_SECRET: 'c'.repeat(32), ...mas }).reservasAbiertas;
    const CLIENTES_URL = 'https://clientes.example';
    expect([con({}), con({ CLIENTES_URL }), con({ RESERVAS_ABIERTAS: '1' }), con({ CLIENTES_URL, RESERVAS_ABIERTAS: 'no' })]).toEqual([false, false, false, false]);
    expect(con({ CLIENTES_URL, RESERVAS_ABIERTAS: '1' })).toBe(true);
  });
});

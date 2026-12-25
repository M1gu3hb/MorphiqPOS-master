import { describe, expect, it } from 'vitest';

import { cuerpoCabe, direccionDe, redDe, vieneDeLaApp, type Cabeceras } from './cabeceras.ts';

const con = (valores: Record<string, string>): Cabeceras => ({
  get: (nombre) => valores[nombre] ?? null,
});
const ORIGENES = ['https://pos.example'];

describe('de qué dirección viene', () => {
  it('la de Vercel manda; si no, la ÚLTIMA de la lista: las otras las inventa quien pregunta', () => {
    expect(direccionDe(con({ 'x-vercel-forwarded-for': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }))).toBe(
      '1.1.1.1',
    );
    expect(direccionDe(con({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8 , 2.2.2.2' }))).toBe('2.2.2.2');
  });

  it('sin dirección todos comparten la misma cuenta: nunca queda sin límite', () => {
    expect(direccionDe(con({}))).toBe('sin-direccion');
    expect(direccionDe(con({ 'x-forwarded-for': ' , ' }))).toBe('sin-direccion');
  });
});

describe('que la petición sea de la propia app', () => {
  it('pide la cabecera de la app, y que el origen sea el suyo si viene', () => {
    expect(vieneDeLaApp(con({ 'x-morphiqpos-request': '1' }), ORIGENES)).toBe(true);
    expect(
      vieneDeLaApp(con({ 'x-morphiqpos-request': '1', origin: 'https://pos.example' }), ORIGENES),
    ).toBe(true);
    expect(vieneDeLaApp(con({ origin: 'https://pos.example' }), ORIGENES)).toBe(false);
  });

  it.each(['https://malo.example', 'https://pos.example.malo.example', 'http://pos.example', 'null'])(
    'rechaza el origen %s',
    (origin) => {
      expect(vieneDeLaApp(con({ 'x-morphiqpos-request': '1', origin }), ORIGENES)).toBe(false);
    },
  );
});

describe('el tamaño de lo que llega', () => {
  it('hasta 256 KiB, y siempre declarado', () => {
    expect(cuerpoCabe(con({ 'content-length': '262144' }))).toBe(true);
    expect(cuerpoCabe(con({ 'content-length': '262145' }))).toBe(false);
    for (const mala of ['', '-1', '1e3', 'abc', '9'.repeat(400)]) {
      expect(cuerpoCabe(con({ 'content-length': mala }))).toBe(false);
    }
    expect(cuerpoCabe(con({}))).toBe(false);
  });
});

describe('la red de una dirección', () => {
  it.each([
    ['201.141.10.5', '201.141.10.5'],
    ['::ffff:201.141.10.5', '201.141.10.5'],
    ['2806:2f0:9120:1A3:5c1d:22:33:44', '2806:2f0:9120:1a3::/64'],
    ['2806:02f0:9120:01a3::9', '2806:2f0:9120:1a3::/64'],
    ['2806:2f0::1', '2806:2f0:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['sin-direccion', 'sin-direccion'],
  ])('%s cuenta como %s', (direccion, red) => expect(redDe(direccion)).toBe(red));
});

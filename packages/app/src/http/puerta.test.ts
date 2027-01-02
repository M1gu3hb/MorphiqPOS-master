import type { Resultado } from '@morphiqpos/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Entorno } from '../entorno.ts';
import { crearPuerta, type PeticionHttp, type Ruta } from './puerta.ts';

const entorno: Entorno = {
  secretoSesion: 's'.repeat(32),
  pimienta: 'p'.repeat(32),
  clavePines: null,
  organizacion: 'prueba',
  origenes: ['https://pos.example'],
  cookiesSeguras: false,
  secretoDeClientes: null,
  origenDeClientes: null,
  reservasAbiertas: false,
  almacenDeImagenes: null,
};

const bien = (datos: unknown): Resultado<unknown> => ({
  ok: true,
  datos,
  correlationId: 'c',
  reintento: false,
});
const eco: Ruta = vi.fn(async ({ entrada }) => ({ resultado: bien(entrada) }));
const puerta = crearPuerta({ eco }, () => entorno);

function peticion(cambios: Record<string, string | null> = {}, extra: Partial<PeticionHttp> = {}) {
  const cabeceras: Record<string, string | null> = {
    'content-type': 'application/json',
    'content-length': '2',
    'x-morphiqpos-request': '1',
    ...cambios,
  };
  return {
    metodo: 'POST',
    cabeceras: { get: (nombre: string) => cabeceras[nombre] ?? null },
    leerCuerpo: async () => ({ a: 1 }),
    ...extra,
  };
}

let consola: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.mocked(eco).mockClear();
  consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => consola.mockRestore());

describe('la puerta del motor', () => {
  it('atiende una acción de la lista', async () => {
    const r = await puerta('eco', peticion());
    expect(r).toMatchObject({ estado: 200, cuerpo: { ok: true, datos: { a: 1 } } });
    expect(r.cabeceras['cache-control']).toBe('no-store');
  });

  it.each(['otra', '', 'constructor', '__proto__', 'toString', 'ECO', undefined])(
    '«%s» no está en la lista: 404, sin mirar nada más',
    async (accion) => {
      const leerCuerpo = vi.fn();
      const r = await puerta(accion, peticion({ 'x-morphiqpos-request': null }, { leerCuerpo }));
      expect(r).toMatchObject({ estado: 404, cuerpo: { error: { codigo: 'NO_ENCONTRADO' } } });
      expect(leerCuerpo).not.toHaveBeenCalled();
    },
  );

  it.each([
    [405, peticion({}, { metodo: 'GET' })],
    [403, peticion({ 'x-morphiqpos-request': null })],
    [403, peticion({ origin: 'https://malo.example' })],
    [415, peticion({ 'content-type': 'text/plain' })],
    [413, peticion({ 'content-length': '999999999' })],
    [413, peticion({ 'content-length': null })],
    [400, peticion({}, { leerCuerpo: async () => JSON.parse('{mal') as unknown })],
  ])('contesta %i sin llegar a la acción', async (estado, mala) => {
    const r = await puerta('eco', mala);
    expect(r.estado).toBe(estado);
    expect(r.cuerpo).toMatchObject({ ok: false });
    expect(eco).not.toHaveBeenCalled();
  });

  it('un fallo inesperado contesta 500 sin decir qué pasó', async () => {
    const rota = crearPuerta(
      { rota: async () => Promise.reject(new Error('tabla secreta')) },
      () => entorno,
    );
    const r = await rota('rota', peticion());
    expect(r.estado).toBe(500);
    expect(JSON.stringify([r, consola.mock.calls])).not.toContain('secreta');
  });

  it('si falta configuración contesta 500, y sólo los registros dicen qué falta', async () => {
    const { ErrorDeEntorno } = await import('../entorno.ts');
    const sinConfigurar = crearPuerta({ eco }, () => {
      throw new ErrorDeEntorno('Falta PIN_PEPPER.');
    });
    const r = await sinConfigurar('eco', peticion());
    expect(r.estado).toBe(500);
    expect(JSON.stringify(r)).not.toContain('PIN_PEPPER');
    expect(JSON.stringify(consola.mock.calls)).toContain('PIN_PEPPER');
  });

  it('manda las cookies de la acción y dice cuánto esperar cuando frena', async () => {
    const frena = crearPuerta(
      {
        frena: async () => ({
          resultado: {
            ok: false,
            correlationId: 'c',
            error: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Espera.', datos: { esperaSegundos: 42 } },
          },
          cookies: ['a=1', 'b=2'],
        }),
      },
      () => entorno,
    );
    const r = await frena('frena', peticion());
    expect(r.estado).toBe(429);
    expect(r.cabeceras).toMatchObject({ 'retry-after': '42', 'set-cookie': ['a=1', 'b=2'] });
  });
});

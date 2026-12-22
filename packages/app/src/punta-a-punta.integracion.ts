import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { Rol } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { generarPines } from './demostracion/pines.ts';
import { asignarPin } from './identidad/asignar-pin.ts';
import { negocioDePrueba } from './pruebas/negocio.ts';

/**
 * El camino completo por HTTP de verdad: la función que publica Vercel, con el motor ya empaquetado, un
 * servidor que le da `req.query` y `req.body` como ella espera, y Postgres.
 */
type Funcion = (
  req: IncomingMessage & { query?: Record<string, string>; body?: unknown },
  res: ServerResponse,
) => Promise<void>;

let servidor: Server;
let sitio: string;
/** La cookie del código de acceso del sitio: sin ella la función no contesta. */
let puerta: string;
let pines: Record<'dueno' | 'mesero', string>;

beforeAll(async () => {
  const negocio = await negocioDePrueba();
  const [dueno = '', mesero = ''] = generarPines(2, 4);
  pines = { dueno, mesero };
  const pimienta = 'p'.repeat(40);
  for (const [rol, pin] of Object.entries(pines)) {
    const { organizacionId, identidadId } = negocio.ambito(rol as Rol);
    await asignarPin({ organizacionId, identidadId, pin }, pimienta);
  }

  process.env['LAB_KEY'] = 'l'.repeat(40);
  const { gateCookie } = (await import(
    new URL('../../../api/_lib/lab.js', import.meta.url).href
  )) as { gateCookie: () => string };
  puerta = gateCookie().split(';')[0] ?? '';

  const { default: funcion } = (await import(
    new URL('../../../api/motor/[accion].js', import.meta.url).href
  )) as { default: Funcion };
  servidor = createServer((req, res) => {
    void (async () => {
      const partes: Buffer[] = [];
      for await (const parte of req) partes.push(parte as Buffer);
      const texto = Buffer.concat(partes).toString('utf8');
      const { pathname } = new URL(req.url ?? '', 'http://local');
      const peticion = Object.assign(req, { query: { accion: pathname.split('/').at(-1) ?? '' } });
      // Igual que Vercel: leer un cuerpo que no es JSON lanza.
      Object.defineProperty(peticion, 'body', { get: () => JSON.parse(texto) as unknown });
      await funcion(peticion, res);
    })();
  });
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
  sitio = `http://127.0.0.1:${String((servidor.address() as AddressInfo).port)}`;
  Object.assign(process.env, {
    SESSION_SECRET: 's'.repeat(40),
    PIN_PEPPER: pimienta,
    APP_URL: sitio,
    ORGANIZACION: negocio.slug,
  });
});
afterAll(async () => {
  await new Promise((listo) => servidor.close(listo));
  await cerrarDb();
});

async function pedir(accion: string, entrada: unknown, cookies = '', extra: Record<string, string> = {}) {
  const respuesta = await fetch(`${sitio}/api/motor/${accion}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-morphiqpos-request': '1',
      origin: sitio,
      cookie: [puerta, cookies].filter((una) => una !== '').join('; '),
      ...extra,
    },
    body: typeof entrada === 'string' ? entrada : JSON.stringify(entrada),
  });
  return {
    estado: respuesta.status,
    cuerpo: (await respuesta.json()) as unknown,
    cookies: respuesta.headers.getSetCookie(),
    espera: respuesta.headers.get('retry-after'),
  };
}
const frasco = (cookies: string[]) => cookies.map((una) => una.split(';')[0]).join('; ');

it('entrar con PIN → ver las mesas → PIN malo → bloqueo → el aparato conocido sigue', async () => {
  // Sin entrar no hay mesas.
  expect((await pedir('mesas', {})).estado).toBe(401);

  // Entra en la tableta y ve las mesas.
  const entro = await pedir('entrar', { pin: pines.mesero });
  expect(entro).toMatchObject({ estado: 200, cuerpo: { ok: true, datos: { rol: 'mesero' } } });
  expect(entro.cookies).toHaveLength(2);
  expect(entro.cookies.every((una) => una.includes('HttpOnly; SameSite=Lax'))).toBe(true);
  const tableta = frasco(entro.cookies);
  const mesas = await pedir('mesas', {}, tableta);
  expect(mesas.estado).toBe(200);
  expect(mesas.cuerpo).toMatchObject({
    datos: { mesas: [{ numero: 1 }, { numero: 2 }, { numero: 3 }] },
  });

  // Otro aparato prueba PIN: cinco malos y se frena, aunque luego escriba uno bueno.
  const malo = generarPines(20, 4).find((pin) => pin !== pines.dueno && pin !== pines.mesero);
  for (let i = 0; i < 5; i += 1) {
    expect(await pedir('entrar', { pin: malo })).toMatchObject({
      estado: 401,
      cuerpo: { error: { codigo: 'NO_AUTENTICADO' } },
      cookies: [],
    });
  }
  const frenado = await pedir('entrar', { pin: pines.dueno });
  expect(frenado).toMatchObject({ estado: 429, cookies: [] });
  expect(Number(frenado.espera)).toBeGreaterThan(0);

  // La tableta, en la misma red, sigue trabajando y puede cambiar de persona.
  expect((await pedir('mesas', {}, tableta)).estado).toBe(200);
  expect(await pedir('entrar', { pin: pines.dueno }, tableta)).toMatchObject({
    estado: 200,
    cuerpo: { datos: { rol: 'dueno' } },
  });
  // Y la sesión de antes ya no sirve.
  expect((await pedir('mesas', {}, tableta)).estado).toBe(401);
});

it('una acción que no existe es 404; de otro sitio, 403; y un cuerpo roto, 400', async () => {
  expect((await pedir('borrar-todo', {})).estado).toBe(404);
  expect((await pedir('mesas', {}, '', { origin: 'https://malo.example' })).estado).toBe(403);
  expect((await pedir('mesas', '{roto')).estado).toBe(400);
  expect((await fetch(`${sitio}/api/motor/mesas`, { headers: { cookie: puerta } })).status).toBe(405);
});

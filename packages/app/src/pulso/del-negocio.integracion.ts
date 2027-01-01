import type { NegocioEnPantalla, PulsoEnPantalla } from '@morphiqpos/contracts';
import type * as Data from '@morphiqpos/data';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { guardarNegocio } from '../negocio/datos.ts';
import { datosDe } from '../pruebas/comensal.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { fijarPortal } from '../portal/configurar.ts';
import { RUTAS } from '../rutas.ts';

/** El pulso dice si cambió cómo se ve el negocio en sus aparatos. Con eso, cada uno pide lo demás sólo cuando hace falta. */

/** Cuántas veces falla la consulta de la versión, y con qué. */
const tropiezo = vi.hoisted(() => ({ veces: 0, codigo: '' }));
vi.mock('@morphiqpos/data', async (original) => {
  const data = await original<typeof Data>();
  const leerConClaves: typeof Data.repoNegocio.leerConClaves = (...con) => {
    if (tropiezo.veces-- > 0) return Promise.reject(Object.assign(new Error('se cayó'), { code: tropiezo.codigo }));
    return data.repoNegocio.leerConClaves(...con);
  };
  return { ...data, repoNegocio: { ...data.repoNegocio, leerConClaves } };
});

const SOLA = { 'x-morphiqpos-automatica': '1' };
const PINES = { Mesera: '8264', Cocinero: '9357', Dueña: '6293' } as const;
type Puesto = keyof typeof PINES & Quien;

let s: Servicio;
const aparatos = new Map<Puesto, ReturnType<typeof navegadorEn>>();
beforeAll(async () => {
  s = await servicioDePrueba();
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  for (const [nombre, pin] of Object.entries(PINES)) {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
    const aparato = navegadorEn(puerta, crypto.randomUUID());
    expect((await aparato.entrar(pin)).estado).toBe(200);
    aparatos.set(nombre as Puesto, aparato);
  }
}, 60_000);
afterAll(cerrarDb);

const pide = async <T>(quien: Puesto, accion: string, cuerpo: object) => {
  const suyo = aparatos.get(quien);
  if (suyo === undefined) throw new Error(quien);
  return datosDe<T>(await suyo.pedir(accion, cuerpo, undefined, SOLA));
};
const enElPulso = async (quien: Puesto) => (await pide<PulsoEnPantalla>(quien, 'pulso', { pide: [] })).negocio;
const suya = async (quien: Puesto) => (await pide<NegocioEnPantalla>(quien, 'negocio', {})).version;
const guardar = (cambio: object) => s.como('Dueña').hace(guardarNegocio, cambio);

it('es la misma que trae lo del negocio, para todos los puestos', async () => {
  const dicen = await Promise.all((Object.keys(PINES) as Puesto[]).flatMap((quien) => [enElPulso(quien), suya(quien)]));
  expect(dicen[0]).toMatch(/^[\w-]{16,}$/);
  expect(new Set(dicen).size).toBe(1);
});

it('cambia con la apariencia, el nombre, las señas y el papel, y quien lo guardó ya la tiene', async () => {
  let antes = await enElPulso('Mesera');
  for (const cambio of [
    { apariencia: { tema: 'dark' } },
    { apariencia: { colorCategoria: false } },
    { nombre: 'La Casa Nueva' },
    { direccion: 'Calle Uno 10' },
    { telefono: '55 5550 0142' },
    { papel: { mensaje: 'Vuelvan pronto' } },
    { papel: { anchoMm: 58 } },
  ]) {
    const { version } = await guardar(cambio);
    expect(version, JSON.stringify(cambio)).not.toBe(antes);
    expect(await enElPulso('Cocinero'), JSON.stringify(cambio)).toBe(version);
    expect(await suya('Mesera')).toBe(version);
    antes = version;
  }
});

it('lo que no todos pueden leer no la mueve: la meta del día y lo del portal', async () => {
  const antes = await enElPulso('Mesera');
  await guardar({ metaDiaCentavos: 500_000 });
  await s.como('Dueña').hace(fijarPortal, { version: 0, guardado: { diseno: 'color', cambios: { letra: 'revista' } } });
  expect(await enElPulso('Mesera')).toBe(antes);
  expect(await enElPulso('Dueña')).toBe(antes);
});

it('si se corta la conexión al buscarla, la busca otra vez', async () => {
  const antes = await enElPulso('Mesera');
  Object.assign(tropiezo, { veces: 1, codigo: 'ECONNRESET' });
  expect(await enElPulso('Mesera')).toBe(antes);
});

it('si no se pudo saber, va nula y lo demás contesta como siempre', async () => {
  const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  Object.assign(tropiezo, { veces: 9, codigo: '57014' });
  const { negocio, van } = await pide<PulsoEnPantalla>('Mesera', 'pulso', { pide: [{ accion: 'mesas', cuerpo: {} }, { accion: 'carta', cuerpo: {} }] });
  tropiezo.veces = 0;
  const anotado = consola.mock.calls.flat().join();
  consola.mockRestore();
  expect(negocio).toBeNull();
  expect(van).toEqual([{ version: expect.any(String) as string, datos: expect.anything() as unknown }, { version: expect.any(String) as string, datos: expect.anything() as unknown }]);
  // Queda anotado qué pasó, sin lo de dentro.
  expect(anotado).toContain('57014');
  expect(anotado).not.toContain('se cayó');
  expect(await enElPulso('Mesera')).toMatch(/^[\w-]{16,}$/);
});

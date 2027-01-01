import { describe, expect, it, vi } from 'vitest';

import type { Ambito, Resultado } from '@morphiqpos/contracts';

import { RUTAS } from '../rutas.ts';
import { LECTURAS } from './lecturas.ts';
import { A_LA_VEZ, contestar, LAS_MAS, pulsoEntrada } from './pulso.ts';

const ambito = { organizacionId: 'o', sucursalId: 's', terminalId: 't', identidadId: 'i', empleoId: 'e', rol: 'mesero' } as Ambito;
const bien = (datos: unknown): Resultado<unknown> => ({ ok: true, datos, correlationId: 'c', reintento: false });
const de = (contesta: (entrada: unknown) => Promise<Resultado<unknown>>) => ({ corre: vi.fn(({ entrada }: { entrada: unknown }) => contesta(entrada)) });
const quien = { ambito, correlationId: 'c', pimienta: 'p'.repeat(32) };

describe('lo que puede ir en el pulso', () => {
  it.each(Object.entries(LECTURAS))('«%s» sólo lee, no lleva tope ni pide el PIN de gerencia, y también se puede pedir sola', (accion, { definicion }) => {
    expect(definicion.escribe).toBe(false);
    expect(definicion.tope).toBeUndefined();
    expect(definicion.pideGerencia).toBeUndefined();
    expect(Object.hasOwn(RUTAS, accion)).toBe(true);
  });

  it('nada que escriba, ni que se pida sin PIN, está en la lista', () => {
    for (const no of ['cobrar', 'cocina-del-telefono', 'mesa-del-comensal', 'entrar', 'sesion', 'personas', 'ver-pin', 'pulso']) expect(Object.hasOwn(LECTURAS, no)).toBe(false);
  });

  it('una lista larga, o con campos de más, no pasa', () => {
    const una = { accion: 'mesas', cuerpo: {} };
    expect(pulsoEntrada.safeParse({ pide: Array.from({ length: LAS_MAS }, () => una) }).success).toBe(true);
    expect(pulsoEntrada.safeParse({ pide: Array.from({ length: LAS_MAS + 1 }, () => una) }).success).toBe(false);
    expect(pulsoEntrada.safeParse({ pide: [{ ...una, sucursalId: 'otra' }] }).success).toBe(false);
    expect(pulsoEntrada.safeParse({ pide: [], organizacionId: 'otra' }).success).toBe(false);
  });
});

describe('contestar una vuelta', () => {
  it('da los datos con su versión, y con esa versión contesta que sigue igual', async () => {
    const lecturas = { mesas: de(async () => bien({ mesas: [1, 2] })) };
    const [una] = await contestar([{ accion: 'mesas', cuerpo: { a: 1 } }], quien, lecturas);
    expect(una).toEqual({ version: expect.stringMatching(/^[\w-]{22}$/) as string, datos: { mesas: [1, 2] } });
    expect(lecturas.mesas.corre).toHaveBeenCalledWith({ entrada: { a: 1 }, ...quien });
    const { version } = una as { version: string };
    expect(await contestar([{ accion: 'mesas', cuerpo: {}, version }], quien, lecturas)).toEqual([{ igual: true }]);
  });

  it('la hora del servidor no cuenta como cambio; lo demás sí', async () => {
    let datos = { ahora: '1', comandas: ['a'] };
    const lecturas = { cocina: de(async () => bien(datos)) };
    const pide = async (version?: string) => (await contestar([{ accion: 'cocina', cuerpo: {}, ...(version && { version }) }], quien, lecturas))[0] as { version: string };
    const { version } = await pide();
    datos = { ...datos, ahora: '2' };
    expect(await pide(version)).toEqual({ igual: true });
    datos = { ...datos, comandas: ['a', 'b'] };
    expect(await pide(version)).toMatchObject({ datos });
  });

  it('quien no puede leer algo recibe el mismo «no», traiga la versión que traiga, y lo demás sí llega', async () => {
    const error = { codigo: 'SIN_PERMISO', mensaje: 'No.' } as const;
    const lecturas = { mesas: de(async () => bien({ m: 1 })), caja: de(async () => ({ ok: false, error, correlationId: 'c' })) };
    const van = await contestar([{ accion: 'caja', cuerpo: {}, version: 'x'.repeat(22) }, { accion: 'mesas', cuerpo: {} }], quien, lecturas);
    expect(van).toEqual([{ error }, { version: expect.any(String) as string, datos: { m: 1 } }]);
  });

  it('la que lleva su versión aparte sólo se lee entera si cambió, y su «no» es el de siempre', async () => {
    let cual = 'v1';
    const carta = { ...de(async () => bien({ platillos: 3 })), version: vi.fn(async () => bien(cual) as Resultado<string>) };
    const pide = async (version: string) => (await contestar([{ accion: 'carta', cuerpo: { donde: 'orden' }, version }], quien, { carta }))[0];
    expect(await pide('v1')).toEqual({ igual: true });
    expect(carta.corre).not.toHaveBeenCalled();
    expect(carta.version).toHaveBeenCalledWith({ entrada: { donde: 'orden' }, ...quien });
    cual = 'v2';
    expect(await pide('v1')).toEqual({ version: 'v2', datos: { platillos: 3 } });
    const error = { codigo: 'SIN_PERMISO', mensaje: 'No.' } as const;
    carta.version.mockResolvedValue({ ok: false, error, correlationId: 'c' });
    expect(await pide('v2')).toEqual({ error });
    expect(carta.corre).toHaveBeenCalledTimes(1);
  });

  it('la que además lleva una marca ni su versión pregunta mientras la marca siga igual', async () => {
    let [marca, cual]: [string | null, string] = ['m1', 'v1'];
    const dia = { ...de(async () => bien({ venta: 3 })), version: vi.fn(async () => bien(cual) as Resultado<string>), marca: vi.fn(async () => marca) };
    const pide = async (version?: string) => (await contestar([{ accion: 'reporte', cuerpo: { desde: 0 }, ...(version && { version }) }], quien, { reporte: dia }))[0];
    expect(await pide()).toEqual({ version: 'm1.v1', datos: { venta: 3 } });
    dia.version.mockClear();
    expect(await pide('m1.v1')).toEqual({ igual: true });
    expect(dia.marca).toHaveBeenLastCalledWith(ambito, { desde: 0 });
    expect(dia.version).not.toHaveBeenCalled();
    // Pudo cambiar y no cambió: se lleva la marca nueva, para no volver a preguntar en cada vuelta.
    marca = 'm2';
    expect(await pide('m1.v1')).toEqual({ igual: true, version: 'm2.v1' });
    expect(dia.corre).toHaveBeenCalledTimes(1);
    [marca, cual] = ['m3', 'v2'];
    expect(await pide('m2.v1')).toEqual({ version: 'm3.v2', datos: { venta: 3 } });
    // Sin marca, todo pasa por su versión y por su permiso.
    const error = { codigo: 'SIN_PERMISO', mensaje: 'No.' } as const;
    dia.version.mockResolvedValue({ ok: false, error, correlationId: 'c' });
    marca = null;
    expect(await pide('m3.v2')).toEqual({ error });
  });

  it('si la marca no se pudo leer, se pregunta su versión como siempre', async () => {
    const dia = { ...de(async () => bien({ venta: 3 })), version: vi.fn(async () => bien('v1') as Resultado<string>), marca: () => Promise.reject(new Error('sin base')) };
    const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await contestar([{ accion: 'reporte', cuerpo: {}, version: 'm1.v1' }], quien, { reporte: dia })).toEqual([{ version: 'v1', datos: { venta: 3 } }]);
    callado.mockRestore();
  });

  it('lo que no está en la lista no se busca en ningún otro lado', async () => {
    const lecturas = { mesas: de(async () => bien({})) };
    const van = await contestar(['cobrar', 'constructor', '__proto__', 'toString', ''].map((accion) => ({ accion, cuerpo: {} })), quien, lecturas);
    for (const una of van) expect(una).toMatchObject({ error: { codigo: 'NO_ENCONTRADO' } });
    expect(lecturas.mesas.corre).not.toHaveBeenCalled();
  });

  it('contesta en el orden en que se pidió, sin abrir más de unas cuantas a la vez', async () => {
    let abiertas = 0;
    let lasMas = 0;
    const lecturas = {
      una: de(async (entrada) => {
        lasMas = Math.max(lasMas, ++abiertas);
        await new Promise((r) => setTimeout(r, (entrada as { ms: number }).ms));
        abiertas--;
        return bien(entrada);
      }),
    };
    const van = await contestar([9, 1, 6, 2, 4].map((ms) => ({ accion: 'una', cuerpo: { ms } })), quien, lecturas);
    expect(van.map((x) => (x as { datos: { ms: number } }).datos.ms)).toEqual([9, 1, 6, 2, 4]);
    expect(lasMas).toBe(A_LA_VEZ);
  });
});

import { describe, expect, it, vi } from 'vitest';

import { crearArranque } from './arranque.ts';
import { ErrorDeEntorno, type Entorno } from './entorno.ts';

const entorno = { organizacion: 'prueba' } as Entorno;

describe('al encender el servidor', () => {
  it('con la base al día arranca, y lo comprueba una sola vez aunque lleguen dos a la vez', async () => {
    const leer = vi.fn(() => entorno);
    const faltan = vi.fn(async () => []);
    const arrancar = crearArranque(leer, faltan);
    expect(await Promise.all([arrancar(), arrancar()])).toEqual([entorno, entorno]);
    expect(await arrancar()).toBe(entorno);
    expect([leer, faltan].map((una) => una.mock.calls.length)).toEqual([1, 1]);
  });

  it('si faltan migraciones no arranca, y dice cuáles', async () => {
    const con = (cuales: number[]) => crearArranque(() => entorno, async () => cuales)();
    await expect(con([505, 506, 507])).rejects.toThrow(
      'No arranca: a la base le faltan las migraciones 505, 506 y 507.',
    );
    await expect(con([507])).rejects.toThrow('No arranca: a la base le falta la migración 507.');
    // Así la puerta lo anota completo: es lo único que sale tal cual en los registros.
    await expect(con([507])).rejects.toBeInstanceOf(ErrorDeEntorno);
  });

  it('en cuanto se aplican, arranca sin reiniciar', async () => {
    const faltan = vi.fn<() => Promise<number[]>>().mockResolvedValueOnce([507]).mockResolvedValue([]);
    const arrancar = crearArranque(() => entorno, faltan);
    await expect(arrancar()).rejects.toThrow('507');
    expect(await arrancar()).toBe(entorno);
  });

  it('sin su configuración ni siquiera busca la base', async () => {
    const faltan = vi.fn(async () => []);
    const arrancar = crearArranque(() => {
      throw new ErrorDeEntorno('Falta DATABASE_URL.');
    }, faltan);
    await expect(arrancar()).rejects.toThrow('DATABASE_URL');
    expect(faltan).not.toHaveBeenCalled();
  });
});

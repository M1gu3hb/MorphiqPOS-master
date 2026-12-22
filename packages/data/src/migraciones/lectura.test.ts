import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { huellaDe, leerMigraciones } from './lectura.ts';

const carpetas: string[] = [];

function carpetaCon(archivos: Readonly<Record<string, string>>): string {
  const carpeta = mkdtempSync(join(tmpdir(), 'migraciones-'));
  carpetas.push(carpeta);
  for (const [nombre, sql] of Object.entries(archivos)) writeFileSync(join(carpeta, nombre), sql);
  return carpeta;
}

afterEach(() => {
  for (const carpeta of carpetas.splice(0)) rmSync(carpeta, { recursive: true, force: true });
});

describe('leer las migraciones', () => {
  it('las ordena por número', () => {
    const carpeta = carpetaCon({ '010_c.sql': 'c', '002_b.sql': 'b', '001_a.sql': 'a' });
    expect(leerMigraciones(carpeta).map((m) => m.version)).toEqual([1, 2, 10]);
  });

  it('un nombre mal escrito detiene todo, no se ignora', () => {
    expect(() => leerMigraciones(carpetaCon({ '1_corta.sql': '' }))).toThrow(/nombre inválido/);
    expect(() => leerMigraciones(carpetaCon({ '001_Mayus.sql': '' }))).toThrow(/nombre inválido/);
  });

  it('dos archivos con el mismo número detienen todo', () => {
    const carpeta = carpetaCon({ '007_a.sql': 'a', '007_b.sql': 'b' });
    expect(() => leerMigraciones(carpeta)).toThrow(/comparten el número 007/);
  });
});

describe('la huella', () => {
  it('cambia con una sola letra', () => {
    expect(huellaDe('select 1;')).not.toBe(huellaDe('select 2;'));
  });

  it('no cambia por el final de línea de Windows ni por espacio al final', () => {
    expect(huellaDe('a (\r\n b\r\n);\r\n\r\n')).toBe(huellaDe('a (\n b\n);\n'));
  });
});

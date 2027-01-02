import { expect, it } from 'vitest';

import { leerMigraciones } from './lectura.ts';
import { NECESARIAS, PUEDEN_FALTAR } from './necesarias.ts';
import { esNueva } from './plan.ts';

// Lee todas las migraciones del disco: con la computadora ocupada pasa de los 5 segundos de fábrica.
it('cada migración de este repo tiene su seña, y la seña sale de ella', { timeout: 60_000 }, () => {
  const nuevas = leerMigraciones().filter(({ version }) => esNueva(version));
  const todas = [...NECESARIAS, ...PUEDEN_FALTAR].toSorted((una, otra) => una.version - otra.version);
  expect(todas.map(({ version }) => version)).toEqual(nuevas.map(({ version }) => version));
  for (const { version, tabla, columna } of todas) {
    const sql = nuevas.find((una) => una.version === version)?.sql ?? '';
    if (columna === null) {
      expect(sql).toContain(`grant select, insert, update, delete on table public.${tabla} to morphiqpos_app;`);
      continue;
    }
    const deLaTabla = sql.split(/(?=alter table |create table |create index )/).filter((trozo) =>
      new RegExp(`^((alter|create) table public\\.|create index )${tabla}\\b`).test(trozo),
    );
    expect(deLaTabla.some((trozo) => new RegExp(`\\b${columna}\\b`).test(trozo)), String(version)).toBe(true);
  }
});

import { expect, it } from 'vitest';

import { leerMigraciones } from './lectura.ts';
import { NECESARIAS } from './necesarias.ts';
import { esNueva } from './plan.ts';

it('cada migración de este repo tiene su seña, y la seña sale de ella', () => {
  const nuevas = leerMigraciones().filter(({ version }) => esNueva(version));
  expect(NECESARIAS.map(({ version }) => version)).toEqual(nuevas.map(({ version }) => version));
  for (const { version, tabla, columna } of NECESARIAS) {
    const sql = nuevas.find((una) => una.version === version)?.sql ?? '';
    const deLaTabla = sql.split(/(?=alter table |create table )/).filter((trozo) =>
      new RegExp(`^(alter|create) table public\\.${tabla}\\b`).test(trozo),
    );
    expect(deLaTabla.some((trozo) => new RegExp(`\\b${columna}\\b`).test(trozo)), String(version)).toBe(true);
  }
});

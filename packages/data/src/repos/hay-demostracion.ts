import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';

/**
 * ¿Esta base ya tiene las tablas del modo automático (la 566)? Sin ellas ningún negocio es de demostración, y todo lo demás
 * trabaja igual: entrar, el equipo, los aparatos y los PIN pasan por aquí antes de nombrarlas.
 *
 * Cada proceso lo pregunta una vez. Si todavía no están, lo vuelve a ver cada tanto: al aplicarla se entera solo.
 */
const CADA_MS = 60_000;

let estan = false;
let siguienteVez = 0;

export async function hayDemostracion(db: Kysely<Esquema>): Promise<boolean> {
  if (estan || performance.now() < siguienteVez) return estan;
  const { rows } = await sql<{ estan: boolean }>`select to_regclass('public.demostracion') is not null as estan`.execute(db);
  estan = rows[0]?.estan === true;
  siguienteVez = performance.now() + CADA_MS;
  return estan;
}

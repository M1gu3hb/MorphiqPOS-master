import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';

/** ¿Esta base ya tiene la tabla de las imágenes (la 567)? Sin ella no se sube ninguna, y todo lo demás trabaja igual. */
const CADA_MS = 60_000;

let esta = false;
let siguienteVez = 0;

/** Cada proceso lo pregunta una vez. Si todavía no está, lo vuelve a ver cada tanto: al aplicarla se entera solo. */
export async function hayImagenes(db: Kysely<Esquema>): Promise<boolean> {
  if (esta || performance.now() < siguienteVez) return esta;
  const { rows } = await sql<{ esta: boolean }>`select to_regclass('public.imagenes') is not null as esta`.execute(db);
  esta = rows[0]?.esta === true;
  siguienteVez = performance.now() + CADA_MS;
  return esta;
}

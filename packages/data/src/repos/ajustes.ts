import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que cabe en un ajuste del negocio. */
export type Ajuste =
  | string
  | number
  | boolean
  | readonly Ajuste[]
  | { readonly [clave: string]: Ajuste | null };

/**
 * Cambia unos ajustes del negocio y deja los demás como estaban, también los que sólo entiende el motor
 * viejo. Nulo: lo quita, salvo en los de `nuloSeGuarda`, donde nulo es una respuesta y no la falta de una.
 */
export async function guardarAjustes(
  tx: Transaccion,
  organizacionId: string,
  cambios: Readonly<Record<string, Ajuste | null>>,
  nuloSeGuarda: readonly string[] = [],
): Promise<void> {
  const claves = Object.keys(cambios);
  const nuevos = JSON.stringify(
    Object.fromEntries(
      Object.entries(cambios).filter(([clave, valor]) => valor !== null || nuloSeGuarda.includes(clave)),
    ),
  );
  await sql`
    insert into configuracion as cf (organizacion_id, valores)
    values (${organizacionId}, ${nuevos}::jsonb)
    on conflict (organizacion_id) do update
       set version = cf.version + 1, valores = (cf.valores - ${claves}::text[]) || excluded.valores
  `.execute(tx);
}

/** El documento de ajustes del negocio, apartado hasta que esto termine. Nulo si nunca ha guardado nada. */
export async function leerValores(tx: Transaccion, organizacionId: string): Promise<unknown> {
  const fila = await tx
    .selectFrom('configuracion')
    .select('valores')
    .where('organizacion_id', '=', organizacionId)
    .forUpdate()
    .executeTakeFirst();
  return fila?.valores ?? null;
}

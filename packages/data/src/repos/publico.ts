import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que comparten las páginas de los clientes: la dirección de cada sucursal y el teléfono comprobado. */

export interface NegocioDelEnlace {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly zona: string;
}

/** De quién es esa dirección. Nulo: de nadie, o de alguien que ya no está. `slug`: el negocio que atiende este servidor. */
export async function leerDelEnlace(tx: Transaccion, slug: string, enlace: string): Promise<NegocioDelEnlace | null> {
  const fila = await tx
    .selectFrom('enlaces_publicos as e')
    .innerJoin('organizaciones as o', 'o.id', 'e.organizacion_id')
    .innerJoin('sucursales as s', 's.id', 'e.sucursal_id')
    .select([
      'o.id as organizacionId', 's.id as sucursalId', 'o.nombre', 's.direccion', 's.telefono', 'o.zona_horaria as zona',
    ])
    .where('e.enlace', '=', enlace)
    .where('o.slug', '=', slug)
    .where('o.activa', '=', true)
    .where('s.activa', '=', true)
    .executeTakeFirst();
  return fila ?? null;
}

/** El negocio con las señas de su primera sucursal, para lo que no es de una en particular. */
export async function leerNegocio(tx: Transaccion, organizacionId: string): Promise<NegocioDelEnlace | null> {
  const fila = await tx
    .selectFrom('organizaciones as o')
    .innerJoin('sucursales as s', 's.organizacion_id', 'o.id')
    .select([
      'o.id as organizacionId', 's.id as sucursalId', 'o.nombre', 's.direccion', 's.telefono', 'o.zona_horaria as zona',
    ])
    .where('o.id', '=', organizacionId)
    .where('o.activa', '=', true)
    .where('s.activa', '=', true)
    .orderBy('s.created_at')
    .orderBy('s.id')
    .limit(1)
    .executeTakeFirst();
  return fila ?? null;
}

export async function leerEnlace(tx: Transaccion, organizacionId: string, sucursalId: string): Promise<string | null> {
  const fila = await tx
    .selectFrom('enlaces_publicos')
    .select('enlace')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .orderBy('elegido_en', 'desc')
    .limit(1)
    .executeTakeFirst();
  return fila?.enlace ?? null;
}

/** Falso: ya es, o fue, de alguien más. Uno que esa sucursal ya había tenido vuelve a ser el suyo. */
export async function ponerEnlace(
  tx: Transaccion,
  { organizacionId, sucursalId, empleadoId, enlace, ahora }: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly empleadoId: string;
    readonly enlace: string;
    readonly ahora: Date;
  },
): Promise<boolean> {
  const fila = await tx
    .insertInto('enlaces_publicos')
    .values({
      enlace, organizacion_id: organizacionId, sucursal_id: sucursalId, empleado_id: empleadoId, elegido_en: ahora,
    })
    .onConflict((ya) =>
      ya
        .column('enlace')
        .doUpdateSet({ elegido_en: ahora, empleado_id: empleadoId })
        .where('enlaces_publicos.organizacion_id', '=', organizacionId)
        .where('enlaces_publicos.sucursal_id', '=', sucursalId),
    )
    .returning('enlace')
    .executeTakeFirst();
  return fila !== undefined;
}

export interface EnvioGuardado {
  readonly id: string;
  readonly termina: string;
  readonly venceEn: Date;
  readonly mandado: Date;
}

/** El que ya salió con esa misma petición. Nulo: ninguno, o no se pudo mandar. */
export async function envioDe(
  tx: Transaccion,
  organizacionId: string,
  intentoHuella: string,
): Promise<EnvioGuardado | null> {
  const fila = await tx
    .selectFrom('telefono_codigos')
    .select(['id', 'termina', 'vence_en as venceEn', 'created_at as mandado'])
    .where('organizacion_id', '=', organizacionId)
    .where('intento_huella', '=', intentoHuella)
    .executeTakeFirst();
  return fila ?? null;
}

/** Guarda el código nuevo y mata los de antes de ese teléfono: sólo sirve el último. */
export async function guardarCodigo(
  tx: Transaccion,
  organizacionId: string,
  { id, telefono, telefonoHuella, codigoHuella, intentoHuella, venceEn, ahora }: {
    readonly id: string;
    readonly telefono: string;
    readonly telefonoHuella: string;
    readonly codigoHuella: string;
    readonly intentoHuella: string;
    readonly venceEn: Date;
    readonly ahora: Date;
  },
): Promise<void> {
  await tx
    .updateTable('telefono_codigos')
    .set({ muerto_en: ahora, telefono: null })
    .where('organizacion_id', '=', organizacionId)
    .where('telefono_huella', '=', telefonoHuella)
    .where('usado_en', 'is', null)
    .where('muerto_en', 'is', null)
    .execute();
  await tx
    .insertInto('telefono_codigos')
    .values({
      id,
      organizacion_id: organizacionId,
      telefono_huella: telefonoHuella,
      telefono,
      codigo_huella: codigoHuella,
      intento_huella: intentoHuella,
      termina: telefono.slice(-2),
      vence_en: venceEn,
      created_at: ahora,
    })
    .execute();
}

/** Cuántos se han mandado en ese negocio desde entonces. */
export async function codigosDesde(tx: Transaccion, organizacionId: string, desde: Date): Promise<number> {
  const { rows } = await sql<{ cuantos: number }>`
    select count(*)::int as cuantos from telefono_codigos
     where organizacion_id = ${organizacionId} and created_at >= ${desde}
  `.execute(tx);
  return rows[0]?.cuantos ?? 0;
}

/** No se pudo mandar: ese código no sirve, y la misma petición puede volver a intentarlo. */
export async function matarCodigo(tx: Transaccion, codigoId: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('telefono_codigos')
    .set({ muerto_en: ahora, telefono: null, intento_huella: sql<string>`encode(sha256(id::text::bytea), 'hex')` })
    .where('id', '=', codigoId)
    .execute();
}

/**
 * Gasta un intento y contesta con qué comparar. Contar y leer es una sola sentencia: con cien peticiones a la vez
 * también son cinco. Nulo: no existe, venció, ya se usó, murió o se gastaron.
 */
export async function gastarIntento(
  tx: Transaccion,
  organizacionId: string,
  codigoId: string,
  { intentos, ahora }: { readonly intentos: number; readonly ahora: Date },
): Promise<{ readonly codigoHuella: string; readonly quedan: number } | null> {
  const fila = await tx
    .updateTable('telefono_codigos')
    .set({ intentos: sql<number>`intentos + 1` })
    .where('id', '=', codigoId)
    .where('organizacion_id', '=', organizacionId)
    .where('usado_en', 'is', null)
    .where('muerto_en', 'is', null)
    .where('vence_en', '>', ahora)
    .where('intentos', '<', intentos)
    .returning(['codigo_huella as codigoHuella', 'intentos'])
    .executeTakeFirst();
  return fila === undefined ? null : { codigoHuella: fila.codigoHuella, quedan: intentos - fila.intentos };
}

/** Lo usa una vez y contesta de qué teléfono era. Nulo: otra petición lo usó antes. */
export async function usarCodigo(tx: Transaccion, codigoId: string, ahora: Date): Promise<string | null> {
  const { rows } = await sql<{ telefono: string | null }>`
    with suyo as (
      select id, telefono from telefono_codigos where id = ${codigoId} and usado_en is null and muerto_en is null for update
    )
    update telefono_codigos c set usado_en = ${ahora}, telefono = null from suyo where c.id = suyo.id returning suyo.telefono
  `.execute(tx);
  return rows[0]?.telefono ?? null;
}

export async function guardarAparato(
  tx: Transaccion,
  organizacionId: string,
  { llaveHuella, telefono, venceEn, ahora }: {
    readonly llaveHuella: string;
    readonly telefono: string;
    readonly venceEn: Date;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('telefono_aparatos')
    .values({
      organizacion_id: organizacionId, llave_huella: llaveHuella, telefono, vence_en: venceEn, created_at: ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Qué teléfono comprobó ese aparato en ese negocio. */
export async function leerAparato(
  tx: Transaccion,
  organizacionId: string,
  llaveHuella: string,
  ahora: Date,
): Promise<{ readonly id: string; readonly telefono: string } | null> {
  const fila = await tx
    .selectFrom('telefono_aparatos')
    .select(['id', 'telefono'])
    .where('organizacion_id', '=', organizacionId)
    .where('llave_huella', '=', llaveHuella)
    .where('vence_en', '>', ahora)
    .where('telefono', 'is not', null)
    .$narrowType<{ telefono: string }>()
    .executeTakeFirst();
  return fila ?? null;
}

export async function olvidarAparato(
  tx: Transaccion,
  organizacionId: string,
  llaveHuella: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('telefono_aparatos')
    .set({ olvidado_en: ahora, telefono: null })
    .where('organizacion_id', '=', organizacionId)
    .where('llave_huella', '=', llaveHuella)
    .where('olvidado_en', 'is', null)
    .execute();
}

/** Lo que quede de ese teléfono en ese negocio: su dueño pidió que se borre. */
export async function olvidarTelefono(
  tx: Transaccion,
  organizacionId: string,
  telefono: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('telefono_aparatos')
    .set({ olvidado_en: ahora, telefono: null })
    .where('organizacion_id', '=', organizacionId)
    .where('telefono', '=', telefono)
    .execute();
  await tx
    .updateTable('telefono_codigos')
    .set({ muerto_en: ahora, telefono: null })
    .where('organizacion_id', '=', organizacionId)
    .where('telefono', '=', telefono)
    .execute();
}

/** Quita los teléfonos que ya no hacen falta, unos cuantos cada vez. Son de todos los negocios: también tienen que estar vencidos para la base. */
export async function quitarTelefonosVencidos(tx: Transaccion, ahora: Date): Promise<void> {
  for (const tabla of ['telefono_codigos', 'telefono_aparatos'] as const) {
    await sql`
      update ${sql.table(tabla)} set telefono = null
       where id in (select id from ${sql.table(tabla)} where telefono is not null and vence_en <= least(${ahora}::timestamptz, now())
                     order by vence_en limit 50 for update skip locked)
    `.execute(tx);
  }
}

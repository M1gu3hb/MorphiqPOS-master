import { CONOCIDAS, huellaParaRegistrar, type Conocida } from './conocidas.ts';
import type { Migracion } from './lectura.ts';

/** Qué falta por aplicar, decidido sin tocar la base: del disco y de lo que la base dice tener. */

/**
 * Las migraciones de este repo van de la 500 a la 899. El motor viejo sigue vivo sobre la misma base y
 * numera desde la 205 y desde la 900, así que nunca chocan.
 */
const PRIMERA_NUEVA = 500;
const ULTIMA_NUEVA = 899;

export function esNueva(version: number): boolean {
  return version >= PRIMERA_NUEVA && version <= ULTIMA_NUEVA;
}

export interface Registrada {
  readonly version: number;
  readonly nombre: string;
  readonly hash: string;
}

export interface Pendiente {
  readonly migracion: Migracion;
  /** La que se anota en la base: en las limpias, la del archivo original. */
  readonly huella: string;
}

export interface Plan {
  readonly pendientes: readonly Pendiente[];
  /** Las omitidas que esta base no tiene anotadas: se anotan, no se aplican. */
  readonly porAnotar: readonly Conocida[];
  /** Las que se pidió dejar para después: siguen pendientes. */
  readonly dejadas: readonly Migracion[];
}

/** Compara y ordena. Si algo no cuadra con lo registrado, lanza y no se aplica nada. */
export function planear(
  enDisco: readonly Migracion[],
  registradas: readonly Registrada[],
  dejar: readonly number[] = [],
): Plan {
  const enLaBase = new Map(registradas.map((fila) => [fila.version, fila]));
  const conHuella = enDisco.map((migracion) => ({
    migracion,
    huella: huellaParaRegistrar(migracion),
  }));

  for (const { migracion, huella } of conHuella) {
    const fila = enLaBase.get(migracion.version);
    if (fila !== undefined && fila.hash !== huella) {
      throw new Error(
        `La migración ${migracion.archivo} cambió después de aplicarse: su huella no es la que ` +
          'tiene la base. No se edita una migración aplicada; se corrige con una nueva.',
      );
    }
  }

  const versiones = new Set(enDisco.map((migracion) => migracion.version));
  for (const fila of registradas) {
    if (versiones.has(fila.version)) continue;
    const conocida = CONOCIDAS.get(fila.version);
    if (conocida === undefined) {
      throw new Error(
        `La base tiene la migración ${String(fila.version)} («${fila.nombre}») y este repo no. ` +
          'Hay que traerla del motor viejo antes de seguir.',
      );
    }
    if (fila.hash !== conocida.huellaOriginal) {
      throw new Error(`La huella de la migración ${String(fila.version)} no es la conocida.`);
    }
  }

  const faltan = conHuella.filter(({ migracion }) => !enLaBase.has(migracion.version));
  for (const version of dejar) {
    if (!faltan.some(({ migracion }) => migracion.version === version)) {
      throw new Error(`La migración ${String(version)} no está pendiente: no hay nada que dejar.`);
    }
  }

  return {
    // Primero todo lo del motor viejo, la 900 incluida; lo nuevo va encima.
    pendientes: faltan
      .filter(({ migracion }) => !dejar.includes(migracion.version))
      .sort(
        ({ migracion: a }, { migracion: b }) =>
          Number(esNueva(a.version)) - Number(esNueva(b.version)) || a.version - b.version,
      ),
    porAnotar: [...CONOCIDAS.values()].filter(
      (conocida) => conocida.tipo === 'omitida' && !enLaBase.has(conocida.version),
    ),
    dejadas: faltan
      .map(({ migracion }) => migracion)
      .filter((migracion) => dejar.includes(migracion.version)),
  };
}

const EXTENSION_OPCIONAL = `
do $morphiqpos_pg_cron$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
  else
    raise notice 'pg_cron no está disponible: comandos_ejecutados se purga a mano.';
  end if;
end
$morphiqpos_pg_cron$;`;

const TAREA_OPCIONAL = `
do $morphiqpos_pg_cron$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule(
      'morphiqpos_retencion_comandos',
      '17 3 * * *',
      $trabajo$
        delete from public.comandos_ejecutados
        where created_at < now() - interval '90 days';
      $trabajo$
    );
  end if;
end
$morphiqpos_pg_cron$;`;

/** El SQL que se ejecuta: el del archivo, salvo la 053 donde el Postgres no trae `pg_cron`. */
export function prepararSql(migracion: Migracion): string {
  if (migracion.version !== 53) return migracion.sql;
  const portable = migracion.sql
    .replace(
      /create\s+extension\s+if\s+not\s+exists\s+pg_cron\s+with\s+schema\s+pg_catalog\s*;/i,
      () => EXTENSION_OPCIONAL,
    )
    .replace(/select\s+cron\.schedule\([\s\S]*?\$trabajo\$\s*\);/i, () => TAREA_OPCIONAL);
  if (!portable.includes(EXTENSION_OPCIONAL) || !portable.includes(TAREA_OPCIONAL)) {
    throw new Error('La migración 053 cambió de forma y ya no se sabe adaptar sin pg_cron.');
  }
  return portable;
}

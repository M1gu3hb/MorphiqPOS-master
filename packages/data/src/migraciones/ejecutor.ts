import type pg from 'pg';

import { leerMigraciones } from './lectura.ts';
import { esNueva, planear, prepararSql, type Registrada } from './plan.ts';

/**
 * Aplica las migraciones que faltan.
 *
 *   · Sólo hacia adelante: un error se corrige con otra migración, no editando una aplicada.
 *   · Todo o nada: la tanda entera va en una transacción, con su registro.
 *   · Una a la vez: un candado de la base hace esperar a quien migre al mismo tiempo.
 *
 * Lo del motor viejo se anota en su tabla de siempre. Lo nuevo va en una aparte, porque el ejecutor
 * viejo se niega a trabajar si en la suya ve una versión que no conoce.
 *
 * Usa el cliente de `pg` y no Kysely: un archivo trae decenas de sentencias y Kysely manda una por vez.
 */

const TABLAS = `
  create table if not exists public._migraciones (
    version      integer      primary key,
    nombre       text         not null,
    hash         text         not null,
    aplicada_en  timestamptz  not null default now(),
    duracion_ms  integer      not null
  );
  create table if not exists public._migraciones_nuevas (
    version      integer      primary key,
    nombre       text         not null,
    hash         text         not null,
    aplicada_en  timestamptz  not null default now(),
    duracion_ms  integer      not null
  );
  alter table public._migraciones_nuevas enable row level security;
`;

/** Un número cualquiera, siempre el mismo: identifica el candado «alguien está migrando». */
const CANDADO = 7_204_500;

export interface ResultadoMigracion {
  readonly aplicadas: readonly string[];
  /** Las que se anotaron como «conocida, no aplicada». */
  readonly anotadas: readonly string[];
  /** Las que se pidió dejar para después. */
  readonly dejadas: readonly string[];
  readonly yaEstaban: number;
  readonly ensayo: boolean;
}

/**
 * @param opciones.ensayo aplica toda la tanda y la deshace: comprueba el SQL contra la base real sin
 * dejar nada escrito.
 */
export async function migrar(
  cliente: pg.ClientBase,
  opciones: {
    readonly ensayo?: boolean;
    readonly carpeta?: string;
    readonly dejar?: readonly number[];
  } = {},
): Promise<ResultadoMigracion> {
  const ensayo = opciones.ensayo ?? false;
  const enDisco = leerMigraciones(opciones.carpeta);

  await cliente.query('begin');
  try {
    await cliente.query('select pg_advisory_xact_lock($1)', [CANDADO]);
    const registradas = await leerRegistro(cliente);
    const { pendientes, porAnotar, dejadas } = planear(enDisco, registradas, opciones.dejar);

    // Comprobar una base al día es sólo leer: el permiso para crear tablas hace falta de aquí en más.
    if (pendientes.length + porAnotar.length > 0) await cliente.query(TABLAS);

    for (const { version, nombre, huellaOriginal } of porAnotar) {
      await anotar(cliente, {
        version,
        nombre: `${nombre} (conocida, no aplicada)`,
        hash: huellaOriginal,
        duracion: 0,
      });
    }
    for (const { migracion, huella } of pendientes) {
      const inicio = performance.now();
      await cliente.query(prepararSql(migracion)).catch((error: unknown) => {
        throw new Error(`Falló ${migracion.archivo}: ${mensajeDe(error)}`, { cause: error });
      });
      await anotar(cliente, {
        version: migracion.version,
        nombre: migracion.nombre,
        hash: huella,
        duracion: Math.round(performance.now() - inicio),
      });
    }

    await cliente.query(ensayo ? 'rollback' : 'commit');
    return {
      aplicadas: pendientes.map(({ migracion }) => migracion.archivo),
      anotadas: porAnotar.map(({ nombre }) => nombre),
      dejadas: dejadas.map(({ archivo }) => archivo),
      yaEstaban: registradas.length,
      ensayo,
    };
  } catch (error) {
    await cliente.query('rollback');
    throw error;
  }
}

/** Lo anotado en las dos tablas. Si una no existe todavía, está vacía; un permiso negado sí falla. */
async function leerRegistro(cliente: pg.ClientBase): Promise<readonly Registrada[]> {
  const filas: Registrada[] = [];
  for (const tabla of ['public._migraciones', 'public._migraciones_nuevas']) {
    const existe = await cliente.query<{ existe: boolean }>(
      'select to_regclass($1) is not null as existe',
      [tabla],
    );
    if (existe.rows[0]?.existe !== true) continue;
    const { rows } = await cliente.query<Registrada>(`select version, nombre, hash from ${tabla}`);
    filas.push(...rows);
  }
  return filas;
}

async function anotar(
  cliente: pg.ClientBase,
  fila: Registrada & { readonly duracion: number },
): Promise<void> {
  const tabla = esNueva(fila.version) ? '_migraciones_nuevas' : '_migraciones';
  await cliente.query(
    `insert into public.${tabla} (version, nombre, hash, duracion_ms) values ($1, $2, $3, $4)`,
    [fila.version, fila.nombre, fila.hash, fila.duracion],
  );
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

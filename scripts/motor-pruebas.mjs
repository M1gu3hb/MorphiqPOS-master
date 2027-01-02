#!/usr/bin/env node
/**
 * Las pruebas del motor contra un Postgres de verdad: crea una base nueva en esta computadora, aplica
 * todas las migraciones desde cero, empaqueta el motor, corre las pruebas y borra la base.
 *
 * Migra el dueño, y las pruebas entran con el rol de la app: con el dueño no se ve si a una tabla le falta un permiso.
 * Al lado deja otra base sin las migraciones que pueden faltar: ahí se prueba que sin ellas todo lo demás trabaja igual.
 *
 *   node scripts/motor-pruebas.mjs                 todas
 *   node scripts/motor-pruebas.mjs entrar          sólo los archivos cuyo nombre lleva «entrar»
 *
 * MOTOR_PRUEBAS_SERVIDOR dice dónde crearla; por omisión, el Postgres desechable del puerto 55433.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

import { configuracionDe } from '../packages/data/src/cliente.ts';
import { elegirBase } from '../packages/data/src/guiones/base-local.ts';
import { migrar } from '../packages/data/src/migraciones/ejecutor.ts';
import { leerMigraciones } from '../packages/data/src/migraciones/lectura.ts';
import { PUEDEN_FALTAR } from '../packages/data/src/migraciones/necesarias.ts';
import { empaquetarMotor } from './motor-empaquetar.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const servidor = elegirBase(
  process.env.MOTOR_PRUEBAS_SERVIDOR ?? 'postgresql://postgres@127.0.0.1:55433/postgres',
);
const nombre = `motor_pruebas_${randomBytes(6).toString('hex')}`;
const sinLasQuePuedenFaltar = `${nombre}_sin`;
const url = new URL(servidor.cadena);
url.pathname = `/${nombre}`;
const cadena = url.href;

async function conCliente(donde, fn) {
  const cliente = new pg.Client(configuracionDe(donde));
  await cliente.connect();
  try {
    return await fn(cliente);
  } finally {
    await cliente.end();
  }
}

const ROL = 'morphiqpos_app';
/** Hasta la 499 los permisos se le dieron a mano a ese rol, todos de una vez. Desde ésta los da cada migración. */
const PRIMERA_CON_SUS_PERMISOS = 500;
const PUEDEN_ESPERAR = PUEDEN_FALTAR.map(({ version }) => version);

const enLaOtra = (cadenaDeUna) => {
  const otra = new URL(cadenaDeUna);
  otra.pathname = `/${sinLasQuePuedenFaltar}`;
  return otra.href;
};

/** Aplica todas menos las que pueden faltar, como en la base de verdad, y devuelve con quién entran las pruebas. */
async function migrarTodo(cliente) {
  const { rowCount } = await cliente.query('select 1 from pg_roles where rolname = $1 and rolcanlogin', [ROL]);
  if (rowCount === 0) {
    console.warn(`OJO: aquí no hay rol ${ROL}. Las pruebas entran como dueño y no ven si falta un permiso.`);
    const { aplicadas } = await migrar(cliente, { dejar: PUEDEN_ESPERAR });
    return { cuantas: aplicadas.length, conQuien: cadena };
  }
  const dejar = leerMigraciones().map((una) => una.version).filter((version) => version >= PRIMERA_CON_SUS_PERMISOS);
  const viejas = await migrar(cliente, { dejar });
  await cliente.query(`
    grant usage on schema public to ${ROL};
    grant select, insert, update, delete on all tables in schema public to ${ROL};
    grant usage, select on all sequences in schema public to ${ROL};
    revoke all privileges on table public._migraciones, public._migraciones_nuevas from ${ROL};
  `);
  const nuevas = await migrar(cliente, { dejar: PUEDEN_ESPERAR });
  const suya = new URL(cadena);
  suya.username = ROL;
  suya.password = '';
  return { cuantas: viejas.aplicadas.length + nuevas.aplicadas.length, conQuien: suya.href };
}

const correrPruebas = (conQuien) =>
  new Promise((listo, mal) => {
    const vitest = path.join(raiz, 'node_modules/vitest/vitest.mjs');
    const argumentos = [vitest, 'run', '--config', 'packages/app/integracion.config.ts', '--root', raiz];
    const hijo = spawn(process.execPath, [...argumentos, ...process.argv.slice(2)], {
      cwd: raiz,
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: conQuien, MOTOR_PRUEBAS_DUENO: cadena, MOTOR_PRUEBAS_SIN: enLaOtra(conQuien) },
    });
    hijo.on('error', mal);
    hijo.on('exit', (codigo) => listo(codigo ?? 1));
  });

await conCliente(servidor.cadena, (cliente) => cliente.query(`create database ${nombre}`));
try {
  const { cuantas, conQuien } = await conCliente(cadena, migrarTodo);
  await conCliente(servidor.cadena, (cliente) => cliente.query(`create database ${sinLasQuePuedenFaltar} template ${nombre}`));
  const { aplicadas } = await conCliente(cadena, (cliente) => migrar(cliente, {}));
  console.log(`Base nueva ${nombre}: ${cuantas + aplicadas.length} migraciones aplicadas.`);
  await empaquetarMotor();
  process.exitCode = await correrPruebas(conQuien);
} finally {
  await conCliente(servidor.cadena, async (cliente) => {
    await cliente.query(`drop database if exists ${sinLasQuePuedenFaltar} with (force)`);
    await cliente.query(`drop database ${nombre} with (force)`);
  });
}

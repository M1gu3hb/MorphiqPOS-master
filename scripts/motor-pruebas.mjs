#!/usr/bin/env node
/**
 * Las pruebas del motor contra un Postgres de verdad: crea una base nueva en esta computadora, aplica
 * todas las migraciones desde cero, empaqueta el motor, corre las pruebas y borra la base.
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
import { empaquetarMotor } from './motor-empaquetar.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const servidor = elegirBase(
  process.env.MOTOR_PRUEBAS_SERVIDOR ?? 'postgresql://postgres@127.0.0.1:55433/postgres',
);
const nombre = `motor_pruebas_${randomBytes(6).toString('hex')}`;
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

const correrPruebas = () =>
  new Promise((listo, mal) => {
    const vitest = path.join(raiz, 'node_modules/vitest/vitest.mjs');
    const argumentos = [vitest, 'run', '--config', 'packages/app/integracion.config.ts', '--root', raiz];
    const hijo = spawn(process.execPath, [...argumentos, ...process.argv.slice(2)], {
      cwd: raiz,
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: cadena },
    });
    hijo.on('error', mal);
    hijo.on('exit', (codigo) => listo(codigo ?? 1));
  });

await conCliente(servidor.cadena, (cliente) => cliente.query(`create database ${nombre}`));
try {
  const hecho = await conCliente(cadena, (cliente) => migrar(cliente, {}));
  console.log(`Base nueva ${nombre}: ${hecho.aplicadas.length} migraciones aplicadas.`);
  await empaquetarMotor();
  process.exitCode = await correrPruebas();
} finally {
  await conCliente(servidor.cadena, (cliente) =>
    cliente.query(`drop database ${nombre} with (force)`),
  );
}

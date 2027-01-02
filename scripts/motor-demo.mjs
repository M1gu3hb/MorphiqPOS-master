#!/usr/bin/env node
/**
 * Crea un restaurante de demostración nuevo en una base de ESTA computadora y enseña sus PIN una sola vez.
 *
 *   node scripts/motor-demo.mjs                            sólo lo crea (necesita PIN_PEPPER)
 *   node scripts/motor-demo.mjs -- node scripts/dev.mjs    lo crea y abre el sitio ya conectado a él
 *   node scripts/motor-demo.mjs --viva -- …                además le da su pareja, para el modo automático
 *
 * DATABASE_URL dice en qué base, con las migraciones ya aplicadas. Los PIN y las llaves que faltan se
 * generan aquí y no se guardan en ningún archivo: si se pierden, se crea otro negocio.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

import { sql } from 'kysely';

import { generarPines } from '../packages/app/src/demostracion/pines.ts';
import { crearNegocio } from '../packages/app/src/demostracion/negocio.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../packages/app/src/demostracion/restaurante.ts';
import { asignarPin } from '../packages/app/src/identidad/asignar-pin.ts';
import { cerrarDb, conTransaccion } from '../packages/data/src/index.ts';
import { elegirBase } from '../packages/data/src/guiones/base-local.ts';

/** Las que acepta la pantalla de entrada (LARGO_PIN en experiments/morphiqpos/src/data/personal.ts). */
const CIFRAS = 4;

const [comando, ...argumentos] = process.argv.slice(process.argv.indexOf('--') + 1);
const abre = process.argv.includes('--') && comando !== undefined;

try {
  // Sin permiso para otra base: esto nunca se corre fuera de aquí.
  const base = elegirBase(process.env.DATABASE_URL);
  if (process.env.PIN_PEPPER === undefined && !abre) {
    throw new Error('Falta PIN_PEPPER: sin la misma llave en el servidor, los PIN no abrirían.');
  }
  const llave = () => randomBytes(32).toString('base64url');
  const entorno = {
    ...process.env,
    PIN_PEPPER: process.env.PIN_PEPPER ?? llave(),
    SESSION_SECRET: process.env.SESSION_SECRET ?? llave(),
    APP_URL: process.env.APP_URL ?? `http://localhost:${process.env.PORT ?? '4321'}`,
    ORGANIZACION: `demo-${randomBytes(4).toString('hex')}`,
  };

  const { organizacionId, equipo } = await conTransaccion((tx) =>
    crearNegocio(tx, { ...RESTAURANTE_DE_DEMOSTRACION, slug: entorno.ORGANIZACION }),
  );
  const pines = generarPines(equipo.length, CIFRAS);
  for (const [i, { identidadId }] of equipo.entries()) {
    await asignarPin({ organizacionId, identidadId, pin: pines[i] }, entorno.PIN_PEPPER);
  }
  // Marcarlo es del dueño de la base, y ninguna acción de la app lo hace. Aquí se puede: es una base de esta computadora.
  const conPareja = process.argv.slice(2, abre ? process.argv.indexOf('--') : undefined).includes('--viva');
  if (conPareja) {
    await conTransaccion((tx) => sql`select public.unir_demostracion(${entorno.ORGANIZACION}, ${`${entorno.ORGANIZACION}-a-mano`})`.execute(tx));
  }
  await cerrarDb();

  console.log(`Negocio nuevo en ${base.nombre}: ORGANIZACION=${entorno.ORGANIZACION}`);
  for (const [i, { nombre, rol }] of equipo.entries()) {
    console.log(`  ${pines[i]}  ${nombre} (${rol})`);
  }

  if (abre) {
    const hijo = spawn(comando === 'node' ? process.execPath : comando, argumentos, {
      stdio: 'inherit',
      env: entorno,
    });
    hijo.on('error', (error) => console.error(`No se pudo abrir: ${error.message}`));
    hijo.on('exit', (codigo) => (process.exitCode = codigo ?? 1));
  }
} catch (error) {
  await cerrarDb();
  console.error(`No se creó: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}

// Llena el negocio de prueba como si llevara tres semanas abierto, para enseñarlo. Sólo el que se llama `prueba-restaurante`:
// con cualquier otro se niega. Recibe la conexión y los secretos por el ambiente, los mismos del motor.
//
//   node scripts/expo.mjs --ensayo                 dice qué haría, sin escribir nada
//   node scripts/expo.mjs                          lo llena para hoy; si ya se había empezado, sigue donde iba
//   node scripts/expo.mjs --para 2027-01-08        lo llena para ese día: se corre la víspera, y otra vez esa mañana
//   node scripts/expo.mjs --de-nuevo --para …      antes lo vacía: pide una conexión que pueda borrar (DATABASE_URL_DUENO)
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import pg from 'pg';

import { llenar, NoSeLlena } from '../packages/app/src/demostracion/expo/expo.ts';
import { NoSalio } from '../packages/app/src/demostracion/expo/taller.ts';
import { ErrorDeEntorno, leerEntorno } from '../packages/app/src/entorno.ts';
import { configuracionDe } from '../packages/data/src/cliente.ts';
import { cerrarDb } from '../packages/data/src/index.ts';

const { values: pide } = parseArgs({
  options: {
    ensayo: { type: 'boolean', default: false },
    para: { type: 'string' },
    'de-nuevo': { type: 'boolean', default: false },
  },
});
const reloj = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const avisa = (texto) => console.log(`${reloj.format(new Date())}  ${texto}`);

/** Lo vacía el dueño de la base: la app no puede borrar, y así debe seguir. El guion se niega solo con cualquier otro negocio. */
async function vaciar(entorno) {
  if (entorno.organizacion !== 'prueba-restaurante') throw new NoSeLlena('Sólo se vacía el negocio de prueba.');
  const conexion = new pg.Client(configuracionDe(process.env.DATABASE_URL_DUENO ?? process.env.DATABASE_URL));
  await conexion.connect();
  try {
    const { rows } = await conexion.query("select has_table_privilege('operaciones', 'delete') as puede");
    if (!rows[0].puede) {
      throw new NoSeLlena('Esta conexión no puede borrar. Corre scripts/expo-vaciar.sql con el dueño de la base y después este guion sin --de-nuevo, o pon DATABASE_URL_DUENO.');
    }
    avisa('▸ Vaciar el negocio de prueba');
    await conexion.query(await readFile(new URL('./expo-vaciar.sql', import.meta.url), 'utf8'));
  } finally {
    await conexion.end();
  }
}

/** Dos corridas a la vez se estorban. El candado dura lo que esta conexión. */
async function soloUno() {
  const conexion = new pg.Client(configuracionDe(process.env.DATABASE_URL));
  conexion.on('error', () => undefined);
  await conexion.connect();
  await conexion.query('begin');
  const { rows } = await conexion.query("select pg_try_advisory_xact_lock(hashtext('guion-de-la-expo')) as es_mio");
  if (rows[0].es_mio) return () => conexion.end().catch(() => undefined);
  await conexion.end();
  throw new NoSeLlena('Ya hay otra corrida de este guion contra esta base. Espera a que termine; si se cortó, en unos minutos se suelta.');
}

let suelta = async () => undefined;
try {
  if (pide.para !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(pide.para) || Number.isNaN(Date.parse(pide.para)))) {
    throw new NoSeLlena('El día va así: --para 2027-01-08');
  }
  const entorno = leerEntorno(process.env);
  if (!pide.ensayo) suelta = await soloUno();
  if (pide['de-nuevo'] && pide.ensayo) avisa('Con --de-nuevo primero lo vaciaría: conserva carta, mesas, personas y PIN, aparatos y ajustes.');
  else if (pide['de-nuevo']) await vaciar(entorno);
  await llenar({ entorno, ahora: new Date(), para: pide.para ?? null, ensayo: pide.ensayo, avisa });
} catch (error) {
  process.exitCode = 1;
  const esperado = error instanceof NoSeLlena || error instanceof NoSalio || error instanceof ErrorDeEntorno;
  console.error(esperado ? error.message : error);
  if (!(error instanceof NoSeLlena)) console.error('Se puede correr otra vez: sigue donde se quedó, sin repetir lo que ya está.');
} finally {
  await suelta();
  await cerrarDb();
}

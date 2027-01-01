// Llena el negocio de prueba como si llevara tres semanas abierto, para enseñarlo. Sólo el que se llama `prueba-restaurante`:
// con cualquier otro se niega. Recibe la conexión y los secretos por el ambiente, los mismos del motor.
//
//   node scripts/expo.mjs --ensayo                 dice qué haría, sin escribir nada
//   node scripts/expo.mjs                          lo llena para hoy; si ya se había empezado, sigue donde iba
//   node scripts/expo.mjs --para 2027-01-08        lo llena para ese día: se corre la víspera, y otra vez esa mañana
//   node scripts/expo.mjs --todo-el-dia            el día de la visita: lo pone al día cada minuto y se detiene solo a las 22:40
//   node scripts/expo.mjs --de-nuevo --para …      antes lo vacía: pide una conexión que pueda borrar (DATABASE_URL_DUENO)
import { appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setTimeout as espera } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import pg from 'pg';

import { darUnaVuelta, llenar } from '../packages/app/src/demostracion/expo/expo.ts';
import { NoSalio, NoSeLlena } from '../packages/app/src/demostracion/expo/taller.ts';
import { HayOtra, todoElDia } from '../packages/app/src/demostracion/expo/todo-el-dia.ts';
import { ErrorDeEntorno, leerEntorno } from '../packages/app/src/entorno.ts';
import { configuracionDe } from '../packages/data/src/cliente.ts';
import { cerrarDb } from '../packages/data/src/index.ts';

const { values: pide } = parseArgs({
  options: {
    ensayo: { type: 'boolean', default: false },
    para: { type: 'string' },
    'de-nuevo': { type: 'boolean', default: false },
    'todo-el-dia': { type: 'boolean', default: false },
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

/** Una conexión aparte, sólo para `hacer`. Si se cae, lo dice la consulta que iba. */
async function conOtra(hacer) {
  const conexion = new pg.Client(configuracionDe(process.env.DATABASE_URL));
  conexion.on('error', () => undefined);
  try {
    await conexion.connect();
    return await hacer(conexion);
  } finally {
    await conexion.end().catch(() => undefined);
  }
}

/** La base suelta lo que se quedó a medias: callado este tiempo, también el candado. Mientras trabaja, da señales de vida. */
const CALLADO_A_LO_MAS = '40s';
const SENAL_CADA_MS = 10_000;

/** Dos corridas a la vez se estorban. El candado dura lo que esa conexión. */
const soloUno = (hacer) =>
  conOtra(async (conexion) => {
    await conexion.query('begin');
    const { rows } = await conexion.query(
      "select pg_try_advisory_xact_lock(hashtext('guion-de-la-expo')) as es_mio, set_config('idle_in_transaction_session_timeout', $1, true)",
      [CALLADO_A_LO_MAS],
    );
    if (!rows[0].es_mio) throw new HayOtra();
    const senales = setInterval(() => conexion.query('select 1').catch(() => undefined), SENAL_CADA_MS);
    try {
      return await hacer();
    } finally {
      clearInterval(senales);
    }
  });

const contesta = () =>
  conOtra((conexion) => conexion.query('select 1')).then(
    () => true,
    () => false,
  );

/** Lo técnico de las vueltas que fallan. Git no lo toma: acaba en `.log`. */
const DETALLE = fileURLToPath(new URL('../expo-detalle.log', import.meta.url));
function apunta(texto) {
  try {
    appendFileSync(DETALLE, `${new Date().toISOString()}  ${texto}\n`);
  } catch {
    // Sin ese archivo se pierde el detalle, no la vuelta: el aviso ya sale en la ventana.
  }
}

/** La primera vuelta cuenta todo lo que hace; las demás, una línea. */
async function repetir(entorno) {
  let yaSalioUna = false;
  avisa(`Si algo falla, lo técnico queda en ${DETALLE}`);
  // También lo que el motor anota de sus fallas.
  const enPantalla = console.error;
  console.error = apunta;
  await todoElDia({
    async vuelta(empieza) {
      const quedo = await soloUno(() => darUnaVuelta({ entorno, ahora: empieza, para: pide.para ?? null, avisa: yaSalioUna ? () => undefined : avisa }));
      yaSalioUna = true;
      return quedo;
    },
    contesta,
    ahora: () => new Date(),
    espera,
    avisa,
    apunta,
    noTieneCaso: (error) => error instanceof NoSeLlena,
  }).finally(() => (console.error = enPantalla));
}

try {
  if (pide.para !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(pide.para) || Number.isNaN(Date.parse(pide.para)))) {
    throw new NoSeLlena('El día va así: --para 2027-01-08');
  }
  const entorno = leerEntorno(process.env);
  if (pide.ensayo && pide['todo-el-dia']) throw new NoSeLlena('--ensayo y --todo-el-dia no van juntos.');
  if (pide['de-nuevo'] && pide.ensayo) avisa('Con --de-nuevo primero lo vaciaría: conserva carta, mesas, personas y PIN, aparatos y ajustes.');
  else if (pide['de-nuevo']) await soloUno(() => vaciar(entorno));
  const unaVez = () => llenar({ entorno, ahora: new Date(), para: pide.para ?? null, ensayo: pide.ensayo, avisa });
  if (pide['todo-el-dia']) await repetir(entorno);
  else await (pide.ensayo ? unaVez() : soloUno(unaVez));
} catch (error) {
  process.exitCode = 1;
  const esperado = [NoSeLlena, NoSalio, ErrorDeEntorno, HayOtra].some((Clase) => error instanceof Clase);
  console.error(esperado ? error.message : error);
  if (!(error instanceof NoSeLlena || error instanceof HayOtra)) console.error('Se puede correr otra vez: sigue donde se quedó, sin repetir lo que ya está.');
} finally {
  await cerrarDb();
}

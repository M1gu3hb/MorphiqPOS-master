#!/usr/bin/env node
/**
 * Aplica las migraciones que faltan en la base de DATABASE_URL.
 *
 *   node scripts/motor-migrar.mjs                      aplica en una base de esta computadora
 *   node scripts/motor-migrar.mjs --ensayo             aplica todo y lo deshace
 *   node scripts/motor-migrar.mjs --servidor=<nombre>  permite UNA base de fuera, por su nombre exacto
 *   node scripts/motor-migrar.mjs --dejar=900          no aplica ésa: sigue pendiente para otro día
 */
import { parseArgs } from 'node:util';

import pg from 'pg';

import { configuracionDe } from '../packages/data/src/cliente.ts';
import { elegirBase } from '../packages/data/src/guiones/base-local.ts';
import { migrar } from '../packages/data/src/migraciones/ejecutor.ts';

const { values: opciones } = parseArgs({
  options: {
    ensayo: { type: 'boolean', default: false },
    servidor: { type: 'string' },
    dejar: { type: 'string', multiple: true, default: [] },
  },
});

let cliente;
try {
  const base = elegirBase(process.env.DATABASE_URL, opciones.servidor);
  console.log(`Base: ${base.nombre}${opciones.ensayo ? ' (ensayo: se deshace)' : ''}`);
  cliente = new pg.Client(configuracionDe(base.cadena));
  await cliente.connect();
  const hecho = await migrar(cliente, { ensayo: opciones.ensayo, dejar: opciones.dejar.map(Number) });
  for (const nombre of hecho.anotadas) console.log(`  anotada, no aplicada: ${nombre}`);
  for (const archivo of hecho.dejadas) console.log(`  PENDIENTE, se dejó fuera: ${archivo}`);
  console.log(
    `${opciones.ensayo ? 'Se aplicarían' : 'Aplicadas'}: ${hecho.aplicadas.length} · ` +
      `ya estaban: ${hecho.yaEstaban}`,
  );
  if (hecho.aplicadas.length > 0 && hecho.aplicadas.length < 20) {
    console.log(hecho.aplicadas.map((archivo) => `  ${archivo}`).join('\n'));
  }
} catch (error) {
  console.error(`No se migró: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await cliente?.end();
}

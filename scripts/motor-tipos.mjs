#!/usr/bin/env node
/** Escribe `packages/data/src/esquema.ts` desde una base local ya migrada (DATABASE_URL). */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

import { configuracionDe } from '../packages/data/src/cliente.ts';
import { elegirBase } from '../packages/data/src/guiones/base-local.ts';
import { armarEsquema, CONSULTA_DE_TIPOS } from '../packages/data/src/guiones/tipos.ts';

const DESTINO = fileURLToPath(new URL('../packages/data/src/esquema.ts', import.meta.url));

const cliente = new pg.Client(configuracionDe(elegirBase(process.env.DATABASE_URL).cadena));
await cliente.connect();
try {
  const { rows } = await cliente.query(CONSULTA_DE_TIPOS);
  const esquema = armarEsquema(rows[0]?.fuente);
  writeFileSync(DESTINO, esquema);
  console.log(`esquema.ts: ${(esquema.match(/^export interface /gm) ?? []).length - 1} tablas`);
} finally {
  await cliente.end();
}

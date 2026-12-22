#!/usr/bin/env node
/**
 * Junta el motor en un solo archivo para `api/motor/`: packages/app/dist/motor.mjs.
 *
 * Vercel no sabe seguir los `.ts` de `packages/`, y un archivo arranca más rápido que doscientos. Argon2id
 * se queda fuera porque es un programa compilado para cada sistema: se toma de `node_modules`.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function empaquetarMotor() {
  const inicio = Date.now();
  await build({
    entryPoints: [path.join(raiz, 'packages/app/src/index.ts')],
    outfile: path.join(raiz, 'packages/app/dist/motor.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    external: ['@node-rs/argon2', 'pg-native'],
    // `pg` pide sus piezas con `require`, que en un módulo no existe.
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
    logLevel: 'warning',
  });
  console.log(`✓ motor en ${Date.now() - inicio} ms`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await empaquetarMotor();

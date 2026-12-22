import { defineConfig } from 'vitest/config';

/** Las pruebas que necesitan una base. No se corren solas: usa `node scripts/motor-pruebas.mjs`. */
export default defineConfig({
  test: { include: ['packages/*/src/**/*.integracion.ts'], testTimeout: 20_000, maxWorkers: 2 },
});

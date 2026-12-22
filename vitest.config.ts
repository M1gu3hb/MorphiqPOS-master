import { defineConfig } from 'vitest/config'

// Las pruebas del motor. Las de la pantalla corren con `node --test` (experiments/morphiqpos/pruebas).
export default defineConfig({ test: { include: ['packages/*/src/**/*.test.ts'] } })

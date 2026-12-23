// Mientras la pantalla y el servidor tengan cada quien su lista de colores de caja y su moneda más chica, que sean las mismas.
// Se salta si packages/contracts todavía no las trae. Cuando la pantalla tome las de ahí, esta prueba se va.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const DEL_SERVIDOR = path.join(AQUI, '..', '..', '..', 'packages', 'contracts', 'src', 'pantalla')
let dir, suyo, mio
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'listas-'))
  const archivos = ['colores-de-caja.ts', 'caja.ts'].map((f) => path.join(DEL_SERVIDOR, f)).filter((f) => existsSync(f))
  const trae = async (nombre, contents) => {
    const outfile = path.join(dir, `${nombre}.mjs`)
    await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, logLevel: 'error' })
    return import(pathToFileURL(outfile).href)
  }
  suyo = await trae('suyo', archivos.map((f) => `export * from ${JSON.stringify(f)}`).join('\n'))
  mio = await trae('mio', `export { COLORES_DE_CAJA } from '~/data/cajas'; export { cuadra, DENOMINACIONES } from '~/data/caja'`)
})
after(() => rm(dir, { recursive: true, force: true }))

test('los colores de caja son los que guarda el servidor, en su orden', (t) => {
  if (!suyo.COLORES_DE_CAJA) return t.skip('packages/contracts todavía no trae los colores')
  assert.deepEqual([...mio.COLORES_DE_CAJA], Object.values(suyo.COLORES_DE_CAJA))
})

test('la moneda más chica es la misma, y cuadra lo mismo', (t) => {
  if (!suyo.MONEDA_MAS_CHICA_CENTAVOS) return t.skip('packages/contracts todavía no trae la moneda más chica')
  assert.equal(Math.min(...mio.DENOMINACIONES.map((d) => d.valor)) * 100, suyo.MONEDA_MAS_CHICA_CENTAVOS)
  for (let c = -60; c <= 60; c++) assert.equal(mio.cuadra(c / 100), suyo.cuadra(c), `${c} centavos`)
})

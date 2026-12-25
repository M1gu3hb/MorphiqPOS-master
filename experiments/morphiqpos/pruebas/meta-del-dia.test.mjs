// La tarjeta «Meta del día» no se contradice: si ya se cumplió, no dice que «va a llegar». Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
let dir, m
before(async () => {
  Object.assign(globalThis, { META: 0, document: nada, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'meta-'))
  const contents = `import { vivir } from 'react'; import Dia from '~/routes/dashboard'; export { DIAS } from '~/data/restaurante'; export const abrir = () => vivir(Dia, ['Meta'])`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos({ '~/site/negocio-vivo': "import { useNegocio as suyo } from 'de-verdad'; export const useNegocio = () => ({ ...suyo(), metaDia: globalThis.META })" })], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

/** Lo que dice la tarjeta con esa meta, en pesos. */
function dice(meta) {
  globalThis.META = meta * 100
  const tarjeta = piezas(m.abrir().arbol()).find((e) => piezas(e.props.children).some((x) => x.type === 'h2' && texto(x).includes('Meta del día')) && e.props.hueco)
  return texto(tarjeta).replace(/\s+/g, ' ')
}

test('antes de cumplirla dice cuánto falta y si va a llegar; ya cumplida, sólo en cuánto cierra', () => {
  const { venta, cierreEstimado } = m.DIAS.hoy
  assert.ok(cierreEstimado > venta)
  assert.match(dice(cierreEstimado), /Faltan .*Va a llegar con un cierre de/)
  assert.match(dice(cierreEstimado + 1), /Faltan .*No va a llegar con un cierre de/)
  for (const meta of [venta, venta - 1]) {
    assert.match(dice(meta), /Meta cumplida\s*Cierre estimado \$/)
    assert.doesNotMatch(dice(meta), /llegar|Faltan/)
  }
})

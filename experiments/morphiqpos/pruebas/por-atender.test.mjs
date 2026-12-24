// Día, «Por atender» (routes/piezas/por-atender.tsx): lo que espera a quien manda, bajo el titular. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
let dir, m, serie = 0
const cajon = new Map()
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.sessionStorage = globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k) }
  dir = await mkdtemp(path.join(os.tmpdir(), 'por-atender-'))
  const contents = `export { ponerCajaDeEjemplo } from '~/site/sesion'; export { POR_ACABARSE } from '~/data/insumos'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import { PorAtender } from '~/routes/piezas/por-atender'
    export const linea = () => renderToStaticMarkup(createElement(PorAtender))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  cajon.clear()
  await recarga()
})

const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')
/** Lo que dice cada aviso de la línea, en orden. */
const avisos = () => [...m.linea().matchAll(/<li>(.*?)<\/li>/gs)].map((l) => texto(l[1]).trim())

test('dice cuántas cajas hay abiertas y cuántos insumos se acaban', () => {
  const [cajas, insumos, ...mas] = avisos()
  assert.equal(cajas, '3 cajas abiertas')
  // El botón líquido repite su texto, letra por letra, para animarse.
  assert.ok(insumos.startsWith(`${m.POR_ACABARSE.length} insumos bajos`), insumos)
  assert.deepEqual(mas, [])
  assert.match(m.linea(), /<ul aria-label="Por atender"/)
})

test('las cajas llevan a Corte', () => {
  assert.match(m.linea(), /<a [^>]*href="[^"]*corte"/)
})

test('con la de aquí cerrada, sólo cuenta las que siguen abiertas', () => {
  m.ponerCajaDeEjemplo('cerrada')
  assert.equal(avisos()[0], '2 cajas abiertas')
})

test('el corte que se quedó sin hacer va primero y dice de qué caja y de cuándo', () => {
  m.ponerCajaDeEjemplo('ayer')
  assert.match(avisos()[0], /^Falta el corte de Barra, ayer$/)
  assert.doesNotMatch(avisos().join(' '), /abierta/)
})

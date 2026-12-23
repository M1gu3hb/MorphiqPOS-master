// La regla sin fin, sin pantalla: qué rayas se ven, qué tan de prisa va el dedo y qué metas se guardan. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
before(async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem: () => {}, removeItem: () => {} } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'regla-'))
  const contents = `export * from '~/ui/regla-escala'; export { Rastro } from '~/ui/inercia'; export { leerNegocio, META, NEGOCIO_DE_FABRICA } from '~/data/negocio'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC, '@': path.join(SRC, '..', '..', 'liquid', 'src') }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"test"' }, banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)});` }, logLevel: 'error', plugins: [{ name: 'crudo', setup(b) { b.onResolve({ filter: /^raw:|\?raw$/ }, (a) => ({ path: a.path, namespace: 'crudo' })); b.onLoad({ filter: /.*/, namespace: 'crudo' }, () => ({ contents: 'export default ""' })) } }] })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

test('el dedo que se detuvo antes de soltar no avienta nada', () => {
  const r = new m.Rastro()
  r.empieza(0, 0)
  for (let t = 10; t <= 60; t += 10) r.pon(t, t * 2)
  assert.equal(Math.round(r.velocidad(60)), 2000)
  assert.equal(r.velocidad(400), 0)
})

test('dos avisos del dedo muy juntos no son prisa', () => {
  const r = new m.Rastro()
  r.empieza(0, 0)
  r.pon(200, 8)
  r.pon(209, 16)
  assert.ok(r.velocidad(209) > 800)
  assert.equal(r.velocidad(209, 40), 0)
  r.pon(260, 24)
  assert.ok(Math.abs(r.velocidad(260, 40)) < 300)
})

test('la regla: despacio, una raya es un paso; con prisa se aleja y ninguna raya se encima', () => {
  assert.equal(m.alejado(0), 1)
  assert.equal(m.alejado(-300), 1)
  assert.ok(m.alejado(1500) > 10 && m.alejado(1500) < 25)
  assert.equal(m.alejado(1e6), m.alejado(1e7), 'tiene un hasta aquí')
  for (const lejos of [1, 1.4, 2, 3.7, 9, 22, 60, 350, 9000]) {
    for (const x of [500, 65_000, 63_250, 250_000, 2_000_000, 99_999_999]) {
      const ve = m.rayas(x, 318, lejos, 500)
      assert.ok(ve.length <= 120, `${ve.length} rayas a ${lejos}`)
      assert.ok(ve.every((r) => r.valor >= 0), 'nada antes de cero')
      const claras = ve.filter((r) => r.ve > 0.9)
      for (let i = 1; i < claras.length; i++) assert.ok(claras[i].px - claras[i - 1].px > 5.5)
      const dicen = ve.filter((r) => r.rotulo > 0.01)
      assert.ok(dicen.length <= 9)
      for (let i = 1; i < dicen.length; i++) assert.ok(dicen[i].px - dicen[i - 1].px > 44, `rótulos encimados a ${lejos}`)
    }
  }
  for (const ancho of [164, 172, 196, 248, 318]) {
    const cerca = m.rayas(65_000, ancho, 1, 500).filter((r) => r.rotulo > 0.5).map((r) => r.valor)
    assert.ok([60_000, 65_000, 70_000].every((v) => cerca.includes(v)), `a ${ancho} px se lee uno a cada lado: ${cerca}`)
  }
})

test('la meta ya no tiene tope: se guarda y se vuelve a leer igual', () => {
  for (const pesos of [1, 500, 5_000, 63_250, 250_000, 2_000_000, 99_999_999]) assert.equal(m.leerNegocio({ metaDia: pesos * 100 }).metaDia, pesos * 100)
  assert.equal(m.leerNegocio({ metaDia: 0 }).metaDia, m.META.min, 'nunca cero: se dividiría entre nada')
  assert.equal(m.leerNegocio({ metaDia: '65000' }).metaDia, m.NEGOCIO_DE_FABRICA.metaDia)
})

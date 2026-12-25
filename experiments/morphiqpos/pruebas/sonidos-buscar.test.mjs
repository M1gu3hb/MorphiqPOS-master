// ELEGIR ENTRE TODOS LOS SONIDOS (P11): los que le quedan a un momento, el buscador y la forma que se dibuja. `npm test`.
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
  globalThis.document = globalThis.window = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'getAttribute' ? () => null : globalThis.window), apply: () => globalThis.window, set: () => true })
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'buscar-'))
  const contents = `export * from '~/sonido/buscar'; export { ESTANTES, BIBLIOTECA } from '~/sonido/biblioteca'; export { sonidosDe, FAMILIA_IDS } from '~/sonido/mapa'; export { MOMENTO_IDS } from '~/momentos'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

test('a cada momento se le ofrecen primero los suyos: el de la familia puesta adelante, y uno de cada familia', () => {
  for (const id of m.MOMENTO_IDS) {
    for (const f of m.FAMILIA_IDS) {
      const van = m.leQuedan(id, f)
      assert.equal(van[0], m.sonidosDe(f)[id].receta, `${id} · ${f}`)
      assert.equal(new Set(van).size, van.length, `${id}: sin repetir`)
      for (const g of m.FAMILIA_IDS) assert.ok(van.includes(m.sonidosDe(g)[id].receta), `${id}: falta el de ${g}`)
      assert.ok(van.length <= 16, `${id}: ${van.length}`)
    }
  }
})
test('se busca por su nombre, por cómo suena, por su familia y por para qué sirve, sin acentos', () => {
  const halla = (q) => m.buscarSonidos(q).flatMap((e) => e.recetas)
  assert.deepEqual(halla('gotita').slice(0, 2), ['gotita', 'gotitaAbajo'])
  assert.ok(halla('IMAN').includes('iman'), 'sin acento')
  assert.ok(halla('campana').includes('timbre'), 'por cómo suena')
  assert.deepEqual([...halla('lanzamiento')].sort(), [...m.ESTANTES.lanzamiento].sort(), 'por su familia')
  for (const f of m.FAMILIA_IDS) assert.ok(halla('cobro').includes(m.sonidosDe(f).cobro.receta), `el del cobro de ${f}`)
  assert.deepEqual(halla('zzz'), [])
  assert.deepEqual(halla('gota xilofono'), [], 'tienen que estar todas las palabras')
})
test('los nombres van en español, cortos y sin repetirse; con el de su biblioteca también se encuentran', () => {
  const todos = Object.entries(m.BIBLIOTECA), halla = (q) => m.buscarSonidos(q).flatMap((e) => e.recetas)
  assert.equal(new Set(todos.map(([, b]) => b.nombre.toLowerCase())).size, todos.length)
  for (const [r, b] of todos) assert.ok(b.nombre.length <= 18, `${r}: ${b.nombre}`)
  // Los nombres propios se quedan: los de Cine y Halo, que ya es español.
  const suyo = (f) => m.ESTANTES[f].filter((r) => !('original' in m.BIBLIOTECA[r])).map((r) => m.BIBLIOTECA[r].nombre)
  assert.deepEqual([suyo('seda'), suyo('soundLab')], [[], ['Halo']])
  assert.deepEqual(suyo('cine'), ['Ariel', 'Carme', 'Ceres', 'Elara', 'Europa', 'Iapetus', 'Io', 'Rhea', 'Salacia', 'Tethys', 'Titan'])
  for (const [r, b] of todos) if (b.original) assert.ok(halla(b.original).includes(r), `${r}: ${b.original}`)
  assert.equal(halla('transition up')[0], 'sndUp')
  assert.equal(halla('sello')[0], 'seal')
})
test('lo que se halla sigue en su estante, y sin escribir nada está todo', () => {
  const todo = m.buscarSonidos('  ')
  assert.deepEqual(todo.map((e) => e.familia), [...m.FAMILIA_IDS])
  assert.deepEqual(todo.flatMap((e) => e.recetas), m.FAMILIA_IDS.flatMap((f) => [...m.ESTANTES[f]]))
  for (const { familia, recetas } of m.buscarSonidos('toque')) for (const r of recetas) assert.ok(m.ESTANTES[familia].includes(r))
})
test('la forma del sonido: de 0 a 1, con lo más fuerte arriba y el silencio abajo', () => {
  const n = 4800, datos = Float32Array.from({ length: n }, (_, i) => (i < n / 2 ? 0.5 * Math.sin(i / 3) : 0))
  const f = m.formaDe({ length: n, numberOfChannels: 1, duration: 0.1, getChannelData: () => datos }, 40)
  assert.equal(f.length, 40)
  assert.ok(Math.max(...f) === 1 && f.slice(0, 18).every((v) => v > 0.7) && f.slice(22).every((v) => v === 0))
})

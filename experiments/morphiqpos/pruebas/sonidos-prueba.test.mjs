// OÍR PARA ELEGIR (P11): los sonidos van de uno en uno, y el que se pide calla al anterior. `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
// El motor y la biblioteca van de mentira: aquí sólo se prueba quién suena y quién se calla.
const DE_MENTIRA = {
  './biblioteca': 'export const receta = (r) => globalThis.trae(r)',
  './sound-lab/react-bits-sound': 'export const renderSound = async (de, afinado) => { globalThis.hechos.push([de, afinado]); return { de } }',
}
let dir, m, serie = 0, sonando
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'prueba-'))
  await build({
    entryPoints: [path.join(SRC, 'sonido/prueba.ts')], bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), logLevel: 'error',
    plugins: [{ name: 'mentira', setup(b) { b.onResolve({ filter: /^\.\// }, (a) => ({ path: a.path, namespace: 'mentira' })); b.onLoad({ filter: /.*/, namespace: 'mentira' }, (a) => ({ contents: DE_MENTIRA[a.path] })) } }],
  })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  sonando = []
  globalThis.hechos = []
  globalThis.trae = async (r) => r
  globalThis.AudioContext = class {
    sampleRate = 48000
    currentTime = 1
    state = 'running'
    destination = {}
    createBufferSource = () => {
      const s = { connect: (a) => a, start: () => sonando.push(s), stop: (t) => void (s.para = t) }
      return s
    }
    createGain = () => ({ gain: { value: 1, setTargetAtTime() {} }, connect: (a) => a })
  }
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
})
test('el segundo calla al primero, sin cortarlo de golpe', async () => {
  await m.tocarSolo('gota', {}, 1)
  assert.equal(sonando[0].para, undefined)
  await m.tocarSolo('pop', {}, 1)
  assert.equal(sonando.length, 2)
  assert.ok(sonando[0].para > 1 && sonando[0].para < 1.2)
  m.callar()
  assert.ok(sonando[1].para > 1)
})
test('si mientras se preparaba se pidió otro, el de antes ya no suena', async () => {
  const llega = {}
  globalThis.trae = (r) => new Promise((ya) => (llega[r] = () => ya(r)))
  const uno = m.tocarSolo('gota', {}, 1)
  const dos = m.tocarSolo('pop', {}, 1)
  llega.pop()
  assert.deepEqual(await dos, { de: 'pop' })
  llega.gota()
  assert.equal(await uno, null)
  assert.equal(sonando.length, 1)
})
test('cada uno se prepara una vez, y si no llegó se vuelve a pedir', async () => {
  globalThis.trae = async () => { throw new Error('sin red') }
  await assert.rejects(m.tocarSolo('gota', {}, 1))
  globalThis.trae = async (r) => r
  // La fuerza y la variación no cambian lo que se prepara.
  await m.tocarSolo('gota', { volume: -6, variation: 0.2 }, 1)
  await m.tocarSolo('gota', { volume: 0 }, 1)
  assert.equal(globalThis.hechos.length, 1)
  assert.equal(sonando.length, 2)
})

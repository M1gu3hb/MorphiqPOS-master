// EL AUDIO, DESPIERTO ANTES DEL PRIMER TOQUE (sonido/despierta.ts): con alguien ya dentro se prende, en un rato libre, el servicio de
// audio del navegador, para que el primer sonido no detenga la pantalla. No crea ni suena nada. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const gestor = { name: 'gestor', setup(b) {
  b.onResolve({ filter: /^\.\/gestor$/ }, () => ({ path: 'gestor', namespace: 'de-mentira' }))
  b.onLoad({ filter: /.*/, namespace: 'de-mentira' }, () => ({ contents: 'export const ganancia = () => globalThis.gana, sonidoDesbloqueado = () => globalThis.yaSuena' }))
} }
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'sonido', 'despierta.ts')], bundle: true, format: 'esm', write: false, plugins: [gestor] })
const { despertarAudio } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

mock.timers.enable({ apis: ['setTimeout'] })
let veces
beforeEach(() => {
  veces = 0
  globalThis.gana = 1
  globalThis.yaSuena = false
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { enumerateDevices: () => (veces++, Promise.reject(new Error('no se deja'))) } } })
})

test('espera a que la pantalla repose y lo prende una vez, aunque el navegador no conteste', () => {
  despertarAudio()
  mock.timers.tick(500)
  assert.equal(veces, 0)
  mock.timers.tick(5000)
  assert.equal(veces, 1)
})

test('no hace nada si ya sonó algo, si el aparato está en silencio, si se cerró o si el navegador no sabe', () => {
  globalThis.yaSuena = true
  despertarAudio()
  mock.timers.tick(5000)
  globalThis.yaSuena = false
  globalThis.gana = 0
  despertarAudio()
  mock.timers.tick(5000)
  globalThis.gana = 1
  despertarAudio()()
  mock.timers.tick(5000)
  assert.equal(veces, 0)
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} })
  despertarAudio()
  mock.timers.tick(5000)
})

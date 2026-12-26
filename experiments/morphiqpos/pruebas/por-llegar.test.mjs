// LO QUE ESTÁ POR LLEGAR (site/por-llegar.ts): el paso entre pantallas espera al 3D, pero sólo un momento. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'site', 'por-llegar.ts')], bundle: true, format: 'esm', write: false })
const { porLlegar, yaLlego, enPaso, trasElPaso } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
mock.timers.enable({ apis: ['setTimeout'] })
const turno = () => new Promise((f) => setImmediate(f))

test('espera a la última pieza y luego ya no espera a nadie', async () => {
  const [una, otra] = [porLlegar(), porLlegar()]
  let paso = false
  yaLlego(140).then(() => (paso = true))
  una()
  await turno()
  assert.equal(paso, false)
  otra()
  await turno()
  assert.equal(paso, true)
})

test('si tarda más que el tope, el paso sigue sin ella', async () => {
  const tarde = porLlegar()
  let paso = false
  yaLlego(140).then(() => (paso = true))
  mock.timers.tick(140)
  await turno()
  assert.equal(paso, true)
  tarde()
})

test('lo pesado empieza cuando las dos pantallas ya se cruzaron, aunque el cruce se corte', async () => {
  const dice = []
  trasElPaso().then(() => dice.push('sin cruce, ya'))
  await turno()
  let corta
  enPaso(new Promise((_, no) => (corta = no)))
  trasElPaso().then(() => dice.push('después del cruce'))
  await turno()
  assert.deepEqual(dice, ['sin cruce, ya'])
  corta(new Error('llegó otra'))
  await turno()
  assert.deepEqual(dice, ['sin cruce, ya', 'después del cruce'])
})

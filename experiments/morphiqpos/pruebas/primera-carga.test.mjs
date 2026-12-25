// LA PRIMERA CARGA: el vidrio tarda en compilarse la primera vez que un navegador lo ve, y la página no se detiene a esperarlo.
// `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const VIDRIO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'liquid', 'src', 'components', 'liquid-glass')
const { outputFiles } = await build({ entryPoints: [path.join(VIDRIO, 'engine.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent' })
const codigo = Buffer.from(outputFiles[0].text).toString('base64')

// Un navegador de mentira: lo justo para que el motor se arme, y con la cuenta de lo que se le pregunta a la tarjeta de video.
const [LISTO, ENLAZO] = [0x91b1, 0x8b82]
let compilado, preguntas, sabeDecir
const tarjeta = () =>
  new Proxy({ LINK_STATUS: ENLAZO, isContextLost: () => false }, {
    get: (gl, que) => {
      if (que in gl) return gl[que]
      if (que === 'getExtension') return (n) => (n === 'KHR_parallel_shader_compile' && sabeDecir ? { COMPLETION_STATUS_KHR: LISTO } : null)
      if (que === 'getProgramParameter') return (_, cual) => (preguntas.push(cual), cual === LISTO ? compilado : true)
      return typeof que === 'string' && que === que.toUpperCase() ? 1 : () => ({})
    },
  })
const lienzo = () => ({ width: 0, height: 0, style: {}, addEventListener() {}, getContext: (cual) => (cual === '2d' ? new Proxy({}, { get: () => () => ({ data: [0, 0, 0, 0] }), set: () => true }) : tarjeta()) })
const oye = { addEventListener() {}, removeEventListener() {} }
globalThis.window = Object.assign(globalThis, oye, { matchMedia: () => ({ matches: false, ...oye }), requestAnimationFrame: () => 0, cancelAnimationFrame() {} })
globalThis.document = { ...oye, createElement: lienzo, documentElement: { ...oye, style: {} }, body: { ...oye }, visibilityState: 'visible' }
for (const n of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) globalThis[n] = class { observe() {} disconnect() {} }

let vuelta = 0
const motor = () => import(`data:text/javascript;base64,${codigo}#${vuelta++}`)
mock.timers.enable({ apis: ['setTimeout'] })
beforeEach(() => ([compilado, preguntas, sabeDecir] = [false, [], true]))

test('mientras se compila nadie espera: no hay vidrio todavía y no se pregunta cómo salió', async () => {
  const m = await motor()
  m.prepareGlassEngine()
  for (let i = 0; i < 40; i++) assert.equal(m.getGlassEngine(), null)
  assert.equal(m.glassEngineOnItsWay(), true)
  assert.ok(preguntas.length <= 1, 'por muchos que lo pidan, sólo se pregunta de vez en cuando')
  for (let i = 0; i < 50; i++) mock.timers.tick(100)
  assert.equal(preguntas.includes(ENLAZO), false, 'preguntarlo antes de tiempo detiene la página')
})

test('cuando acaba, el motor se arma solo y se avisa una vez a quien lo esperaba', async () => {
  const m = await motor()
  let avisos = 0
  m.onGlassEngine(() => avisos++)
  assert.equal(m.getGlassEngine(), null)
  compilado = true
  mock.timers.tick(200)
  assert.equal(avisos, 1)
  assert.equal(m.glassEngineArrivals(), 1)
  assert.equal(m.glassEngineOnItsWay(), false)
  assert.ok(m.getGlassEngine())
  mock.timers.tick(5000)
  assert.equal(avisos, 1)
})

test('con muchos vidrios en la pantalla se avisa por partes, sin dejar a nadie fuera', async () => {
  const m = await motor()
  let avisos = 0
  for (let i = 0; i < 9; i++) m.onGlassEngine(() => avisos++)
  m.getGlassEngine()
  compilado = true
  mock.timers.tick(30)
  assert.ok(avisos > 0 && avisos < 9, `${avisos} de una vez`)
  for (let i = 0; i < 20; i++) mock.timers.tick(16)
  assert.equal(avisos, 9)
})

test('quien prepara el relevo se entera antes que los vidrios, con tiempo de que se pinte', async () => {
  const m = await motor()
  const orden = []
  m.onGlassEngine(() => orden.push('vidrio'))
  m.onGlassEngine(() => orden.push('relevo'), true)
  m.getGlassEngine()
  compilado = true
  mock.timers.tick(30)
  assert.deepEqual(orden, ['relevo'])
  mock.timers.tick(32)
  assert.deepEqual(orden, ['relevo'], 'dos cuadros para pintarse')
  mock.timers.tick(100)
  assert.deepEqual(orden, ['relevo', 'vidrio'])
})

test('si se preparó mientras se veía el PIN y ya acabó, está desde que se pide', async () => {
  const m = await motor()
  m.prepareGlassEngine()
  compilado = true
  assert.ok(m.getGlassEngine())
  assert.equal(m.glassEngineArrivals(), 0)
})

test('quien ya no está no recibe el aviso', async () => {
  const m = await motor()
  let avisos = 0
  m.onGlassEngine(() => avisos++)()
  m.getGlassEngine()
  compilado = true
  mock.timers.tick(100)
  assert.equal(avisos, 0)
})

test('si el navegador no sabe decir si ya acabó, el vidrio se espera como siempre', async () => {
  sabeDecir = false
  const m = await motor()
  assert.ok(m.getGlassEngine())
  assert.equal(m.glassEngineArrivals(), 0)
})

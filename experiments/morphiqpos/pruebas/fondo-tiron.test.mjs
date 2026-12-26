// EL FONDO NO BRINCA DE COLOR: al montar una pantalla la página se detiene un momento. Ese rato no cuenta para el color que va
// llegando; si contara, el fondo aparecería ya casi cambiado. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'fondo', 'malla.ts')], bundle: true, format: 'esm', write: false, tsconfigRaw: '{}', alias: { '~': SRC } })
const { crearMalla } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const NEGRO = { malla: Array(5).fill('#000000'), papel: '#000000' }
const BLANCO = { malla: Array(5).fill('#ffffff'), papel: '#ffffff' }
let reloj, pendiente, dicho, malla
/** Un cuadro a esa hora. */
const cuadro = (t) => {
  reloj = t
  const f = pendiente
  pendiente = null
  f?.(t)
}
const seguidos = (de, a) => {
  for (let t = de; t <= a; t += 16) cuadro(t)
}
beforeEach(() => {
  reloj = 1000
  pendiente = null
  dicho = {}
  Object.defineProperty(globalThis, 'performance', { value: { now: () => reloj }, configurable: true })
  globalThis.requestAnimationFrame = (f) => ((pendiente = f), 1)
  globalThis.cancelAnimationFrame = () => void (pendiente = null)
  globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
  // Una tarjeta de video de mentira: apunta lo último que se le dijo a cada medida.
  const gl = new Proxy({}, {
    get: (_, k) => {
      if (k === 'getUniformLocation') return (_p, n) => n
      if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true
      if (String(k).startsWith('uniform')) return (n, ...v) => void (dicho[n] = v[0]?.length === undefined ? v : [...v[0]])
      return k === String(k).toUpperCase() ? 1 : () => ({})
    },
  })
  malla = crearMalla({ clientWidth: 800, clientHeight: 600, width: 384, height: 288, getContext: () => gl, addEventListener() {}, removeEventListener() {} })
  malla.pintar(NEGRO)
  seguidos(1000, 1200)
})
const luz = () => dicho.uC[0]

test('después de un tirón el color nuevo empieza a llegar, no aparece casi puesto', () => {
  malla.pintar(BLANCO, 1100)
  cuadro(1800)
  assert.ok(luz() < 0.02, `va en ${luz()}`)
  seguidos(1816, 1816 + 550)
  assert.ok(luz() > 0.3 && luz() < 0.7, `a la mitad va en ${luz()}`)
  seguidos(2380, 2380 + 640)
  assert.equal(luz(), 1)
})

test('si crece desde donde se tocó, tampoco: el frente sale de ahí', () => {
  malla.pintar(BLANCO, 1100, { x: 0.5, y: 0.5 })
  cuadro(1800)
  assert.ok(dicho.uFrente[2] < 0.15, `el frente va en ${dicho.uFrente[2]}`)
})

test('un tirón a la mitad tampoco se salta lo que faltaba', () => {
  malla.pintar(BLANCO, 1100)
  seguidos(1208, 1208 + 400)
  const antes = luz()
  cuadro(2200)
  // Lo que avanza en dos cuadros del fondo, no en los 600 ms que pasaron.
  assert.ok(luz() - antes < 0.1, `de ${antes} a ${luz()}`)
})

test('sin tirones acaba a su hora', () => {
  malla.pintar(BLANCO, 1100)
  seguidos(1208, 1200 + 1060)
  assert.ok(luz() < 1)
  seguidos(2276, 2340)
  assert.equal(luz(), 1)
})

test('el velo de la entrada sigue con el reloj de siempre', () => {
  malla.velo(0, 0)
  seguidos(1216, 1300)
  malla.velo(1, 1000)
  cuadro(1800)
  assert.ok(dicho.uRev[0] > 0.3, `va en ${dicho.uRev[0]}`)
})

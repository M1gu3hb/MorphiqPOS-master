// CÓMO SE VEÍA EL 3D LA ÚLTIMA VEZ: al volver a una pantalla, el lugar de su 3D ya está ocupado desde el primer cuadro con lo
// mismo que se iba a dibujar. Si algo cambió, no se pone. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'ui', 'ultima.ts')], bundle: true, format: 'esm', write: false })
const { guardaUltima, olvidaUltimas, ponUltima } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

/** Un lienzo de mentira: cuánto mide en pantalla, cuánto dibujado y qué se le pintó. */
const lienzo = (w, h, dibujado = [w, h]) => {
  const l = { clientWidth: w, clientHeight: h, width: dibujado[0], height: dibujado[1], pintado: null }
  l.getContext = () => ({ drawImage: (de) => void (l.pintado = de) })
  return l
}
beforeEach(() => {
  globalThis.devicePixelRatio = 1
  olvidaUltimas()
})

test('al volver se pinta lo mismo que se dejó', () => {
  const antes = lienzo(800, 600)
  guardaUltima('mostrador|light', antes)
  const ahora = lienzo(800, 600, [300, 150])
  assert.equal(ponUltima('mostrador|light', ahora), true)
  assert.equal(ahora.pintado, antes)
  assert.deepEqual([ahora.width, ahora.height], [800, 600])
})

test('si cambió lo que enseña, el tema o el tamaño, no se pone: brincaría', () => {
  guardaUltima('mostrador|light', lienzo(800, 600))
  for (const [como, l] of [['mostrador|dark', lienzo(800, 600)], ['mostrador|light', lienzo(790, 600)], ['mostrador|light', lienzo(0, 0)]]) {
    assert.equal(ponUltima(como, l), false)
    assert.equal(l.pintado, null)
  }
})

test('un lienzo que nunca se dibujó no se guarda', () => {
  guardaUltima('fachada', lienzo(800, 600, [0, 0]))
  assert.equal(ponUltima('fachada', lienzo(800, 600)), false)
})

test('sólo se guardan las tres más recientes: cada una pesa lo que mide', () => {
  for (const c of ['a', 'b', 'c']) guardaUltima(c, lienzo(10, 10))
  guardaUltima('a', lienzo(10, 10))
  guardaUltima('d', lienzo(10, 10))
  assert.deepEqual(['a', 'b', 'c', 'd'].map((c) => ponUltima(c, lienzo(10, 10))), [true, false, true, true])
})

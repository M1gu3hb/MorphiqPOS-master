// EL VISTAZO DEL VIDRIO (liquid-glass/glance.ts): el vidrio necesita saber si cambió algo a su alrededor. Se lo pregunta a la tarjeta de
// video y sigue dibujando; la respuesta se recoge cuando ya está, sin detener la pantalla. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const KIT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'liquid', 'src', 'components', 'liquid-glass')
const { outputFiles } = await build({ entryPoints: [path.join(KIT, 'glance.ts')], bundle: true, format: 'esm', write: false })
const { askDrawn } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

mock.timers.enable({ apis: ['setTimeout'] })
/** Una tarjeta de mentira: apunta lo que se le pide y contesta cuando se le dice. */
const tarjeta = () => {
  const g = { lista: false, perdida: false, pinto: true, pedido: [] }
  return new Proxy(g, {
    get: (t, k) => {
      if (k in t) return t[k]
      if (/^[A-Z_0-9]+$/.test(String(k))) return k
      return (...a) => {
        t.pedido.push(k === 'getQueryParameter' ? a[1] : k)
        if (k === 'getQueryParameter') return a[1] === 'QUERY_RESULT_AVAILABLE' ? t.lista : t.pinto
        if (k === 'isContextLost') return t.perdida
        return { de: k }
      }
    },
  })
}
const pregunta = (gl) => {
  const dio = []
  const deja = askDrawn(gl, () => gl.drawArrays(), (v) => dio.push(v))
  return { dio, deja }
}

test('dibuja dentro de la pregunta y no recoge la respuesta hasta que está', () => {
  const gl = tarjeta()
  const { dio } = pregunta(gl)
  assert.deepEqual(gl.pedido, ['createQuery', 'beginQuery', 'drawArrays', 'endQuery'])
  mock.timers.tick(100)
  assert.ok(!gl.pedido.includes('QUERY_RESULT'))
  assert.deepEqual(dio, [])
  gl.lista = true
  mock.timers.tick(20)
  assert.deepEqual(dio, [true])
  assert.equal(gl.pedido.filter((k) => k === 'deleteQuery').length, 1)
})

test('si las dos fotos se ven igual, contesta que no', () => {
  const gl = tarjeta()
  gl.lista = true
  gl.pinto = false
  const { dio } = pregunta(gl)
  mock.timers.tick(20)
  assert.deepEqual(dio, [false])
})

test('si se deja de preguntar, no contesta y suelta lo que tomó', () => {
  const gl = tarjeta()
  const { dio, deja } = pregunta(gl)
  deja()
  gl.lista = true
  mock.timers.tick(200)
  assert.deepEqual(dio, [])
  assert.equal(gl.pedido.filter((k) => k === 'deleteQuery').length, 1)
})

test('si la tarjeta se pierde, contesta que no se supo', () => {
  const gl = tarjeta()
  const { dio } = pregunta(gl)
  gl.perdida = true
  mock.timers.tick(100)
  assert.deepEqual(dio, [null])
})

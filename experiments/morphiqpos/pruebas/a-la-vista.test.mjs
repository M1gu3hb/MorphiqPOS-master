// LAS CIFRAS QUE NADIE VE NO RUEDAN (ui/a-la-vista.ts): rodar una cifra obliga a medir la página varias veces; las que están fuera de la
// ventana cambian de golpe, y las que se ven ruedan como siempre. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'ui', 'a-la-vista.ts')], bundle: true, format: 'esm', write: false })
const trae = (n) => import(`data:text/javascript;base64,${Buffer.from(`${outputFiles[0].text}\n//${n}`).toString('base64')}`)

let ojos
beforeEach(() => {
  ojos = []
  globalThis.IntersectionObserver = class {
    vistos = new Set()
    constructor(f) {
      this.avisa = f
      ojos.push(this)
    }
    observe(e) {
      this.vistos.add(e)
    }
    unobserve(e) {
      this.vistos.delete(e)
    }
  }
})

test('cuenta como vista hasta saber lo contrario, y cambia con lo que diga el navegador', async () => {
  const { vigila, aLaVista } = await trae(1)
  const e = {}
  vigila(e)
  assert.equal(aLaVista(e), true)
  ojos[0].avisa([{ target: e, isIntersecting: false }])
  assert.equal(aLaVista(e), false)
  ojos[0].avisa([{ target: e, isIntersecting: true }])
  assert.equal(aLaVista(e), true)
})

test('un solo vigía para todas, y suelta la que se quita', async () => {
  const { vigila } = await trae(2)
  const [a, b] = [{}, {}]
  const deja = vigila(a)
  vigila(b)
  assert.equal(ojos.length, 1)
  deja()
  assert.deepEqual([...ojos[0].vistos], [b])
})

test('sin quien vigile, todo cuenta como visto', async () => {
  delete globalThis.IntersectionObserver
  const { vigila, aLaVista } = await trae(3)
  const e = {}
  vigila(e)
  assert.equal(aLaVista(e), true)
  assert.equal(aLaVista(null), true)
})

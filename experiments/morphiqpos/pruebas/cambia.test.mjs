// CAMBIAR DE OPCIÓN SIN CORTAR: lo que se quita se va después de cambiar, donde estaba, y sólo cuando toca. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { before, beforeEach, mock, test } from 'node:test'

import { build } from 'esbuild'

import { conGanchos, SRC } from './pantalla-viva.mjs'

let vivir, Prueba, antesDeCambiar
before(async () => {
  const contents = `import { useSeccion } from '~/ui/cambia'
    export { antesDeCambiar } from '~/ui/cambia'
    export { vivir } from 'react'
    export function Prueba() { useSeccion(globalThis.pieza); return null }`
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: SRC, loader: 'tsx' },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'node',
    jsx: 'automatic',
    tsconfig: path.join(SRC, '..', 'tsconfig.json'),
    banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)})` },
    plugins: [
      {
        name: 'falsos',
        setup(b) {
          b.onLoad({ filter: /site[\\/](router\.tsx|prefs\.ts)$/ }, () => ({ contents: 'export const rutaActual = () => globalThis.ruta, seMueve = () => true', loader: 'js' }))
        },
      },
      conGanchos(),
    ],
  })
  ;({ vivir, Prueba, antesDeCambiar } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`))
})

const caja = (x, y, width = 300, height = 200) => ({ left: x, top: y, width, height, right: x + width, bottom: y + height })
let nodo, padre, main, opacidad, acaba, ahora = 0
beforeEach(() => {
  ahora += 1000
  mock.method(performance, 'now', () => ahora)
  opacidad = 1
  globalThis.ruta = 'cajas'
  globalThis.innerHeight = 800
  globalThis.document = { visibilityState: 'visible', body: null }
  globalThis.getComputedStyle = () => ({ opacity: opacidad })
  globalThis.requestAnimationFrame = () => 0
  main = pieza('MAIN', null, caja(0, 0, 1000, 800))
  padre = pieza('DIV', main, caja(40, 100, 600, 400))
  nodo = pieza('DIV', padre, caja(40, 120))
  globalThis.pieza = { current: nodo }
})
function pieza(tagName, padre, donde) {
  const p = {
    tagName,
    donde,
    hijos: [],
    atributos: {},
    firstElementChild: null,
    clases: [],
    classList: { contains: (c) => p.clases.includes(c) },
    /** Sólo se le piden sus tarjetas. */
    querySelectorAll: () => p.hijos.flatMap((h) => [h, ...h.querySelectorAll()]).filter((h) => h.clases.includes('a-hueco')),
    parentElement: padre,
    get isConnected() {
      return p === main || !!p.parentElement?.isConnected
    },
    style: { props: {}, setProperty: (k, v) => void (p.style.props[k] = v) },
    setAttribute: (k, v) => void (p.atributos[k] = v),
    removeAttribute: (k) => void delete p.atributos[k],
    getBoundingClientRect: () => (p.style.position === 'absolute' ? caja(10, 20) : p.donde),
    getAnimations: () => [{ finished: new Promise((f) => (acaba = f)) }],
    append: (n) => ((n.parentElement = p), p.hijos.push(n)),
    remove: () => ((p.parentElement.hijos = p.parentElement.hijos.filter((x) => x !== p)), (p.parentElement = null)),
  }
  padre?.hijos.push(p)
  return p
}
const turno = () => new Promise((f) => setImmediate(f))
/** React avisa que se va, y luego quita la pieza (o el bloque que la llevaba). */
const seQuita = async (v, que = nodo) => {
  v.salir()
  que.remove()
  await turno()
}

test('cede su lugar: vuelve donde estaba, sin poderse tocar, y al terminar de irse ya no está', async () => {
  await seQuita(vivir(Prueba))
  assert.deepEqual(padre.hijos, [nodo])
  assert.ok('inert' in nodo.atributos && 'data-se-fue' in nodo.atributos)
  assert.equal(nodo.atributos['aria-hidden'], 'true')
  assert.deepEqual([nodo.style.left, nodo.style.top, nodo.style.width], ['30px', '100px', '300px'])
  acaba()
  await turno()
  assert.deepEqual(padre.hijos, [])
})

test('se va por el lado contrario al que llega lo nuevo, desde donde se veía antes de cambiar', async () => {
  const v = vivir(Prueba)
  antesDeCambiar(3)
  nodo.donde = caja(40, 500)
  await seQuita(v)
  assert.equal(nodo.style.props['--lado'], '1')
  assert.equal(nodo.style.top, '100px')
})

test('lo que llega con el cambio sabe de qué lado; lo que llega después, no', () => {
  antesDeCambiar(-2)
  vivir(Prueba)
  assert.equal(nodo.atributos['data-nueva'], 'de-lado')
  assert.equal(nodo.style.props['--lado'], '-1')
  ahora += 400
  nodo.atributos = {}
  vivir(Prueba)
  assert.equal('data-nueva' in nodo.atributos, false)
})

test('si se quitó el bloque que la llevaba, se va el bloque completo', async () => {
  const otra = pieza('DIV', padre, caja(40, 300))
  const v = vivir(Prueba)
  await seQuita(v, padre)
  assert.deepEqual(main.hijos, [padre])
  assert.deepEqual(padre.hijos, [nodo, otra])
  assert.ok('data-se-fue' in padre.atributos && !('data-se-fue' in nodo.atributos))
})

test('si se fue la pantalla entera, no vuelve nada', async () => {
  const v = vivir(Prueba)
  globalThis.ruta = 'configuracion'
  await seQuita(v)
  assert.deepEqual(padre.hijos, [])
})

test('si ya se había ido sola, o su lista la recogió, no se va dos veces', async () => {
  let v = vivir(Prueba)
  opacidad = 0
  await seQuita(v)
  assert.deepEqual(padre.hijos, [])
  opacidad = 1
  padre.append(nodo)
  v = vivir(Prueba)
  v.salir()
  await turno()
  assert.deepEqual(padre.hijos, [nodo])
  assert.equal('data-se-fue' in nodo.atributos, false)
})

test('la tarjeta que llega donde ya había otra conserva su vidrio; la que cae en otro lado entra como siempre', async () => {
  const deAntes = pieza('LI', nodo, caja(10, 20, 200, 170))
  deAntes.clases.push('a-hueco')
  const v = vivir(Prueba)
  antesDeCambiar(1)
  v.salir()
  nodo.remove()
  const nuevo = pieza('DIV', padre, caja(40, 120))
  const [encima, otra] = [pieza('LI', nuevo, caja(10, 21, 200, 182)), pieza('LI', nuevo, caja(230, 20, 200, 170))]
  for (const x of [encima, otra]) x.clases.push('a-hueco')
  globalThis.pieza = { current: nuevo }
  vivir(Prueba)
  await turno()
  assert.ok('data-releva' in encima.atributos)
  assert.ok(!('data-releva' in otra.atributos))
})

test('lo que ya estaba y no se movió no se releva, aunque caiga en el lugar de la que se quitó', async () => {
  nodo.clases.push('a-hueco')
  const vecina = pieza('DIV', padre, caja(10, 20))
  vecina.clases.push('a-hueco')
  await seQuita(vivir(Prueba))
  assert.ok(!('data-releva' in vecina.atributos))
})

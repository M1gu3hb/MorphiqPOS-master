// EN EL TELÉFONO, DEL RENGLÓN A SU TICKET: el papel llega ya hecho con el viaje, sin entrar otra vez por su cuenta, y se sabe hacia
// dónde va. Con un navegador de mentira. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const { outputFiles } = await build({
  entryPoints: [path.join(AQUI, '../src/routes/piezas/tickets-paso.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  platform: 'node',
  external: ['react'],
  plugins: [
    {
      name: 'falsos',
      setup(b) {
        b.onResolve({ filter: /^(~\/site\/prefs|react-dom)$/ }, (a) => ({ path: a.path, namespace: 'falso' }))
        b.onLoad({ filter: /./, namespace: 'falso' }, (a) => ({ contents: a.path === 'react-dom' ? 'export const flushSync = (f) => f()' : 'export const seMueve = () => globalThis.semueve', loader: 'js' }))
      },
    },
  ],
})
const { convertir } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

let paso, raiz, vista
/** Una animación: con fin se puede acabar; la que no acaba nunca truena, como en el navegador. */
const anima = (fin) => ({ acabada: false, effect: { getComputedTiming: () => ({ endTime: fin }) }, finish() { if (fin === Infinity) throw new Error('InvalidStateError'); this.acabada = true } })
const nodo = () => ({ style: { puestos: {}, setProperty(k, v) { this.puestos[k] = v }, removeProperty(k) { delete this.puestos[k] } } })
beforeEach(() => {
  globalThis.semueve = true
  globalThis.CSS = { escape: String }
  globalThis.scrollTo = (_, y) => (paso.alto = y)
  raiz = { puestos: {}, setAttribute(k, v) { this.puestos[k] = v }, removeAttribute(k) { delete this.puestos[k] } }
  paso = { propia: anima(300), dentro: anima(444), respira: anima(Infinity), renglon: nodo(), ticket: nodo() }
  const derecha = { getAnimations: (o) => (o?.subtree ? [paso.propia, paso.dentro, paso.respira] : [paso.propia]) }
  globalThis.document = {
    documentElement: raiz,
    querySelector: (q) => (q === '.ve-derecha' ? derecha : q === '.ve-ticket' ? paso.ticket : paso.renglon),
    startViewTransition(f) {
      f()
      let acaba
      vista = { ready: Promise.resolve(), finished: new Promise((ok) => (acaba = ok)), acaba: () => acaba() }
      return vista
    },
  }
})

test('el papel llega hecho: lo de adentro tampoco entra por su cuenta, y lo que no acaba se deja', () => {
  convertir('v1', true, () => (paso.puesto = true), 0)
  assert.ok(paso.puesto && paso.propia.acabada && paso.dentro.acabada)
  assert.equal(paso.respira.acabada, false)
})

test('dice hacia dónde va, y al terminar no deja nada', async () => {
  convertir('v1', true, () => {}, 0)
  assert.equal(raiz.puestos['data-ve-pasa'], 'abre')
  assert.equal(paso.ticket.style.puestos['view-transition-name'], 've-papel')
  vista.acaba()
  await new Promise((ok) => setImmediate(ok))
  assert.deepEqual([raiz.puestos, paso.ticket.style.puestos], [{}, {}])
  convertir('v1', false, () => {}, 480)
  assert.equal(raiz.puestos['data-ve-pasa'], 'vuelve')
  assert.equal(paso.alto, 480)
})

test('en calma, o donde el navegador no sabe, sólo cambia', () => {
  globalThis.semueve = false
  convertir('v1', true, () => (paso.puesto = true), 0)
  assert.ok(paso.puesto)
  assert.deepEqual(raiz.puestos, {})
})

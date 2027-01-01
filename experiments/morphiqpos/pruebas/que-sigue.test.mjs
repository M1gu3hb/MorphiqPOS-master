// «Qué sigue», en Mesas: una mesa sale una sola vez, con lo que más urge, y en el mismo renglón lo otro que hay que llevarle. Lo que va
// primero no esconde lo que sigue: con la comida lista también se ve que pidió la cuenta.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
/** Lo poco de la página que se lee al cargar. Escondida: nada se mueve. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar una pantalla en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
let dir, serie = 0
async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  if (!v.sesion().turno) v.abrirTurno(2000, 'Ana Prueba')
  return v
}
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'que-sigue-'))
  const contents = `export * from '~/site/sesion'; export { poner } from '~/site/datos/estado'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Mesas from '~/routes/mesas'
    export const pantalla = () => renderToStaticMarkup(createElement(Mesas))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'tsx' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** El renglón de esa mesa, entero. */
const renglones = (v, n) => [...v.pantalla().matchAll(/<li[^>]*>.*?<\/li>/gs)].map(([li]) => texto(li)).filter((li) => li.includes(`Mesa ${n}:`))
const cambia = (v, n, como) => v.poner({ ...v.sesion(), mesas: v.sesion().mesas.map((m) => (m.n === n ? { ...m, ...como } : { ...m, estado: 'libre', antes: undefined, llamada: undefined, cocina: undefined })), cocina: [] })
/** La única mesa con algo pendiente, con su comida en el pase. */
async function conComidaLista(como) {
  const v = await ventana()
  cambia(v, 5, { ...como, comensales: 2 })
  const antes = Date.now()
  v.poner({ ...v.sesion(), cocina: [{ id: 'c1', mesa: 5, mesero: 0, entro: antes - 600_000, llego: antes - 599_000, vista: antes - 500_000, salio: antes - 60_000, piezas: [{ id: 'c1-1', platillo: 'flan', cantidad: 1, detalle: '', hecha: true, estacion: 'fria' }] }] })
  assert.equal(v.sesion().mesas.find((m) => m.n === 5).cocina?.fase, 'listo')
  return v
}

const LISTA = 'Su comida está lista: llévala'
const CUENTA = 'Pidió la cuenta: llévasela'
/** Lo que dice el renglón de la mesa 5, en orden. Sale una sola vez. */
function dice(v, ...que) {
  const suyos = renglones(v, 5)
  assert.equal(suyos.length, 1, 'la mesa sale una sola vez')
  const donde = [LISTA, CUENTA, 'Llama al mesero', 'Ya tiene la cuenta', 'Su comanda no llegó a cocina', 'Espera su comida de más', 'No se sabe si pasó su tarjeta'].filter((uno) => suyos[0].includes(uno)).sort((a, b) => suyos[0].indexOf(a) - suyos[0].indexOf(b))
  assert.deepEqual(donde, que)
}

test('la comida lista y la cuenta pedida se ven las dos, en un solo renglón', async () => {
  dice(await conComidaLista({ estado: 'cuenta', cuentaHace: 3 }), LISTA, CUENTA)
})

test('con la cuenta ya en la mesa, también', async () => {
  dice(await conComidaLista({ estado: 'cobrar', cuentaHace: 3 }), LISTA, 'Ya tiene la cuenta')
})

test('si llama, no tapa ni la comida ni la cuenta', async () => {
  dice(await conComidaLista({ estado: 'llamando', antes: 'cuenta', llamada: { motivo: 'mesero', hace: 2 } }), 'Llama al mesero', LISTA, CUENTA)
})

test('con una sola cosa no se agrega nada, y al servir se queda la cuenta', async () => {
  const v = await conComidaLista({ estado: 'esperando' })
  dice(v, LISTA)
  const w = await conComidaLista({ estado: 'cuenta', cuentaHace: 3 })
  w.servirMesa(5)
  dice(w, CUENTA)
})

test('lo que no es llevarle su comida ni su cuenta no se agrega: la que llama y espera de más sólo dice que llama', async () => {
  const v = await ventana()
  cambia(v, 5, { estado: 'esperando', espera: 500, comensales: 2 })
  dice(v, 'Espera su comida de más')
  cambia(v, 5, { estado: 'llamando', antes: 'esperando', espera: 500, comensales: 2, llamada: { motivo: 'mesero', hace: 2 } })
  dice(v, 'Llama al mesero')
})

test('sin saberse si pasó su tarjeta, no dice que se le cobre', async () => {
  const v = await ventana()
  cambia(v, 5, { estado: 'cobrar', cuentaHace: 3, comensales: 2 })
  dice(v, 'Ya tiene la cuenta')
  v.poner({ ...v.sesion(), enTerminal: { 5: { vuelta: { fase: 'fallo', fallo: 'sinRespuesta', trabajo: { id: 't1' } }, toma: { cobro: { aPagar: 100 } } } } })
  dice(v, 'No se sabe si pasó su tarjeta')
})

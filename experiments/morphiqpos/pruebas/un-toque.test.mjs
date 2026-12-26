// Un toque en caja no se queda callado: el primero que le toca a un botón recién llegado siempre cuenta. Sólo el segundo golpe de un
// doble toque, en el mismo lugar, no es para el que quedó debajo. El gancho corre sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = JSON.stringify(createRequire(import.meta.url).resolve('react'))
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dentro de `montar`, los ganchos guardan lo suyo de un dibujo al otro; fuera, son los de React.
const GANCHOS = `import R from ${REACT}; export * from ${REACT}; export default R
  let yo = null
  const celda = (haz) => (yo.celdas[yo.i] ??= haz(), yo.celdas[yo.i++])
  export const useRef = (v) => (yo ? celda(() => ({ current: v })) : R.useRef(v))
  export const useLayoutEffect = (f, de) => { if (!yo) return R.useLayoutEffect(f, de); const k = celda(() => ({})); if (!k.de || de.some((x, i) => x !== k.de[i])) yo.luego.push(f); k.de = de }
  export function montar(gancho) {
    const este = { celdas: [], luego: [], i: 0 }
    return (...con) => { yo = este; yo.i = 0; const e = gancho(...con); yo = null; este.luego.splice(0).forEach((f) => f()); return e }
  }`
const conGanchos = {
  name: 'con-ganchos',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: GANCHOS, resolveDir: SRC }))
  },
}
let dir, m, ahora, oyen, relojes
const ACA = { clientX: 300, clientY: 470 }
before(async () => {
  globalThis.document = nada
  globalThis.window = new Proxy({ addEventListener: (que, f) => que === 'click' && oyen.add(f), removeEventListener: (_, f) => oyen.delete(f) }, { get: (t, k) => t[k] ?? nada })
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, requestAnimationFrame() {}, location: { pathname: '/cobrar', search: '', hash: '', href: 'http://localhost/cobrar' } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'un-toque-'))
  await build({ stdin: { contents: `export { montar } from 'react'; export { useSinSegundoToque } from '~/ui/hoja'`, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach((t) => {
  ahora = 5000
  oyen = new Set()
  relojes = []
  t.mock.method(performance, 'now', () => ahora)
  t.mock.method(globalThis, 'setTimeout', (f, ms) => relojes.push({ f, cuando: ahora + ms }))
})
/** Pasa el tiempo. `ocupada`: la máquina no alcanzó a atender los relojes. */
const pasan = (ms, ocupada = false) => {
  ahora += ms
  if (!ocupada) relojes = relojes.filter((r) => r.cuando > ahora || void r.f())
}
/** Un toque ahí. Dice si le llegó al botón. */
const toca = (anota, donde = ACA, cuando = ahora) => {
  let llega = true
  const e = { ...donde, timeStamp: cuando, preventDefault() {}, stopPropagation: () => (llega = false) }
  for (const f of [...oyen]) f(e)
  if (llega) anota(e)
  return llega
}

test('el primer toque al botón que acaba de llegar cuenta, aunque sea enseguida', () => {
  const pie = m.montar(m.useSinSegundoToque)
  toca(pie('elegir'))
  // El servidor tardó en contestar: el botón nuevo lleva 20 ms a la vista.
  pasan(400)
  const anota = pie('abierta')
  pasan(20)
  assert.equal(toca(anota), true)
})
test('si nadie tocó ahí para que llegara, también', () => {
  const pie = m.montar(m.useSinSegundoToque)
  pie('faltan')
  assert.equal(toca(pie('elegir')), true)
})
test('el segundo golpe de un doble toque no le llega, y el siguiente sí', () => {
  const pie = m.montar(m.useSinSegundoToque)
  toca(pie('elegir'))
  pasan(90)
  const anota = pie('abierta')
  pasan(80)
  assert.equal(toca(anota), false)
  pasan(250)
  assert.equal(toca(anota), true)
})
test('en otro lugar es otro toque', () => {
  const pie = m.montar(m.useSinSegundoToque)
  toca(pie('elegir'))
  const anota = pie('abierta')
  pasan(80)
  assert.equal(toca(anota, { clientX: ACA.clientX + 120, clientY: ACA.clientY }), true)
})
test('con la máquina ocupada cuenta cuándo se tocó: el toque nuevo no se pierde', () => {
  const pie = m.montar(m.useSinSegundoToque)
  toca(pie('elegir'))
  const anota = pie('abierta')
  pasan(900, true)
  assert.equal(toca(anota, ACA, ahora - 300), true)
})
test('en el mismo paso, dos botones seguidos cuentan los dos', () => {
  const pie = m.montar(m.useSinSegundoToque)
  toca(pie('elegir'))
  pasan(60)
  assert.equal(toca(pie('elegir')), true)
})
test('«Abrir caja» usa eso, y no se guarda ningún toque por su cuenta', async () => {
  const pantalla = await readFile(path.join(SRC, 'routes/piezas/abrir-caja.tsx'), 'utf8')
  assert.match(pantalla, /const (\w+) = useSinSegundoToque\(paso\)[^]*className="ac-pie" onClickCapture=\{\1\}/)
  assert.doesNotMatch(pantalla, /stopPropagation|preventDefault\(\)[^]{0,80}DOBLE/)
})

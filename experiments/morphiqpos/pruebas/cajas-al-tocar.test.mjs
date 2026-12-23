// Lo que pasa en «Cajas» (P05) al tocar y al irse: una cantidad a medias no se guarda sola, y quitar una caja que se quedó con
// dinero dice cuánto. Los ganchos corren sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = JSON.stringify(createRequire(import.meta.url).resolve('react'))
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dentro de `montar`, los ganchos guardan lo suyo de un dibujo al otro y sus efectos se sueltan al irse; fuera, son los de React.
const GANCHOS = `import R from ${REACT}; export * from ${REACT}; export default R
  let yo = null
  const celda = (haz) => (yo.celdas[yo.i] ??= haz(), yo.celdas[yo.i++])
  const efecto = (f, de) => { const k = celda(() => ({})); if (!k.de || !de || de.some((x, i) => x !== k.de[i])) yo.luego.push(() => { k.suelta?.(); k.suelta = f() }); k.de = de }
  export const useRef = (v) => (yo ? celda(() => ({ current: v })) : R.useRef(v))
  export const useState = (v) => { if (!yo) return R.useState(v); const k = celda(() => ({ v: typeof v === 'function' ? v() : v })); return [k.v, (n) => void (k.v = typeof n === 'function' ? n(k.v) : n)] }
  export const useSyncExternalStore = (s, f) => (yo ? f() : R.useSyncExternalStore(s, f, f))
  export const useEffect = (f, de) => (yo ? efecto(f, de) : R.useEffect(f, de))
  export const useLayoutEffect = (f, de) => (yo ? efecto(f, de) : R.useLayoutEffect(f, de))
  export function montar(gancho) {
    const este = { celdas: [], luego: [], i: 0 }
    const dibuja = () => { yo = este; yo.i = 0; const e = gancho(); yo = null; este.luego.splice(0).forEach((f) => f()); return e }
    dibuja()
    return { get e() { return dibuja() }, salir: () => este.celdas.forEach((k) => k.suelta?.()) }
  }`
const conGanchos = {
  name: 'con-ganchos',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: GANCHOS, resolveDir: SRC }))
  },
}
let dir, m, serie = 0
const cajon = new Map()
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k) }
  Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, scrollTo() {}, requestAnimationFrame() {}, location: { pathname: '/cajas', search: '', hash: '', href: 'http://localhost/cajas' }, history: { state: null, pushState() {}, replaceState() {}, back() {} } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'cajas-al-tocar-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/reglas-caja'; import { createElement, montar } from 'react'
    import { renderToStaticMarkup } from 'react-dom/server'; import { useEstado } from '~/routes/piezas/cajas-estado'; import { Lista } from '~/routes/piezas/cajas-lista'
    export const cajas = () => montar(useEstado); export const lista = (e) => renderToStaticMarkup(createElement(Lista, { e }))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  cajon.clear()
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  m.ponerCajaDeEjemplo('cerrada')
})

const montos = () => ({ todas: m.cajasVivas().montoCentavos, barra: m.cajasVivas().cajas[0].montoCentavos, retiro: m.cajasVivas().reglas.retiroCentavos })
const teclea = (c, cuanto) => {
  c.e.al.teclear()
  for (const t of cuanto) c.e.al.pulsar(t)
}

test('irse con una cantidad a medias no guarda nada, y al volver sigue lo de antes', () => {
  const antes = montos()
  assert.equal(antes.todas, 200_000)
  const c = m.cajas()
  teclea(c, '2')
  assert.equal(c.e.escrita.texto, '2')
  c.salir()
  assert.deepEqual(montos(), antes)
  assert.equal(m.cajas().e.pesos, 2000)
  assert.equal(m.cajas().e.escrita, null)
})

test('tampoco se guarda al tocar otra caja o pasar a Retiros y corte', () => {
  const antes = montos()
  for (const toca of [(al) => al.elegir('barra'), (al) => al.ir('retiros')]) {
    const c = m.cajas()
    teclea(c, '2')
    toca(c.e.al)
    assert.equal(c.e.escrita, null)
    assert.deepEqual(montos(), antes)
    c.salir()
  }
  // Desde cuánto pide PIN un retiro, y con cuánto abre una sola: igual.
  const retiros = m.cajas()
  retiros.e.al.ir('retiros')
  teclea(retiros, '7')
  retiros.salir()
  const una = m.cajas()
  una.e.al.elegir('barra')
  teclea(una, '3')
  una.e.al.elegir(null)
  assert.deepEqual(montos(), antes)
})

test('«Listo» sí la guarda', () => {
  const c = m.cajas()
  teclea(c, '1750')
  c.e.al.listo()
  c.salir()
  assert.equal(montos().todas, 175_000)
})

test('el nombre a medias sí se queda: se escribe en su lugar, sin «Listo»', () => {
  const c = m.cajas()
  c.e.al.elegir('barra')
  c.e.al.escribirNombre('Barra de abajo')
  assert.equal(c.e.nombre, 'Barra de abajo')
  c.salir()
  assert.equal(m.cajasVivas().cajas[0].nombre, 'Barra de abajo')
})

const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** Abre `id`, la cierra con ese fondo y la quita desde la pantalla. */
function quita(id, fondo) {
  if (fondo !== undefined) {
    m.usarCaja(id)
    m.abrirTurno(2000, 'Ana Prueba')
    m.cerrarTurno(fondo)
  }
  const c = m.cajas()
  c.e.al.elegir(id)
  c.e.al.quitar(c.e.suya)
  return c.e
}

test('quitar una caja que se quedó con dinero dice cuánto, y se puede deshacer', () => {
  const e = quita('salon', 1750)
  assert.match(texto(m.lista(e)), /Se quitó Salón Ahí quedaron \$1,750 Deshacer/)
  assert.equal(e.dicho, 'Se quitó Salón. Ahí quedaron $1,750')
  e.al.deshacer()
  assert.ok(m.cajasVivas().cajas.some((c) => c.id === 'salon'))
})

test('con centavos los dice; vacía o sin usar, sólo que se quitó', () => {
  assert.match(texto(m.lista(quita('salon', 1350.5))), /Se quitó Salón Ahí quedaron \$1,350\.50 Deshacer/)
  assert.match(texto(m.lista(quita('barra', 0))), /Se quitó Barra Deshacer/)
  const sinUsar = quita('llevar')
  assert.match(texto(m.lista(sinUsar)), /Se quitó Para llevar Deshacer/)
  assert.equal(sinUsar.dicho, 'Se quitó Para llevar')
})

// Apariencia (P14): lo que elige el negocio llega a todos los aparatos, el que se cambió a mano va aparte, y lo que pinta
// `assets/head.js` antes de que llegue la aplicación es lo mismo que pinta después. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
let dir, cabeza, serie = 0

// ─── Un aparato de mentira ───
const aparato = (de = {}) => {
  const g = new Map(Object.entries(de))
  return { g, lleno: false, get length() { return g.size }, key: (i) => [...g.keys()][i] ?? null, getItem: (k) => g.get(k) ?? null, removeItem: (k) => void g.delete(k), setItem(k, v) { if (this.lleno) throw new Error('QuotaExceededError'); g.set(k, String(v)) } }
}
/** Una página donde se puede leer lo que se le pintó. */
const pagina = () => {
  const nodo = () => ({ atributos: {}, style: { setProperty() {} }, textContent: '', setAttribute(k, v) { this.atributos[k] = String(v) }, getAttribute(k) { return this.atributos[k] ?? null }, removeAttribute(k) { delete this.atributos[k] }, toggleAttribute(k, si) { if (si) this.atributos[k] = ''; else delete this.atributos[k] }, appendChild() {}, append() {} })
  const porId = {}
  return { documentElement: nodo(), head: { appendChild(e) { if (e.id) porId[e.id] = e }, append(e) { if (e.id) porId[e.id] = e } }, createElement: nodo, getElementById: (id) => porId[id] ?? null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, visibilityState: 'hidden' }
}
/** La aplicación, cargada otra vez en ese aparato. */
async function abre(disco) {
  Object.assign(globalThis, { localStorage: disco, document: pagina() })
  const oyen = []
  globalThis.window = { addEventListener() {}, dispatchEvent: () => true }
  globalThis.addEventListener = (que, f) => que === 'storage' && oyen.push(f)
  const p = await import(`${pathToFileURL(path.join(dir, 'prefs.mjs')).href}?v=${++serie}`)
  return { ...p, disco, avisa: () => oyen.forEach((f) => f({ key: 'morphiqpos-apariencia' })) }
}
/** Lo que deja pintado head.js en ese aparato. */
function antes(disco) {
  const document = pagina()
  const mundo = { document, localStorage: disco, sessionStorage: aparato(), navigator: {}, performance, setTimeout() {}, addEventListener() {}, removeEventListener() {} }
  mundo.window = mundo
  vm.runInNewContext(cabeza, mundo)
  return document
}
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'apariencia-'))
  cabeza = await readFile(path.join(AQUI, '..', 'assets', 'head.js'), 'utf8')
  await build({ entryPoints: [path.join(SRC, 'site', 'prefs.ts')], bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'prefs.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

test('lo que elige el negocio se ve en el aparato que no tocó nada', async () => {
  const a = await abre(aparato())
  assert.equal(a.ponAlNegocio({ tema: 'dark', paleta: 'lima', cifras: 'matriz' }), true)
  const { tema, paleta, cifras } = a.prefs()
  assert.deepEqual({ tema, paleta, cifras }, { tema: 'dark', paleta: 'lima', cifras: 'matriz' })
  assert.deepEqual(a.aparteAqui(), [])
})

test('el aparato que se cambió a mano va aparte sólo en eso, y se iguala de un toque', async () => {
  const a = await abre(aparato())
  a.ponAlNegocio({ paleta: 'lima', cifras: 'matriz' })
  a.setPaleta('brasa')
  assert.deepEqual(a.aparteAqui(), ['paleta'])
  a.ponAlNegocio({ cifras: 'apilada' })
  assert.equal(a.prefs().paleta, 'brasa')
  assert.equal(a.prefs().cifras, 'apilada')
  a.igualaAlNegocio()
  assert.deepEqual(a.aparteAqui(), [])
  assert.equal(a.prefs().paleta, 'lima')
})

test('«cada pantalla con el suyo» también se puede elegir aparte', async () => {
  const a = await abre(aparato())
  a.ponAlNegocio({ paleta: 'lima' })
  a.setPaleta(null)
  assert.equal(a.prefs().paleta, null)
  assert.deepEqual(a.aparteAqui(), ['paleta'])
  const b = await abre(a.disco)
  assert.equal(b.prefs().paleta, null)
})

test('lo que se cambia en otra ventana llega sin volver a abrir', async () => {
  const a = await abre(aparato())
  a.prefs()
  a.disco.setItem('morphiqpos-apariencia', JSON.stringify({ transparencia: 0.7 }))
  a.avisa()
  assert.equal(a.prefs().transparencia, 0.7)
})

test('Deshacer regresa todo, también lo que iba aparte', async () => {
  const a = await abre(aparato())
  a.ponAlNegocio({ paleta: 'cielo' })
  a.setPaleta('brasa')
  const foto = a.fotoDeApariencia()
  a.ponAlNegocio({ paleta: 'lima', tema: 'dark' })
  assert.deepEqual(a.aparteAqui(), [])
  a.regresaApariencia(foto)
  assert.equal(a.prefs().paleta, 'brasa')
  assert.equal(a.prefs().tema, 'light')
  assert.equal(a.comoElNegocio().paleta, 'cielo')
})

test('volver a lo de fábrica no deja nada guardado', async () => {
  const a = await abre(aparato())
  a.ponAlNegocio({ paleta: 'cielo', tema: 'dark' })
  a.ponAlNegocio({ ...a.FABRICA })
  assert.equal(a.disco.getItem('morphiqpos-apariencia'), null)
})

test('sin lugar en el aparato lo dice, y no finge que guardó', async () => {
  const a = await abre(aparato())
  a.disco.lleno = true
  assert.equal(a.ponAlNegocio({ tema: 'dark' }), false)
})

test('lo guardado que no sirve se ignora', async () => {
  const a = await abre(aparato({ 'morphiqpos-apariencia': JSON.stringify({ tema: 'morado', paleta: 'x', transparencia: 'mucha', cifras: 'matriz' }) }))
  assert.equal(a.prefs().tema, 'light')
  assert.equal(a.prefs().paleta, null)
  assert.equal(a.prefs().cifras, 'matriz')
  const roto = await abre(aparato({ 'morphiqpos-apariencia': '{' }))
  assert.equal(roto.prefs().tema, 'light')
})

test('lo de antes, que guardaba también lo de fábrica, no tapa lo que elige el negocio', async () => {
  const viejo = { transparencia: 0.4, fondoEstilo: 'fluida', fondoIntensidad: 1, cifras: 'tambor', colorCategoria: true }
  const a = await abre(aparato({ 'morphiqpos-personal': JSON.stringify(viejo), 'morphiqpos-apariencia': JSON.stringify({ transparencia: 0.7, cifras: 'matriz' }) }))
  assert.equal(a.prefs().transparencia, 0.7)
  assert.equal(a.prefs().cifras, 'tambor')
})

test('head.js pinta lo mismo que la aplicación', async () => {
  const casos = [
    {},
    { 'morphiqpos-apariencia': JSON.stringify({ tema: 'dark', movimiento: 'viva', transparencia: 0.7, fondoEstilo: 'seda', cifras: 'matriz', colorCategoria: false }) },
    { 'morphiqpos-apariencia': JSON.stringify({ tema: 'dark', cifras: 'matriz' }), 'morphiqpos-tema': 'light', 'morphiqpos-personal': JSON.stringify({ v: 2, cifras: 'delgada' }) },
    { 'morphiqpos-apariencia': JSON.stringify({ transparencia: 0.7, cifras: 'matriz' }), 'morphiqpos-personal': JSON.stringify({ transparencia: 0.4, cifras: 'tambor', fondoEstilo: 'fluida' }) },
    { 'morphiqpos-apariencia': '[]', 'morphiqpos-movimiento': 'calma' },
  ]
  for (const c of casos) {
    const pintado = antes(aparato(c))
    const e = pintado.documentElement.atributos
    const a = await abre(aparato(c))
    const p = a.prefs()
    assert.deepEqual(
      { tema: e['data-theme'], mov: e['data-movimiento'], fondo: e['data-fondo-estilo'], cifras: e['data-cifras'], carta: e['data-color-categoria'], vidrio: pintado.getElementById('a-personal').textContent.match(/--a-transparencia:([\d.]+)/)[1] },
      { tema: p.tema, mov: p.movimiento, fondo: p.fondoEstilo, cifras: p.cifras, carta: p.colorCategoria ? 'si' : 'no', vidrio: String(p.transparencia) },
      JSON.stringify(c),
    )
  }
})

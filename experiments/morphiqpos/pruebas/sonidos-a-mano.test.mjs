// CUALQUIER SONIDO EN CUALQUIER MOMENTO (P11): lo elegido a mano manda sobre la familia, no se pierde y se puede mandar en un
// texto. Y el candado: Seda, Cine y Sound Lab suenan como siempre. `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' ? () => null : nada), apply: () => nada, set: () => true })
const cajon = new Map()
let dir, m, serie = 0, lleno = false
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = {
    getItem: (k) => cajon.get(k) ?? null,
    setItem: (k, v) => {
      if (lleno) throw new Error('lleno')
      cajon.set(k, String(v))
    },
    removeItem: (k) => void cajon.delete(k),
  }
  dir = await mkdtemp(path.join(os.tmpdir(), 'a-mano-'))
  const contents = `export * from '~/sonido/mapa'; export * from '~/sonido/a-mano'; export { BIBLIOTECA, ESTANTES, ARCHIVOS_DE_SONIDO } from '~/sonido/biblioteca'
    export * from '~/site/avisos-del-negocio'; export { prefs, setPersonal, importarPrefs, exportarPrefs } from '~/site/prefs'; export { MOMENTO_IDS } from '~/momentos'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
beforeEach(async () => {
  cajon.clear()
  lleno = false
  await recarga()
})
const suena = (id, f = m.prefs().familia) => m.sonidoDe(id, f, m.prefs().teclado, m.prefs().aMano).receta

test('Seda, Cine y Sound Lab suenan como siempre, momento por momento', async () => {
  const siempre = JSON.parse(await readFile(path.join(AQUI, 'sonidos-de-siempre.json'), 'utf8'))
  for (const [f, suyos] of Object.entries(siempre)) {
    for (const [id, [receta, afinado]] of Object.entries(suyos)) assert.deepEqual(m.sonidoDe(id, f, 'nib', {}), { receta, afinado }, `${f} · ${id}`)
  }
  assert.equal(m.FAMILIA_DE_FABRICA, 'seda')
})
test('cada familia tiene un sonido para cada momento, y toda la biblioteca está en un estante y sólo en uno', () => {
  for (const f of m.FAMILIA_IDS) for (const id of m.MOMENTO_IDS) assert.ok(Object.hasOwn(m.BIBLIOTECA, m.sonidosDe(f)[id].receta), `${f} · ${id}`)
  assert.deepEqual(Object.keys(m.ESTANTES).sort(), [...m.FAMILIA_IDS].sort())
  assert.deepEqual(Object.values(m.ESTANTES).flat().sort(), Object.keys(m.BIBLIOTECA).sort())
})
test('lo elegido manda sobre la familia, también en las teclas de Sound Lab, y cambiar de familia no lo borra', () => {
  assert.ok(m.ponerSonido('toque', 'aospTick').ok)
  assert.ok(m.ponerSonido('tecla', 'gota').ok)
  for (const f of m.FAMILIA_IDS) {
    m.ponerVoz({ familia: f })
    assert.equal(suena('toque'), 'aospTick', f)
    assert.equal(suena('tecla'), 'gota', f)
    assert.equal(suena('cobro'), m.sonidosDe(f).cobro.receta, f)
  }
  assert.deepEqual(m.avisosVivos().voz.aMano, { toque: 'aospTick', tecla: 'gota' })
})
test('«como estaba» regresa uno, se regresan todos, y se deshace paso por paso', () => {
  m.ponerSonido('toque', 'coin')
  m.ponerSonido('cobro', 'golpeFinal')
  m.ponerSonido('toque', null)
  assert.deepEqual(m.prefs().aMano, { cobro: 'golpeFinal' })
  assert.equal(suena('toque'), 'sndTap')
  m.ponerVoz({ aMano: {} })
  assert.deepEqual(m.prefs().aMano, {})
  assert.ok(m.deshacerAvisos().ok)
  assert.ok(m.deshacerAvisos().ok)
  assert.deepEqual(m.prefs().aMano, { toque: 'coin', cobro: 'golpeFinal' })
  assert.ok(m.deshacerAvisos().ok)
  assert.ok(m.deshacerAvisos().ok)
  assert.deepEqual(m.prefs().aMano, {})
  assert.equal(m.deshacerAvisos().ok, false)
})
test('sigue ahí al volver a abrir; si el aparato no lo guarda, lo dice y se reintenta', async () => {
  m.ponerSonido('llamada', 'signal')
  await recarga()
  assert.equal(suena('llamada'), 'signal')
  assert.deepEqual(m.avisosVivos().voz.aMano, { llamada: 'signal' })
  lleno = true
  m.ponerSonido('error', 'shake')
  assert.equal(m.avisosVivos().guardado, false)
  lleno = false
  assert.ok(m.reintentarAvisos().ok)
  await recarga()
  assert.equal(suena('error'), 'shake')
})
test('lo que alguien ya había cambiado en su familia sigue sonando', async () => {
  cajon.set('morphiqpos-personal', JSON.stringify({ familia: 'cine', sonidos: { cine: { toque: 'aospKey', cobro: 'noExiste' }, seda: { toque: 'sndType' } } }))
  await recarga()
  assert.equal(m.prefs().familia, 'cine')
  assert.deepEqual(m.prefs().aMano, { toque: 'aospKey' })
  // Lo de antes de que hubiera familias era de Sound Lab.
  cajon.set('morphiqpos-personal', JSON.stringify({ familia: 'soundLab', sonidos: { toque: 'pebble' } }))
  await recarga()
  assert.deepEqual(m.prefs().aMano, { toque: 'pebble' })
  // Y con lo nuevo ya guardado, lo viejo no regresa.
  m.ponerSonido('toque', null)
  await recarga()
  assert.deepEqual(m.prefs().aMano, {})
})
test('mis sonidos van y vienen en un texto corto', () => {
  m.ponerVoz({ familia: 'lanzamiento' })
  m.ponerSonido('cobro', 'coin')
  m.ponerSonido('tecla', 'aospTick')
  const texto = m.escribirSonidos(m.avisosVivos().voz)
  assert.match(texto, /^MORPHIQ POS/)
  const vuelta = m.leerSonidos(texto)
  assert.deepEqual(vuelta, { ok: true, familia: 'lanzamiento', aMano: { cobro: 'coin', tecla: 'aospTick' }, sobran: 0 })
  // Como llega por un mensaje: partido en renglones, con comillas y texto alrededor.
  const mensaje = `Van mis sonidos:\n«${texto.replace(/ /g, '\n  ')}»\nGracias`
  assert.deepEqual(m.leerSonidos(mensaje).aMano, { cobro: 'coin', tecla: 'aospTick' })
  // Los cincuenta y tres caben en un mensaje.
  const todos = Object.fromEntries(m.MOMENTO_IDS.map((id) => [id, 'aospNfcInitiated']))
  assert.ok(m.escribirSonidos({ familia: 'seda', aMano: todos }).length < 1800)
  assert.deepEqual(m.leerSonidos(m.escribirSonidos({ familia: 'seda', aMano: todos })).aMano, todos)
})
test('lo pegado es ajeno: sólo entran momentos y sonidos que existen', () => {
  for (const malo of ['', 'hola', '{"toque":"coin"}', 'x'.repeat(50_000), 'MORPHIQ POS sonidos 9 seda toque=coin', 'MORPHIQ POS sonidos 1 otra toque=coin']) assert.equal(m.leerSonidos(malo).ok, false, malo.slice(0, 40))
  const r = m.leerSonidos('MORPHIQ POS sonidos 1 seda toque=coin constructor=coin cobro=__proto__ __proto__=coin noExiste=coin error=<script>')
  assert.equal(r.ok, true)
  assert.deepEqual(r.aMano, { toque: 'coin' })
  assert.equal(r.sobran, 5)
  assert.equal(Object.getPrototypeOf(r.aMano), Object.prototype)
  assert.equal(m.ponerSonido('noExiste', 'coin').ok, false)
  assert.equal(m.ponerSonido('toque', 'constructor').ok, false)
  assert.deepEqual(m.prefs().aMano, {})
})
test('la copia de la configuración los lleva, y una copia vieja también vale', () => {
  m.ponerSonido('toque', 'coin')
  const copia = m.exportarPrefs()
  m.ponerSonido('toque', null)
  assert.ok(m.importarPrefs(copia).ok)
  assert.deepEqual(m.prefs().aMano, { toque: 'coin' })
  assert.deepEqual(m.importarPrefs(JSON.stringify({ morphiqpos: 1, familia: 'cine', sonidos: { cine: { cobro: 'aospIo' } } })), { ok: true, ignorados: [] })
  assert.deepEqual(m.prefs().aMano, { cobro: 'aospIo' })
})

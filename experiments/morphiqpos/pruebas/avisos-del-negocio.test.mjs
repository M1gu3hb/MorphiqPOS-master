// AVISOS Y SONIDO (P11): cada aviso dice quién se entera, sólo se puede dar a quien le toca y todo se deshace. Lo dibujado se revisa
// en texto. `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a algo lo lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
const cajon = new Map()
let dir, m, serie = 0, lleno = false
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.history = { state: null, replaceState() {}, pushState() {} }
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = {
    getItem: (k) => cajon.get(k) ?? null,
    setItem: (k, v) => {
      if (lleno) throw new Error('lleno')
      cajon.set(k, String(v))
    },
    removeItem: (k) => void cajon.delete(k),
  }
  dir = await mkdtemp(path.join(os.tmpdir(), 'avisos-'))
  const contents = `export * from '~/data/quien-se-entera'; export * from '~/site/avisos-del-negocio'; export { pedirLugar } from '~/site/lugar'; export { ponerRuta } from '~/site/router'; export { MOMENTO_IDS, MOMENTOS } from '~/momentos'; export { BIBLIOTECA, ESTANTES } from '~/sonido/biblioteca'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Pantalla from '~/routes/avisos'
    export const pantalla = () => renderToStaticMarkup(createElement(Pantalla))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
beforeEach(async () => {
  cajon.clear()
  lleno = false
  await recarga()
})
const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const llega = (lugar) => {
  m.ponerRuta('configuracion')
  m.pedirLugar(lugar)
  m.ponerRuta('avisos')
  return texto(m.pantalla())
}
test('de fábrica cada aviso tiene quien se entere, y sólo suben los que se atienden en la mesa', () => {
  for (const id of m.LOS_AVISOS) {
    const { a, sube } = m.avisosVivos().reglas[id]
    assert.notEqual(a, 'nadie', id)
    assert.ok(m.AVISOS[id].quienes.includes(a), id)
    assert.equal(sube > 0, m.AVISOS[id].suben, id)
  }
})
test('se cambia, se deshace una vez, y no se le da a quien no le toca', () => {
  assert.ok(m.ponerRegla('llama', { a: 'caja' }).ok)
  assert.deepEqual(m.avisosVivos().reglas.llama, { a: 'caja', sube: 2 })
  assert.ok(m.deshacerAvisos().ok)
  assert.equal(m.avisosVivos().reglas.llama.a, 'mesero')
  assert.equal(m.deshacerAvisos().ok, false)
  assert.match(m.ponerRegla('corte', { a: 'mesero' }).porque, /no le toca/)
})
test('si este aparato no lo guarda, lo dice y se reintenta; al volver sigue igual', async () => {
  lleno = true
  m.ponerRegla('lista', { sube: 2 })
  assert.equal(m.avisosVivos().guardado, false)
  lleno = false
  assert.ok(m.reintentarAvisos().ok)
  await recarga()
  assert.equal(m.avisosVivos().reglas.lista.sube, 2)
})
test('la pantalla dice quién se entera, y si no avisa no pregunta quién más', () => {
  assert.match(texto(m.pantalla()), /Si una mesa llama, se entera: Su mesero/)
  assert.match(texto(m.pantalla()), /Y si no va/)
  m.ponerRegla('llama', { a: 'nadie' })
  assert.doesNotMatch(texto(m.pantalla()), /Y si no va/)
  assert.match(llega('corte-falta'), /Si falta dinero en un corte, se entera: Dueña/)
  assert.match(llega('como-suena'), /Los avisos suenan a Seda/)
})
test('la voz es una para todo el negocio, y el celular del cliente empieza callado', async () => {
  assert.equal(m.avisosVivos().voz.portal, false)
  assert.ok(m.ponerVoz({ familia: 'cine' }).ok)
  assert.match(llega('como-suena'), /Los avisos suenan a Cine/)
  assert.ok(m.ponerVoz({ portal: true }).ok)
  assert.ok(m.deshacerAvisos().ok)
  assert.deepEqual(m.avisosVivos().voz, { familia: 'cine', aMano: {}, portal: false })
  assert.equal(m.ponerVoz({ familia: 'otra' }).ok, false)
})
test('cada sonido: se ven todos los momentos con lo que suena y cuántos están a mano', () => {
  assert.ok(m.ponerSonido('cobro', 'cobrado').ok)
  assert.ok(m.ponerSonido('toque', 'tic').ok)
  assert.match(llega('como-suena'), /Cada sonido 2 a mano Elegir/)
  const t = llega('cada-sonido')
  assert.match(t, /Seda, con 2 a mano Regresarlos todos/)
  for (const id of m.MOMENTO_IDS) assert.ok(t.includes(m.MOMENTOS[id].titulo), id)
  assert.match(t, /Cobro hecho Cobrado , a mano/)
  assert.match(t, /Copiar mis sonidos .*Pegar/)
  // La caja: lo sugerido, y toda la biblioteca.
  assert.match(t, / Sugeridos /)
  for (const e of Object.values(m.ESTANTES)) for (const r of e) assert.ok(t.includes(` ${m.BIBLIOTECA[r].nombre} `), r)
})
test('elegir a mano no cambia la familia, y cambiar de familia no borra lo elegido', () => {
  m.ponerSonido('cobro', 'cobrado')
  assert.equal(m.avisosVivos().voz.familia, 'seda')
  m.ponerVoz({ familia: 'soundLab' })
  assert.match(llega('cada-sonido'), /Sound Lab, con 1 a mano/)
  m.ponerVoz({ aMano: {} })
  assert.doesNotMatch(llega('cada-sonido'), /Regresarlos todos/)
  m.deshacerAvisos()
  assert.match(llega('cada-sonido'), /Sound Lab, con 1 a mano/)
})

// CATÁLOGO E INSUMOS (P09): se añade como se dice, kilos y litros no se mezclan, el último motivo no se quita y todo se deshace. Lo
// dibujado se revisa en texto. `npm test`.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'catalogo-'))
  const contents = `export * from '~/data/medidas'; export * from '~/site/catalogo'; export { colorDe } from '~/maqueta/bascula-pintada'; export { pedirLugar } from '~/site/lugar'; export { ponerRuta } from '~/site/router'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Pantalla from '~/routes/catalogo'
    import { useMotivos } from '~/site/catalogo'; export const ofrece = (para) => renderToStaticMarkup(createElement(() => useMotivos(para).join('|'))).split('|')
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
const de = (insumo) => m.catalogoVivo().compras.find((c) => c.insumo === insumo)
const motivos = (para) => m.catalogoVivo().motivos[para].map((x) => x.nombre)

// ── Cómo se dice y cómo se gasta ──
test('una cantidad se escribe como se dice', () => {
  const es = { '12 kg': '12000 g', '12kg': '12000 g', '12': '12000 g', '2.5 kilos': '2500 g', '2,5 kg': '2500 g', '1,500 g': '1500 g', '5 Litros': '5000 ml', '750 ml': '750 ml', '80 pzas': '80 pieza', '0.001 kg': '1 g' }
  for (const [escrita, sale] of Object.entries(es)) {
    const h = m.entiendeCantidad(escrita, 'kg')
    assert.equal(h.ok && `${h.cantidad} ${h.base}`, sale, escrita)
  }
})
test('lo que no se entiende dice qué falta', () => {
  for (const [escrita, porque] of [['', /cuánto trae/], ['mucho', /cuánto trae/], ['0 kg', /algo/], ['12 cajas', /kg, g, l/], ['1.5 pz', /enteras/], ['0.0001 kg', /menos de un gramo/], ['99999 kg', /demasiado/]]) {
    const h = m.entiendeCantidad(escrita, 'kg')
    assert.ok(!h.ok && porque.test(h.porque), `${escrita}: ${JSON.stringify(h)}`)
  }
})
test('una compra se dice de corrido, en cualquier orden', () => {
  const es = { 'caja de jitomate 12 kg': 'Caja|Jitomate|12000', 'jitomate caja 12 kg': 'Caja|Jitomate|12000', '12 kg de jitomate en caja': 'Caja|Jitomate en|12000', 'Costal de harina de trigo 25 kilos': 'Costal|Harina de trigo|25000', 'aceite de oliva 5 litros': 'Botella|Aceite de oliva|5000', 'una bolsa de hielo 5 kg': 'Bolsa|Hielo|5000', 'servilletas paquete 500 pz': 'Paquete|Servilletas|500' }
  for (const [dicha, sale] of Object.entries(es)) {
    const h = m.entiendeCompra(dicha)
    assert.equal(h.ok && `${h.empaque}|${h.insumo}|${h.cantidad}`, sale, dicha)
  }
  for (const [dicha, porque] of [['12 kg', /qué compras/], ['caja de jitomate', /cuánto trae/], ['caja de jitomate 12', /en qué/]]) assert.match(m.entiendeCompra(dicha).porque, porque, dicha)
})
test('se dice en grande y la báscula lo marca en lo que gasta la receta', () => {
  assert.equal(m.enCorto('12000', 'g'), '12 kg')
  assert.equal(m.enCorto('750', 'g'), '750 g')
  assert.equal(m.enCorto('2500', 'ml'), '2.5 l')
  assert.deepEqual(m.loQueMarca('12000', 'g'), { numero: '12,000', medida: 'g' })
})

// ── Lo que se guarda ──
test('cambiar lo que trae, y deshacerlo', () => {
  const { id } = de('Jitomate')
  assert.ok(m.ponerTrae(id, '10000', 'g').ok)
  assert.equal(de('Jitomate').trae, '10000')
  assert.ok(m.deshacerCatalogo().ok)
  assert.equal(de('Jitomate').trae, '12000')
  assert.match(m.ponerTrae(id, '5000', 'ml').porque, /se cuenta en kilos/)
})
test('añadir: lo nuevo va arriba, lo repetido no, y sin mezclar medidas', () => {
  const pon = (empaque, insumo, trae, unidad) => m.anadirCompra({ empaque, insumo, trae, unidad })
  assert.ok(pon('Bolsa', 'Hielo', '5000', 'g').ok)
  assert.equal(m.catalogoVivo().compras[0].insumo, 'Hielo')
  assert.match(pon('caja', 'jitomate', '9000', 'g').porque, /ya está/)
  assert.match(pon('Botella', 'jitomate', '900', 'ml').porque, /kilos/)
  // El mismo, en otro empaque: con su nombre de siempre.
  assert.ok(pon('Costal', 'JITOMATE', '20000', 'g').ok)
  assert.equal(m.catalogoVivo().compras.filter((c) => c.insumo === 'Jitomate').length, 2)
})
test('los motivos: se añaden, se cambian, no se repiten y queda por lo menos uno', () => {
  assert.equal(motivos('cancelar')[0], 'Error al capturar', 'el más usado, primero')
  assert.ok(m.anadirMotivo('merma', '  Se quemó ').ok)
  assert.ok(motivos('merma').includes('Se quemó'))
  assert.match(m.anadirMotivo('merma', 'se quemo').porque, /ya está/)
  assert.match(m.anadirMotivo('merma', ' ').porque, /Escribe/)
  for (const { id } of m.catalogoVivo().motivos.cortesia.slice(1)) assert.ok(m.quitarMotivo('cortesia', id).ok)
  assert.match(m.quitarMotivo('cortesia', m.catalogoVivo().motivos.cortesia[0].id).porque, /quedar uno/)
})
test('si este aparato no lo guarda, lo dice y se reintenta; al volver sigue igual', async () => {
  lleno = true
  m.ponerDiasDeAviso(3)
  assert.equal(m.catalogoVivo().guardado, false)
  assert.equal(m.reintentarCatalogo().ok, false)
  lleno = false
  assert.ok(m.reintentarCatalogo().ok)
  await recarga()
  assert.equal(m.catalogoVivo().avisos.dias, 3)
})

// ── Lo que se ve ──
const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const llega = (lugar) => {
  m.ponerRuta('configuracion')
  m.pedirLugar(lugar)
  m.ponerRuta('catalogo')
  return m.pantalla()
}
test('cada parte dice su respuesta', () => {
  assert.match(texto(m.pantalla()), /Una caja de jitomate trae 12 kg/)
  assert.match(texto(llega('cancelar')), /Al cancelar, hay 4 motivos/)
  assert.match(texto(llega('aviso')), /Avisa cuando quede para 2 días.*Jitomate: avisa en 6 kg/)
})
test('cada campo y cada equis dicen de qué son', () => {
  const h = m.pantalla()
  assert.match(h, /aria-label="Cuánto trae: Caja de jitomate"/)
  assert.match(h, /aria-label="Quitar Caja de jitomate"/)
  assert.equal(h.match(/<input[^>]*class="ct-/g).length, h.match(/<input[^>]*class="ct-[^>]*aria-label=|<input[^>]*aria-label=[^>]*class="ct-/g).length)
})

test('al cancelar, invitar y descontar se ofrecen los que tiene el negocio, los más usados primero', () => {
  assert.deepEqual(m.ofrece('cancelar'), ['Error al capturar', 'Cambió de opinión', 'Tardó demasiado', 'Salió mal de cocina'])
  m.anadirMotivo('cancelar', 'Se fue la luz')
  assert.equal(m.ofrece('cancelar').at(-1), 'Se fue la luz')
  m.quitarMotivo('cortesia', 'cumpleaños')
  assert.deepEqual(m.ofrece('cortesia'), motivos('cortesia'))
  assert.ok(!m.ofrece('cortesia').includes('Cumpleaños'))
  m.ponerMotivo('descuento', 'personal', 'Familia')
  assert.ok(m.ofrece('descuento').includes('Familia') && !m.ofrece('descuento').includes('Personal'))
})

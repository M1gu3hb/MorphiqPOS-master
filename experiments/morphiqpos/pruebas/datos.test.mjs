// DATOS (P12): la tabla que Excel abre y guarda, qué entra al traer una carta, y qué hace falta para dejar en ceros. `npm test`.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'datos-'))
  const contents = `export * from '~/data/tablas'; export * from '~/site/datos-del-negocio'; export { cartaViva } from '~/data/menu'; export { equipo } from '~/data/personal'; export { pedirLugar } from '~/site/lugar'; export { ponerRuta } from '~/site/router'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Pantalla from '~/routes/datos'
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
  m.ponerRuta('datos')
  return texto(m.pantalla())
}
const CARTA = [
  { id: 'lengua', nombre: 'Taco de lengua', precio: 38, categoria: 'tacos' },
  { id: 'agua', nombre: 'Agua de jamaica', precio: 45, categoria: 'bebidas' },
]
test('lee lo de Excel venga como venga: comas, punto y coma, tabuladores, comillas y acentos', () => {
  const debe = [['Nombre', 'Precio'], ['Café, de olla', '45']]
  assert.deepEqual(m.leeTabla('\ufeffNombre,Precio\r\n"Café, de olla",45\r\n'), debe)
  assert.deepEqual(m.leeTabla('Nombre;Precio\nCafé, de olla;45\n\n'), debe)
  assert.deepEqual(m.leeTabla('Nombre\tPrecio\nCafé, de olla\t45'), debe)
  assert.deepEqual(m.leeTabla('A,B\n"dice ""hola""\nabajo",2'), [['A', 'B'], ['dice "hola"\nabajo', '2']])
})
test('lo que sale se vuelve a leer igual, y nada sale como fórmula', () => {
  const filas = [['Nombre', 'Nota'], ['Taco "de la casa"', 'pan, ajo\ny sal']]
  assert.deepEqual(m.leeTabla(m.escribeTabla(filas)), filas)
  for (const mala of ['=1+1', '+52', '-3', '@x']) assert.ok(m.escribeTabla([['a'], [mala]]).includes(`'${mala}`), mala)
})
test('dice qué es nuevo, qué cambia, qué queda igual y por qué no entra lo demás', () => {
  const r = m.leeCarta('Platillo,Categoría,Precio\nTACO DE LENGUA,Tacos,$42.50\nAgua de jamaica,Bebidas,45\nTaco de canasta,tacos,"1,250"\nTaco de canasta,tacos,20\nSopa,Sopas,60\nFlan,Postres,\n,Tacos,10\nPan,,12', CARTA)
  assert.deepEqual(r.nuevos, [{ nombre: 'Taco de canasta', precio: 1250, categoria: 'tacos' }])
  assert.deepEqual(r.cambian, [{ id: 'lengua', nombre: 'Taco de lengua', categoria: 'tacos', precio: 42.5, antes: 38 }])
  assert.deepEqual(r.iguales.map((p) => p.id), ['agua'])
  assert.deepEqual(r.noEntran.map((p) => [p.renglon, p.porque]), [[5, 'está dos veces'], [6, 'no hay sección Sopas'], [7, 'sin precio'], [8, 'sin nombre'], [9, 'sin sección']])
})
test('un precio no se inventa: ni negativo, ni cero, ni con letras; y el centavo es exacto', () => {
  const precio = (p) => m.leeCarta(`Nombre;Precio\nTaco de lengua;${p}`, CARTA)
  for (const malo of ['-5', '0', 'gratis', '1.2.3', '', '99999999999']) assert.equal(precio(malo).noEntran.length, 1, malo)
  assert.equal(precio('19,99').cambian[0].precio, 19.99)
  assert.equal(precio('1.005').cambian[0].precio, 1)
})
test('sin el primer renglón, vacío o enorme: dice qué hacer', () => {
  assert.match(m.leeCarta('Taco,38', CARTA).porque, /Nombre y Precio/)
  assert.match(m.leeCarta('Nombre,Precio', CARTA).porque, /ningún platillo/)
  assert.match(m.leeCarta(`Nombre,Precio\n${'a,1\n'.repeat(2500)}`, CARTA).porque, /Pártelo/)
})
test('la carta que sale vuelve a entrar sin cambiar nada, sola o en el respaldo', async () => {
  for (const cosa of ['carta', 'todo']) {
    const r = m.revisarCarta((await m.archivoDe(cosa)).texto)
    assert.ok(r.ok, cosa)
    assert.deepEqual([r.nuevos.length, r.cambian.length, r.noEntran.length], [0, 0, 0], cosa)
    assert.equal(r.iguales.length, m.datosVivos().hay.carta)
  }
})
test('se trae, se ve en la carta y se deshace', async () => {
  const [antes, uno] = [m.datosVivos().hay.carta, m.cartaViva()[0]]
  const r = m.revisarCarta(`Nombre,Sección,Precio\nTaco de canasta,Tacos,22\n"${uno.nombre}",,${uno.precio + 5}`)
  assert.ok((await m.traerCarta(r)).ok)
  assert.equal(m.datosVivos().hay.carta, antes + 1)
  assert.equal(m.cartaViva().find((p) => p.id === uno.id).precio, uno.precio + 5)
  assert.ok((await m.deshacerTraida()).ok)
  assert.equal(m.datosVivos().hay.carta, antes)
  assert.equal(m.cartaViva().find((p) => p.id === uno.id).precio, uno.precio)
  assert.equal((await m.deshacerTraida()).ok, false)
})
test('en ceros pide el nombre del negocio y el PIN de administración; se va lo vendido y se queda lo demás', async () => {
  const pin = m.equipo().find((p) => p.rol === 'duena').pin
  const otro = m.equipo().find((p) => p.rol !== 'duena').pin
  assert.equal((await m.dejarEnCeros({ nombre: 'otro', pin })).ok, false)
  assert.equal((await m.dejarEnCeros({ nombre: m.elNombre(), pin: otro })).ok, false)
  assert.ok(m.datosVivos().hay.ventas > 0)
  const { carta, mesas, equipo, clientes } = m.datosVivos().hay
  assert.ok((await m.dejarEnCeros({ nombre: ` ${m.elNombre().toUpperCase()}  `, pin })).ok)
  assert.deepEqual(m.datosVivos().hay, { ventas: 0, abiertas: 0, cortes: 0, carta, mesas, equipo, clientes })
  assert.match(texto(m.pantalla()), /Datos/)
  assert.match(llega('ceros'), /En ceros/)
})
test('cada parte dice lo suyo', () => {
  assert.match(texto(m.pantalla()), /Te llevas La carta/)
  assert.match(llega('respaldo'), /Descargar respaldo/)
  assert.match(llega('importar'), /Elegir archivo/)
  assert.match(llega('ceros'), /Se van 214 ventas.*Se queda/)
})

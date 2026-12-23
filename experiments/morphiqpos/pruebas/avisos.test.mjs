// El aviso queda encima de lo que esté abierto: en el teléfono la comanda es un menú, y su «Deshacer» no se podía tocar.
// La capa de arriba del navegador va de mentira: lo último que se abre queda encima. Corre con `npm test`.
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
// Los ganchos corren sin navegador, y cada `ref` recibe su elemento antes de los efectos.
const GANCHOS = `import R from ${REACT}; export * from ${REACT}; export default R
  let yo = null
  const celda = (haz) => (yo.celdas[yo.i] ??= haz(), yo.celdas[yo.i++])
  const efecto = (f, de) => { const k = celda(() => ({})); if (!k.de || !de || de.some((x, i) => x !== k.de[i])) yo.luego.push(() => { k.suelta?.(); k.suelta = f() }); k.de = de }
  export const useRef = (v) => (yo ? celda(() => ({ current: v })) : R.useRef(v))
  export const useState = (v) => { if (!yo) return R.useState(v); const k = celda(() => ({ v: typeof v === 'function' ? v() : v })); return [k.v, (n) => void (k.v = typeof n === 'function' ? n(k.v) : n)] }
  export const useSyncExternalStore = (s, f) => (yo ? f() : R.useSyncExternalStore(s, f, f))
  export const useEffect = (f, de) => (yo ? efecto(f, de) : R.useEffect(f, de))
  export const useLayoutEffect = (f, de) => (yo ? efecto(f, de) : R.useLayoutEffect(f, de))
  const refs = (e, haz) => { if (Array.isArray(e)) return e.forEach((x) => refs(x, haz)); if (!e?.props) return; if (e.props.ref) e.props.ref.current ??= haz(e); refs(e.props.children, haz) }
  export function montar(pieza, haz) {
    const este = { celdas: [], luego: [], i: 0 }
    const dibuja = () => { yo = este; yo.i = 0; const e = pieza(); yo = null; refs(e, haz); este.luego.splice(0).forEach((f) => f()); return e }
    dibuja()
    return { dibuja, salir: () => este.celdas.forEach((k) => k.suelta?.()) }
  }`
/** Lo que aquí no se prueba: el sonido, la barra, lo guardado en el aparato y los avisos del sistema. */
const CALLADO = {
  '~/momentos': 'export const momento = () => {}',
  '~/site/nav': "export const useNav = () => ({ forma: 'flotante' })",
  '~/site/avisos-fuera': 'export const avisarFuera = () => {}',
  '~/site/prefs': "export const prefs = () => ({ avisos: 'barra', movimiento: 'vivo' }); export const usePrefs = prefs",
}
const conGanchos = {
  name: 'con-ganchos',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: GANCHOS, resolveDir: SRC }))
    b.onResolve({ filter: new RegExp(`^(${Object.keys(CALLADO).join('|')})$`) }, (a) => ({ path: a.path, namespace: 'callado' }))
    b.onLoad({ filter: /.*/, namespace: 'callado' }, (a) => ({ contents: CALLADO[a.path] }))
  },
}

/** Lo que está en la capa de arriba, de abajo hacia arriba. */
let arriba = []
const oyentes = { toggle: new Set(), beforetoggle: new Set() }
const dice = (que, target, oldState, newState) => oyentes[que].forEach((f) => f({ type: que, target, oldState, newState }))
class Pieza {
  isConnected = true
  parentNode = null
  puesto = new Map()
  constructor(nombre) {
    this.nombre = nombre
  }
  get ownerDocument() {
    return document
  }
  hasAttribute = (k) => this.puesto.has(k)
  getAttribute = (k) => this.puesto.get(k) ?? null
  setAttribute = (k, v) => void this.puesto.set(k, v)
  contains = (x) => x === this
  getRootNode = () => document
  matches = (s) => s === ':popover-open' && arriba.includes(this)
  showPopover() {
    arriba = [...arriba, this]
    // El navegador lo dice después, no en el momento.
    queueMicrotask(() => dice('toggle', this, 'closed', 'open'))
  }
  hidePopover() {
    arriba = arriba.filter((x) => x !== this)
  }
}
/** Una hoja: avisa que se va a abrir, y al cerrarse. */
class Hoja extends Pieza {
  get open() {
    return arriba.includes(this)
  }
  showModal() {
    dice('beforetoggle', this, 'closed', 'open')
    this.showPopover()
  }
  close() {
    this.hidePopover()
    queueMicrotask(() => dice('toggle', this, 'open', 'closed'))
  }
}
const encima = () => arriba.at(-1)?.nombre
const yaDijo = () => new Promise((listo) => setTimeout(listo, 0))

/** Lo que hay en la página, por su selector; y a quién se le dice cuando cambia o crece. */
let pagina = {}
const cambia = new Set(), mide = new Map()

let dir, m, serie = 0
before(async () => {
  globalThis.document = { addEventListener: (t, f) => oyentes[t]?.add(f), removeEventListener: (t, f) => oyentes[t]?.delete(f), querySelector: (s) => (s === 'dialog:modal' ? (arriba.findLast((x) => x instanceof Hoja) ?? null) : (pagina[s] ?? null)), querySelectorAll: () => [], body: {}, activeElement: null }
  globalThis.window = globalThis
  Object.assign(globalThis, { Element: Pieza, HTMLElement: Pieza, HTMLDialogElement: Hoja, addEventListener() {}, removeEventListener() {}, innerHeight: 844, MutationObserver: class { constructor(f) { this.f = f } observe() { cambia.add(this.f) } disconnect() { cambia.delete(this.f) } }, ResizeObserver: class { constructor(f) { this.f = f } observe(e) { mide.set(e, this.f) } disconnect() { mide.forEach((f, e) => f === this.f && mide.delete(e)) } } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'avisos-'))
  const contents = `import { montar } from 'react'; import { Avisos } from '~/ui/aviso'
    export { avisar, cerrarAviso } from '~/ui/aviso'; export const poner = (haz) => montar(Avisos, haz)
    export const dibujar = (e, haz) => montar(() => e.type(e.props), haz).dibuja()`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') }, plugins: [conGanchos], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
let avisos
beforeEach(async () => {
  arriba = []
  pagina = {}
  cambia.clear()
  mide.clear()
  oyentes.toggle.clear()
  oyentes.beforetoggle.clear()
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  avisos = m.poner(() => new Pieza('avisos'))
})
const deshacer = () => {
  const id = m.avisar({ titulo: '1 × Esquites cancelado', accion: { texto: 'Deshacer', alHacer() {} } })
  avisos.dibuja()
  return id
}

test('la comanda que vuelve a subir después del aviso no lo tapa', async () => {
  const comanda = new Pieza('comanda')
  comanda.showPopover()
  await yaDijo()
  deshacer()
  assert.equal(encima(), 'avisos')
  comanda.hidePopover()
  comanda.showPopover()
  await yaDijo()
  assert.equal(encima(), 'avisos')
  assert.ok(arriba.includes(comanda))
})

test('un menú que se abre con el aviso a la vista tampoco lo tapa', async () => {
  deshacer()
  new Pieza('menú').showPopover()
  await yaDijo()
  assert.equal(encima(), 'avisos')
})

test('una hoja que se abre después sí lo tapa, y al cerrarla vuelve', async () => {
  deshacer()
  const hoja = new Hoja('hoja')
  hoja.showModal()
  await yaDijo()
  assert.equal(encima(), 'hoja')
  hoja.close()
  await yaDijo()
  assert.equal(encima(), 'avisos')
})

test('el que llega con la hoja abierta se ve encima, y otra hoja lo tapa sólo mientras está', async () => {
  const hoja = new Hoja('hoja')
  hoja.showModal()
  await yaDijo()
  deshacer()
  assert.equal(encima(), 'avisos')
  const pin = new Hoja('pin')
  pin.showModal()
  await yaDijo()
  assert.equal(encima(), 'pin')
  pin.close()
  await yaDijo()
  assert.equal(encima(), 'avisos')
})

test('la hoja que se quita sin cerrarse no lo deja escondido', async () => {
  // Al pasar de un platillo a otro, la hoja del anterior se abre un instante y React la quita: ésa nunca dice que se cerró.
  deshacer()
  const anterior = new Hoja('anterior')
  anterior.showModal()
  anterior.hidePopover()
  anterior.isConnected = false
  const hoja = new Hoja('hoja')
  hoja.showModal()
  await yaDijo()
  assert.equal(encima(), 'hoja')
  hoja.close()
  await yaDijo()
  assert.equal(encima(), 'avisos')
})

test('si ya se fue, cerrar la hoja no lo trae de vuelta', async () => {
  const id = deshacer()
  const hoja = new Hoja('hoja')
  hoja.showModal()
  m.cerrarAviso(id)
  await new Promise((listo) => setTimeout(listo, 400))
  avisos.dibuja()
  hoja.close()
  await yaDijo()
  assert.equal(encima(), undefined)
})

test('tocar el aviso no se lleva el foco: el kit cerraría la comanda', () => {
  m.avisar({ titulo: 'Cortesía · Esquites', accion: { texto: 'Deshacer', alHacer() {} } })
  const capa = avisos.dibuja().props.children.at(-1)
  assert.equal(capa.props.className, 'a-avisos')
  const pila = m.dibujar(capa.props.children, () => new Pieza('pila'))
  let quieto = false
  pila.props.onMouseDown?.({ preventDefault: () => (quieto = true) })
  assert.equal(quieto, true)
})

test('con la comanda del teléfono abierta va arriba de «Enviar a cocina», y al cerrarla vuelve a la píldora', () => {
  const suelo = () => {
    cambia.forEach((f) => f([]))
    avisos.dibuja()
    return avisos.dibuja().props.children.at(-1).props.children.props.suelo
  }
  const caja = (nombre, offsetTop, mas = {}) => Object.assign(new Pieza(nombre), { offsetTop, offsetHeight: 48, offsetParent: null, ...mas })
  pagina['.a-carrito:not([data-oculto])'] = caja('píldora', 716)
  assert.equal(suelo(), 844 - 716)
  // El kit corre el menú de su lugar para que tape a la píldora, y lo de adentro llega deslizándose.
  const menu = caja('menú', -32, { getBoundingClientRect: () => ({ top: 16 }) })
  const dentro = caja('dentro', 20, { offsetParent: menu })
  const enviar = caja('enviar', 592, { offsetParent: dentro, getBoundingClientRect: () => ({ top: 654 }) })
  pagina['.a-comanda-menu [data-guia="enviar"]'] = enviar
  menu.contains = (x) => x === enviar
  enviar.closest = () => menu
  assert.equal(suelo(), 844 - 628)
  // La comanda crece con lo que se agrega: el aviso va con el botón.
  enviar.offsetTop = 540
  mide.get(menu)([])
  avisos.dibuja()
  assert.equal(avisos.dibuja().props.children.at(-1).props.children.props.suelo, 844 - 576)
  delete pagina['.a-comanda-menu [data-guia="enviar"]']
  assert.equal(suelo(), 844 - 716)
})

test('al quitarse del marco deja de escuchar lo que se abre', () => {
  deshacer()
  assert.ok(oyentes.toggle.size > 0)
  avisos.salir()
  assert.equal(oyentes.toggle.size + oyentes.beforetoggle.size, 0)
})

test('sin avisos no hay nada encima', async () => {
  new Pieza('menú').showPopover()
  await yaDijo()
  assert.equal(encima(), 'menú')
})

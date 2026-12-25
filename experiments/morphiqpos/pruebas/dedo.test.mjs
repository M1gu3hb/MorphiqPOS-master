// EL DEDO EN EL TELÉFONO: la página se desplaza empiece donde empiece el dedo, un control de lado no se mueve si el dedo va de
// paso, y las hojas de abajo se quitan jalándolas. Sin navegador: un documento de mentira y los toques uno por uno.
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = `export const useRef = (v) => ({ current: v }); export const useEffect = () => {}`
let dir, m
let calma = false
let cuadros = []
let ahora = 0

class Elemento {
  constructor({ asa = false, arriba = 0, alto = 600, toque = 'auto', padre = null, caja = false } = {}) {
    Object.assign(this, { asa, scrollTop: arriba, offsetHeight: alto, toque, parentElement: padre, caja, dataset: {}, oyentes: {} })
    const props = {}
    this.style = { props, setProperty: (k, v) => (props[k] = v), removeProperty: (k) => delete props[k] }
    Object.defineProperty(this.style, 'translate', { set: (v) => (props.translate = v), get: () => props.translate })
  }
  matches() { return this.caja }
  closest(s) { return s.includes('data-asa') ? (this.asa ? this : (this.parentElement?.closest(s) ?? null)) : null }
  contains() { return false }
  getBoundingClientRect() { return { top: 200 } }
  addEventListener(t, f) { this.oyentes[t] = f }
  removeEventListener(t) { delete this.oyentes[t] }
}
const pasaCuadros = (ms = 16, n = 200) => { for (let i = 0; i < n && cuadros.length; i++) { ahora += ms; const f = cuadros; cuadros = []; f.forEach((g) => g(ahora)) } }

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'dedo-'))
  await build({
    stdin: { contents: `export * from '~/ui/jalar'; export * from '~/ui/de-lado'; export * from '~/ui/mantener'; export { JALAR } from '~/tokens'`, resolveDir: SRC, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, logLevel: 'error',
    plugins: [{ name: 'react', setup(b) { b.onResolve({ filter: /^(react|~\/momentos)$/ }, (a) => ({ path: a.path, namespace: 'r' })); b.onLoad({ filter: /.*/, namespace: 'r' }, (a) => ({ contents: a.path === 'react' ? REACT : 'export const momento = () => {}' })) } }],
  })
  Object.assign(globalThis, {
    Element: Elemento,
    window: globalThis,
    document: { documentElement: { dataset: { get movimiento() { return calma ? 'calma' : 'normal' } } }, visibilityState: 'visible' },
    matchMedia: () => ({ matches: false }),
    getComputedStyle: (e) => ({ touchAction: e.toque }),
    requestAnimationFrame: (f) => cuadros.push(f),
    cancelAnimationFrame: () => (cuadros = []),
  })
  performance.now = () => ahora
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

/** Una hoja puesta y un dedo que la toca en `en` y recorre `pasos` ([x, y] cada 16 ms). */
function escena(opciones = {}) {
  const hoja = new Elemento()
  const e = { hoja, cerradas: 0, sigue: false, detenidos: 0 }
  e.quita = m.jalar(hoja, { cierra: () => e.cerradas++, abierta: () => e.sigue, ...opciones })
  e.dedo = (en, pasos, { cada = 16, suelta = true, cancelable = true } = {}) => {
    const t = (x, y) => ({ identifier: 1, clientX: x, clientY: y })
    let [x, y] = [100, 300]
    hoja.oyentes.touchstart({ target: en, touches: [t(x, y)], timeStamp: ahora })
    for (const [dx, dy] of pasos) {
      ahora += cada
      ;[x, y] = [100 + dx, 300 + dy]
      hoja.oyentes.touchmove({ target: en, touches: [t(x, y)], cancelable, preventDefault: () => e.detenidos++, timeStamp: ahora })
    }
    if (suelta) hoja.oyentes.touchend({ type: 'touchend', touches: [], timeStamp: ahora })
  }
  return e
}
const bajar = (hasta, n = 12) => Array.from({ length: n }, (_, i) => [0, (hasta * (i + 1)) / n])

test('la hoja sigue al dedo desde el asa, apaga su fondo y se quita pasando un tercio', () => {
  const e = escena()
  const asa = new Elemento({ asa: true, padre: e.hoja })
  e.dedo(asa, bajar(300, 60), { suelta: false })
  assert.match(e.hoja.style.translate, /^0 2\d\d\.\dpx$/)
  assert.ok(Number(e.hoja.style.props['--a-jala']) > 0.4)
  e.hoja.oyentes.touchend({ type: 'touchend', touches: [], timeStamp: ahora + 300 })
  assert.equal(e.cerradas, 1)
})

test('si no alcanza regresa a su lugar, y no se cierra', () => {
  const e = escena()
  e.dedo(new Elemento({ asa: true, padre: e.hoja }), bajar(120, 60))
  assert.equal(e.cerradas, 0)
  pasaCuadros()
  assert.equal(e.hoja.style.translate, undefined)
  assert.equal(e.hoja.style.props['--a-jala'], undefined)
})

test('un tirón corto y rápido la quita; el que se arrepiente y sube, no', () => {
  const e = escena()
  e.dedo(new Elemento({ asa: true, padre: e.hoja }), bajar(110, 6))
  assert.equal(e.cerradas, 1)
  assert.equal(m.seQuita(300, -900, 600), false)
  assert.equal(m.seQuita(0, 900, 600), false)
})

test('desde lo de adentro: sólo con su lista hasta arriba y hacia abajo; si no, se desplaza la lista', () => {
  const arriba = escena()
  arriba.dedo(new Elemento({ padre: new Elemento({ padre: arriba.hoja }) }), bajar(400))
  assert.equal(arriba.cerradas, 1)

  const aMedias = escena()
  aMedias.dedo(new Elemento({ padre: new Elemento({ padre: aMedias.hoja, arriba: 40 }) }), bajar(400))
  assert.deepEqual([aMedias.cerradas, aMedias.detenidos], [0, 0])

  const subiendo = escena()
  subiendo.dedo(new Elemento({ padre: subiendo.hoja }), bajar(-300))
  assert.deepEqual([subiendo.cerradas, subiendo.detenidos], [0, 0])

  const deLado = escena()
  deLado.dedo(new Elemento({ padre: deLado.hoja }), [[20, 4], [80, 60], [90, 300]])
  assert.deepEqual([deLado.cerradas, deLado.detenidos], [0, 0])

  const ruleta = escena()
  ruleta.dedo(new Elemento({ padre: ruleta.hoja, toque: 'none' }), bajar(400))
  assert.deepEqual([ruleta.cerradas, ruleta.detenidos], [0, 0], 'la ruleta se queda con su dedo')
})

test('el primer aviso ya detiene al navegador: si se deja pasar, el gesto es suyo', () => {
  const e = escena()
  e.dedo(new Elemento({ padre: e.hoja }), [[0, 3]], { suelta: false })
  assert.equal(e.detenidos, 1)
})

test('un toque con el dedo tembloroso sigue siendo un toque', () => {
  const e = escena()
  e.dedo(new Elemento({ asa: true, padre: e.hoja }), [[1, 3], [2, 6]])
  assert.equal(e.cerradas, 0)
  assert.equal(e.hoja.style.translate, undefined)
})

test('la que no se debe cerrar cede poquito y regresa; la que siguió abierta, también', async () => {
  const firme = escena({ firme: () => true })
  firme.dedo(new Elemento({ asa: true, padre: firme.hoja }), bajar(400), { suelta: false })
  assert.ok(parseFloat(firme.hoja.style.translate.slice(2)) < 80)
  firme.hoja.oyentes.touchend({ type: 'touchend', touches: [], timeStamp: ahora })
  assert.equal(firme.cerradas, 0)

  const terca = escena()
  terca.sigue = true
  terca.dedo(new Elemento({ asa: true, padre: terca.hoja }), bajar(400))
  assert.equal(terca.cerradas, 1)
  await new Promise((r) => setTimeout(r, m.JALAR.espera + 40))
  pasaCuadros()
  assert.equal(terca.hoja.style.translate, undefined)
})

test('en calma regresa sin rebote, de una vez', () => {
  calma = true
  const e = escena()
  e.dedo(new Elemento({ asa: true, padre: e.hoja }), bajar(120, 60))
  calma = false
  assert.equal(e.hoja.style.translate, undefined)
  assert.equal(cuadros.length, 0)
})

/** Un control de lado y un dedo encima. */
function control() {
  const dice = []
  const g = m.useDeLado({ toma: (e, yaVa) => dice.push(yaVa ? 'toma arrastrando' : 'toma'), mueve: () => dice.push('mueve'), suelta: () => dice.push('suelta') })
  const de = { setPointerCapture: () => dice.push('captura') }
  const ev = (type, x, y, pointerType = 'touch') => ({ type, pointerId: 1, pointerType, button: 0, clientX: x, clientY: y, currentTarget: de, target: de })
  return { dice, g, ev }
}

test('un control de lado no se mueve cuando el dedo va de paso', () => {
  const { dice, g, ev } = control()
  g.onPointerDown(ev('pointerdown', 50, 50))
  assert.deepEqual(dice, [], 'con el dedo encima todavía no cambia nada')
  g.onPointerMove(ev('pointermove', 53, 70))
  g.onPointerMove(ev('pointermove', 90, 160))
  g.onPointerCancel(ev('pointercancel', 0, 0))
  assert.deepEqual(dice, [])
})

test('de lado lo toma a los 8 px; un toque y el mouse siguen igual que antes', () => {
  const lado = control()
  lado.g.onPointerDown(lado.ev('pointerdown', 50, 50))
  lado.g.onPointerMove(lado.ev('pointermove', 55, 51))
  assert.deepEqual(lado.dice, [])
  lado.g.onPointerMove(lado.ev('pointermove', 60, 51))
  lado.g.onPointerMove(lado.ev('pointermove', 90, 120))
  lado.g.onPointerUp(lado.ev('pointerup', 90, 120))
  assert.deepEqual(lado.dice, ['captura', 'toma arrastrando', 'mueve', 'suelta'])

  const toque = control()
  toque.g.onPointerDown(toque.ev('pointerdown', 50, 50))
  toque.g.onPointerUp(toque.ev('pointerup', 51, 51))
  assert.deepEqual(toque.dice, ['toma', 'suelta'])

  const mouse = control()
  mouse.g.onPointerDown(mouse.ev('pointerdown', 50, 50, 'mouse'))
  assert.deepEqual(mouse.dice, ['captura', 'toma'])
})

/** Los puntitos de un renglón y un dedo (o el mouse) que baja en ellos. */
function puntitos(pointerType = 'touch') {
  const dice = []
  const oyentes = {}
  globalThis.addEventListener = (t, f, { signal } = {}) => { oyentes[t] = f; signal?.addEventListener('abort', () => delete oyentes[t]) }
  const boton = { oyentes: {}, setPointerCapture: () => dice.push('captura'), addEventListener(t, f, { signal } = {}) { this.oyentes[t] = f; signal?.addEventListener('abort', () => delete this.oyentes[t]) } }
  m.alMantener(boton, { pointerId: 1, pointerType, clientX: 50, clientY: 50 }, () => dice.push('toma'))
  const detiene = () => { let si = false; boton.oyentes.touchmove?.({ cancelable: true, preventDefault: () => (si = true) }); return si }
  return { dice, boton, detiene, ev: (t, y) => oyentes[t]?.({ pointerId: 1, clientX: 50, clientY: y }) }
}
const quieto = () => new Promise((r) => setTimeout(r, m.JALAR.mantiene + 40))

test('los puntitos de una lista: el dedo de paso desplaza la página; el que se queda quieto toma el renglón', async () => {
  const paso = puntitos()
  assert.deepEqual([paso.dice, paso.detiene()], [[], false])
  paso.ev('pointermove', 70)
  await quieto()
  assert.deepEqual([paso.dice, paso.detiene()], [[], false])

  const toma = puntitos()
  toma.ev('pointermove', 53)
  await quieto()
  assert.deepEqual([toma.dice, toma.detiene()], [['captura', 'toma'], true])
  toma.ev('pointermove', 200)
  assert.equal(toma.detiene(), true, 'ya tomado, no se suelta por moverse')
  toma.ev('pointerup', 200)
  assert.equal(toma.detiene(), false)

  const soltado = puntitos()
  soltado.ev('pointerup', 50)
  await quieto()
  assert.deepEqual(soltado.dice, [])

  assert.deepEqual(puntitos('mouse').dice, ['captura', 'toma'], 'con mouse, al presionar')
})

// ─── Lo que atrapaba el dedo no vuelve ──────────────────────────────────────

const hojas = async (d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map((x) => (x.isDirectory() ? hojas(path.join(d, x.name)) : x.name.endsWith('.css') ? [path.join(d, x.name)] : [])))).flat()
/** Cada regla de una hoja: su selector y lo que dice. */
const reglas = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, d]) => [s.trim().replace(/\s+/g, ' '), d])

// `contain` de arriba abajo atrapa el dedo aunque a la lista no le falte nada por ver: sólo lo que va encima de todo lo lleva.
const ENCIMA = [':is(.a-dialogo, .a-menu-superficie, .a-panel) .a-desliza', '.a-desliza[data-llena]', '.a-cuenta-caja .a-desplegable-cuerpo', '.a-puerta', '.a-barra-lateral .a-nav-desliza', '.p-hoja-rollo']
test('ninguna lista de la página se queda con el dedo al llegar a su tope', async () => {
  const malas = []
  for (const f of [...(await hojas(path.join(SRC, 'styles'))), ...(await hojas(path.join(SRC, 'portal')))])
    for (const [s, d] of reglas(await readFile(f, 'utf8'))) if (/overscroll-behavior(-y)?:\s*(contain|none)/.test(d) && !s.startsWith('html') && !ENCIMA.includes(s)) malas.push(`${path.basename(f)}: ${s}`)
  assert.deepEqual(malas, [])
})

test('un campo no se queda con el dedo por tener la letra más alta que su renglón', async () => {
  const malas = []
  for (const f of [...(await hojas(path.join(SRC, 'styles'))), ...(await hojas(path.join(SRC, 'portal')))])
    for (const [s, d] of reglas(await readFile(f, 'utf8'))) if (/\b(input|textarea)$/.test(s) && Number(/line-height:\s*([\d.]+);/.exec(d)?.[1] ?? 2) < 1.3) malas.push(`${path.basename(f)}: ${s}`)
  assert.deepEqual(malas, [])
})

// Donde el dedo no desplaza nada: el asa de las hojas, el agarre de los estados de Mesas, la ruleta de la hora y el mapa mientras
// se edita. Los puntitos para ordenar una lista van en la orilla, por donde baja el pulgar: ésos esperan al dedo quieto.
const SUYO = /\[data-asa\]|desplegable-asa|p-hoja-asa|pliegue-toma|ruleta|sl-/
test('sólo las asas, la ruleta y el mapa en edición apagan el desplazamiento', async () => {
  const malas = []
  for (const f of [...(await hojas(path.join(SRC, 'styles'))), ...(await hojas(path.join(SRC, 'portal')))])
    for (const [s, d] of reglas(await readFile(f, 'utf8'))) if (/touch-action:\s*(none|pan-x)\s*(!important)?;/.test(d) && !SUYO.test(s)) malas.push(`${path.basename(f)}: ${s}`)
  assert.deepEqual(malas, [])
})

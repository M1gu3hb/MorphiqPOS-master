// Soltar una mesa encima de otra, en una máquina lenta: cuenta dónde se soltó, no lo último que alcanzó a dibujarse.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, SRC } from './pantalla-viva.mjs'

/** Lo poco de la página que se lee al cargar. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
const CAMBIA = { '~/momentos': 'export const momento = () => {}', '~/site/prefs': 'export const seMueve = () => false', '~/site/nombres': "export const LaMesa = (n) => 'La mesa ' + n" }
/** Tres mesas en fila en un plano de 1000 × 620: la 1 a la izquierda, la 2 en medio y la 3 a la derecha. */
const MESAS = [1, 2, 3].map((n) => ({ n, estado: n === 1 ? 'comiendo' : 'libre', zona: 'salon', x: n * 25, y: 30, w: 10, h: 10, sillas: 4, comensales: n === 1 ? 2 : 0 }))
const EN = { 1: [250, 300], 2: [500, 300], 3: [750, 300], fuera: [620, 300] }

let dir, m, oyen = new Set(), cuadros = []
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'unir-arrastrando-'))
  const contents = `import { vivir } from 'react'; import { useUnirArrastrando } from '~/routes/piezas/unir-arrastrando'
    export const abre = (d) => { let sale; const Plano = () => { sale = useUnirArrastrando(d); return null }; const p = vivir(Plano); return { baja: (e) => sale.alBajar(e), encima: () => (p.arbol(), sale.va?.encima?.n) } }`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], logLevel: 'error' })
  const oye = (que, f, o) => { const uno = { que, f }; oyen.add(uno); o?.signal?.addEventListener('abort', () => oyen.delete(uno)) }
  Object.assign(globalThis, {
    addEventListener: oye, removeEventListener() {}, document: new Proxy(nada, { get: (d, k) => (k === 'addEventListener' ? oye : d[k]) }), window: globalThis, screen: nada, history: nada, matchMedia: () => nada,
    location: { pathname: '/morphiqpos/mesas', search: '', hash: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    innerWidth: 1000, innerHeight: 620, scrollY: 0, scrollBy() {},
    requestAnimationFrame: (f) => cuadros.push(f), cancelAnimationFrame: (k) => void (cuadros[k - 1] = undefined),
  })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

/** Se toma la mesa 1. `pasa` mueve el mouse; `dibuja` deja que la pantalla alcance; `suelta` levanta el botón ahí. */
function toma() {
  oyen = new Set(); cuadros = []
  const unidas = [], mesa = { dataset: { mesa: '1' }, style: {}, isConnected: true, closest: () => mesa, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, setPointerCapture() {} }
  const plano = { current: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 620 }) } }
  const v = m.abre({ mesas: MESAS, consumo: (n) => (n === 1 ? 300 : 0), plano, alUnir: (una, otra) => unidas.push([una, otra]) })
  const de = ([clientX, clientY], buttons = 1) => ({ pointerId: 1, pointerType: 'mouse', isPrimary: true, isTrusted: true, button: 0, buttons, clientX, clientY, target: mesa, currentTarget: mesa })
  const manda = (que, e) => { for (const o of [...oyen]) if (o.que === que && oyen.has(o)) o.f(e) }
  v.baja(de(EN[1]))
  return { unidas, encima: v.encima, pasa: (a) => manda('pointermove', de(EN[a])), dibuja: () => cuadros.splice(0).forEach((f) => f?.()), suelta: (a) => manda('pointerup', de(EN[a], 0)), esc: () => manda('keydown', { key: 'Escape', preventDefault() {}, stopImmediatePropagation() {} }) }
}

test('se suelta sobre la 3 antes de que la pantalla alcance: se une con la 3, no con la 2 por la que sólo pasó', () => {
  const g = toma()
  g.pasa(2); g.dibuja()
  assert.equal(g.encima(), 2)
  g.pasa(3); g.suelta(3)
  assert.deepEqual(g.unidas, [[1, 3]])
})

test('se suelta en el piso después de pasar sobre la 2: no une nada', () => {
  const g = toma()
  g.pasa(2); g.dibuja(); g.pasa('fuera'); g.suelta('fuera')
  assert.deepEqual(g.unidas, [])
})

test('un arrastre tan rápido que no se alcanzó a dibujar ni una vez también une', () => {
  const g = toma()
  g.pasa(2); g.suelta(2)
  assert.deepEqual(g.unidas, [[1, 2]])
})

test('Esc cancela, aunque ya esté encima de otra', () => {
  const g = toma()
  g.pasa(2); g.dibuja(); g.esc(); g.suelta(2)
  assert.deepEqual(g.unidas, [])
})

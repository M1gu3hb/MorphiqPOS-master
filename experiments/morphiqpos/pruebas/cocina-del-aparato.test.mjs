// La Cocina de cada aparato (P29): la vista por estación viene apagada, el aparato recuerda su estación y su orden, y lo que se
// canceló se quita con un toque. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
globalThis.document ??= nada
const cajon = new Map()
globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k) }
let dir, archivo, m
/** Otra copia del programa, como si el aparato se volviera a abrir. */
let vez = 0
const abrir = () => import(`${pathToFileURL(archivo).href}?${++vez}`)
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'cocina-aparato-'))
  archivo = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: `export * from '~/site/mi-estacion'; export { cocinaGuardada, guardarEstaciones } from '~/site/estaciones'; export { DE_FABRICA } from '~/data/estaciones'; export { comandaDe, enCocina, faseDeComanda } from '~/data/cocina'; export { darseEnterado, entraComanda, sesion } from '~/site/sesion'`, resolveDir: SRC, loader: 'ts' },
    outfile: archivo, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'false' }, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.css': 'empty', '.glb': 'empty' },
  })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  cajon.clear()
  delete globalThis.location
  m = await abrir()
})

test('de fábrica la vista por estación está apagada: elegir una estación sigue en tarjetas', () => {
  assert.equal(m.cocinaGuardada().porEstacion, false)
  m.ponerMia({ id: 'brasa' })
  assert.equal(m.miEstacion(), 'brasa')
  assert.equal(m.enPapeles(), false)
})
test('prendida, la estación elegida se ve en papeles y «Todo» sigue en tarjetas', () => {
  m.guardarEstaciones({ ...m.cocinaGuardada(), porEstacion: true })
  assert.equal(m.enPapeles(), false, 'sin estación elegida')
  m.ponerMia({ id: 'brasa' })
  assert.equal(m.enPapeles(), true)
  m.ponerMia({ id: m.TODO })
  assert.equal(m.enPapeles(), false)
})
test('el aparato recuerda su estación, su orden y si enseña las que salieron', async () => {
  m.ponerMia({ id: 'barra', orden: 'mesa', salidas: false })
  m.guardarEstaciones({ ...m.cocinaGuardada(), porEstacion: true })
  const otra = await abrir()
  assert.equal(otra.miEstacion(), 'barra')
  assert.equal(otra.enPapeles(), true)
  assert.deepEqual(JSON.parse(cajon.get('morphiqpos-mi-estacion')), { id: 'barra', modo: 'comanda', orden: 'mesa', salidas: false })
})
test('si su estación ya no existe, el aparato ve todo', () => {
  m.ponerMia({ id: 'postres' })
  assert.equal(m.miEstacion(), m.TODO)
})
test('lo guardado que no se entiende vale como nuevo', async () => {
  cajon.set('morphiqpos-mi-estacion', '{"id":7,"orden":"al revés","salidas":"no"')
  assert.equal((await abrir()).miEstacion(), 'todo')
})
test('el código de una estación deja ese aparato en ella, con sus papeles', async () => {
  globalThis.location = { search: '?estacion=linea', pathname: '/morphiqpos/cocina', origin: 'https://x', href: 'https://x/morphiqpos/cocina?estacion=linea' }
  let quedo
  globalThis.history = { state: null, replaceState: (_, __, url) => (quedo = url) }
  const otra = await abrir()
  assert.equal(otra.miEstacion(), 'linea')
  assert.equal(otra.enPapeles(), true)
  assert.equal(quedo, '/morphiqpos/cocina', 'la dirección queda limpia: al volver a abrir manda lo que se eligió aquí')
  assert.match(otra.direccionDe('linea'), /\?estacion=linea$/)
})

const cancelada = (p) => ({ ...p, cantidad: 0, canceladas: 1, hecha: true })
test('darse por enterado quita lo cancelado y la mesa sigue con lo demás', () => {
  const c = m.comandaDe(3, 60, [['arrachera', 1], ['flan', 1]], { id: 'r3.8' })
  m.entraComanda({ ...c, piezas: [cancelada(c.piezas[0]), c.piezas[1]] })
  m.darseEnterado('r3.8', c.piezas[0].id)
  const queda = m.sesion().cocina.find((x) => x.id === 'r3.8')
  assert.deepEqual(queda.piezas.map((p) => !!p.enterada), [true, false])
  assert.ok(m.enCocina(queda), 'lo demás se sigue cocinando')
})
test('si todo se canceló, al enterarse se cierra: nadie la espera en el pase', () => {
  const c = m.comandaDe(3, 60, [['arrachera', 1], ['flan', 1]], { id: 'r3.9' })
  m.entraComanda({ ...c, piezas: c.piezas.map(cancelada) })
  m.darseEnterado('r3.9', c.piezas[0].id)
  assert.ok(m.enCocina(m.sesion().cocina.find((x) => x.id === 'r3.9')), 'falta una por ver')
  m.darseEnterado('r3.9', c.piezas[1].id)
  const queda = m.sesion().cocina.find((x) => x.id === 'r3.9')
  assert.ok(!m.enCocina(queda) && queda.servida, 'ni en cocina ni esperando a su mesero')
})

// La pantalla de una estación (P29): qué le toca, qué puede esperar, a quién detiene, los montones de lo igual y el pase.
// Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'estacion-'))
  const contents = `export * from '~/data/estacion'; export { comandaDe } from '~/data/cocina'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const NADIE = new Set()
const de = (mesa, hace, recetas, id = `r${mesa}`) => m.comandaDe(mesa, hace, recetas, { id })
const hecha = (c, ...cuales) => ({ ...c, piezas: c.piezas.map((p, i) => (cuales.includes(i) ? { ...p, hecha: true } : p)) })

test('una estación sólo ve lo suyo, de lo más viejo a lo más nuevo', () => {
  const todas = [de(1, 60, [['arrachera', 1]]), de(2, 300, [['arrachera', 1], ['flan', 1]]), de(3, 500, [['cerveza', 2]])]
  assert.deepEqual(m.colgadas(todas, 'brasa', NADIE).map((c) => c.mesa), [2, 1])
})
test('lo terminado se queda en el papel sólo mientras se puede regresar', () => {
  const c = hecha(de(1, 60, [['arrachera', 1], ['cerveza', 1]]), 0)
  assert.equal(m.colgadas([c], 'brasa', NADIE).length, 0)
  assert.equal(m.colgadas([c], 'brasa', new Set([c.piezas[0].id])).length, 1)
})
test('lo rápido espera a lo tardado para que la mesa salga junta', () => {
  const c = de(4, 0, [['arrachera', 1], ['flan', 1]])
  assert.equal(m.espera(c, c.piezas[1], Date.now()), 8)
  assert.equal(m.espera(c, c.piezas[0], Date.now()), 0)
  const tarde = de(4, 9 * 60, [['arrachera', 1], ['flan', 1]])
  assert.equal(m.espera(tarde, tarde.piezas[1], Date.now()), 0, 'ya es hora')
})
test('las bebidas no esperan ni detienen', () => {
  const c = de(4, 0, [['arrachera', 1], ['cerveza', 2]])
  assert.equal(m.espera(c, c.piezas[1], Date.now()), 0)
  assert.equal(m.laDetiene(hecha(c, 1), 'brasa'), false, 'sola en su mesa no detiene a nadie')
})
test('dice que detiene la mesa cuando lo de las demás ya salió', () => {
  const c = de(5, 60, [['arrachera', 1], ['aguachile', 1]])
  assert.equal(m.laDetiene(c, 'brasa'), false)
  assert.equal(m.laDetiene(hecha(c, 1), 'brasa'), true)
  assert.equal(m.laDetiene(hecha(c, 1), 'linea'), false)
})
test('junta lo igual de varias mesas y no cuenta lo ya hecho', () => {
  const todas = [de(1, 60, [['arrachera', 2]]), hecha(de(2, 90, [['arrachera', 1], ['ribeye', 1]]), 0), de(3, 300, [['arrachera', 3]])]
  const [uno, dos] = m.montones(todas, 'brasa', NADIE)
  assert.deepEqual([uno.platillo, uno.cuantos, uno.piezas.length], ['arrachera', 5, 2])
  assert.equal(dos.platillo, 'ribeye')
})
test('lo cancelado se queda hasta que alguien se da por enterado', () => {
  const c = de(1, 60, [['arrachera', 1]])
  const con = (que) => ({ ...c, piezas: [{ ...c.piezas[0], cantidad: 0, canceladas: 1, hecha: true, ...que }] })
  assert.equal(m.colgadas([con({})], 'brasa', NADIE).length, 1)
  assert.equal(m.colgadas([con({ enterada: true })], 'brasa', NADIE).length, 0)
  assert.equal(m.completa(con({})), false, 'una comanda cancelada entera no sale al pase')
})
test('el pase enseña primero lo completo y dice a quién se espera', () => {
  const falta = hecha(de(1, 600, [['arrachera', 1], ['aguachile', 2]]), 0)
  const lista = hecha(de(2, 60, [['arrachera', 1]]), 0)
  const sin = de(3, 700, [['arrachera', 1]])
  assert.deepEqual(m.enElPase([falta, lista, sin], 'brasa').map((c) => c.mesa), [2, 1])
  assert.deepEqual(m.faltan(falta), [{ estacion: 'linea', cuantas: 2 }])
})

// La nota de compra a medio llenar: empieza con lo que falta, el importe sigue a la cantidad, y avisa lo que sube antes de guardarla.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const HOY = new Date(2026, 11, 23, 19, 40).getTime()
let dir, m, a
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'nota-'))
  const salida = path.join(dir, 'm.mjs')
  await build({ stdin: { contents: `export * from '~/data/nota-compra'; export * from '~/data/almacen'; export { almacenDeMuestra } from '~/data/almacen-muestra'`, resolveDir: SRC, loader: 'ts' }, outfile: salida, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'false' }, logLevel: 'silent' })
  m = await import(pathToFileURL(salida))
  a = m.almacenDeMuestra(HOY)
})
after(() => rm(dir, { recursive: true, force: true }))

test('empieza con lo que falta de ese proveedor, a lo que costó la última vez', () => {
  const falta = m.porComprar(a, HOY).find((n) => n.proveedor === 'huerta')
  const b = m.empezarNota(a, 'huerta', HOY)
  assert.deepEqual(b.renglones.map((r) => [r.insumo, r.cuantas]), falta.renglones.map((r) => [r.insumo, r.cuantas]))
  assert.equal(m.totalDe(b), falta.total)
  assert.equal(b.pago, 'efectivo', 'sin crédito se paga al recibir')
  assert.equal(m.empezarNota(a, 'roble', HOY).pago, 'credito')
})

test('el importe sigue a la cantidad, y en cero el renglón se va', () => {
  let b = m.agregarA({ proveedor: 'roble', renglones: [], folio: '', pago: 'credito' }, m.insumoDe(a, 'arrachera'), 2)
  const de2 = m.totalDe(b)
  b = m.conCuantas(b, 'arrachera', 3)
  assert.equal(m.totalDe(b), Math.round(de2 * 1.5))
  assert.equal(m.agregarA(b, m.insumoDe(a, 'arrachera')), b, 'lo que ya está no se repite')
  assert.equal(m.conCuantas(b, 'arrachera', 0).renglones.length, 0)
})

test('no se guarda vacía ni con un renglón sin importe, y dice qué le falta', () => {
  const vacia = { proveedor: null, renglones: [], folio: '', pago: 'efectivo' }
  assert.match(m.leFalta(a, vacia), /qué trajo/)
  const b = m.agregarA(vacia, m.insumoDe(a, 'hierbabuena'))
  assert.match(m.leFalta(a, b), /hierbabuena/)
  assert.equal(m.leFalta(a, m.conImporte(b, 'hierbabuena', 1500)), null)
})

test('avisa lo que sube antes de guardar, y no cambia nada mientras tanto', () => {
  let b = m.agregarA({ proveedor: 'roble', renglones: [], folio: 'A-1', pago: 'credito' }, m.insumoDe(a, 'arrachera'), 4)
  assert.deepEqual(m.loQueSube(a, b, HOY), [], 'al mismo precio no sube nada')
  b = m.conImporte(b, 'arrachera', Math.round(m.totalDe(b) * 1.6))
  const [s] = m.loQueSube(a, b, HOY)
  assert.equal(s.insumo, 'arrachera')
  assert.ok(s.platillos.some((p) => p.id === 'arrachera' && p.margenAhora < p.margenAntes))
  assert.equal(m.insumoDe(a, 'arrachera').costo, s.antes)
})

test('pagada, la nota lleva su pago completo; a crédito, ninguno', () => {
  const b = m.agregarA({ proveedor: 'huerta', renglones: [], folio: ' 88 ', pago: 'efectivo' }, m.insumoDe(a, 'arrachera'))
  assert.deepEqual(m.aNota(b).pagos, [{ forma: 'efectivo', centavos: m.totalDe(b) }])
  assert.equal(m.aNota(b).folio, '88')
  assert.deepEqual(m.aNota({ ...b, pago: 'credito' }).pagos, [])
})

test('subir y bajar la cantidad no se come centavos: al volver, el importe es el que se escribió', () => {
  const vacia = { proveedor: null, renglones: [], folio: '', pago: 'credito' }
  let b = m.conImporte(m.conCuantas(m.agregarA(vacia, m.insumoDe(a, 'arrachera')), 'arrachera', 3), 'arrachera', 100_000)
  for (const n of [2, 1, 2, 3, 7, 3]) b = m.conCuantas(b, 'arrachera', n)
  assert.equal(m.totalDe(b), 100_000)
  assert.equal(m.totalDe(m.conCuantas(b, 'arrachera', 2)), 66_667)
})

// Lo que se paga «De la caja» en Almacén: el efectivo sale del turno por la misma puerta que cualquier salida, no sale más de lo
// que hay, y deshacer lo regresa una sola vez. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
globalThis.document = nada
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location ??= { pathname: '/', search: '', hash: '', href: 'http://localhost/' }
globalThis.window = new Proxy({ addEventListener() {}, localStorage: globalThis.localStorage, setTimeout, clearTimeout }, { get: (o, k) => (k in o ? o[k] : k in globalThis ? globalThis[k] : nada) })

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'almacen-caja-'))
  const contents = `export * from '~/site/almacen'; export { cifrasDelTurno } from '~/site/datos/estado'; export { sacadoSinPin, sesion, abrirTurno, cerrarTurno, deshacerMovimiento } from '~/site/sesion'; export { debe, totalQueSeDebe } from '~/data/almacen'; export { numeroEscrito } from '~/ui/en-su-lugar'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, define: { __MOTOR__: 'false' }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const enCaja = () => Math.round(m.cifrasDelTurno(m.sesion()).debeHaber * 100)
const compra = (total, forma = 'efectivo') => ({ proveedor: 'huerta', renglones: [{ insumo: 'aguacate', trae: '1000', cuantas: '1', total }], pagos: [{ forma, centavos: total, caja: 'principal' }] })
const hay = () => m.almacenVivo().insumos.find((i) => i.id === 'aguacate').existencia

test('una compra de contado saca de la caja lo justo, y deshacerla lo regresa una sola vez', () => {
  const [caja, antes, salidas] = [enCaja(), hay(), m.sesion().movimientos.length]
  const r = m.registrarCompra(compra(12_345))
  assert.equal(enCaja(), caja - 12_345)
  assert.equal(Number(hay()), Number(antes) + 1000)
  assert.equal(m.sesion().movimientos.length, salidas + 1)
  assert.equal(m.deshacerOperacion(r.operacion), null)
  assert.deepEqual([enCaja(), hay()], [caja, antes])
  assert.ok(m.deshacerOperacion(r.operacion) !== undefined)
  assert.equal(enCaja(), caja, 'dos veces no regresa el dinero dos veces')
})

test('si el dinero ya se regresó desde la caja, deshacer la compra no lo regresa otra vez', () => {
  const [caja, antes] = [enCaja(), hay()]
  const r = m.registrarCompra(compra(5_000))
  assert.ok(m.deshacerMovimiento(m.sesion().movimientos.at(-1).id))
  assert.equal(enCaja(), caja)
  assert.equal(m.deshacerOperacion(r.operacion), null)
  assert.deepEqual([enCaja(), hay()], [caja, antes])
})

test('no sale más de lo que hay en el cajón: dice por qué y no guarda nada a medias', () => {
  const [caja, antes, total] = [enCaja(), hay(), m.almacenVivo().operaciones.length]
  assert.match(m.noSaleDeLaCaja(m.sesion(), caja + 1), /En el cajón debe haber/)
  assert.equal(m.noSaleDeLaCaja(m.sesion(), caja), null, 'hasta el último centavo sí')
  assert.equal(m.registrarCompra(compra(caja + 1)), null)
  assert.equal(m.registrarGasto({ dice: 'Renta', total: caja + 1, pagos: [{ forma: 'efectivo', centavos: caja + 1 }], fijo: 'renta' }), null)
  assert.deepEqual([enCaja(), hay(), m.almacenVivo().operaciones.length], [caja, antes, total])
})

test('por transferencia la caja no se entera', () => {
  const caja = enCaja()
  const r = m.registrarCompra(compra(99_999_900, 'transferencia'))
  assert.equal(enCaja(), caja)
  assert.equal(m.deshacerOperacion(r.operacion), null)
  assert.equal(enCaja(), caja)
})

test('un número se entiende con coma de miles o de decimales, y lo que no es número no pasa', () => {
  assert.deepEqual(['1,250', '1,250.50', '12,5', '118.45', '0.5', ',5'].map(m.numeroEscrito), [1250, 1250.5, 12.5, 118.45, 0.5, 0.5])
  assert.ok(['', '.', '1.2.3'].map(m.numeroEscrito).every(Number.isNaN))
})

test('pagar lo que se debe, de la caja: baja la deuda y el cajón lo mismo, y vuelve igual', () => {
  const [d] = [...m.debe(m.almacenVivo())].sort((x, y) => x.debe - y.debe)
  const [caja, deuda] = [enCaja(), m.totalQueSeDebe(m.almacenVivo())]
  const parte = Math.min(d.debe, 10_001)
  const r = m.registrarPago([{ id: d.id, centavos: parte }], { forma: 'efectivo', centavos: parte }, 'El Roble')
  assert.deepEqual([caja - enCaja(), deuda - m.totalQueSeDebe(m.almacenVivo())], [parte, parte])
  assert.equal(m.deshacerOperacion(r.operacion), null)
  assert.deepEqual([enCaja(), m.totalQueSeDebe(m.almacenVivo())], [caja, deuda])
})

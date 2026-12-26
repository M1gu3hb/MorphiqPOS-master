// Reportes de Negocio: cualquier periodo, lo que deja cada platillo y el archivo que se baja.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'data', 'reportes.ts')], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': SRC }, logLevel: 'silent' })
const r = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
const dos = (n) => String(n).padStart(2, '0')
const hace = (dias) => {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

test('un periodo libre dice lo mismo que la semana y el mes cuando son los mismos días', () => {
  assert.equal(r.reporteDe(hace(6), hace(0)).venta, r.REPORTES.semana.venta)
  assert.equal(r.reporteDe(hace(29), hace(0)).venta, r.REPORTES.mes.venta)
  const uno = r.reporteDe(hace(3), hace(3))
  assert.equal(uno.dias.length, 1)
  assert.equal(uno.venta, r.REPORTES.semana.dias.at(-4).venta)
})

test('al revés se acomoda, el futuro no cuenta y no pasa de tres meses', () => {
  assert.deepEqual(r.reporteDe(hace(2), hace(9)).dias.length, 8)
  assert.equal(r.reporteDe(hace(4), hace(-5)).dias.length, 5)
  assert.equal(r.reporteDe(hace(400), hace(0)).dias.length, r.LARGO_MAXIMO)
})

test('las partes suman el total: formas de pago, meseros y barras por semana', () => {
  const x = r.reporteDe(hace(61), hace(10))
  const suma = (ns) => Math.round(ns.reduce((t, n) => t + n, 0) * 100) / 100
  assert.ok(Math.abs(suma(x.metodos.map((m) => m.monto)) - x.venta) < 0.02)
  assert.ok(Math.abs(suma(x.meseros.map((m) => m.venta)) - x.venta) < 0.05)
  const barras = r.barrasDe(x)
  assert.ok(barras.length <= 14, 'más de un mes se junta por semana')
  assert.equal(suma(barras.map((b) => b.venta)), x.venta)
})

test('lo que deja un platillo: su precio menos sus insumos; sin costo no se inventa', () => {
  const { platillos, lentos } = r.REPORTES.semana
  for (const p of platillos) assert.ok(p.costo > 0 && p.costo < p.venta && r.dejaDe(p) === Math.round((1 - p.costo / p.venta) * 100), p.nombre)
  const sin = lentos.find((p) => p.costo === null)
  assert.ok(sin, 'uno del ejemplo no tiene costo')
  assert.equal(r.dejaDe(sin), null)
})

test('el archivo se abre en Excel: acentos, comillas y nada que se ejecute', () => {
  const x = { ...r.REPORTES.semana, meseros: [{ nombre: '=SUMA(A1)"x"', iniciales: 'x', venta: 10.5, mesas: 1, propina: 0 }] }
  const csv = r.enCsv(x)
  assert.ok(csv.startsWith('\ufeff'))
  assert.match(csv, /"'=SUMA\(A1\)""x""",1,10\.50,0\.00/)
  assert.match(csv, /sábado|miércoles/) // El día de hoy sale como «Hoy».
  assert.ok(csv.includes(`Total,${x.venta.toFixed(2)}`))
})

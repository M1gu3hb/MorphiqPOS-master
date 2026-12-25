// Corte completo (P25): la propina de cada quien suma lo que dejaron, lo que no se cobró sale uno por uno, los montones se
// nivelan sólo cuando cuadra y las pistas valen justo la diferencia. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
let dir, m, hoy
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'cierre-'))
  const contents = `export * from '~/data/tickets'; export * from '~/data/tickets-ejemplo'; export * from '~/data/cierre'; export { CIFRAS_EJEMPLO, PROPINAS_PAGADAS } from '~/data/caja'; export { MESEROS } from '~/data/restaurante'; export { abrirTurno, anotarCorte, cajonDelTurno, cerrarTurno, ponerCajaDeEjemplo, propinaPorEntregar, reabrirTurno, registrarMovimiento, sesion, ultimoCorte } from '~/site/sesion'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  hoy = m.leerEjemplo(m.HOY, 'hoy', 4180)
})
after(() => rm(dir, { recursive: true, force: true }))

const c = (n) => Math.round(n * 100)
const suma = (xs, de) => xs.reduce((t, x) => t + c(de(x)), 0) / 100
const propinaDeHoy = () => Object.values(m.CIFRAS_EJEMPLO.hoy.propinas).reduce((t, n) => t + c(n), 0) / 100
const entrega = (id, para, monto, mas = {}) => ({ id, concepto: m.PROPINAS_PAGADAS, monto: -monto, para, ...mas })

test('la propina es de quien atendió y, con lo de cocina, suma lo que dejaron al centavo', () => {
  for (const cocina of [0, 7, 30, 50]) assert.equal(suma(m.repartoDePropinas(hoy, [], cocina), (p) => p.toca), propinaDeHoy(), `cocina ${cocina} %`)
  const sola = m.repartoDePropinas(hoy, [], 0)
  for (const x of m.MESEROS.filter((x) => !x.nadie)) assert.equal(sola.find((p) => p.nombre === x.corto)?.toca, x.propina, x.corto)
  assert.equal(sola.some((p) => p.nombre === m.COCINA), false, 'sin parte para cocina no sale')
})
test('lo entregado baja lo que falta de esa persona, y al deshacerlo vuelve', () => {
  const [una] = m.repartoDePropinas(hoy, [], 30)
  const dio = [entrega('m1', una.nombre, 100)]
  const de = (cajon) => m.repartoDePropinas(hoy, cajon, 30).find((p) => p.nombre === una.nombre)
  assert.deepEqual([de(dio).entregada, c(de(dio).falta), de(dio).ultima], [100, c(una.toca) - 10000, 'm1'])
  assert.equal(de([...dio, { id: 'm2', concepto: 'Se deshizo: Propinas pagadas', monto: 100, deshace: 'm1' }]).falta, una.toca)
})
test('la propina que se le regresó al cliente ya no se reparte', () => {
  const una = hoy.find((v) => v.estado === 'cobrada' && m.propinaDeVenta(v) > 1)
  const regresa = { id: 'v1', folio: una.folio, hora: '20:00', piezas: {}, consumo: 0, propina: 1, por: [], motivo: 'No quedó contento', quien: 'Ana', autorizo: 'Maydana' }
  const ventas = hoy.map((v) => (v === una ? { ...v, devoluciones: [...v.devoluciones, regresa] } : v))
  const toca = (vs) => c(m.repartoDePropinas(vs, [], 0).find((p) => p.nombre === una.mesero).toca)
  assert.equal(toca(ventas), toca(hoy) - 100)
})
test('lo que se le quedó a deber en el corte anterior se le suma, y también sale quien hoy no atendió', () => {
  const [una] = m.repartoDePropinas(hoy, [], 30)
  const antes = [{ nombre: una.nombre, monto: 120.5 }, { nombre: 'Quien descansa', monto: 80 }]
  const hoyDe = (cajon) => m.repartoDePropinas(hoy, cajon, 30, antes)
  const suya = hoyDe([]).find((p) => p.nombre === una.nombre)
  assert.deepEqual([c(suya.toca), c(suya.falta), suya.deAntes, suya.cuentas], [c(una.toca) + 12050, c(una.falta) + 12050, 120.5, una.cuentas])
  assert.deepEqual(hoyDe([]).at(-1), { nombre: 'Quien descansa', cuentas: 0, toca: 80, entregada: 0, falta: 80, deAntes: 80, ultima: undefined })
  assert.equal(hoyDe([entrega('m1', 'Quien descansa', 80)]).at(-1).falta, 0, 'al entregarlo ya no se debe')
  assert.equal(una.deAntes, undefined, 'sin deuda no se dice nada')
})
test('lo que se debe pasa de un corte al turno siguiente de esa caja; si el corte se reabre, se quita', () => {
  m.ponerCajaDeEjemplo('cerrada')
  m.abrirTurno(2000, 'Ana Prueba')
  const { aqui, turno } = m.sesion()
  const porDar = [{ nombre: 'Itzel', monto: 90 }]
  const corte = { id: aqui, caja: 'Barra', folio: turno.folio, quien: 'Ana Prueba', fecha: 'hoy', hora: '23:10', venta: 0, propina: 0, tickets: 0, diferencia: 0, porDar }
  assert.equal(m.cerrarTurno(2000, 2000), true)
  m.anotarCorte({ ...corte, porDar: [] })
  m.anotarCorte(corte)
  assert.equal(m.sesion().cortes.filter((x) => x.folio === turno.folio).length, 1, 'anotado otra vez, se queda el último')
  m.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual(m.ultimoCorte(m.sesion(), aqui, m.sesion().turno.folio)?.porDar, porDar)
  assert.equal(m.ultimoCorte(m.sesion(), 'otra-caja'), undefined, 'lo de una caja no se le carga a otra')
  assert.equal(m.cerrarTurno(2000, 2000), true)
  m.anotarCorte({ ...corte, folio: m.sesion().turnoPrevio.folio, porDar: [] })
  m.reabrirTurno()
  assert.deepEqual(m.sesion().cortes.map((x) => x.folio), [turno.folio], 'al reabrir sólo se quita el suyo')
  assert.deepEqual(m.ultimoCorte(m.sesion(), aqui, m.sesion().turno.folio)?.porDar, porDar)
})
test('lo que no se cobró sale uno por uno y dice lo que ya estaba hecho', () => {
  const b = m.loQueBajo(hoy, [{ id: 'x1', clase: 'platillo', mesa: 4, hora: '19:40', detalle: '1 Flan', motivo: 'Error al capturar', quien: 'Itzel', monto: 95 }])
  assert.equal(b.descuentos.length, hoy.filter((v) => v.descuento && v.folio).length)
  assert.deepEqual(b.cancelado.map((x) => [x.monto > 0, x.hecho]), [[true, false], [true, true]])
  assert.ok(b.devuelto.length >= 3 && b.devuelto.every((x) => x.monto > 0 && x.dice && x.motivo))
})
test('los montones crecen con cada pieza y siempre caben', () => {
  assert.equal(m.altoDe(0), 0)
  for (let n = 1; n < 60; n++) assert.ok(m.altoDe(n) > m.altoDe(n - 1) && m.altoDe(n) < 1)
})
test('el hueco se abre en el billete más grande que cabe en la diferencia; si cuadra no hay', () => {
  assert.equal(m.huecoDe(0.3, 17776.5), null)
  assert.deepEqual([m.huecoDe(-4, 17776.5).valor, m.huecoDe(-742, 17776.5).valor, m.huecoDe(200, 17776.5).falta], [2, 500, false])
  assert.ok(m.huecoDe(-17776.5, 17776.5).alto < m.NIVEL)
})
test('las pistas valen justo la diferencia, y no hay si cuadra', () => {
  const propinas = m.repartoDePropinas(hoy, [], 30)
  const con = (dif, mas = {}) => m.porQueNoCuadra(dif, { ventas: hoy, propinas, cajon: [], fondo: 2000, dejado: 2000, ...mas })
  assert.deepEqual(con(0), [])
  assert.deepEqual(con(-3.17), [])
  assert.match(con(-propinas[0].falta)[0].dice, new RegExp(propinas[0].nombre))
  assert.equal(con(-816)[0].venta, 'MP-4177', 'un cobro en efectivo que fue con tarjeta')
  assert.equal(con(1413).some((p) => p.venta === 'MP-4176'), true, 'y al revés')
  assert.match(con(-500, { dejado: 1500 })[0].dice, /corte anterior dejó/)
  const hielo = { concepto: 'Hielo', monto: -380 }
  assert.match(con(380, { cajon: [{ id: 'a', ...hielo }, { id: 'b', ...hielo }] })[0].dice, /dos veces/)
  // Lo que apunta al otro lado no es pista: si falta, no fue una salida de más; si sobra, no fue una propina ya entregada.
  assert.equal(con(-380, { cajon: [{ id: 'a', ...hielo }] }).some((p) => p.id === 'a'), false)
  assert.equal(con(propinas[0].falta).some((p) => p.propina), false)
})
test('lo cancelado pasada la medianoche va antes que lo de las once', () => {
  const x = (id, hora) => ({ id, clase: 'platillo', mesa: 4, hora, detalle: '1 Flan', motivo: 'Error al capturar', quien: 'Itzel', monto: 95 })
  assert.deepEqual(m.loQueBajo([], [x('a', '23:10'), x('b', '00:20'), x('c', '19:40')]).cancelado.map((y) => y.id), ['b', 'a', 'c'])
})

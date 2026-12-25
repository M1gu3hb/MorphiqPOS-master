// Ventas (P15): que el día de ejemplo sume lo que ya dicen las demás pantallas, qué se puede devolver y cuánto vale, por dónde
// sale el dinero y cómo se encuentra una venta. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m, hoy, ayer
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'ventas-'))
  const contents = `export * from '~/data/tickets'; export * from '~/data/tickets-ejemplo'; export { DIAS, MESEROS } from '~/data/restaurante'; export { CIFRAS_EJEMPLO, TICKETS_EJEMPLO } from '~/data/caja'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  hoy = m.leerEjemplo(m.HOY, 'hoy', 4180)
  ayer = m.leerEjemplo(m.AYER, 'ayer', 4036)
})
after(() => rm(dir, { recursive: true, force: true }))

const c = (n) => Math.round(n * 100)
const suma = (xs, de) => xs.reduce((t, x) => t + c(de(x)), 0) / 100
/** Lo que quedó cobrado: sin lo que se devolvió. */
const quedo = (v) => m.consumoDeVenta(v) - v.devoluciones.reduce((t, d) => t + d.consumo, 0)
const cobradas = (vs) => vs.filter((v) => v.estado === 'cobrada' || v.estado === 'parte')

test('los tickets de los dos días suman lo que dicen Inicio, Corte y Negocio', () => {
  for (const [vs, id] of [[hoy, 'hoy'], [ayer, 'ayer']]) {
    const dia = m.DIAS[id], suyas = cobradas(vs)
    assert.equal(suyas.length, dia.tickets)
    assert.equal(suma(suyas, quedo), dia.venta)
    assert.equal(suma(suyas, m.propinaDeVenta), dia.propinas)
    for (const h of dia.horas.filter((x) => !x.pronostico)) assert.equal(suma(suyas.filter((v) => Number(v.hora.slice(0, 2)) === h.hora), quedo), h.venta, `${id} ${h.hora} h`)
    for (const metodo of ['efectivo', 'tarjeta', 'transferencia']) {
      const de = suyas.filter((v) => v.pagos[0].metodo === metodo)
      assert.equal(suma(de, quedo), m.CIFRAS_EJEMPLO[id].venta[metodo])
      assert.equal(suma(de, m.propinaDeVenta), m.CIFRAS_EJEMPLO[id].propinas[metodo])
    }
  }
  for (const q of m.MESEROS) {
    const de = cobradas(hoy).filter((v) => v.mesero === q.corto)
    assert.equal(suma(de, quedo), q.venta)
    assert.equal(suma(de, m.propinaDeVenta), q.propina)
  }
})
test('los folios van seguidos y los últimos son los que ya enseña Corte', () => {
  const folios = [...ayer, ...hoy].filter((v) => v.folio).map((v) => Number(v.folio.slice(3)))
  assert.ok(folios.every((f, i) => i === 0 || f === folios[i - 1] + 1))
  for (const t of m.TICKETS_EJEMPLO) {
    const v = hoy.find((x) => x.folio === t.folio)
    assert.deepEqual([v.hora, v.mesa, v.pagos[0].metodo, m.consumoDeVenta(v), m.propinaDeVenta(v)], [t.hora, t.mesa, t.metodo, t.total, t.propina])
  }
})

const venta = (que = {}) => ({
  id: 'x', folio: 'MP-1042', dia: 'hoy', hora: '14:00', mesa: 7, mesero: 'Itzel', cliente: 'Renata Vélez', estado: 'cobrada', devoluciones: [],
  renglones: [{ id: '0', platillo: 'arrachera', nombre: 'Arrachera marinada', cant: 1, total: 385 }, { id: '1', platillo: 'jamaica', nombre: 'Agua de jamaica', cant: 3, total: 100 }],
  descuento: { nombre: '10 %', monto: 48.5 }, pagos: [{ metodo: 'efectivo', total: 200, propina: 20 }, { metodo: 'tarjeta', total: 236.5, propina: 30 }], ...que,
})
const con = (v, piezas, propina = 0) => {
  const consumo = m.valeDevolver(v, piezas)
  const d = { id: `d${v.devoluciones.length}`, folio: v.folio, hora: '14:10', piezas, consumo, propina, por: m.porDondeSale(v, consumo + propina), motivo: '', quien: '', autorizo: '' }
  const con_ = { ...v, devoluciones: [...v.devoluciones, d] }
  return { ...con_, estado: m.estadoDe(con_) }
}
test('devolver pieza por pieza regresa exactamente lo que se pagó, con su descuento repartido', () => {
  let v = venta(), total = 0
  for (const r of ['1', '1', '0', '1']) {
    total += c(m.valeDevolver(v, { [r]: 1 }))
    v = con(v, { [r]: 1 })
  }
  assert.equal(total / 100, m.consumoDeVenta(venta()))
  assert.equal(m.valeDevolver(venta(), m.todoLoQueQueda(venta())), 436.5)
  assert.equal(v.estado, 'devuelta')
})
test('no se devuelve dos veces lo mismo ni más de lo que hubo', () => {
  const v = con(venta(), { 1: 2 })
  assert.equal(v.estado, 'parte')
  assert.deepEqual(m.todoLoQueQueda(v), { 0: 1, 1: 1 })
  assert.equal(m.valeDevolver(v, { 1: 9 }), m.valeDevolver(v, { 1: 1 }))
})
test('el dinero sale por donde entró: primero efectivo y nunca más de lo que entró por ahí', () => {
  assert.deepEqual(m.porDondeSale(venta(), 100), [{ metodo: 'efectivo', monto: 100 }])
  assert.deepEqual(m.porDondeSale(venta(), 300), [{ metodo: 'efectivo', monto: 220 }, { metodo: 'tarjeta', monto: 80 }])
  const v = con(venta(), { 0: 1 })
  assert.deepEqual(m.porDondeSale(v, 50), [{ metodo: 'tarjeta', monto: 50 }])
})
test('una sola caja encuentra por folio, mesa, persona, monto, platillo y forma de pago', () => {
  const otra = venta({ id: 'y', folio: 'MP-0436', mesa: 12, mesero: 'Ramiro', cliente: undefined, pagos: [{ metodo: 'transferencia', total: 436.5, propina: 0 }] })
  const halla = (t) => m.buscarVentas([venta(), otra], t).map((h) => [h.venta.id, ...h.por])
  assert.deepEqual(halla('1042'), [['x', 'folio']])
  assert.deepEqual(halla('mp-1042'), [['x', 'folio']])
  assert.deepEqual(halla('7'), [['x', 'mesa']])
  assert.deepEqual(halla('mesa 12'), [['y', 'mesa']])
  assert.deepEqual(halla('436'), [['y', 'folio'], ['x', 'monto']], 'primero el folio')
  assert.deepEqual(halla('$486.50'), [['x', 'monto']])
  assert.deepEqual(halla('velez'), [['x', 'persona']], 'sin acentos')
  assert.deepEqual(halla('transfer'), [['y', 'forma']])
  assert.deepEqual(halla('mesa 7 arrachera tarjeta'), [['x', 'mesa', 'platillo', 'forma']])
  assert.deepEqual(halla('mesa 7 ramiro'), [])
  const deAyer = { ...otra, dia: 'ayer' }
  assert.deepEqual(m.buscarVentas([venta(), deAyer], 'ayer').map((h) => h.venta.id), ['y'])
  assert.deepEqual(m.buscarVentas([venta(), deAyer], 'ayer mesa 7'), [])
})
test('el renglón enseña el platillo que se buscó y sólo subraya lo que coincide', () => {
  const v = venta({ renglones: [{ id: '0', platillo: 'a', nombre: 'Tacos de rib eye', cant: 1, total: 395 }, { id: '1', platillo: 'b', nombre: 'Pulpo zarandeado', cant: 2, total: 300 }, { id: '2', platillo: 'c', nombre: 'Mezcal espadín', cant: 1, total: 145 }] })
  const enseña = (t) => m.platilloQueSeVe(v, m.piezasDe(t))
  assert.deepEqual(enseña(''), { nombre: 'Tacos de rib eye', mas: 3 }, 'sin buscar, el más caro')
  assert.deepEqual(enseña('itzel pulpo tarjeta'), { nombre: 'Pulpo zarandeado', mas: 2 })
  assert.deepEqual(enseña('ayer mesa 7 espadin'), { nombre: 'Mezcal espadín', mas: 3 }, 'sin acentos')
  const marcado = (nombre, t) => m.enPedazos(nombre, m.piezasDe(t)).filter((p) => p.marca).map((p) => p.texto)
  assert.deepEqual(marcado('Pulpo zarandeado', 'itzel pulpo tarjeta'), ['Pulpo'])
  assert.deepEqual(marcado('Mezcal espadín', 'espadin'), ['espadín'])
  assert.deepEqual(marcado('Tacos de rib eye', 'itzel pulpo'), [])
  assert.deepEqual(marcado('Tacos de rib eye', '4'), [], 'un número no subraya platillos')
  assert.equal(m.enPedazos('Tacos de rib eye', ['rib']).map((p) => p.texto).join(''), 'Tacos de rib eye', 'no se pierde ni una letra')
})

test('con IVA aparte, el consumo es lo que se pagó y se devuelve con su IVA', () => {
  const v = venta({ iva: { puntosBase: 1600, incluido: false }, pagos: [{ metodo: 'efectivo', total: 506.34, propina: 0 }] })
  assert.equal(m.consumoDeVenta(v), 506.34)
  assert.equal(m.valeDevolver(v, { 0: 1, 1: 3 }), 506.34)
  assert.equal(c(m.valeDevolver(v, { 0: 1 })) + c(m.valeDevolver(v, { 1: 3 })), 50634)
  assert.equal(m.consumoDeVenta(venta({ iva: { puntosBase: 1600, incluido: true } })), 436.5)
})
test('una bolsa se encuentra por su número y no se confunde con la mesa', () => {
  const bolsa = venta({ id: 'b', folio: 'MP-1043', mesa: 1007, lugar: 'Bolsa 7', cliente: 'Nayeli' })
  const las = [bolsa, venta()]
  const ids = (t) => m.buscarVentas(las, t).map((h) => h.venta.id)
  assert.deepEqual(ids('bolsa 7'), ['b'])
  assert.deepEqual(ids('mesa 7'), ['x'])
  assert.deepEqual(ids('7'), ['b', 'x'])
  assert.deepEqual(ids('bolsa'), ['b'])
  assert.deepEqual(ids('nayeli'), ['b'])
})
test('de una cuenta en partes sólo falta lo que no han pagado', () => {
  const v = venta({ estado: 'abierta', folio: '', pagos: [{ metodo: 'tarjeta', total: 200, propina: 30 }] })
  assert.equal(m.quedanPorCobrar([v, venta({ pagos: [] })]), 236.5 + 436.5)
})

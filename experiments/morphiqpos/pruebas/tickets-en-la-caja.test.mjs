// Lo que Ventas le hace al dinero: devolver, deshacerlo y corregir cómo se pagó, contra lo que debe haber en el cajón, lo que
// se le debe al equipo y lo que ya se canceló. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, mock, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'tickets-caja-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * from '~/data/tickets'; export { ventasDe, pagoDe } from '~/site/tickets'; export * as carta from '~/site/carta'; export { opcionesDe, platillo } from '~/data/menu'
    export { atender, pedidosConSuCuenta } from '~/site/llevar'; export { cuentaDe as cuentaDeBolsa } from '~/data/llevar'
    export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

/** Una ventana nueva: la caja del ejemplo o (con `fondo`) una recién abierta y en ceros. */
async function ventana(fondo) {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'caja'))
  if (fondo !== undefined) (v.ponerCajaDeEjemplo('cerrada'), v.abrirTurno(fondo, 'Ana Prueba'))
  return v
}
const hay = (v) => v.cifrasDelTurno(v.sesion()).debeHaber
const debe = (v) => v.propinaPorEntregar(v.sesion())
const cobra = (v, mesa, metodo, propina = 0, partes = 1) => {
  const c = v.cobroDe(v.sesion(), mesa, { propina: { modo: 'monto', valor: propina }, partes, modo: 'iguales', reparto: {} })
  v.cobrarParte(mesa, c, metodo)
  if (c.ultima) v.cobrarMesa(mesa)
  return v.sesion().pagos.at(-1).folio
}
const venta = (v, id) => v.ventasDe(v.sesion()).find((x) => x.id === id)
const mesaCon = (v) => v.sesion().mesas.find((m) => m.estado === 'comiendo' && v.cuentaDe(v.sesion(), m.n) > 0).n
const devuelve = (v, una, piezas, propina = 0) => {
  const consumo = v.valeDevolver(una, piezas)
  const monto = Math.round((consumo + propina) * 100) / 100
  return { monto, id: v.devolverVenta({ folio: una.folio, piezas, consumo, propina, por: v.porDondeSale(una, monto), motivo: 'No lo pidieron', quien: 'Ana', autorizo: 'Maydana' }) }
}
const todo = (v, folio) => v.todoLoQueQueda(venta(v, folio))

test('lo que se cobra se encuentra en Ventas, con lo que se pagó', async () => {
  const v = await ventana(2000)
  const mesa = mesaCon(v), cuenta = v.cuentaDe(v.sesion(), mesa)
  assert.equal(v.consumoDeVenta(venta(v, `mesa-${mesa}`)), cuenta)
  const folio = cobra(v, mesa, 'efectivo', 50)
  const una = venta(v, folio)
  assert.deepEqual([una.estado, v.consumoDeVenta(una), v.propinaDeVenta(una)], ['cobrada', cuenta, 50])
  assert.equal(venta(v, `mesa-${mesa}`), undefined)
})
test('si la carta cambia a media cuenta, el ticket conserva a cómo se cobró cada cosa', async () => {
  const v = await ventana(20000)
  const mesa = mesaCon(v), sube = (n) => v.carta.ponerPrecio('flan', v.platillo('flan').precio + n)
  v.agregar(mesa, 'flan', v.opcionesDe(v.platillo('flan')), 2)
  const cuenta = v.cuentaDe(v.sesion(), mesa), vale = v.platillo('flan').precio * 2
  cobra(v, mesa, 'efectivo', 0, 2)
  sube(40)
  const folio = cobra(v, mesa, 'efectivo', 0, 2)
  sube(15)
  const una = venta(v, folio), flan = una.renglones.find((r) => r.platillo === 'flan')
  assert.deepEqual([flan.total, v.consumoDeVenta(una), una.pagos.reduce((t, p) => t + p.total, 0)], [vale, cuenta, cuenta])
  assert.equal(v.valeDevolver(una, todo(v, folio)), cuenta)
})
test('si la carta cambia mientras llega el pago, el ticket dice lo que de verdad se cobró', async () => {
  const v = await ventana(20000)
  const mesa = mesaCon(v)
  v.agregar(mesa, 'flan', v.opcionesDe(v.platillo('flan')), 2)
  const cuenta = v.cuentaDe(v.sesion(), mesa), vale = v.platillo('flan').precio * 2
  const c = v.cobroDe(v.sesion(), mesa, { propina: { modo: 'monto', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} })
  const toma = v.tomarCobro(v.sesion(), mesa, c, 'tarjeta')
  v.carta.ponerPrecio('flan', v.platillo('flan').precio + 40)
  const una = venta(v, v.terminarCobro(toma).folio)
  assert.deepEqual([una.renglones.find((r) => r.platillo === 'flan').total, v.consumoDeVenta(una), una.pagos[0].total], [vale, cuenta, cuenta])
})
test('devolver en efectivo sale del cajón, y deshacerlo lo regresa', async () => {
  const v = await ventana(2000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 50), antes = hay(v), debia = debe(v)
  const { monto, id } = devuelve(v, venta(v, folio), todo(v, folio), 50)
  assert.deepEqual([hay(v), debe(v)], [2000, debia - 50])
  assert.deepEqual([venta(v, folio).estado, v.devueltoDe(venta(v, folio))], ['devuelta', monto])
  // Ni se cancela lo que ya se regresó, ni queda nada más por devolver.
  assert.equal(v.cancelarTicket(folio, { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' }), false)
  assert.deepEqual(todo(v, folio), {})
  assert.equal(v.deshacerDevolucion(id), true)
  assert.deepEqual([hay(v), debe(v), venta(v, folio).estado], [antes, debia, 'cobrada'])
})
test('un ticket del que ya se devolvió algo no se cancela entero, aunque el cajón alcance: no sale dos veces', async () => {
  const v = await ventana(20000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 50), datos = { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' }
  const [pieza] = Object.keys(todo(v, folio))
  const { id, monto } = devuelve(v, venta(v, folio), { [pieza]: 1 })
  assert.ok(monto > 0)
  const queda = hay(v)
  assert.equal(v.noAlcanzaParaCancelar(v.sesion(), folio), null)
  assert.equal(v.devueltoDelTicket(v.sesion(), folio), monto)
  assert.equal(v.cancelarTicket(folio, datos), false)
  assert.equal(hay(v), queda)
  // Si la devolución se deshace, el ticket vuelve a poder cancelarse, y sale completo una sola vez.
  v.deshacerDevolucion(id)
  assert.equal(v.cancelarTicket(folio, datos), true)
  assert.equal(hay(v), 20000)
})
test('la propina que se devolvió en efectivo ya no se aparta para el equipo', async () => {
  const v = await ventana(2000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 50)
  cobra(v, mesaCon(v), 'tarjeta', 80)
  const apartada = v.propinaEnElCajon(v.sesion())
  assert.ok(apartada >= 50)
  const { id } = devuelve(v, venta(v, folio), todo(v, folio), 50)
  assert.equal(v.propinaEnElCajon(v.sesion()), apartada - 50)
  v.deshacerDevolucion(id)
  assert.equal(v.propinaEnElCajon(v.sesion()), apartada)
})
test('lo de tarjeta no sale del cajón: queda por regresar', async () => {
  const v = await ventana(2000)
  const folio = cobra(v, mesaCon(v), 'tarjeta'), antes = hay(v)
  const { id } = devuelve(v, venta(v, folio), todo(v, folio))
  assert.equal(hay(v), antes)
  assert.ok(!venta(v, folio).devoluciones[0].hecha)
  v.terminalRegresada(id)
  assert.ok(venta(v, folio).devoluciones[0].hecha)
})
test('si en el cajón no alcanza, no se devuelve nada', async () => {
  const v = await ventana(0)
  const folio = cobra(v, mesaCon(v), 'efectivo')
  v.registrarMovimiento('Retiro a caja fuerte', -hay(v), 'Ana')
  assert.equal(hay(v), 0)
  const antes = v.sesion()
  assert.equal(devuelve(v, venta(v, folio), todo(v, folio)).id, null)
  assert.equal(v.sesion(), antes)
})
test('corregir cómo se pagó mueve el cajón y no la venta', async () => {
  const v = await ventana(2000)
  const debia = debe(v), folio = cobra(v, mesaCon(v), 'efectivo', 40)
  const total = () => Object.values(v.cifrasDelTurno(v.sesion()).venta).reduce((t, x) => t + x, 0), vendido = total()
  v.corregirPago(v.pagoDe(venta(v, folio), v.sesion()), { metodo: 'tarjeta', propina: 40 })
  assert.deepEqual([hay(v), total(), debe(v)], [2000, vendido, debia + 40])
  v.corregirPago(v.pagoDe(venta(v, folio), v.sesion()), { metodo: 'tarjeta', propina: 0 })
  assert.equal(debe(v), debia)
})
test('corregir uno del ejemplo no lo cuenta dos veces', async () => {
  const v = await ventana()
  const una = v.ventasDe(v.sesion()).find((x) => x.dia === 'hoy' && x.estado === 'cobrada' && x.pagos[0]?.metodo === 'tarjeta')
  const antes = hay(v), pago = v.pagoDe(una, v.sesion())
  v.corregirPago(pago, { metodo: 'efectivo', propina: pago.propina })
  assert.equal(Math.round((hay(v) - antes) * 100), Math.round(v.totalDeVenta(una) * 100))
  v.corregirPago(v.pagoDe(venta(v, una.id), v.sesion()), { metodo: 'tarjeta', propina: pago.propina })
  assert.equal(hay(v), antes)
})
test('una cuenta en partes sigue abierta hasta la última', async () => {
  const v = await ventana(2000)
  const mesa = mesaCon(v), cuenta = v.cuentaDe(v.sesion(), mesa)
  const folio = cobra(v, mesa, 'efectivo', 0, 2)
  assert.equal(venta(v, folio), undefined)
  assert.equal(Math.round(v.quedanPorCobrar([venta(v, `mesa-${mesa}`)]) * 100), Math.round((cuenta - v.sesion().pagos.at(-1).total) * 100))
  assert.equal(cobra(v, mesa, 'tarjeta', 0, 2), folio)
  assert.deepEqual([venta(v, folio).pagos.length, v.consumoDeVenta(venta(v, folio))], [2, cuenta])
})
test('las bolsas sin pagar están entre las abiertas, y al cobrarse se encuentran por su nombre', async () => {
  const v = await ventana(2000)
  const deben = v.pedidosConSuCuenta(v.sesion()).filter((p) => !p.pagado && p.lineas.length)
  assert.ok(deben.length > 0)
  for (const p of deben) assert.equal(v.quedanPorCobrar([venta(v, `mesa-${v.cuentaDeBolsa(p)}`)]), p.total, p.nombre)
  const [p] = deben, suya = `mesa-${v.cuentaDeBolsa(p)}`
  v.atender(p)
  assert.equal(v.quedanPorCobrar([venta(v, suya)]), p.total)
  const folio = cobra(v, v.cuentaDeBolsa(p), 'efectivo')
  assert.equal(venta(v, suya), undefined)
  assert.deepEqual([venta(v, folio).lugar, venta(v, folio).cliente], [`Bolsa ${p.numero}`, p.nombre])
  assert.ok(v.buscarVentas(v.ventasDe(v.sesion()), `bolsa ${p.numero}`).some((h) => h.venta.id === folio))
})
test('una bolsa que se devolvió completa en Ventas queda devuelta en la repisa; a medias no, y deshacerlo la regresa', async () => {
  const v = await ventana(9000)
  const [p] = v.pedidosConSuCuenta(v.sesion()).filter((x) => !x.pagado && x.lineas.length)
  const enLaRepisa = () => v.pedidosConSuCuenta(v.sesion()).find((x) => x.id === p.id)
  v.atender(p)
  const folio = cobra(v, v.cuentaDeBolsa(p), 'efectivo', 20)
  assert.equal(enLaRepisa().devuelto, undefined)
  const [r] = venta(v, folio).renglones
  const una = devuelve(v, venta(v, folio), { [r.id]: 1 })
  if (Object.values(todo(v, folio)).some((n) => n > 0)) assert.equal(enLaRepisa().devuelto, undefined, 'falta por devolver')
  v.deshacerDevolucion(una.id)
  const toda = devuelve(v, venta(v, folio), todo(v, folio))
  assert.equal(enLaRepisa().devuelto, true, 'la propina se quedó con quien atendió, pero ya no hay nada que entregar')
  v.deshacerDevolucion(toda.id)
  assert.equal(enLaRepisa().devuelto, undefined)
})
test('pasada la medianoche, lo último que se cobró sigue siendo lo primero que se ve', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 25, 20, 0) })
  try {
    const v = await ventana(2000)
    const antes = cobra(v, mesaCon(v), 'efectivo')
    mock.timers.setTime(new Date(2026, 11, 26, 1, 0).getTime())
    const despues = cobra(v, mesaCon(v), 'efectivo')
    const suyas = v.ventasDe(v.sesion()).filter((x) => [antes, despues].includes(x.id))
    assert.deepEqual(suyas.map((x) => [x.id, x.hora]), [[despues, '00:40'], [antes, '19:40']])
  } finally {
    mock.timers.reset()
  }
})

test('las mesas unidas también están por cobrar: una vez, en la que lleva la cuenta', async () => {
  const v = await ventana(1000)
  const porCobrar = () => v.ventasDe(v.sesion()).filter((x) => x.estado === 'abierta')
  const antes = v.quedanPorCobrar(porCobrar())
  const n = mesaCon(v), con = v.sesion().mesas.find((m) => m.estado === 'libre').n
  const cuenta = v.cuentaDe(v.sesion(), n)
  v.unirMesas(n, con)
  assert.equal(v.sesion().mesas.find((m) => m.n === n).estado, 'unida')
  assert.deepEqual(porCobrar().filter((x) => x.mesa === n || x.mesa === con).map((x) => [x.mesa, v.consumoDeVenta(x)]), [[n, cuenta]])
  assert.equal(v.quedanPorCobrar(porCobrar()), antes)
  // Todas las que deben están, y ninguna dos veces.
  const deben = v.sesion().mesas.filter((m) => v.cuentaDe(v.sesion(), m.n) > 0).map((m) => m.n)
  assert.deepEqual(porCobrar().map((x) => x.mesa).filter((x) => deben.includes(x)).sort((a, b) => a - b), deben.sort((a, b) => a - b))
  const folio = cobra(v, n, 'efectivo')
  assert.equal(v.consumoDeVenta(venta(v, folio)), cuenta)
  assert.ok(!porCobrar().some((x) => x.mesa === n || x.mesa === con))
})

// Después de devolver o de corregir, el dinero dice lo mismo en todas partes: lo que se le debe a cada quien, la venta de «Hoy» en
// Ventas y la del turno en Corte, y qué pagos se pueden cambiar todavía. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'tras-devolver-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * from '~/data/tickets'; export * from '~/data/cierre'; export * from '~/site/tickets'
    export { atender, pedidosConSuCuenta } from '~/site/llevar'; export { cuentaDe as cuentaDeBolsa } from '~/data/llevar'
    export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { calcularCorte } from '@morphiqpos/domain/caja'
    export { cuentaCobrada } from '~/site/datos/memoria'; export { CorregirPago } from '~/routes/piezas/tickets-pago'; export { vivir } from 'react'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos()], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

/** Una ventana nueva: la caja del ejemplo o (con `fondo`) una recién abierta y en ceros. */
async function ventana(fondo) {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'duena'))
  if (fondo !== undefined) (v.ponerCajaDeEjemplo('cerrada'), v.abrirTurno(fondo, 'Ana Prueba'))
  return v
}
const suma = (xs) => Math.round(xs.reduce((t, x) => t + x * 100, 0)) / 100
const S = (v) => v.sesion()
const debe = (v) => v.propinaPorEntregar(S(v))
const hay = (v) => v.cifrasDelTurno(S(v)).debeHaber
const venta = (v, id) => v.ventasDe(S(v)).find((x) => x.id === id)
const mesas = (v) => S(v).mesas.filter((m) => m.estado === 'comiendo' && v.cuentaDe(S(v), m.n) > 0)
const deQuien = (v, n) => v.cuentaCobrada(n).mesero
/** Una mesa con cuenta, que no atienda `noDe`. */
const mesaCon = (v, { noDe } = {}) => {
  const n = mesas(v).map((m) => m.n).find((x) => noDe === undefined || deQuien(v, x) !== noDe)
  assert.ok(n, 'hay una mesa así')
  return n
}
/** Una mesa recién abierta, con dos pulpos ya mandados. */
const mesaNueva = (v) => {
  const { n } = S(v).mesas.find((m) => m.estado === 'libre')
  v.abrirMesa(n, 2, 0)
  v.agregar(n, 'pulpo', {}, 2)
  v.llegoComanda(v.enviarACocina(n).id)
  return n
}
const cobra = (v, mesa, metodo, propina = 0, partes = 1) => {
  const c = v.cobroDe(S(v), mesa, { propina: { modo: 'monto', valor: propina }, partes, modo: 'iguales', reparto: {} })
  v.cobrarParte(mesa, c, metodo)
  if (c.ultima) v.cobrarMesa(mesa)
  return S(v).pagos.at(-1).folio
}
const devuelve = (v, una, { piezas: p = v.todoLoQueQueda(una), propina = 0 } = {}) => {
  const consumo = v.valeDevolver(una, p)
  return v.devolverVenta({ folio: una.folio, piezas: p, consumo, propina, por: v.porDondeSale(una, suma([consumo, propina])), motivo: 'No lo pidieron', quien: 'Ana', autorizo: 'Maydana' }, una)
}
const cierra = (v) => {
  for (const n of v.porCobrar(S(v))) {
    const p = v.pedidosConSuCuenta(S(v)).find((x) => v.cuentaDeBolsa(x) === n)
    if (p) v.atender(p)
    if (v.cuentaDe(S(v), n) > 0 || v.porCobrar(S(v)).includes(n)) cobra(v, n, 'tarjeta')
  }
  assert.equal(v.cerrarTurno(0, hay(v)), true)
}
/** Lo que se le debe a cada quien, como lo enseña Corte. */
const gente = (v) => v.repartoDePropinas(v.ventasDelTurno(S(v), v.ventasDe(S(v))), S(v).movimientos, 0, v.ultimoCorte(S(v), S(v).aqui)?.porDar)
const faltan = (v) => gente(v).filter((p) => p.falta > 0)
const porPersona = (v) => suma(faltan(v).map((p) => p.falta))
const entrega = (v, p) => v.registrarMovimiento('Propinas pagadas', -p.falta, 'Ana', 'Maydana', p.nombre)

// ─── 1 · La propina de los demás ────────────────────────────────────────────
for (const quien of ['otro mesero', 'el mismo mesero'])
  test(`devolver una propina que ya se entregó no le quita la suya a ${quien}`, async () => {
    const v = await ventana(9000)
    const primera = cobra(v, quien === 'otro mesero' ? mesaCon(v) : mesaNueva(v), 'efectivo', 100)
    const suyo = venta(v, primera).mesero
    assert.notEqual(entrega(v, faltan(v)[0]), null)
    const otra = quien === 'otro mesero' ? mesaCon(v, { noDe: suyo }) : mesaNueva(v)
    assert.equal(deQuien(v, otra) === suyo, quien !== 'otro mesero')
    cobra(v, otra, 'efectivo', 60)
    assert.notEqual(devuelve(v, venta(v, primera), { propina: 100 }), null)
    assert.deepEqual([debe(v), porPersona(v)], [60, 60])
    assert.equal(v.propinaEnElCajon(S(v)), 60)
    assert.notEqual(entrega(v, faltan(v)[0]), null)
    assert.deepEqual([debe(v), porPersona(v)], [0, 0])
  })

test('devolver con propina una venta de otro turno no baja lo que se debe hoy: todas se pueden entregar', async () => {
  const v = await ventana()
  const ayer = v.ventasDe(S(v)).find((x) => x.dia === 'ayer' && x.estado === 'cobrada' && x.pagos[0].metodo === 'efectivo' && x.pagos[0].propina > 0)
  const antes = [debe(v), porPersona(v)]
  assert.equal(antes[0], antes[1])
  assert.notEqual(devuelve(v, ayer, { propina: ayer.pagos[0].propina }), null)
  assert.deepEqual([debe(v), porPersona(v)], antes)
  v.registrarMovimiento('Cambio en monedas', antes[0])
  for (const p of faltan(v)) assert.notEqual(entrega(v, p), null, p.nombre)
  assert.deepEqual([debe(v), porPersona(v)], [0, 0])
})

test('la propina que nadie había entregado sí se deja de deber, y al deshacer la devolución vuelve', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 100)
  cobra(v, mesaCon(v), 'tarjeta', 60)
  const id = devuelve(v, venta(v, folio), { propina: 100 })
  assert.deepEqual([debe(v), porPersona(v)], [60, 60])
  v.deshacerDevolucion(id)
  assert.deepEqual([debe(v), porPersona(v)], [160, 160])
})

test('si la entrega se deshace, la propina devuelta ya no se le debe a nadie', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 100)
  const id = entrega(v, faltan(v)[0])
  devuelve(v, venta(v, folio), { propina: 100 })
  assert.equal(v.deshacerMovimiento(id, 'Ana'), true)
  assert.deepEqual([debe(v), porPersona(v)], [0, 0])
})

test('corregir el pago no baja una propina que ya se entregó: a los demás se les sigue debiendo lo suyo', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 100)
  entrega(v, faltan(v)[0])
  cobra(v, mesaCon(v, { noDe: venta(v, folio).mesero }), 'efectivo', 60)
  const una = venta(v, folio), pago = v.pagoDe(una, S(v)), caja = hay(v)
  assert.equal(v.corregirPago(pago, { metodo: 'efectivo', propina: 0 }, una), false)
  assert.deepEqual([debe(v), porPersona(v), hay(v)], [60, 60, caja])
  assert.equal(v.corregirPago(pago, { metodo: 'efectivo', propina: 130 }, una), true, 'subirla sí se puede')
  assert.deepEqual([debe(v), porPersona(v)], [90, 90])
})

// ─── 2 · Un turno que ya hizo su corte ──────────────────────────────────────
test('el pago de un turno que ya hizo su corte ya no se corrige, aunque haya otro abierto', async () => {
  const v = await ventana(2000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 40)
  const pago = v.pagoDe(venta(v, folio), S(v))
  assert.ok(pago)
  assert.equal(v.turnoCerrado(venta(v, folio), S(v)), false)
  cierra(v)
  v.abrirTurno(1000, 'Beto Prueba')
  assert.equal(v.pagoDe(venta(v, folio), S(v)), null)
  assert.equal(v.turnoCerrado(venta(v, folio), S(v)), true)
  // Un «Deshacer» que siguiera a la vista tampoco lo cambia.
  const antes = JSON.stringify([S(v).pagos, v.cifrasDelTurno(S(v))])
  assert.equal(v.corregirPago(pago, { metodo: 'tarjeta', propina: pago.propina }, venta(v, folio)), false)
  assert.equal(JSON.stringify([S(v).pagos, v.cifrasDelTurno(S(v))]), antes)
})

test('una venta de la muestra se corrige en el turno de la muestra y no se carga a uno nuevo', async () => {
  const deHoy = (v) => v.ventasDe(S(v)).find((x) => x.dia === 'hoy' && x.estado === 'cobrada' && x.pagos[0]?.metodo === 'efectivo' && !S(v).pagos.some((p) => p.folio === x.folio))
  let v = await ventana()
  assert.equal(v.pagoDe(deHoy(v), S(v)).turno, S(v).turno.folio)
  v = await ventana(1000)
  assert.equal(v.pagoDe(deHoy(v), S(v)), null)
  assert.equal(v.turnoCerrado(deHoy(v), S(v)), true)
})

// ─── 3 · La misma venta en Ventas y en Corte ────────────────────────────────
const hoy = (v) => v.ventaDelDia(v.ventasDe(S(v)), 'hoy')
const corte = (v) => v.ventaDelTurno(S(v), v.ventasDe(S(v)))
const iguales = (v, como) => {
  const { venta: enVentas, propina } = hoy(v), c = corte(v)
  assert.deepEqual([enVentas, propina], [c.venta, c.propina], como)
  assert.equal(suma(Object.values(c.porMetodo)), c.venta, `${como}: las formas de pago suman la venta`)
  return c
}
for (const fondo of [undefined, 30000])
  test(`después de devolver, «Hoy» en Ventas y la venta del turno en Corte son la misma (${fondo ? 'turno nuevo' : 'la muestra'})`, async () => {
    const v = await ventana(fondo)
    // La muestra deja lo suyo de hoy en su turno; en uno nuevo, sólo cuenta lo que se cobra aquí.
    const deAntes = fondo ? hoy(v) : { venta: 0, propina: 0 }
    const siguen = (como) => {
      const { venta: enVentas, propina } = hoy(v), c = corte(v)
      assert.deepEqual([suma([enVentas, -deAntes.venta]), suma([propina, -deAntes.propina])], [c.venta, c.propina], como)
      assert.equal(suma(Object.values(c.porMetodo)), c.venta, `${como}: las formas de pago suman la venta`)
      return c
    }
    const empieza = siguen('sin tocar nada').venta
    const folio = cobra(v, mesaCon(v), 'efectivo', 50)
    const vendido = v.consumoDeVenta(venta(v, folio))
    assert.equal(siguen('cobrada').venta, suma([empieza, vendido]))
    const id = devuelve(v, venta(v, folio), { propina: 50 })
    const c = siguen('devuelta con su propina')
    assert.equal(c.venta, empieza)
    v.deshacerDevolucion(id)
    assert.equal(siguen('deshecha').venta, suma([empieza, vendido]))
    const una = venta(v, folio), pieza = { [una.renglones[0].id]: 1 }
    devuelve(v, una, { piezas: pieza })
    siguen('una pieza')
    const partes = cobra(v, mesaCon(v), 'tarjeta', 30, 2)
    siguen('media cuenta pagada')
    cobra(v, S(v).pagos.at(-1).mesa, 'efectivo', 30, 2)
    siguen('pagada en dos formas')
    devuelve(v, venta(v, partes), { propina: v.propinaQueQueda(venta(v, partes)) })
    siguen('devuelta la de dos formas')
    const ayer = v.ventasDe(S(v)).find((x) => x.dia === 'ayer' && x.estado === 'cobrada')
    const deAyer = v.ventaDelDia(v.ventasDe(S(v)), 'ayer').venta
    devuelve(v, ayer, { propina: v.propinaQueQueda(ayer) })
    siguen('una de ayer, devuelta hoy')
    assert.equal(v.ventaDelDia(v.ventasDe(S(v)), 'ayer').venta, deAyer, 'el día de ayer ya cerró: no cambia')
  })

test('Corte dice lo devuelto sin la propina, y la propina aparte', async () => {
  const v = await ventana(30000)
  const folio = cobra(v, mesaCon(v), 'tarjeta', 80)
  const vendido = v.consumoDeVenta(venta(v, folio))
  devuelve(v, venta(v, folio), { propina: 80 })
  const todas = v.ventasDe(S(v)), c = corte(v)
  const [una, ...mas] = v.loQueBajo(v.ventasDelTurno(S(v), todas), S(v).cancelaciones, c.devuelto).devuelto
  assert.deepEqual([una.monto, una.propina, mas.length], [vendido, 80, 0])
  assert.deepEqual([c.venta, c.propina, c.porMetodo.tarjeta], [0, 0, 0])
})

test('lo devuelto cuenta en el turno en que se devuelve, como en el corte del servidor', async () => {
  const v = await ventana(9000)
  const deAntes = cobra(v, mesaCon(v), 'efectivo', 40)
  cierra(v)
  v.abrirTurno(9000, 'Beto Prueba')
  const nueva = cobra(v, mesaNueva(v), 'tarjeta', 25)
  devuelve(v, venta(v, deAntes), { propina: 40 })
  devuelve(v, venta(v, nueva), { piezas: { [venta(v, nueva).renglones[0].id]: 1 } })
  const c = corte(v), s = S(v), turno = s.turno.folio
  const cent = (x) => BigInt(Math.round(x * 100))
  const servidor = v.calcularCorte({
    fondoCentavos: cent(9000 + (s.turno.deAntes ?? 0)),
    cobros: s.pagos.filter((p) => p.turno === turno).map((p) => ({ ordenId: p.folio, metodo: p.metodo, montoCentavos: cent(p.total), propinaCentavos: cent(p.propina) })),
    devoluciones: s.devoluciones.map((d) => ({ ordenId: d.folio, metodo: d.por[0].metodo, montoCentavos: cent(d.consumo), propinaCentavos: cent(d.propina) })),
    movimientos: [],
  })
  assert.deepEqual([cent(c.venta), cent(c.propina), cent(hay(v))], [servidor.ventaCentavos, servidor.propinaCentavos, servidor.esperadoCentavos])
  assert.deepEqual(servidor.formasDePago.map((f) => [f.metodo, f.ventaCentavos]), ['efectivo', 'tarjeta', 'transferencia'].map((m) => [m, cent(c.porMetodo[m])]))
})

// ─── 4 · Salir sin guardar ──────────────────────────────────────────────────
/** «Corregir el pago», puesto como lo pone Ventas. */
async function corrigiendo() {
  const v = await ventana(2000)
  const folio = cobra(v, mesaCon(v), 'efectivo', 40)
  const hechos = []
  const p = v.vivir(function Suelta() {
    return { type: v.CorregirPago, key: null, props: { v: venta(v, folio), alTerminar: (h) => hechos.push(h) } }
  }, ['CorregirPago'])
  const busca = (que) => piezas(p.arbol()).find(que)
  const campo = () => busca((e) => e.type === 'input')
  const escribe = (t) => {
    const objeto = { value: t }
    campo().props.onChange?.({ target: objeto, currentTarget: objeto })
    return objeto
  }
  const pago = () => S(v).pagos.find((x) => x.folio === folio)
  return { v, folio, hechos, p, busca, campo, escribe, pago }
}
test('escribir una propina y salir con Escape no la guarda', async () => {
  const { v, hechos, p, busca, campo, escribe, pago } = await corrigiendo()
  const caja = hay(v), objeto = escribe('15')
  // Al cerrar se pierde el foco: es lo que la guardaba.
  campo().props.onBlur?.({ target: objeto, currentTarget: objeto })
  busca((e) => e.props.onOpenChange).props.onOpenChange(false)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual([pago().propina, hay(v), hechos.length], [40, caja, 0])
  busca((e) => e.props.onOpenChange).props.onOpenChange(true)
  assert.equal(campo().props.value, '40.00', 'al volver a abrir, dice la de verdad')
  p.salir()
})
test('la propina se guarda con su botón, y junto con la forma de pago si se toca otra', async () => {
  let x = await corrigiendo()
  x.escribe('15')
  x.busca((e) => /^Guardar/.test(texto(e)) && e.props.onClick).props.onClick()
  await new Promise((r) => setImmediate(r))
  assert.deepEqual([x.pago().metodo, x.pago().propina, x.hechos.length], ['efectivo', 15, 1])
  x.p.salir()
  x = await corrigiendo()
  x.escribe('25')
  x.busca((e) => e.props.alCambiar && e.props.valor === 'efectivo').props.alCambiar('tarjeta')
  await new Promise((r) => setImmediate(r))
  assert.deepEqual([x.pago().metodo, x.pago().propina, x.hechos.length], ['tarjeta', 25, 1])
  x.p.salir()
})
test('con el turno cerrado, dice por qué no se corrige', async () => {
  const { v, p } = await corrigiendo()
  assert.doesNotMatch(texto(p.arbol()), /corte/)
  cierra(v)
  v.abrirTurno(500, 'Beto Prueba')
  assert.match(texto(p.arbol()), /Su turno ya hizo el corte/)
  p.salir()
})

// ─── Entregas de otra caja, o de después de devolver ────────────────────────
test('si la propina la entregó otra caja, al devolverla no se le quita a nadie más', async () => {
  const v = await ventana(9000), suya = S(v).aqui
  const uno = mesaCon(v), quien = deQuien(v, uno), de60 = cobra(v, uno, 'efectivo', 60)
  const otra = mesaCon(v, { noDe: quien }), otro = deQuien(v, otra)
  cobra(v, otra, 'efectivo', 40)
  v.usarCaja('mostrador')
  if (!S(v).turno) v.abrirTurno(3000, 'Caro Prueba')
  const entrega = v.registrarMovimiento('Propinas pagadas', -60, 'Caro', 'Maydana')
  assert.ok(entrega)
  v.usarCaja(suya)
  assert.equal(debe(v), 40)
  assert.ok(devuelve(v, venta(v, de60), { propina: 60 }))
  assert.equal(debe(v), 40, 'los $40 de la otra persona se siguen debiendo')
  assert.ok(v.registrarMovimiento('Propinas pagadas', -40, 'Ana', 'Maydana', otro))
  assert.equal(debe(v), 0)
  // Si aquella entrega no fue, la devuelta deja de deberse.
  assert.equal(v.deshacerMovimiento(entrega, 'Caro', 'Maydana'), true)
  assert.equal(debe(v), 0)
})
test('al deshacer lo de cocina cuenta lo que se entregó después de devolver', async () => {
  const v = await ventana(9000), uno = mesaCon(v), quien = deQuien(v, uno)
  const de100 = cobra(v, uno, 'efectivo', 100)
  const cocina = v.registrarMovimiento('Propinas pagadas', -15, 'Ana', 'Maydana', 'Cocina')
  assert.ok(devuelve(v, venta(v, de100), { propina: 100 }))
  const suya = v.registrarMovimiento('Propinas pagadas', -85, 'Ana', 'Maydana', quien)
  assert.equal(debe(v), 0)
  const otra = mesaCon(v, { noDe: quien }), otro = deQuien(v, otra)
  cobra(v, otra, 'efectivo', 100)
  assert.equal(v.deshacerMovimiento(cocina, 'Ana', 'Maydana'), true)
  assert.equal(debe(v), 115, 'los $100 de la otra cuenta y los $15 de cocina')
  assert.ok(v.registrarMovimiento('Propinas pagadas', -85, 'Ana', 'Maydana', otro))
  // Si tampoco se le dio lo suyo, ya no queda nada entregado: la devuelta no se debe.
  assert.equal(v.deshacerMovimiento(suya, 'Ana', 'Maydana'), true)
  assert.equal(debe(v), 15)
})
test('lo mismo con una venta de la muestra, que no está en los pagos', async () => {
  const v = await ventana()
  assert.equal(S(v).turno.ejemplo, 'hoy')
  const una = v.ventasDe(S(v)).find((x) => x.dia === 'hoy' && x.mesero && !x.devoluciones?.length && !S(v).pagos.some((p) => p.folio === x.folio) && v.propinaDeVenta(x) > 20)
  assert.ok(una, 'hay una así')
  const propina = v.propinaDeVenta(una), antes = debe(v)
  const cocina = v.registrarMovimiento('Propinas pagadas', -10, 'Ana', 'Maydana', 'Cocina')
  assert.ok(devuelve(v, una, { propina }))
  assert.ok(v.registrarMovimiento('Propinas pagadas', -10, 'Ana', 'Maydana', una.mesero))
  assert.equal(debe(v), suma([antes, -20]))
  assert.equal(v.deshacerMovimiento(cocina, 'Ana', 'Maydana'), true)
  assert.equal(debe(v), suma([antes, -10]))
})

// ─── 5 · «Deshacer» una devolución cuando ya cambió el turno ─────────────────
test('la devolución con tarjeta de un turno que ya hizo su corte no se deshace: la propina volvería a deberse sin nombre', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'tarjeta', 100)
  const id = devuelve(v, venta(v, folio), { propina: 100 })
  cierra(v)
  const al = debe(v)
  assert.equal(v.deshacerDevolucion(id), false)
  v.abrirTurno(1000, 'Beto Prueba')
  assert.equal(v.deshacerDevolucion(id), false)
  assert.equal(debe(v), al)
  assert.equal(venta(v, folio).devoluciones.length, 1)
})
test('si el turno sigue abierto, o se vuelve a abrir para corregirlo, sí se deshace', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'tarjeta', 100)
  const una = devuelve(v, venta(v, folio), { propina: 100 })
  assert.equal(v.deshacerDevolucion(una), true)
  assert.deepEqual([debe(v), porPersona(v)], [100, 100])
  const otra = devuelve(v, venta(v, folio), { propina: 100 })
  cierra(v)
  v.reabrirTurno()
  assert.equal(v.deshacerDevolucion(otra), true)
  assert.equal(debe(v), porPersona(v))
})
test('lo que se devuelve hoy de un turno ya cerrado se deshace al momento, con caja abierta y sin ella', async () => {
  const v = await ventana(9000)
  const folio = cobra(v, mesaCon(v), 'tarjeta', 100)
  cierra(v)
  const al = debe(v)
  assert.equal(v.deshacerDevolucion(devuelve(v, venta(v, folio), { propina: 100 })), true)
  v.abrirTurno(1000, 'Beto Prueba')
  assert.equal(v.deshacerDevolucion(devuelve(v, venta(v, folio), { propina: 100 })), true)
  assert.equal(debe(v), al)
})
test('una venta de la muestra con el turno abierto también se deshace', async () => {
  const v = await ventana()
  const una = v.ventasDe(S(v)).find((x) => x.dia === 'hoy' && x.estado === 'cobrada' && x.pagos[0].metodo === 'tarjeta' && x.pagos[0].propina > 0 && !S(v).pagos.some((p) => p.folio === x.folio))
  const al = debe(v)
  const id = devuelve(v, una, { propina: una.pagos[0].propina })
  assert.notEqual(id, null)
  assert.equal(v.deshacerDevolucion(id), true)
  assert.equal(debe(v), al)
})

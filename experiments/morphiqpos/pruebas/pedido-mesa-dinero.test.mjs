// P27 y el dinero: lo que pidió la mesa se cruza con una cuenta que ya se está cobrando, con lo que corrige el mesero, con la
// mesa unida que ya pagó y con una mesa que sale de servicio. Con la sesión y el portal de verdad, sin navegador.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { enCaja, entra, libre, m, mesa, pasa, pide, prepara, suma, t, telefono, totalDe } from './portal-aparato.mjs'

prepara()
beforeEach(() => {
  globalThis.localStorage = { getItem: (k) => t.guardado.get(k) ?? null, setItem: (k, v) => void t.guardado.set(k, String(v)), removeItem: (k) => void t.guardado.delete(k) }
})

const FLAN = 11_200
const lineas = (n) => m.lineasDe(m.sesion(), n)
const una = (n, platillo) => lineas(n).find((l) => l.platillo === platillo)
const queda = (n) => lineas(n).map((l) => [l.platillo, l.cantidad, l.enviada])
const pinta = (e) => m.renderToStaticMarkup(e).replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** Lo que se lee en la ficha del pedido, y el aviso que se queda en la mesa y en Cobrar. */
const ficha = (n) => pinta(m.createElement(m.PideLaMesa, { mesa: mesa(n), pedido: m.pedidoDe(mesa(n)), alMandar() {}, alOtra() {} }))
const aviso = (n) => pinta(m.createElement(m.SeAcaboYaCobrado, { mesa: n, lineas: lineas(n) }))
const sigue = async () => { await pasa(); await m.unRato(); await pasa() }
/** «Mandar» o «Ya les avisé», con lo que la ficha trae palomeado. */
async function mandar(n) {
  const van = m.pedidoDe(mesa(n)).renglones.filter((r) => !r.falto && !r.linea.despues && !m.cartaViva().find((x) => x.id === r.linea.platillo)?.agotado)
  m.confirma(n, van.map((r) => r.linea.id))
  await sigue()
}
async function abierta() {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  await entra()
  return { n, p: await telefono(n) }
}
const agota = async (id) => { m.carta.agotar(id, true); await sigue() }
const parejo = { propina: { modo: 'pct', valor: 0 }, partes: 2, modo: 'iguales', reparto: {} }
const cobro = (n, ajuste) => m.cobroDe(m.sesion(), n, ajuste)
const cuadra = (n, p) => assert.equal(totalDe(p), enCaja(n), 'el teléfono enseña lo mismo que cobra la caja')

// ─── Lo agotado que ya tiene dinero de por medio ────────────────────────────

test('por platillos: el flan ya pagado que se acaba no se quita solo, y lo que debe el otro no cambia', async () => {
  const { n, p } = await abierta()
  m.agregar(n, 'guacamole', {}, 1)
  m.enviarACocina(n)
  await pide(p, 'flan')
  const ajuste = { ...parejo, modo: 'platillos', reparto: { [`${una(n, 'flan').id}#0`]: 0, [`${una(n, 'guacamole').id}#0`]: 1 } }
  const antes = cobro(n, ajuste)
  assert.equal(Math.round(antes.montos[0] * 100), FLAN)
  m.cobrarParte(n, antes, 'efectivo')
  await agota('flan')
  assert.match(ficha(n), /Se acabó; ya está cobrado/)
  await mandar(n)
  assert.deepEqual(queda(n), [['guacamole', 1, true], ['flan', 1, false]])
  const despues = cobro(n, ajuste)
  assert.deepEqual([despues.montos, despues.falta, despues.deMas], [antes.montos, antes.montos[1], 0])
  assert.match(aviso(n), /Flan.*Se acabó; ya está cobrado/i)
  assert.notEqual(mesa(n).estado, 'llamando', 'su mesero ya lo vio: la mesa se calma')
})

test('lo único que pidieron, con la mitad pagada: se queda en la cuenta y nadie pagó de más', async () => {
  const { n, p } = await abierta()
  await pide(p, 'flan')
  m.cobrarParte(n, cobro(n, parejo), 'efectivo')
  await agota('flan')
  await mandar(n)
  const c = cobro(n, parejo)
  assert.deepEqual([queda(n), Math.round(c.cuenta * 100), c.deMas], [[['flan', 1, false]], FLAN, 0])
  // Lo decide una persona: si lo quita, sale de la cuenta como cualquier renglón.
  m.cambiarCantidad(n, una(n, 'flan').id, 0)
  await sigue()
  assert.deepEqual([queda(n), aviso(n).trim()], [[], ''])
})

test('con la tarjeta en la terminal tampoco se quita: la cuenta sigue siendo la que se está cobrando', async () => {
  const { n, p } = await abierta()
  m.agregar(n, 'guacamole', {}, 1)
  m.enviarACocina(n)
  await pide(p, 'flan')
  const debe = enCaja(n)
  m.cobro.tomarCobro(m.sesion(), n, cobro(n, { ...parejo, partes: 1 }), 'tarjeta')
  await agota('flan')
  assert.match(ficha(n), /Se acabó; ya está cobrado/)
  await mandar(n)
  assert.deepEqual([enCaja(n), una(n, 'flan').enviada], [debe, false])
  assert.match(aviso(n), /Se acabó; ya está cobrado/)
})

test('sin dinero de por medio lo agotado se sigue quitando, y no hay nada que avisar', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole', 'flan')
  await agota('flan')
  assert.match(ficha(n), /Se agotó\. Avísale a la mesa/)
  assert.equal(aviso(n).trim(), '')
  await mandar(n)
  assert.deepEqual(queda(n), [['guacamole', 1, true]])
  cuadra(n, p)
})

test('lo que el mesero le sumó al renglón de la mesa no se quita: ése lo quita él', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole', 'flan')
  m.cambiarCantidad(n, una(n, 'flan').id, 3)
  await agota('flan')
  await mandar(n)
  assert.deepEqual(queda(n), [['guacamole', 1, true], ['flan', 2, false]])
  assert.equal(p.foto().dice.que, 'acabo')
  assert.notEqual(mesa(n).estado, 'llamando')
  cuadra(n, p)
})

// ─── El teléfono enseña lo que cobra la caja ────────────────────────────────

test('el mesero baja la cantidad y la vuelve a subir: el teléfono dice lo mismo que la caja', async () => {
  const { n, p } = await abierta()
  await suma(p, 'flan', { cantidad: 2 })
  await p.hacer({ que: 'pedir' })
  await sigue()
  for (const [cantidad, suyos, delMesero] of [[1, 1, 0], [2, 1, 1], [4, 1, 3], [1, 1, 0]]) {
    m.cambiarCantidad(n, una(n, 'flan').id, cantidad)
    await sigue()
    assert.equal(enCaja(n), FLAN * cantidad)
    cuadra(n, p)
    assert.deepEqual([p.foto().lineas[0].cantidad, p.foto().delMesero.reduce((a, x) => a + x.cantidad, 0)], [suyos, delMesero])
  }
})

test('el mesero quita un renglón y toca «Deshacer»: el teléfono dice lo mismo que la caja, y sigue por confirmar', async () => {
  const { n, p } = await abierta()
  await pide(p, ['flan', { nota: 'sin caramelo' }], 'guacamole')
  await sigue()
  const flan = una(n, 'flan')
  m.cambiarCantidad(n, flan.id, 0)
  await sigue()
  cuadra(n, p)
  assert.ok(m.regresarLinea(n, flan, 0))
  await sigue()
  cuadra(n, p)
  const de = m.pedidoDe(mesa(n)).renglones.find((r) => r.linea.platillo === 'flan').de
  assert.equal(de.length, 1, 'la ficha sigue diciendo quién lo pidió')
  await mandar(n)
  assert.ok(lineas(n).every((l) => l.enviada))
  cuadra(n, p)
})

// ─── Dos unidas, y una ya pagó ──────────────────────────────────────────────

/** Dos mesas unidas, cada una con su cuenta; la primera ya pagó la suya y nadie ha leído ningún código. */
async function unaYaPago() {
  const [a, b] = m.sesion().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
  m.abrirMesa(a, 2, 0)
  m.agregar(a, 'guacamole', {}, 1)
  m.enviarACocina(a)
  await entra()
  m.unirMesas(a, b)
  m.agregar(b, 'flan', {}, 1)
  m.enviarACocina(b)
  await sigue()
  m.cobrarMesa(a)
  await sigue()
  return [a, b]
}

test('dos unidas: lo que pide la que ya pagó no le cae a la otra, y abre su propia cuenta', async () => {
  const [a, b] = await unaYaPago()
  const debe = enCaja(b)
  const p = await telefono(a)
  await pide(p, 'jamaica')
  await sigue()
  assert.deepEqual([enCaja(b), queda(b)], [debe, [['flan', 1, true]]])
  assert.deepEqual([p.foto().mesa.nombre, p.foto().mesa.abierta, p.foto().delMesero], [`Mesa ${a}`, false, []])
  assert.deepEqual([m.pedidoDe(mesa(a)).n, m.pedidoDe(mesa(a)).sinAbrir, m.pedidoDe(mesa(b))], [a, true, null])
  assert.ok(m.abreYManda(a, 1, 0))
  await sigue()
  assert.deepEqual([queda(a), queda(b), enCaja(b)], [[['jamaica', 1, true]], [['flan', 1, true]], debe])
  assert.deepEqual([mesa(a).unidaCon, mesa(b).unidaCon, mesa(b).estado], [undefined, undefined, 'comiendo'])
  cuadra(a, p)
  m.cobrarMesa(b)
  await sigue()
  assert.deepEqual([mesa(b).estado, queda(a), p.foto().parada], ['limpiar', [['jamaica', 1, true]], null])
})

test('dos unidas: llamar desde la que ya pagó tampoco la mete a la cuenta de la otra', async () => {
  const [a, b] = await unaYaPago()
  const p = await telefono(a)
  await p.hacer({ que: 'llamar', si: true })
  await sigue()
  assert.deepEqual([mesa(a).estado, mesa(b).estado], ['llamando', 'unida'])
  m.atender(a)
  await sigue()
  await pide(p, 'jamaica')
  await sigue()
  assert.deepEqual([queda(b), p.foto().mesa.nombre], [[['flan', 1, true]], `Mesa ${a}`])
})

test('dos unidas: si la otra acaba de pagar, el pedido sin abrir de la primera no se queda colgado', async () => {
  const [a, b] = await unaYaPago()
  const p = await telefono(a)
  await pide(p, 'jamaica')
  await sigue()
  m.cobrarMesa(b)
  await sigue()
  assert.deepEqual([mesa(b).estado, mesa(a).estado, m.pedidoDe(mesa(a))?.renglones.length], ['limpiar', 'llamando', 1])
  assert.ok(m.abreYManda(a, 1, 0))
  await sigue()
  assert.deepEqual(queda(a), [['jamaica', 1, true]])
  cuadra(a, p)
})

// ─── Fuera de servicio ──────────────────────────────────────────────────────

test('sacar de servicio una mesa que quiere pedir: se avisa, y el pedido no se queda colgado', async () => {
  await entra()
  const n = libre()
  const p = await telefono(n)
  await pide(p, 'flan')
  await sigue()
  // La pantalla no la saca: dice por qué.
  assert.deepEqual([m.sacaDeServicio(n, 'Silla rota'), mesa(n).estado], [false, 'llamando'])
  // Y si sale por otro lado, la mesa vuelve a llamar con su pedido.
  m.ponerFuera(n, 'Silla rota')
  await sigue()
  assert.deepEqual([mesa(n).estado, mesa(n).antes, m.pedidoDe(mesa(n))?.renglones.length], ['llamando', 'fuera', 1])
  assert.ok(m.abreYManda(n, 1, 0))
  await sigue()
  assert.deepEqual(queda(n), [['flan', 1, true]])
  cuadra(n, p)
})

test('una mesa libre que nadie usa, o que sólo llamó, sí sale de servicio y se calma', async () => {
  await entra()
  const n = libre()
  const p = await telefono(n)
  await p.hacer({ que: 'llamar', si: true })
  await sigue()
  assert.equal(m.sacaDeServicio(n, 'Silla rota'), true)
  await sigue()
  assert.deepEqual([mesa(n).estado, p.foto().llama], ['fuera', false])
})

// Se cobra una cuenta con algo que la mesa pidió desde el teléfono y nadie ha mandado a cocina: se pregunta antes, nada se cobra
// sin salir, y lo que nunca salió no mueve el almacén. Con la sesión, la cocina, el almacén y el portal de verdad, sin navegador.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { enCaja, entra, libre, m, mesa, pasa, pide, prepara, suma, t, telefono, totalDe } from './portal-aparato.mjs'

prepara()
beforeEach(() => {
  globalThis.localStorage = { getItem: (k) => t.guardado.get(k) ?? null, setItem: (k, v) => void t.guardado.set(k, String(v)), removeItem: (k) => void t.guardado.delete(k) }
})

const lineas = (n) => m.lineasDe(m.sesion(), n)
const una = (n, platillo) => lineas(n).find((l) => l.platillo === platillo)
const queda = (n) => lineas(n).map((l) => [l.platillo, l.cantidad, l.enviada])
const pinta = (e) => m.renderToStaticMarkup(e).replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const sigue = async () => { await pasa(); await m.unRato(); await pasa() }
const agota = async (id) => { m.carta.agotar(id, true); await sigue() }
const enCentavos = (pesos) => Math.round(pesos * 100)
const UNA = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
const cobro = (n, ajuste = UNA) => m.cobroDe(m.sesion(), n, ajuste)
const falta = (n, ajuste) => m.cobro.porMandar(m.sesion(), n, cobro(n, ajuste)).map((l) => l.platillo)
const ids = (n, ajuste) => m.cobro.porMandar(m.sesion(), n, cobro(n, ajuste)).map((l) => l.id)
/** Se cobra lo que la pantalla cobraría ahora. */
const cobra = (n, metodo = 'efectivo', ajuste = UNA) => m.cobro.terminarCobro(m.cobro.tomarCobro(m.sesion(), n, cobro(n, ajuste), metodo))
const deCocina = (n, platillo) => m.sesion().cocina.filter((c) => c.mesa === n && c.piezas.some((p) => p.platillo === platillo))
/** Ya comen un guacamole, y piden una jamaica desde el teléfono que nadie ha confirmado. */
async function comiendo() {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  await entra()
  const p = await telefono(n)
  m.agregar(n, 'guacamole', {}, 1)
  const debia = enCaja(n)
  m.llegoComanda(m.enviarACocina(n).id)
  await pide(p, 'jamaica')
  await sigue()
  return { n, p, debia }
}

test('con un pedido de la mesa sin mandar, la cuenta completa se pregunta antes, se pague como se pague', async () => {
  const { n } = await comiendo()
  assert.deepEqual(falta(n), ['jamaica'])
  assert.deepEqual(falta(n, { ...UNA, partes: 2 }), ['jamaica'], 'en partes iguales, cada parte trae un poco de todo')
  // Aunque alguien se saltara la pregunta, la cuenta no se cierra con eso adentro.
  assert.equal(cobra(n, 'tarjeta').abierta, true)
  assert.deepEqual([mesa(n).cobrado, queda(n).at(-1)], [undefined, ['jamaica', 1, false]])
  assert.deepEqual(falta(n), ['jamaica'], 'y se vuelve a preguntar')
})

test('cada quien lo suyo: la parte que no lo incluye se cobra; la que lo incluye y la última, no', async () => {
  const { n } = await comiendo()
  const de = (quien, guacamole = 1) => ({ ...UNA, partes: 3, modo: 'platillos', reparto: { [`${una(n, 'jamaica').id}#0`]: quien, [`${una(n, 'guacamole').id}#0`]: guacamole } })
  assert.deepEqual(falta(n, de(2)), [], 'paga la persona 2, y la jamaica es de la 3')
  assert.deepEqual(falta(n, de(0)), ['jamaica'])
  assert.deepEqual(falta(n, { ...de(0), reparto: {} }), ['jamaica'], 'si es de todos, también es de ella')
  assert.equal(cobra(n, 'efectivo', de(2)).abierta, true)
  assert.deepEqual(falta(n, de(2)), ['jamaica'], 'la que cierra la cuenta responde por todo')
})

test('«Mandarlo y cobrar»: sale una vez, se cobra lo mismo, y cocina lo termina aunque la mesa ya pagó', async () => {
  const { n, p, debia } = await comiendo()
  const total = enCaja(n)
  m.mandaAlCobrar(n, ids(n))
  assert.deepEqual([falta(n), enCaja(n), mesa(n).estado === 'llamando'], [[], total, false])
  assert.equal(cobra(n).abierta, false)
  await sigue()
  assert.deepEqual([mesa(n).estado, enCentavos(mesa(n).cobrado)], ['limpiar', total])
  assert.ok(total > debia)
  const [c, ...otras] = deCocina(n, 'jamaica')
  assert.deepEqual([otras.length, c.servida, c.piezas[0].hecha], [0, undefined, false], 'cocina la sigue teniendo')
  assert.ok(deCocina(n, 'guacamole')[0].servida, 'lo de antes sí se da por servido')
  m.llegoComanda(c.id)
  m.sacarComanda(c.id)
  assert.equal(mesa(n).cocina.fase, 'listo', 'y se avisa que hay que llevarla')
  assert.deepEqual([p.foto().toca, p.foto().dice], ['calificar', null])
  // Limpian la mesa: los que se sienten después no la heredan.
  m.limpiarMesa(n)
  assert.deepEqual([mesa(n).cocina, !!deCocina(n, 'jamaica')[0].servida], [undefined, true])
})

test('«Quitarlo y cobrar»: no va a cocina ni se cobra, y el botón decía el total que queda', async () => {
  const { n, p, debia } = await comiendo()
  assert.equal(enCentavos(m.cobro.cobroSin(m.sesion(), n, cobro(n), ids(n)).aPagar), debia)
  m.quitaAlCobrar(n, ids(n))
  assert.deepEqual([falta(n), enCaja(n), mesa(n).estado === 'llamando'], [[], debia, false])
  await sigue()
  assert.equal(totalDe(p), debia, 'el teléfono enseña lo mismo que cobra la caja')
  assert.equal(cobra(n).abierta, false)
  assert.deepEqual([enCentavos(mesa(n).cobrado), deCocina(n, 'jamaica').length], [debia, 0])
})

test('si la caja quita lo que pidieron, el teléfono lo dice sin culpar al mesero', async () => {
  const { n, p } = await comiendo()
  m.quitaAlCobrar(n, ids(n))
  await pasa()
  assert.equal(p.foto().dice?.que, 'vacio')
  assert.match(m.loQueCambio(p.foto()), /Quitaron su pedido/)
  const mesero = p.foto().mesa.mesero
  assert.ok(mesero)
  for (const que of ['vacio', 'cambio']) assert.ok(!m.loQueCambio({ ...p.foto(), dice: { que, cuando: 1 } }).includes(mesero), que)
})

test('con una parte ya pagada, quitarlo baja lo que falta y no lo pagado', async () => {
  const { n, debia } = await comiendo()
  const dos = { ...UNA, partes: 2 }
  m.mandaAlCobrar(n, ids(n, dos))
  cobra(n, 'efectivo', dos)
  const pagado = enCentavos(cobro(n, dos).montos[0])
  m.agregarAparte(n, 'flan', {}, 1, undefined, [])
  assert.deepEqual(falta(n, dos), ['flan'])
  const sin = m.cobro.cobroSin(m.sesion(), n, cobro(n, dos), ids(n, dos))
  m.quitaAlCobrar(n, ids(n, dos))
  const c = cobro(n, dos)
  assert.deepEqual([c.aPagar, enCentavos(c.montos[0]), c.deMas], [sin.aPagar, pagado, 0])
  assert.equal(enCentavos(c.aPagar) + pagado, enCaja(n))
  assert.ok(enCaja(n) > debia)
})

test('lo que se acabó no se puede mandar: la hoja sólo ofrece quitarlo, o dejarlo si ya lo pagaron', async () => {
  const { n, p } = await comiendo()
  const hoja = (decide) => pinta(m.createElement(m.NadieLoMando, { abierta: true, mesa: n, decide: { lineas: lineas(n).filter((l) => !l.enviada), sigue: false, seAcabo: false, pagaron: false, si: { monto: 200, cobra: true }, sin: { monto: 142, cobra: true }, ...decide }, alCerrar() {}, alMandar() {}, alQuitar() {}, alDejar() {} }))
  assert.match(hoja({}), /La mesa pidió esto y nadie lo ha mandado.*1 .*[Jj]amaica.*Quitarlo y cobrar · \$142\.00.*Mandarlo y cobrar · \$200\.00/)
  assert.doesNotMatch(hoja({ si: { monto: 200, cobra: false }, sin: { monto: 142, cobra: false } }), /y cobrar/, 'si todavía no alcanza, no promete que cobra')
  await agota('jamaica')
  assert.match(hoja({ seAcabo: true }), /La mesa pidió esto y se acabó.*ya no puede salir.*Quitarlo y cobrar/)
  assert.doesNotMatch(hoja({ seAcabo: true }), /Mandarlo|Dejarlo/)
  assert.match(hoja({ seAcabo: true, pagaron: true }), /y se acabó.*Quitarlo y cobrar.*Dejarlo y cobrar/)
  // Y si alguien lo manda de todos modos, no sale ni se cobra: el teléfono dice que ya no hay.
  const sinEso = m.cobro.cobroSin(m.sesion(), n, cobro(n), ids(n)).aPagar
  m.mandaAlCobrar(n, ids(n))
  await sigue()
  assert.deepEqual([queda(n), deCocina(n, 'jamaica').length, cobro(n).aPagar, p.foto().dice.que], [[['guacamole', 1, true]], 0, sinEso, 'acabo'])
})

test('la bolsa: lo que se le anotó y nadie mandó también se pregunta, y «Mandarlo» lo manda', async () => {
  const pedido = { id: 'b-prueba', numero: m.llevar.numeroNuevo(), nombre: 'Ana', para: 1200, lineas: [] }
  m.llevar.agregarPedido(pedido)
  m.llevar.atender(pedido)
  const n = m.cuentaDeBolsa(pedido)
  m.agregar(n, 'flan', {}, 2)
  assert.deepEqual(falta(n), ['flan'])
  const total = enCaja(n)
  m.mandaAlCobrar(n, ids(n))
  assert.deepEqual([falta(n), queda(n), enCaja(n)], [[], [['flan', 2, true]], total])
  assert.equal(cobra(n, 'tarjeta').abierta, false)
  assert.equal(deCocina(n, 'flan')[0].servida, undefined)
})

test('una mesa sin teléfonos se cobra como siempre: lo que anotó el mesero sólo se avisa', async () => {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  m.agregar(n, 'cerveza', {}, 1)
  assert.deepEqual(falta(n), [])
  assert.equal(cobra(n).abierta, false)
})

// ─── Piden justo mientras se cobra ──────────────────────────────────────────

test('piden en el instante en que se cierra la cuenta: o se pregunta en la caja, o el teléfono dice que no entró', async () => {
  const visto = new Set()
  for (let k = 0; k <= 24; k++) {
    const n = libre()
    m.abrirMesa(n, 2, 0)
    if (!k) await entra()
    await sigue()
    const p = await telefono(n)
    m.agregar(n, 'guacamole', {}, 1)
    m.llegoComanda(m.enviarACocina(n).id)
    await sigue()
    assert.equal(await suma(p, 'jamaica'), null)
    const va = p.hacer({ que: 'pedir' })
    for (let j = 0; j < k; j++) await Promise.resolve()
    if (falta(n).length) {
      visto.add('caja')
      await va
      m.quitaAlCobrar(n, ids(n))
      cobra(n)
      m.limpiarMesa(n)
      continue
    }
    const r = cobra(n)
    await va
    await sigue()
    visto.add('teléfono')
    assert.deepEqual([k, r.abierta, p.foto().toca, p.foto().dice?.que, p.foto().dice?.platillos], [k, false, 'calificar', 'cobrada', ['jamaica']])
    assert.match(m.loQueCambio(p.foto()), /La cuenta ya se cobró.*[Jj]amaica.*Llama a tu mesero/)
    assert.match(pinta(m.createElement(m.Valorar, { foto: p.foto(), pregunta: true, dicho: null, alEnviar() {}, alVerCarta() {} })), /La cuenta ya se cobró/)
    assert.deepEqual([deCocina(n, 'jamaica').length, queda(n)], [0, []])
    m.limpiarMesa(n)
  }
  assert.deepEqual([...visto].sort(), ['caja', 'teléfono'], 'se probaron los dos lados')
})

test('lo que sale de la fila sin internet cuando ya pagaron tampoco se pierde callado', async () => {
  const { n, p } = await comiendo()
  m.quitaAlCobrar(n, ids(n))
  await sigue()
  await suma(p, 'flan')
  t.red = false
  await suma(p, 'churros')
  await p.hacer({ que: 'pedir' })
  cobra(n)
  await sigue()
  t.red = true
  await p.hacer({ que: 'aqui' })
  await sigue()
  assert.deepEqual([p.foto().toca, p.foto().dice?.que, p.foto().dice?.platillos], ['calificar', 'cobrada', ['flan', 'churros']])
})

// ─── El almacén ─────────────────────────────────────────────────────────────

test('lo agotado que se quita solo no regresa al almacén: nunca había salido', async (con) => {
  const { n, p } = await comiendo()
  const suelta = m.almacen.escucharCocina()
  con.after(suelta)
  const hay = () => Object.fromEntries(m.almacen.almacenVivo().insumos.map((i) => [i.id, i.existencia]))
  await pide(p, 'flan')
  await sigue()
  const antes = hay()
  // «Ya les avisé» desde la mesa: el flan sale de la cuenta.
  await agota('flan')
  m.confirma(n, [])
  await sigue()
  assert.equal(una(n, 'flan'), undefined)
  assert.deepEqual(hay(), antes, 'nada bajó y nada regresó')
  assert.equal(m.almacen.almacenVivo().operaciones.filter((o) => o.tipo === 'cancelacion').length, 0)
  // La jamaica sí se manda: baja una vez, y quitar después otra cosa que no salió no la regresa.
  m.mandaAlCobrar(n, [una(n, 'jamaica').id])
  const conJamaica = hay()
  assert.ok(conJamaica.jamaica < antes.jamaica, 'lo que sí salió baja')
  await pide(p, 'churros')
  await agota('churros')
  m.quitaAlCobrar(n, [una(n, 'churros').id])
  await sigue()
  assert.deepEqual(hay(), conJamaica)
  // Y cobrar la mesa con la jamaica todavía en cocina tampoco lo mueve.
  assert.equal(cobra(n).abierta, false)
  m.limpiarMesa(n)
  await sigue()
  assert.deepEqual(hay(), conJamaica)
})

test('con una parte cobrada, el renglón agotado que se queda conserva su precio aunque la carta cambie, y no toca el almacén', async (con) => {
  const { n, p } = await comiendo()
  const suelta = m.almacen.escucharCocina()
  con.after(suelta)
  const dos = { ...UNA, partes: 2 }
  await pide(p, 'flan')
  await sigue()
  const [hay, debe] = [JSON.stringify(m.almacen.almacenVivo().insumos), enCaja(n)]
  m.cobrarParte(n, cobro(n, dos), 'efectivo')
  await agota('flan')
  m.carta.editar('flan', { precio: 999 })
  m.confirma(n, [])
  await sigue()
  assert.deepEqual([una(n, 'flan')?.enviada, enCaja(n)], [false, debe])
  assert.equal(totalDe(p), enCentavos(cobro(n, dos).falta), 'el teléfono enseña lo que falta por cobrar')
  assert.equal(JSON.stringify(m.almacen.almacenVivo().insumos), hay)
})

// P27, los casos difíciles: qué pasa cuando el pedido de la mesa se cruza con lo que el mesero anota, con lo que dejó para
// después, con lo que se acaba, con una llamada o con una reserva. Con la sesión y el portal de verdad, sin navegador.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { enCaja, entra, libre, m, mesa, pasa, pide, prepara, suma, t, telefono, totalDe } from './portal-aparato.mjs'

prepara()
beforeEach(() => {
  globalThis.localStorage = { getItem: (k) => t.guardado.get(k) ?? null, setItem: (k, v) => void t.guardado.set(k, String(v)), removeItem: (k) => void t.guardado.delete(k) }
})

const QUINCE = 15 * 60_000 + 1
const lineas = (n) => m.lineasDe(m.sesion(), n)
const una = (n, platillo) => lineas(n).find((l) => l.platillo === platillo)
const salio = (n) => lineas(n).filter((l) => l.enviada).map((l) => [l.platillo, l.cantidad])
const mandaSola = () => t.guardado.set(m.CLAVE_CONFIG, JSON.stringify({ puede: { confirma: 'mesa' } }))
/** Lo que se lee en la ficha. */
const ficha = (n) =>
  m.renderToStaticMarkup(m.createElement(m.PideLaMesa, { mesa: mesa(n), pedido: m.pedidoDe(mesa(n)), alMandar() {}, alOtra() {} }))
    .replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** «Mandar», con lo que la ficha trae palomeado. */
async function mandar(n) {
  const van = m.pedidoDe(mesa(n)).renglones.filter((r) => !r.falto && !r.linea.despues && !m.cartaViva().find((x) => x.id === r.linea.platillo)?.agotado)
  m.confirma(n, van.map((r) => r.linea.id))
  await pasa()
  await pasa()
}
async function abierta() {
  const n = libre()
  m.abrirMesa(n, 3, 0)
  await entra()
  return { n, p: await telefono(n) }
}
async function sola(n) {
  await entra()
  n ??= libre()
  return { n, p: await telefono(n) }
}
/** Pidieron guacamole y flan; el guacamole salió y el flan se quedó para después. */
async function conFlanGuardado() {
  const { n, p } = await abierta()
  await pide(p, 'guacamole', 'flan')
  m.marcarDespues(n, una(n, 'flan').id, true)
  await mandar(n)
  assert.notEqual(mesa(n).estado, 'llamando')
  return { n, p }
}

// ─── Sigue llamando mientras quede algo por confirmar ───────────────────────

test('mandar sola: lo que espera el visto bueno sigue llamando aunque después salga otro pedido', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole')
  // Cuando pidieron lo confirmaba el mesero; desde ahora, la mesa.
  mandaSola()
  m.abrirMesa(n, 1, 0)
  await pasa()
  await pasa()
  await pide(p, 'jamaica')
  await pasa()
  assert.deepEqual(salio(n), [['jamaica', 1]])
  assert.equal(mesa(n).estado, 'llamando')
  assert.deepEqual(m.pedidoDe(mesa(n)).renglones.map((r) => r.linea.platillo), ['guacamole'])
  await mandar(n)
  assert.notEqual(mesa(n).estado, 'llamando')
})

test('mandar sola: si el mesero anotaba uno igual, lo ve él, y sigue llamando aunque salga otra cosa', async () => {
  mandaSola()
  const { n, p } = await abierta()
  m.agregar(n, 'flan', {}, 1)
  await pide(p, 'flan')
  assert.equal(mesa(n).estado, 'llamando')
  await pide(p, 'jamaica')
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.deepEqual(salio(n), [['jamaica', 1]])
})

test('mandar sola: repetir algo que espera el visto bueno no lo saca sin confirmar', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole')
  // Cuando pidieron lo confirmaba el mesero; desde ahora, la mesa.
  mandaSola()
  m.abrirMesa(n, 1, 0)
  await pasa()
  await pasa()
  await pide(p, 'guacamole')
  await pasa()
  assert.deepEqual(salio(n), [['guacamole', 1]])
  assert.equal(lineas(n).filter((l) => !l.enviada).length, 1)
})

// ─── «Va después» no es un pedido nuevo ─────────────────────────────────────

test('con algo guardado para después, si llaman al mesero se dice que llaman', async () => {
  const { n, p } = await conFlanGuardado()
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(m.pedidoDe(mesa(n)), null)
})

test('con algo guardado para después, si se le pasa el tiempo a la mesa tampoco dice que quieren pedir', async () => {
  const { n } = await conFlanGuardado()
  m.llamar(n, 'tiempo')
  await pasa()
  assert.equal(m.quierenPedir(mesa(n)), false)
})

test('con algo guardado para después, si llaman y se arrepienten la mesa se calma', async () => {
  const { n, p } = await conFlanGuardado()
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  await p.hacer({ que: 'llamar', si: false })
  await pasa()
  await pasa()
  assert.notEqual(mesa(n).estado, 'llamando')
})

test('si el mesero lo guardó desde Orden y mandó lo demás, tampoco cuenta como pedido nuevo', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole', 'flan')
  m.marcarDespues(n, una(n, 'flan').id, true)
  m.enviarACocina(n)
  await pasa()
  await pasa()
  assert.notEqual(mesa(n).estado, 'llamando')
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.equal(m.quierenPedir(mesa(n)), false)
})

test('despalomear lo único que pidieron no cierra la ficha: se puede volver a palomear', async () => {
  const { n, p } = await abierta()
  await pide(p, 'flan')
  m.marcarDespues(n, una(n, 'flan').id, true)
  await pasa()
  assert.equal(m.quierenPedir(mesa(n)), true)
  assert.match(ficha(n), /Elige qué sale/)
})

// ─── Lo que se acaba ya estando en la comanda ───────────────────────────────

test('lo que se agotó sale de la comanda al mandar lo demás: no se cobra y el teléfono lo dice', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole', 'jamaica')
  m.carta.agotar('guacamole', true)
  assert.match(ficha(n), /Se agotó/)
  await mandar(n)
  assert.deepEqual(lineas(n).map((l) => [l.platillo, l.enviada]), [['jamaica', true]])
  assert.equal(enCaja(n), 5800)
  assert.equal(totalDe(p), 5800)
  assert.deepEqual([p.foto().dice.que, p.foto().dice.platillos], ['acabo', ['guacamole']])
})

test('«Ya les avisé» también lo saca, y si vuelve a haber no regresa solo', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole')
  m.carta.agotar('guacamole', true)
  await m.unRato()
  assert.match(ficha(n), /Ya les avisé/)
  m.confirma(n, [])
  await pasa()
  await pasa()
  assert.deepEqual(lineas(n), [])
  assert.equal(enCaja(n), 0)
  m.carta.agotar('guacamole', false)
  await pide(p, 'jamaica')
  assert.deepEqual(m.pedidoDe(mesa(n)).renglones.map((r) => r.linea.platillo), ['jamaica'])
})

test('lo agotado que anotó el mesero se queda: ése lo quita él', async () => {
  const { n, p } = await abierta()
  m.agregar(n, 'guacamole', {}, 1)
  await pide(p, 'jamaica')
  m.carta.agotar('guacamole', true)
  await mandar(n)
  assert.deepEqual(lineas(n).map((l) => [l.platillo, l.enviada]).sort(), [['guacamole', false], ['jamaica', true]])
})

test('lo que se acabó al abrir y mandar no se vuelve a decir en el siguiente pedido', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole', 'jamaica')
  m.carta.agotar('guacamole', true)
  m.abreYManda(n, 1, 0)
  await pasa()
  await pasa()
  m.carta.agotar('guacamole', false)
  await m.unRato()
  await pide(p, 'flan')
  assert.doesNotMatch(ficha(n), /Se agotó/)
})

test('mandar sola: lo que se acabó en el camino se lo dice el teléfono, y no sale en el siguiente pedido', async () => {
  mandaSola()
  const n = libre()
  m.abrirMesa(n, 2, 0)
  const cierra = await entra()
  const p = await telefono(n)
  // El punto de venta se cierra un momento: lo pedido viene en camino cuando se acaba.
  cierra()
  for (const x of ['guacamole', 'jamaica']) assert.equal(await suma(p, x), null)
  await p.hacer({ que: 'pedir' })
  m.carta.agotar('guacamole', true)
  await entra()
  await pasa()
  assert.deepEqual(salio(n), [['jamaica', 1]])
  assert.equal(p.foto().dice.que, 'acabo')
  assert.equal(m.cuentaDeMesa(n).faltaron.length, 0)
})

test('sin abrir, lo que ya no está en la carta se ve antes de mandarlo', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole', 'jamaica')
  m.carta.darDeBaja('guacamole', true)
  assert.deepEqual(m.pedidoDe(mesa(n)).renglones.filter((r) => r.falto).map((r) => r.linea.platillo), ['guacamole'])
})

test('sin abrir y con todo agotado, el botón dice que la abre', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole')
  m.carta.agotar('guacamole', true)
  assert.match(ficha(n), /Abrir para 1 /)
  assert.doesNotMatch(ficha(n), /Ya les avisé|Sólo abrir/)
})

// ─── Lo del mesero y lo de la mesa, cada quien lo suyo ──────────────────────

test('manda nunca saca algo que no esté en su lista', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole')
  m.agregar(n, 'flan', {}, 1)
  const suyo = [una(n, 'guacamole').id]
  assert.ok(m.confirma(n, suyo))
  assert.equal(m.confirma(n, suyo), null)
  assert.equal(m.confirma(n, ['no-existe']), null)
  assert.deepEqual(salio(n), [['guacamole', 1]])
  assert.equal(!!una(n, 'flan').despues, false)
})

test('mandar sola: volver a pedir algo guardado no saca ni eso ni lo que el mesero tenía a medias', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole', 'flan')
  // Cuando pidieron lo confirmaba el mesero; desde ahora, la mesa.
  mandaSola()
  m.abrirMesa(n, 1, 0)
  await pasa()
  await pasa()
  m.marcarDespues(n, una(n, 'flan').id, true)
  await mandar(n)
  m.agregar(n, 'aguachile', {}, 1)
  await pide(p, 'flan')
  await pasa()
  assert.deepEqual(salio(n), [['guacamole', 1], ['flan', 1]])
  assert.deepEqual(lineas(n).filter((l) => !l.enviada).map((l) => [l.platillo, l.cantidad, !!l.despues]), [['flan', 1, true], ['aguachile', 1, false]])
})

test('si el mesero tenía a medias el mismo platillo, sólo sale el de la mesa', async () => {
  const { n, p } = await abierta()
  m.agregar(n, 'flan', {}, 1)
  await pide(p, 'flan')
  assert.match(ficha(n), /Mandar 1 platillo /)
  await mandar(n)
  assert.deepEqual(salio(n), [['flan', 1]])
  assert.deepEqual(lineas(n).filter((l) => !l.enviada).map((l) => l.cantidad), [1])
})

test('lo que el mesero anota después tampoco se le junta', async () => {
  const { n, p } = await abierta()
  await pide(p, 'flan')
  m.agregar(n, 'flan', {}, 1)
  m.agregar(n, 'flan', {}, 1)
  assert.deepEqual(lineas(n).map((l) => l.cantidad), [1, 2])
  await mandar(n)
  assert.deepEqual(salio(n), [['flan', 1]])
})

test('lo que vuelven a pedir llega palomeado y aparte de lo guardado', async () => {
  const { n, p } = await conFlanGuardado()
  await pide(p, 'flan', 'jamaica')
  assert.match(ficha(n), /Mandar 2 platillos/)
  await mandar(n)
  assert.deepEqual(salio(n), [['guacamole', 1], ['flan', 1], ['jamaica', 1]])
  assert.deepEqual(lineas(n).filter((l) => !l.enviada).map((l) => [l.platillo, l.cantidad, l.despues]), [['flan', 1, true]])
})

test('si el mesero ya le bajó la cantidad, lo nuevo va en otro renglón y cada teléfono ve lo suyo', async () => {
  const { n, p } = await abierta()
  const q = await telefono(n)
  await pide(p, ['guacamole', { cantidad: 3 }])
  m.cambiarCantidad(n, una(n, 'guacamole').id, 2)
  await pasa()
  await pide(q, 'guacamole')
  await pasa()
  assert.deepEqual(lineas(n).map((l) => l.cantidad), [2, 1])
  const de = (x) => x.foto().lineas.filter((l) => l.de === x.foto().yo).reduce((a, l) => a + l.cantidad, 0)
  assert.deepEqual([de(p), de(q)], [2, 1])
})

// ─── La alergia se ve siempre ───────────────────────────────────────────────

test('la alergia que el mesero corrigió en la nota se lee en la ficha', async () => {
  const { n, p } = await abierta()
  await p.hacer({ que: 'alergia', texto: 'nuez' })
  await pide(p, 'guacamole')
  assert.equal(ficha(n).match(/nuez/g).length, 1)
  m.editarLinea(n, una(n, 'guacamole').id, una(n, 'guacamole').opciones, 'Alergia: nuez y camarón')
  await pasa()
  assert.match(ficha(n), /nuez y camarón/)
})

test('la alergia que el cliente escribió en la nota del platillo se lee en la ficha', async () => {
  const { n, p } = await abierta()
  await pide(p, ['guacamole', { nota: 'Alergia: cacahuate' }])
  assert.match(ficha(n), /cacahuate/)
})

test('escribir la alergia después de pedir no borra la que ya decía la nota', async () => {
  const { n, p } = await abierta()
  await pide(p, ['guacamole', { nota: 'Alergia: cacahuate. Sin sal' }])
  await p.hacer({ que: 'alergia', texto: 'nuez' })
  await pasa()
  assert.match(una(n, 'guacamole').nota, /nuez.*cacahuate.*Sin sal/)
  await p.hacer({ que: 'alergia', texto: 'nuez y polen' })
  await pasa()
  assert.equal(una(n, 'guacamole').nota, 'Alergia: nuez y polen. Alergia: cacahuate. Sin sal')
})

test('la alergia de quien no pidió en esta vuelta también se dice', async () => {
  const { n, p } = await abierta()
  const q = await telefono(n)
  await q.hacer({ que: 'alergia', texto: 'nuez' })
  await pide(p, 'guacamole')
  assert.match(ficha(n), /alergia a nuez/)
})

// ─── La reserva y la llamada ────────────────────────────────────────────────

test('una mesa apartada lo dice antes de abrirla, y su reserva vuelve cuando se desocupa', async () => {
  await entra()
  const { n, reserva } = m.sesion().mesas.find((x) => x.estado === 'reservada')
  const p = await telefono(n)
  await pide(p, 'guacamole')
  for (const x of [reserva.hora, reserva.nombre, `${reserva.personas} personas`]) assert.ok(ficha(n).includes(x), x)
  assert.ok(m.abreYManda(n, 1, 0))
  await pasa()
  assert.deepEqual(mesa(n).reserva, reserva)
  m.limpiarMesa(n)
  assert.deepEqual([mesa(n).estado, mesa(n).reserva], ['reservada', reserva])
})

test('una mesa sin reserva queda libre al limpiarla, y sentar una reserva la termina', async () => {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  m.limpiarMesa(n)
  assert.equal(mesa(n).estado, 'libre')
  const r = m.sesion().mesas.find((x) => x.estado === 'reservada').n
  m.abrirMesa(r, 2, 0)
  m.limpiarMesa(r)
  assert.deepEqual([mesa(r).estado, mesa(r).reserva], ['libre', undefined])
})

test('si pidieron y además llamaron, la ficha lo dice y mandar no apaga la llamada', async () => {
  const { n, p } = await abierta()
  await pide(p, 'guacamole')
  assert.doesNotMatch(ficha(n), /llaman al mesero/)
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.match(ficha(n), /llaman al mesero/)
  await mandar(n)
  assert.deepEqual(salio(n), [['guacamole', 1]])
  assert.deepEqual([mesa(n).estado, m.quierenPedir(mesa(n)), p.foto().llama], ['llamando', false, true])
  m.atender(n)
  await pasa()
  assert.deepEqual([mesa(n).estado, p.foto().llama], ['esperando', false])
})

test('sin abrir: si además llamaron, abrir y mandar tampoco apaga la llamada', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole')
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.match(ficha(n), /llaman al mesero/)
  m.abreYManda(n, 1, 0)
  await pasa()
  await pasa()
  assert.deepEqual(salio(n), [['guacamole', 1]])
  assert.deepEqual([mesa(n).estado, p.foto().llama], ['llamando', true])
})

test('si ya se le había pasado el tiempo a la mesa, mandar el pedido no lo borra', async () => {
  const { n, p } = await abierta()
  m.llamar(n, 'tiempo')
  await pide(p, 'guacamole')
  assert.match(ficha(n), /tiempo de espera/)
  await mandar(n)
  assert.deepEqual([mesa(n).estado, mesa(n).llamada.motivo], ['llamando', 'tiempo'])
})

// ─── El pedido que se vence ─────────────────────────────────────────────────

test('un pedido que se venció mientras lo miraban ya no se ve, y mandarlo no abre la mesa', async () => {
  const { n, p } = await sola()
  await pide(p, 'guacamole')
  assert.ok(m.pedidoDe(mesa(n)))
  t.hora += QUINCE
  assert.equal(m.pedidoDe(mesa(n)), null)
  assert.equal(m.abreYManda(n, 1, 0), false)
  await pasa()
  assert.deepEqual([lineas(n), m.lineasDe(m.sesion(), n).length], [[], 0])
  assert.notEqual(mesa(n).estado, 'sentada')
})

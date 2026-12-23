// Lo que la mesa pide desde sus teléfonos llega al punto de venta, y lo que hacen el mesero, la cocina y la caja regresa a los
// teléfonos. Con la sesión de verdad de la demostración, sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { guardada, abrePOS, enCaja, entra, libre, m, manda, mesa, pasa, pide, prepara, sentados, suelta, suma, t, telefono, totalDe } from './portal-aparato.mjs'

prepara()

test('lo que piden entra a la comanda por enviar y la mesa llama; nada sale a la cocina sin el mesero', async () => {
  const { n, p, lineas } = await sentados()
  await pide(p, 'guacamole', ['ribeye', { opciones: { termino: ['tres'], extras: ['aguacate'] } }])
  assert.deepEqual(lineas().map((l) => [l.platillo, l.cantidad, l.enviada]), [['guacamole', 1, false], ['ribeye', 1, false]])
  assert.deepEqual(lineas()[1].opciones, { ...lineas()[1].opciones, termino: ['tres'], extras: ['aguacate'] })
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(m.sesion().cocina.filter((c) => c.mesa === n).length, 0)
  assert.equal(p.foto().fase, 'enviando')
  assert.deepEqual([...m.delPortal(n).values()].flat().map((x) => x.cantidad), [1, 1])
})

test('la alergia y la nota llegan a la pantalla de Cocina y al papel', async () => {
  const { n, p, lineas } = await sentados()
  await p.hacer({ que: 'alergia', texto: 'cacahuate' })
  await pide(p, ['guacamole', { nota: 'sin prisa' }])
  await manda(n)
  const pieza = m.sesion().cocina.find((c) => c.mesa === n).piezas[0]
  assert.match(pieza.detalle, /Alergia: cacahuate\. sin prisa/)
  const l = lineas()[0]
  const papel = m.partesDeComanda({ mesa: n, orden: '1', hora: '19:40', mesero: 'Itzel', lineas: [{ cant: l.cantidad, nombre: 'Guacamole', nota: m.resumenDe(l) }] })
  assert.match(JSON.stringify(papel), /Alergia: cacahuate/i)
})

test('las paradas siguen a la cocina de verdad y nunca van para atrás', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole', 'jamaica')
  const id = await manda(n)
  assert.equal(p.foto().fase, 'recibido')
  m.alternarPieza(id, m.sesion().cocina.find((c) => c.id === id).piezas[0].id)
  await pasa()
  assert.equal(p.foto().fase, 'encurso')
  assert.deepEqual(p.foto().lineas.map((l) => l.lista), [true, false])
  m.sacarComanda(id)
  await pasa()
  assert.equal(p.foto().fase, 'listo')
  m.regresarComanda(id)
  await pasa()
  assert.equal(p.foto().fase, 'listo')
})

test('lo que el mesero quita se quita en el teléfono; si quita todo, se dice', async () => {
  const { n, p, lineas } = await sentados()
  await pide(p, ['guacamole', { cantidad: 3 }], 'jamaica')
  m.cambiarCantidad(n, lineas()[0].id, 2)
  await pasa()
  assert.deepEqual(p.foto().lineas.map((l) => l.cantidad), [2, 1])
  for (const l of lineas()) m.cambiarCantidad(n, l.id, 0)
  await pasa()
  assert.deepEqual([p.foto().lineas.length, p.foto().rondas.length, p.foto().dice?.que], [0, 0, 'vacio'])
})

test('llamar, arrepentirse y que el mesero atienda se ven de los dos lados', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  await p.hacer({ que: 'llamar', si: false })
  await pasa()
  assert.equal(mesa(n).estado, 'sentada')
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  m.atender(n)
  await pasa()
  assert.deepEqual([p.foto().llama, mesa(n).estado], [false, 'sentada'])
})

test('arrepentirse de llamar no apaga un pedido por confirmar', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  await p.hacer({ que: 'llamar', si: false })
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
})

test('el total del teléfono es el de la caja: con lo del mesero, con descuento y con cortesía', async () => {
  const { n, p, lineas } = await sentados()
  await pide(p, 'guacamole', ['ribeye', { opciones: { extras: ['aguacate'] } }])
  m.agregar(n, 'flan', {}, 2)
  await pasa()
  assert.equal(totalDe(p), enCaja(n))
  m.ponerDescuento(n, { tipo: 'pct', valor: 10, motivo: 'Cumpleaños', quien: 'Itzel', autorizo: 'Gerencia' })
  await pasa()
  assert.equal(totalDe(p), enCaja(n))
  m.ponerCortesia(n, lineas()[0].id, { motivo: 'De la casa', autorizo: 'Gerencia' })
  await pasa()
  assert.equal(totalDe(p), enCaja(n))
  assert.ok(p.foto().rebaja > 0)
})

test('pedir la cuenta marca la mesa como siempre', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  m.atender(n)
  await manda(n)
  assert.equal(await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 15 } }), null)
  await pasa()
  assert.equal(mesa(n).estado, 'cuenta')
})

test('dos teléfonos piden lo mismo: un renglón en la comanda y cada quien con lo suyo', async () => {
  const { n, p, lineas } = await sentados()
  const otro = await telefono(n)
  await suma(p, 'jamaica')
  await suma(otro, 'jamaica')
  await p.hacer({ que: 'pedir' })
  await pasa()
  assert.deepEqual(lineas().map((l) => l.cantidad), [2])
  assert.equal(m.delPortal(n).get(lineas()[0].id).length, 2)
  assert.equal(totalDe(p), enCaja(n))
})

test('con dos ventanas del punto de venta, una sola lleva los pedidos; al cerrarse, la toma la otra', async () => {
  const { n, p } = await sentados()
  const una = m
  await abrePOS()
  m.abrirMesa(n, 2, 0)
  await entra()
  await pide(p, 'guacamole')
  const llevan = () => [una, m].map((v) => v.lineasDe(v.sesion(), n).length)
  assert.deepEqual(llevan(), [1, 0])
  suelta(0)
  await pasa()
  assert.deepEqual(llevan(), [1, 1])
  assert.equal(p.foto().lineas.length, 1)
})

test('al recargar el punto de venta, lo pedido vuelve a donde iba', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  await manda(n)
  await pide(p, 'jamaica')
  suelta()
  await abrePOS()
  m.abrirMesa(n, 2, 0)
  await entra()
  assert.deepEqual(m.lineasDe(m.sesion(), n).map((l) => [l.platillo, l.enviada]), [['guacamole', true], ['jamaica', false]])
  assert.equal(mesa(n).estado, 'llamando')
})

test('en una mesa sin abrir se junta el pedido, y entra cuando la abren', async () => {
  const n = libre()
  await entra()
  const p = await telefono(n)
  assert.equal(p.foto().mesa.abierta, false)
  await pide(p, 'guacamole')
  assert.equal(m.lineasDe(m.sesion(), n).length, 0)
  m.abrirMesa(n, 2, 1)
  await pasa()
  assert.deepEqual([p.foto().mesa.abierta, p.foto().mesa.mesero], [true, 'Ramiro'])
  assert.equal(m.lineasDe(m.sesion(), n).length, 1)
})

test('al cobrar se pregunta cómo estuvo; al abrirla otra vez, es de otros', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  await manda(n)
  m.cobrarMesa(n)
  await pasa()
  assert.equal(p.foto().toca, 'calificar')
  m.limpiarMesa(n)
  await pasa()
  assert.equal(p.foto().toca, 'calificar')
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.equal(p.foto().toca, 'calificar', 'quien ya se fue todavía puede decir cómo estuvo')
  assert.equal(p.foto().lineas[0].platillo, 'guacamole')
  const nuevo = await telefono(n)
  assert.deepEqual([nuevo.foto().parada, nuevo.foto().lineas.length], [null, 0])
})

test('si la mesa se libera sin cobrar, los que siguen no heredan nada', async () => {
  const { n, p } = await sentados()
  await suma(p, 'guacamole')
  m.liberarMesa(n)
  await pasa()
  const nuevo = await telefono(n)
  assert.deepEqual([nuevo.foto().lineas.length, nuevo.foto().gente.length], [0, 1])
})

test('si la mesa confirma sola, sale directo y lo que el mesero tenía a medias se queda', async () => {
  t.guardado.set(m.CLAVE_CONFIG, JSON.stringify({ puede: { confirma: 'mesa' } }))
  const { n, p, lineas } = await sentados()
  m.agregar(n, 'flan', {}, 1)
  await pide(p, 'guacamole')
  assert.deepEqual(lineas().map((l) => [l.platillo, l.enviada, !!l.despues]), [['flan', false, false], ['guacamole', true, false]])
  // Igual a algo que el mesero está anotando: ése sí lo revisa él.
  await pide(p, 'flan')
  assert.equal(lineas().find((l) => l.platillo === 'flan').enviada, false)
  assert.equal(mesa(n).estado, 'llamando')
})

test('lo que alguien metió a mano en lo guardado no entra a la comanda', async () => {
  const { n, p, lineas } = await sentados()
  await pide(p, 'guacamole')
  const e = guardada(n)
  e.rondas.push({ id: 'p-x', pidio: t.hora, fase: 'enviando', hechas: [] })
  e.lineas.push({ id: 'x1', de: e.personas[0].id, platillo: 'no-hay', cantidad: 1, opciones: {}, precio: 1, ronda: 'p-x' }, { id: 'x2', de: e.personas[0].id, platillo: 'flan', cantidad: 9999, opciones: {}, precio: -5, ronda: 'p-x' })
  t.entorno().disco.setItem(m.claveDeCuenta(e.visita), JSON.stringify(e))
  await pasa()
  assert.deepEqual(lineas().map((l) => l.platillo), ['guacamole'])
})

test('el código de la mesa abre el portal, y el lector del mesero entiende el nuevo y el de antes', () => {
  assert.equal(m.direccionDeMesa(7, 'https://ejemplo.test'), 'https://ejemplo.test/morphiqpos/portal?mesa=7')
  assert.equal(m.mesaDelCodigo('https://ejemplo.test/morphiqpos/portal?mesa=7'), 7)
  assert.equal(m.mesaDelCodigo('https://ejemplo.test/morphiqpos/mesas?mesa=7'), 7)
})

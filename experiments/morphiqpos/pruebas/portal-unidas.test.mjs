// Dos mesas unidas, cada una con su cuenta, y una ya pagó: lo que pidan ahí desde el teléfono no le cae a la otra.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { enCaja, entra, m, mesa, pasa, pide, prepara, telefono, totalDe } from './portal-aparato.mjs'

prepara()

const platillos = (n) => m.lineasDe(m.sesion(), n).map((l) => l.platillo)

/** `paga` ya pagó lo suyo y `debe` todavía no. Nadie había leído ninguno de los dos códigos. */
async function unaPago({ segunda = false } = {}) {
  await entra()
  const [paga, debe] = m.sesion().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
  const [abre, seSuma] = segunda ? [debe, paga] : [paga, debe]
  m.abrirMesa(abre, 2, 0)
  m.unirMesas(abre, seSuma)
  m.agregar(paga, 'cerveza', {})
  m.agregar(debe, 'guacamole', {})
  await pasa()
  m.cobrarMesa(paga)
  await pasa()
  return { paga, debe, era: enCaja(debe) }
}

test('unidas y una ya pagó: lo que pide desde su teléfono no entra a la cuenta de la otra', async () => {
  const { paga, debe, era } = await unaPago()
  const q = await telefono(paga)
  await pide(q, 'cerveza')
  assert.deepEqual([platillos(debe), enCaja(debe)], [['guacamole'], era])
  assert.equal(q.foto().mesa.nombre, `Mesa ${paga}`)
  assert.equal(mesa(paga).estado, 'llamando', 'llama, para que vayan a abrirla')
  assert.notEqual(mesa(debe).estado, 'llamando')
})

test('y al atenderla sigue unida y pagada: con la que falta se sueltan, y lo que pidió vuelve a llamar', async () => {
  const { paga, debe, era } = await unaPago()
  await pide(await telefono(paga), 'cerveza')
  m.atender(paga)
  await pasa()
  assert.deepEqual([mesa(paga).estado, mesa(paga).antes, enCaja(debe)], ['unida', 'limpiar', era])
  const r = await telefono(debe)
  assert.equal(totalDe(r), era)
  m.cobrarMesa(debe)
  await pasa()
  assert.deepEqual([paga, debe].map((n) => [mesa(n).estado, mesa(n).antes, mesa(n).unidaCon]), [['llamando', 'limpiar', undefined], ['limpiar', undefined, undefined]])
})

test('sin llegar a atenderla, pagar la que falta también las suelta a las dos', async () => {
  const { paga, debe } = await unaPago()
  await pide(await telefono(paga), 'cerveza')
  m.cobrarMesa(debe)
  await pasa()
  assert.deepEqual([mesa(debe).estado, mesa(debe).unidaCon, mesa(paga).unidaCon], ['limpiar', undefined, undefined])
})

test('igual si la que pagó es la que se sumó después al grupo', async () => {
  const { paga, debe, era } = await unaPago({ segunda: true })
  const q = await telefono(paga)
  await pide(q, 'cerveza')
  assert.deepEqual([platillos(debe), enCaja(debe), q.foto().mesa.nombre], [['guacamole'], era, `Mesa ${paga}`])
  assert.deepEqual([mesa(paga).estado, mesa(debe).estado], ['llamando', 'unida'])
  assert.equal(totalDe(await telefono(debe)), era)
})

test('el teléfono que ya había pedido en la cuenta de las dos la sigue viendo, aunque su mesa pague lo que tenía aparte', async () => {
  await entra()
  const [debe, paga] = m.sesion().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
  m.abrirMesa(debe, 2, 0)
  m.unirMesas(debe, paga)
  await pasa()
  const q = await telefono(paga)
  await pide(q, 'guacamole')
  m.agregar(paga, 'cerveza', {})
  await pasa()
  const era = enCaja(debe)
  m.cobrarMesa(paga)
  await pasa()
  assert.deepEqual([platillos(debe), enCaja(debe), totalDe(q), q.foto().parada], [['guacamole'], era, era, null])
})

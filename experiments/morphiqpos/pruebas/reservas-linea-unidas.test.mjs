// Mesas unidas y cuentas a medio cobrar, con una reserva en línea de por medio.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { espera, tira, ventana } from './reservas-linea-ventana.mjs'

after(tira)
const GRUPO = 'Grupo Ejemplo'
const estado = (v) => v.r(GRUPO).estado
/** Su mesa con otra gente, y otra mesa con la suya. */
async function dos() {
  const v = await ventana()
  const n = await v.grupo()
  v.m.abreLaMesa(n, 2, 0)
  const otra = v.libre(2, [n])
  v.m.abrirMesa(otra, 2, 0)
  await espera()
  return { v, n, otra }
}

test('arrastrar una mesa sobre la que espera una reserva en línea no las une, ni pide liberarla', async () => {
  const v = await ventana()
  const n = await v.grupo()
  const otra = v.libre(2, [n])
  v.m.abrirMesa(otra, 2, 0)
  await espera()
  const antes = v.m.sesion()
  for (const [una, cae] of [[otra, n], [n, otra]]) {
    const r = v.m.unirMesas(una, cae)
    assert.deepEqual([r.ok, r.porque], [false, `La mesa ${n} espera una reserva en línea. Pásala a otra mesa primero.`])
  }
  assert.deepEqual([v.m.sesion().mesas, estado(v), v.anticipos()], [antes.mesas, 'confirmada', {}])
})

test('su mesa está unida a otra: «Son ellos» pone el anticipo en la cuenta del grupo, y se puede deshacer', async () => {
  const { v, n, otra } = await dos()
  assert.deepEqual(v.m.unirMesas(n, otra).principal, otra)
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).reserva?.enLinea], ['confirmada', {}, v.r(GRUPO).id], 'unirlas no dice que llegaron')
  const r = v.del(GRUPO)
  assert.equal(v.m.comoEsta(v.mesa(n), r), 'con-gente')
  assert.equal(await v.m.sientaReserva(r, n), true)
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).estado, v.mesa(otra).estado], ['sentada', { [otra]: 60_000 }, 'unida', 'unida'])
  assert.equal(await v.m.noEranEllos(v.del(GRUPO)), true)
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).estado], ['confirmada', {}, 'unida'])
})

test('las separan sin decir nada: su mesa vuelve a esperarla, con su dinero', async () => {
  const { v, n, otra } = await dos()
  v.m.unirMesas(n, otra)
  await espera()
  v.m.separarMesas(otra)
  await espera()
  assert.deepEqual([v.mesa(n).estado, v.mesa(n).reserva?.enLinea, estado(v), v.anticipos()], ['reservada', v.r(GRUPO).id, 'confirmada', {}])
})

test('una cuenta que ya se está cobrando no recibe el anticipo; la reserva sigue esperando', async () => {
  for (const cobro of ['cobrando', 'a medias', 'en la terminal']) {
    for (const juntas of [false, true]) {
      const { v, n, otra } = await dos()
      const cuenta = juntas ? v.m.unirMesas(n, otra).principal : n
      v.m.poner({ ...v.m.sesion(), ...(cobro === 'cobrando' ? { cobrando: { mesa: cuenta, desde: cuenta } } : cobro === 'a medias' ? { cobros: { [cuenta]: { folio: 'T-1' } } } : { enTerminal: { [cuenta]: { toma: {}, vuelta: { fase: 'enviando' } } } }) })
      await espera()
      const r = v.del(GRUPO)
      assert.equal(v.m.hayDinero(v.m.sesion(), cuenta), true)
      assert.deepEqual([v.m.comoEsta(v.mesa(n), r), await v.m.sientaReserva(r, n)], [null, false], cobro)
      await espera()
      assert.deepEqual([estado(v), v.anticipos()], ['confirmada', {}], cobro)
    }
  }
})

test('sin anticipo tampoco: esa gente ya está pagando, no acaba de llegar', async () => {
  const { v, n } = await dos()
  await v.escribe((b) => ({ ...b, pagos: b.pagos.filter((p) => p.reserva !== v.r(GRUPO).id) }))
  v.m.poner({ ...v.m.sesion(), cobrando: { mesa: n, desde: n } })
  await espera()
  assert.equal(await v.m.sientaReserva({ ...v.del(GRUPO), pagado: 0 }, n), false)
  assert.equal(estado(v), 'confirmada')
})

// P27: lo que pidió la mesa, visto por su mesero: qué sale, qué espera y qué se acabó. Con la sesión y el portal de verdad,
// sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { entra, enCaja, libre, m, mesa, pasa, pide, prepara, suma, t, telefono } from './portal-aparato.mjs'

prepara()
// El punto de venta lee las cuentas del disco de su navegador: aquí, el mismo de los teléfonos.
beforeEach(() => {
  globalThis.localStorage = { getItem: (k) => t.guardado.get(k) ?? null, setItem: (k, v) => void t.guardado.set(k, String(v)), removeItem: (k) => void t.guardado.delete(k) }
})
const lineas = (n) => m.lineasDe(m.sesion(), n)

/** Una mesa con dos teléfonos: cada quien junta lo suyo y el primero toca «Pedir». */
async function piden(n, [suyos, ajenos = []], alergia) {
  const [a, b] = [await telefono(n), await telefono(n)]
  if (alergia) await a.hacer({ que: 'alergia', texto: alergia })
  for (const x of ajenos) assert.equal(await suma(b, x), null)
  await pasa()
  await pide(a, ...suyos)
  return { a, b }
}
async function abierta(...x) {
  const n = libre()
  m.abrirMesa(n, 3, 0)
  await entra()
  return { n, ...(await piden(n, ...x)) }
}
async function sola(...x) {
  const n = libre()
  await entra()
  return { n, ...(await piden(n, ...x)) }
}

test('se ve qué pidió cada quien, y nada sale sin confirmar', async () => {
  const { n, a, b } = await abierta([['guacamole', 'jamaica'], ['aguachile']])
  assert.equal(mesa(n).estado, 'llamando')
  const p = m.pedidoDe(mesa(n))
  const yo = { [a.foto().yo]: 'a', [b.foto().yo]: 'b' }
  assert.deepEqual(p.renglones.map((r) => [r.linea.platillo, r.de.map((d) => yo[d.quien.id]).join()]).sort(), [['aguachile', 'b'], ['guacamole', 'a'], ['jamaica', 'a']])
  assert.deepEqual([p.sinAbrir, p.n], [false, n])
  assert.ok(lineas(n).every((l) => !l.enviada))
})

test('confirmar una parte: sale ésa, la mesa se calma y lo demás espera en su orden', async () => {
  const { n } = await abierta([['guacamole', 'jamaica']])
  const [uno, dos] = lineas(n)
  m.marcarDespues(n, dos.id, true)
  assert.ok(m.confirma(n, [uno.id]))
  await pasa()
  assert.deepEqual(lineas(n).map((l) => [l.enviada, !!l.despues]), [[true, false], [false, true]])
  assert.notEqual(mesa(n).estado, 'llamando')
  assert.equal(m.pedidoDe(mesa(n)), null)
})

test('lo que el mesero tenía a medias no sale con lo de la mesa', async () => {
  const { n } = await abierta([['guacamole']])
  m.agregar(n, 'flan', {}, 1)
  const suyo = [...m.delPortal(n).keys()]
  m.confirma(n, suyo)
  await pasa()
  assert.deepEqual(lineas(n).map((l) => [l.platillo, l.enviada]), [['guacamole', true], ['flan', false]])
})

test('lo que se acabó mientras pedían no entra a la comanda y se le dice al mesero', async () => {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  const p = await telefono(n)
  await suma(p, 'guacamole')
  await suma(p, 'jamaica')
  // Lo pidieron con el punto de venta cerrado; al abrirlo, ya no hay guacamole.
  assert.equal(await p.hacer({ que: 'pedir' }), null)
  m.carta.agotar('guacamole', true)
  await entra()
  assert.deepEqual(lineas(n).map((l) => l.platillo), ['jamaica'])
  assert.deepEqual(m.pedidoDe(mesa(n)).renglones.filter((r) => r.falto).map((r) => r.linea.platillo), ['guacamole'])
  m.confirma(n, lineas(n).map((l) => l.id))
  await pasa()
  assert.equal(m.cuentaDeMesa(n).faltaron.length, 0)
})

test('mandarlo desde la orden también calma la mesa', async () => {
  const { n } = await abierta([['guacamole']])
  m.enviarACocina(n)
  await pasa()
  assert.notEqual(mesa(n).estado, 'llamando')
})

test('si además llaman al mesero, mandar el pedido desde la orden no apaga su llamada', async () => {
  const { n, a } = await abierta([['guacamole']])
  await a.hacer({ que: 'llamar', si: true })
  await pasa()
  m.enviarACocina(n)
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(m.quierenPedir(mesa(n)), false)
})

test('con mesas unidas, lo que piden en cualquiera se confirma en la que lleva la cuenta', async () => {
  const lleva = libre()
  m.abrirMesa(lleva, 2, 0)
  await entra()
  const suma = libre()
  m.unirMesas(lleva, suma)
  await pasa()
  await piden(suma, [['guacamole']])
  const p = m.pedidoDe(mesa(lleva))
  assert.deepEqual([p.n, p.renglones.map((r) => r.linea.platillo)], [lleva, ['guacamole']])
  assert.ok(m.confirma(lleva, p.renglones.map((r) => r.linea.id)))
  await pasa()
  assert.ok(lineas(lleva).every((l) => l.enviada))
  assert.equal(m.pedidoDe(mesa(lleva)), null)
})

test('una mesa sin abrir llama; un toque la abre para los que pidieron y sale todo, una sola vez', async () => {
  const { n } = await sola([['guacamole'], ['jamaica']])
  assert.equal(mesa(n).estado, 'llamando')
  const p = m.pedidoDe(mesa(n))
  assert.deepEqual([p.sinAbrir, p.gente.length, p.renglones.length], [true, 2, 2])
  m.abreYManda(n, 2, 0)
  await pasa()
  await pasa()
  assert.equal(mesa(n).comensales, 2)
  assert.deepEqual(lineas(n).map((l) => [l.platillo, l.enviada]).sort(), [['guacamole', true], ['jamaica', true]])
  assert.notEqual(mesa(n).estado, 'llamando')
  assert.equal(m.sesion().cocina.filter((c) => c.mesa === n).length, 1)
  assert.ok(enCaja(n) > 0)
})

test('sólo abrirla deja el pedido por confirmar, aunque desde entonces el portal mande solo', async () => {
  const { n } = await sola([['guacamole']])
  t.guardado.set(m.CLAVE_CONFIG, JSON.stringify({ puede: { confirma: 'mesa' } }))
  m.abrirMesa(n, 1, 0)
  await pasa()
  await pasa()
  assert.deepEqual(lineas(n).map((l) => l.enviada), [false])
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(m.pedidoDe(mesa(n)).sinAbrir, false)
})

test('atender una mesa sin abrir la deja como estaba y no vuelve a llamar por lo mismo', async () => {
  const { n } = await sola([['guacamole']])
  m.atender(n)
  await pasa()
  assert.equal(mesa(n).estado, 'libre')
})

test('llamar al mesero sin haber pedido no es «quieren pedir»', async () => {
  const n = libre()
  await entra()
  const p = await telefono(n)
  await p.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(m.quierenPedir(mesa(n)), false)
})

test('la alergia de cada quien llega con su platillo', async () => {
  const { n } = await abierta([['guacamole'], ['jamaica']], 'nuez')
  const p = m.pedidoDe(mesa(n))
  assert.deepEqual(p.gente.map((g) => g.alergia || null).sort(), ['nuez', null].sort())
  assert.match(lineas(n).find((l) => l.platillo === 'guacamole').nota, /Alergia: nuez/)
})

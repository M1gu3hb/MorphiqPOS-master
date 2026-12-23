// SENTARSE SÓLO PASA AL LEER EL CÓDIGO. Una pestaña que quedó abierta nunca entra sola a la cuenta de los siguientes, ni ellos ven
// lo suyo. Se revisa lo que RECIBE el teléfono, no sólo lo que se ve. Corre con `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { entra, guardada, libre, m, manda, pasa, pide, prepara, sentados, suma, t, telefono } from './portal-aparato.mjs'

prepara()

const libres = () => m.sesion().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
const nombres = (p) => p.foto().gente.map((g) => g.nombre)
const lineasDe = (n) => m.lineasDe(m.sesion(), n).map((l) => l.platillo)
/** Todo lo que le llega a un teléfono, menos la carta, que es de todos. */
const leLlega = (p) => JSON.stringify({ ...p.foto(), carta: [] })
const DE_ANTES = /Santi|cacahuate|guacamole|ribeye/i
const DE_AHORA = /Rocío|flan|cerveza/i
/** Pasa el tiempo: el punto de venta da su vuelta y cada teléfono su latido. */
const minutos = async (k, ...telefonos) => {
  t.hora += k * 60_000
  await m.unRato()
  await pasa()
  for (const p of telefonos) await p.late()
  await pasa()
}
const toca = async (p) => assert.equal(await p.hacer({ que: 'aqui' }), null)
/** Se queda en el aviso: no recibe nada de nadie y no puede hacer nada. */
async function fuera(p, porque) {
  assert.equal(p.foto().parada, 'cerrada', porque)
  assert.deepEqual([p.foto().yo, p.foto().gente, p.foto().lineas, p.foto().rondas, p.foto().delMesero, p.foto().toca], [null, [], [], [], [], null], porque)
  assert.doesNotMatch(leLlega(p), DE_ANTES, porque)
  assert.doesNotMatch(leLlega(p), DE_AHORA, porque)
  assert.equal(await suma(p, 'mezcal'), 'no-se-puede', porque)
}
/** Santi lee el código de una mesa libre y junta algo. No cierra la página. */
async function santiEnLibre() {
  await entra()
  const n = libre()
  const p = await telefono(n)
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await p.hacer({ que: 'alergia', texto: 'cacahuate' })
  await suma(p, 'guacamole')
  return { n, p }
}
/** Los siguientes: leen el código, la mesa se abre y piden. */
async function losSiguientes(n) {
  const q = await telefono(n)
  assert.doesNotMatch(leLlega(q), DE_ANTES)
  assert.deepEqual(nombres(q), ['Teléfono 1'])
  await q.hacer({ que: 'nombre', nombre: 'Rocío' })
  m.abrirMesa(n, 2, 0)
  await pasa()
  await pide(q, 'flan')
  assert.deepEqual(nombres(q), ['Rocío'])
  assert.doesNotMatch(leLlega(q), DE_ANTES)
  return q
}

// ─── a) Se fue sin pedir, con la página abierta ─────────────────────────────

test('quien se fue de una mesa sin abrir no entra a la cuenta de los siguientes, aunque deje la página abierta', async () => {
  const { n, p } = await santiEnLibre()
  await minutos(60, p)
  await fuera(p, 'una hora sin tocar')
  const q = await losSiguientes(n)
  assert.deepEqual(lineasDe(n), ['flan'])
  await fuera(p, 'con la mesa ya abierta')
  await fuera(await telefono(n, p.suyo), 'al recargar')
  assert.deepEqual(nombres(q), ['Rocío'])
})

test('no depende de que el punto de venta dé su vuelta: quien lee el código a los quince minutos ya no ve lo de antes', async () => {
  const { n, p } = await santiEnLibre()
  t.hora += 15 * 60_000 + 1
  const q = await telefono(n)
  assert.doesNotMatch(leLlega(q), DE_ANTES)
  assert.deepEqual(nombres(q), ['Teléfono 1'])
  await p.late()
  await fuera(p)
})

test('un pedido sin confirmar tampoco lo sienta: a los quince minutos se borra con quien lo hizo', async () => {
  const { n, p } = await santiEnLibre()
  await p.hacer({ que: 'pedir' })
  await pasa()
  await minutos(16, p)
  await fuera(p)
  await losSiguientes(n)
  assert.deepEqual(lineasDe(n), ['flan'], 'el pedido del que se fue no entra a la comanda')
  await fuera(p)
})

test('al abrir la mesa sólo entran los que la tocaron hace menos de quince minutos', async () => {
  const { n, p } = await santiEnLibre()
  const q = await telefono(n)
  assert.match(leLlega(q), /Santi/, 'dentro de los quince minutos sí se ven')
  await q.hacer({ que: 'nombre', nombre: 'Rocío' })
  await suma(q, 'flan')
  await minutos(10, p, q)
  await toca(q)
  t.hora += 6 * 60_000
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.deepEqual(nombres(q), ['Rocío'])
  assert.doesNotMatch(leLlega(q), DE_ANTES)
  assert.equal(await q.hacer({ que: 'pedir' }), null)
  await pasa()
  assert.deepEqual(lineasDe(n), ['flan'])
  await fuera(p)
})

test('quien sigue tocando la pantalla no pierde su lugar, y ya con la mesa abierta no vence', async () => {
  const { n, p } = await santiEnLibre()
  for (let k = 0; k < 4; k++) {
    await minutos(10, p)
    await toca(p)
  }
  assert.deepEqual([p.foto().parada, nombres(p), p.foto().lineas.length], [null, ['Santi'], 1])
  m.abrirMesa(n, 2, 0)
  await pasa()
  await p.hacer({ que: 'pedir' })
  await pasa()
  await minutos(300, p)
  assert.deepEqual([p.foto().parada, nombres(p)], [null, ['Santi']])
})

test('quien vuelve a leer el código después del aviso sí se sienta, como alguien nuevo', async () => {
  const { n, p } = await santiEnLibre()
  await minutos(20, p)
  const otra = await telefono(n)
  assert.deepEqual([otra.foto().parada, nombres(otra)], [null, ['Teléfono 1']])
  await fuera(p)
})

// ─── b) Ya pagó ─────────────────────────────────────────────────────────────

test('la página de quien ya pagó nunca se sienta con los que siguen, ni cuando su cuenta se borra', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await pide(p, 'ribeye')
  const suya = guardada(n).visita
  m.cobrarMesa(n)
  await pasa()
  assert.equal(p.foto().toca, 'calificar')
  m.limpiarMesa(n)
  await pasa()
  const q = await losSiguientes(n)
  assert.equal(p.foto().toca, 'calificar', 'todavía puede decir cómo estuvo')
  assert.doesNotMatch(leLlega(p), DE_AHORA)
  await minutos(200, p, q)
  assert.equal(t.guardado.has(m.claveDeCuenta(suya)), false, 'su cuenta ya se borró')
  await fuera(p, 'a las tres horas')
  await fuera(await telefono(n, p.suyo), 'al recargar')
  assert.deepEqual(nombres(q), ['Rocío'])
})

test('la de una mesa que se liberó sin cobrar, tampoco', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  m.liberarMesa(n)
  await pasa()
  await fuera(p, 'en cuanto se libera')
  await losSiguientes(n)
  await fuera(p, 'con otros sentados')
  await fuera(await telefono(n, p.suyo), 'al recargar')
})

// ─── c) Llegó cuando ya habían pagado ───────────────────────────────────────

test('quien leyó el código de una mesa pagada no se sienta solo cuando la limpian ni cuando la abren', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await pide(p, 'ribeye')
  m.cobrarMesa(n)
  await pasa()
  const espera = await telefono(n)
  assert.equal(espera.foto().parada, 'pagada')
  m.limpiarMesa(n)
  await pasa()
  await fuera(espera, 'recién limpia')
  assert.equal(m.leeCodigos(t.entorno()).de[n], undefined, 'nadie estrenó la mesa')
  const q = await losSiguientes(n)
  await fuera(espera, 'con otros sentados')
  await fuera(await telefono(n, espera.suyo), 'al recargar')
  assert.deepEqual(nombres(q), ['Rocío'])
  assert.deepEqual(nombres(await telefono(n)), ['Rocío', 'Teléfono 2'], 'si vuelve a leer el código, sí')
})

// ─── Otras puertas ──────────────────────────────────────────────────────────

test('un código que no era de ninguna mesa no se sienta solo si después aparece esa mesa', async () => {
  const { n, p } = await sentados()
  const perdido = await telefono(77)
  assert.equal(perdido.foto().parada, 'codigo-viejo')
  await p.hacer({ que: 'nombre', nombre: 'Rocío' })
  const mapa = m.sesion().mapa
  m.ponerMapa(mapa, { ...mapa, mesas: mapa.mesas.map((x) => (x.n === n ? { ...x, n: 77 } : x)) })
  await pasa()
  assert.equal(p.foto().mesa.nombre, 'Mesa 77')
  for (const x of [perdido, await telefono(77, perdido.suyo)]) {
    assert.equal(x.foto().parada, 'codigo-viejo')
    assert.doesNotMatch(leLlega(x), DE_AHORA)
  }
  assert.deepEqual(nombres(p), ['Rocío'])
})

test('mudar o unir una cuenta a una mesa donde alguien leyó el código y se fue no lo mete en ella', async () => {
  for (const junta of [(n, a) => m.moverCuenta(n, a), (n, a) => m.unirMesas(n, a)]) {
    const { n: a, p } = await santiEnLibre()
    const b = libres().find((x) => x !== a)
    m.abrirMesa(b, 2, 0)
    await pasa()
    const q = await telefono(b)
    await q.hacer({ que: 'nombre', nombre: 'Rocío' })
    await pide(q, 'flan')
    t.hora += 40 * 60_000
    junta(b, a)
    await pasa()
    await p.late()
    assert.deepEqual(nombres(q), ['Rocío'])
    assert.doesNotMatch(leLlega(q), DE_ANTES)
    await fuera(p)
  }
})

test('a quien se le venció el lugar no se le regresa a esa cuenta si después la mesa cambia de número', async () => {
  const { n, p } = await santiEnLibre()
  const q = await telefono(n)
  await q.hacer({ que: 'nombre', nombre: 'Rocío' })
  await minutos(10, p, q)
  await toca(q)
  await minutos(6, p, q)
  m.abrirMesa(n, 2, 0)
  await pasa()
  p.cierra()
  t.abiertos.clear()
  const mapa = m.sesion().mapa
  m.ponerMapa(mapa, { ...mapa, mesas: mapa.mesas.map((x) => (x.n === n ? { ...x, n: 88 } : x)) })
  await pasa()
  const otra = await telefono(n)
  // En este aparato de mentira el lugar de Rocío también quedó suelto: puede volver al suyo, pero no entra alguien más.
  assert.deepEqual(nombres(q), ['Rocío'])
  assert.doesNotMatch(leLlega(otra), DE_ANTES)
})

test('un teléfono que ya no cupo en la mesa no recibe nada de ella, y no se sienta solo cuando hay lugar', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Rocío' })
  await pide(p, 'flan')
  await manda(n)
  const clave = m.claveDeCuenta(guardada(n).visita)
  const e = JSON.parse(t.guardado.get(clave))
  const mas = Array.from({ length: 19 }, (_, k) => ({ ...e.personas[0], id: `x-${k}`, nombre: `Teléfono ${k + 2}` }))
  t.entorno().disco.setItem(clave, JSON.stringify({ ...e, personas: [...e.personas, ...mas] }))
  const sobra = await telefono(n)
  assert.equal(sobra.foto().yo, null)
  assert.doesNotMatch(leLlega(sobra), DE_AHORA)
  assert.equal(await suma(sobra, 'mezcal'), 'mesa-llena')
  t.entorno().disco.setItem(clave, JSON.stringify(e))
  await pasa()
  assert.equal(sobra.foto().yo, null)
  assert.deepEqual(nombres(p), ['Rocío'])
})

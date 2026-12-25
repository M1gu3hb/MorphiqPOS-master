// Lo que la mesa pide desde su teléfono también se queda con su precio al salir a cocina, y el teléfono y la caja dicen
// siempre lo mismo. Corre con `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { abrePOS, enCaja, entra, guardada, m, manda, pasa, pide, prepara, sentados, suelta, totalDe } from './portal-aparato.mjs'

prepara()

const lineasDe = (n) => m.lineasDe(m.sesion(), n)
const sube = async (id, precio) => { m.carta.ponerPrecio(id, precio); await m.unRato(); await pasa() }

test('ya en cocina, el teléfono y la caja siguen cobrando lo que costaba; lo nuevo va aparte, al precio nuevo', async () => {
  const { n, p } = await sentados()
  await pide(p, ['guacamole', { cantidad: 2 }])
  if (lineasDe(n).some((l) => !l.enviada)) await manda(n)
  const antes = enCaja(n)
  await sube('guacamole', 160)
  assert.deepEqual([enCaja(n), totalDe(p)], [antes, antes])
  await pide(p, 'guacamole')
  if (lineasDe(n).some((l) => !l.enviada)) await manda(n)
  await sube('guacamole', 90)
  assert.deepEqual(lineasDe(n).map((l) => [l.cantidad, l.unitario]), [[2, antes / 2], [1, 16000]])
  assert.deepEqual([enCaja(n), totalDe(p)], [antes + 16000, antes + 16000])
})

test('lo que el mesero no ha confirmado sigue a la carta, y el teléfono lo dice', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  assert.equal(lineasDe(n)[0].enviada, false)
  await sube('guacamole', 160)
  assert.deepEqual([enCaja(n), totalDe(p)], [16000, 16000])
})

test('si el punto de venta se vuelve a abrir, lo que ya iba en cocina regresa con lo que costaba', async () => {
  const { n, p } = await sentados()
  await sube('guacamole', 160)
  await pide(p, 'guacamole')
  await manda(n)
  assert.equal(enCaja(n), 16000)
  suelta()
  // Se abre con la carta de siempre: otro precio.
  await abrePOS()
  m.abrirMesa(n, 2, 0)
  await entra()
  assert.deepEqual(lineasDe(n).map((l) => [l.enviada, l.unitario]), [[true, 16000]])
  assert.equal(guardada(n).lineas[0].precio, 16000)
})

test('apagar «Menú de la mesa» lo quita del teléfono, y volver a prenderlo lo regresa', async () => {
  const { p } = await sentados()
  const loVe = () => p.foto().carta.some((x) => x.id === 'guacamole')
  assert.equal(loVe(), true)
  const vuelve = m.carta.verEn('guacamole', 'mesa', false)
  await m.unRato()
  await pasa()
  assert.equal(loVe(), false)
  vuelve()
  await m.unRato()
  await pasa()
  assert.equal(loVe(), true)
})

test('un extra que se quitó de la carta mientras lo pedían se queda: lo leen el mesero y cocina, y se cobra lo mismo en los dos lados', async () => {
  const { n, p } = await sentados()
  await pide(p, ['ribeye', { opciones: { termino: ['medio'], extras: ['aguacate'] } }])
  const antes = totalDe(p)
  const G = m.GRUPOS.extras
  m.carta.ponerGrupo('extras', { ...G, opciones: G.opciones.filter((o) => o.id !== 'aguacate') })
  await m.unRato()
  await pasa()
  assert.deepEqual([enCaja(n), totalDe(p)], [antes, antes])
  await manda(n)
  assert.deepEqual([enCaja(n), totalDe(p)], [antes, antes])
  assert.match(m.resumenDe(lineasDe(n)[0]), /con aguacate/)
})

test('si el extra se quita mientras el pedido espera a que se abra el punto de venta, entra con su extra y cuesta lo mismo', async () => {
  const { n, p } = await sentados()
  suelta()
  await pide(p, ['ribeye', { opciones: { termino: ['medio'], extras: ['aguacate'] } }])
  const G = m.GRUPOS.extras
  m.carta.ponerGrupo('extras', { ...G, opciones: G.opciones.filter((o) => o.id !== 'aguacate') })
  await entra()
  assert.match(m.resumenDe(lineasDe(n)[0]), /con aguacate/)
  // El rib eye, $620, y su aguacate, $30.
  assert.deepEqual([enCaja(n), totalDe(p)], [650_00, 650_00])
})

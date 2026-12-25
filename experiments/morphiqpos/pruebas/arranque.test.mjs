import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

// PRIMER ARRANQUE (P30): qué está hecho, qué sigue, cuándo se puede vender, los precios y los PIN que se proponen.

const aqui = path.dirname(fileURLToPath(import.meta.url))
const { outputFiles } = await build({ entryPoints: [path.join(aqui, '../src/data/arranque.ts')], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': path.join(aqui, '../src') } })
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const con = (cambio) => ({ ...m.VACIO, ...cambio })
const tacos = m.GIROS.tacos.carta

test('vacío: nada está hecho, no se puede vender y se empieza por el nombre', () => {
  assert.deepEqual(m.PASOS_ARRANQUE.filter((p) => m.hecho(m.VACIO, p)), [])
  assert.equal(m.puedeVender(m.VACIO), false)
  assert.equal(m.sigue(m.VACIO), 'negocio')
})

test('con carta ya se puede vender, sin mesas ni gente', () => {
  assert.equal(m.puedeVender(con({ platillos: tacos })), true)
  assert.match(m.cuantoFalta(con({ platillos: tacos })), /Ya puedes vender/)
})

test('«Después» deja de estorbar, pero no lo da por hecho', () => {
  const a = con({ nombre: 'La Milpa', saltados: ['carta'] })
  assert.equal(m.sigue(a), 'mesas')
  assert.equal(m.hecho(a, 'carta'), false)
  assert.equal(m.diceDe(a, 'carta'), 'Después')
})

test('cero mesas es una respuesta: sólo mostrador, y la mesa no llega a la maqueta', () => {
  const a = con({ mesas: 0 })
  assert.equal(m.hecho(a, 'mesas'), true)
  assert.equal(m.diceDe(a, 'mesas'), 'Sólo mostrador')
  assert.ok(m.faltanEnLaMaqueta(a).includes('salon'))
  assert.ok(!m.faltanEnLaMaqueta(a).includes('portal'))
})

test('todo hecho: no falta nada en la maqueta', () => {
  const a = con({ nombre: 'La Milpa', platillos: tacos, mesas: 8, gente: [{ id: '1', nombre: 'Ana', rol: 'mesero', pin: '' }], practico: true })
  assert.deepEqual(m.faltanEnLaMaqueta(a), [])
  assert.ok(!m.faltanEnLaMaqueta({ ...a, practico: false }, ['cobro']).includes('cobro'))
  assert.ok(m.faltanEnLaMaqueta({ ...a, practico: false }, ['cobro']).includes('ticket'))
})

test('precios: en centavos enteros, y lo que no es un precio no pasa', () => {
  assert.deepEqual(['45', '45.5', '$1,200', '0.10', '19.99'].map(m.aCentavos), [4500, 4550, 120000, 10, 1999])
  assert.deepEqual(['', '0', '-5', 'x', '1.234', '1e3', '9999999'].map(m.aCentavos), Array(7).fill(null))
})

test('las cartas propuestas van sin repetidos y con precio entero', () => {
  for (const g of m.GIRO_IDS) {
    const { carta } = m.GIROS[g]
    assert.equal(new Set(carta.map((p) => p.nombre)).size, carta.length, g)
    assert.ok(carta.every((p) => Number.isInteger(p.centavos) && p.centavos > 0), g)
  }
})

test('un PIN libre no repite el de nadie ni es de los fáciles', () => {
  const usados = []
  for (let i = 0; i < 300; i++) usados.push(m.pinLibre(usados, Math.random))
  assert.equal(new Set(usados).size, 300)
  assert.ok(usados.every((p) => p.length === 4 && new Set(p).size > 2))
  assert.ok(new Set(m.pinLibre([], () => 0)).size > 2)
})

test('con cuánto pagan: justo primero y siempre alcanza', () => {
  assert.deepEqual(m.billetes(11200), [11200, 15000, 20000, 50000])
  assert.deepEqual(m.billetes(20000), [20000, 50000, 100000])
  for (let t = 100; t < 300000; t += 777) assert.ok(m.billetes(t)[0] === t && m.billetes(t).every((b) => b >= t))
})

test('lo guardado dañado no tumba la pantalla', () => {
  for (const x of [null, 3, 'x', [], { platillos: 'x', mesas: -4, gente: [{}], saltados: ['nada'] }, { mesas: 999 }]) assert.deepEqual(m.leerArranque(x), m.VACIO)
  const a = con({ nombre: 'La Milpa', giro: 'tacos', platillos: tacos, mesas: 8, saltados: ['gente'] })
  assert.deepEqual(m.leerArranque(JSON.parse(JSON.stringify(a))), a)
})

// Las estaciones de la cocina (P07): añadir, quitar, pasar la carta de una a otra, los minutos, guardar y releer sin fiarse, a qué
// estación va cada pieza y cómo se dice una comanda en voz alta. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
const cajon = new Map()
let lleno = false
const oyen = []
globalThis.localStorage = {
  getItem: (k) => cajon.get(k) ?? null,
  setItem(k, v) {
    if (lleno) throw new Error('lleno')
    cajon.set(k, String(v))
  },
  removeItem: (k) => void cajon.delete(k),
}
globalThis.window = { addEventListener: (que, f) => que === 'storage' && oyen.push(f), localStorage: globalThis.localStorage }

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'estaciones-'))
  const contents = `export * from '~/data/estaciones'; export * from '~/site/estaciones'; export * from '~/data/dicho'; export { comandaDe, piezasDeLineas, urgenciaDe } from '~/data/cocina'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  lleno = false
  m.guardarEstaciones(m.DE_FABRICA)
  cajon.clear()
})
const F = () => m.DE_FABRICA
const generales = (c) => c.estaciones.filter((e) => e.general).length

test('añadir una estación le da su parte de la carta, con nombre, color libre y un id nuevo', () => {
  const { queda, id } = m.conEstacion(F(), 'postres')
  const nueva = queda.estaciones.find((e) => e.id === id)
  assert.equal(nueva.nombre, 'Postres')
  assert.ok(!F().estaciones.some((e) => e.color === nueva.color))
  assert.equal(queda.de.postres, id)
  assert.equal(queda.de.entradas, 'linea')
  assert.equal(F().estaciones.length, 3, 'la de antes no se toca')
})
test('al quitar una, lo suyo pasa a la general y nada se queda sin estación', () => {
  const c = m.sinEstacion(F(), 'brasa')
  assert.deepEqual([c.de.brasa, c.de.tacos], ['linea', 'linea'])
  assert.ok(Object.values(c.de).every((id) => c.estaciones.some((e) => e.id === id)))
  assert.equal(generales(c), 1)
})
test('un platillo puede prepararse en otra estación que su parte de la carta', () => {
  const c = m.conPlatilloEn(m.conPlatilloEn(F(), 'flan', 'barra'), 'nieve', 'barra')
  const en = (id, categoria) => m.vaA(c, { id, categoria })
  assert.deepEqual([en('flan', 'postres'), en('churros', 'postres')], ['barra', 'linea'])
  assert.equal(m.lasQueVanAparte(c, 'postres'), '2 van a Barra')
  assert.equal(m.lasQueVanAparte(m.conPlatilloEn(c, 'flan', 'brasa'), 'postres'), '2 van a otras')
  assert.equal(m.lasQueVanAparte(c, 'entradas'), null)
  assert.equal(m.platillosDe(c, 'barra'), m.platillosDe(F(), 'barra') + 2, 'cuentan en quien los prepara')
  assert.equal(m.lasQueVanAparte(m.conPlatilloEn(c, 'flan', null), 'postres'), '1 va a Barra', 'y se puede regresar a su parte')
  m.guardarEstaciones(c)
  assert.deepEqual(m.leerCocina(JSON.parse(cajon.get(m.CLAVE_DE_ESTACIONES))).aparte, { flan: 'barra', nieve: 'barra' })
  assert.equal(m.comandaDe(1, 0, [['flan', 1]]).piezas[0].estacion, 'barra', 'la comanda lo manda ahí')
})
test('al quitar su estación, el platillo aparte también pasa a la general', () => {
  const c = m.sinEstacion(m.conPlatilloEn(F(), 'flan', 'barra'), 'barra')
  assert.equal(m.vaA(c, { id: 'flan', categoria: 'postres' }), 'linea')
  assert.equal(m.lasQueVanAparte(c, 'postres'), null)
})
test('una nueva nunca toma el id de una que se quitó', () => {
  const uno = m.conEstacion(F(), 'postres')
  const otra = m.conEstacion(m.sinEstacion(uno.queda, uno.id), 'mar')
  assert.notEqual(otra.id, uno.id)
})
test('se guarda, se relee igual y lo de fábrica no deja rastro', () => {
  const { queda } = m.conEstacion({ ...F(), ambar: 5, roja: 11, lee: true }, 'mar')
  assert.equal(m.guardarEstaciones(queda), true)
  oyen.forEach((f) => f({ key: m.CLAVE_DE_ESTACIONES }))
  assert.deepEqual(m.cocinaGuardada(), queda)
  m.guardarEstaciones(F())
  assert.equal(cajon.size, 0)
})
test('la voz se guarda aparte: es del aparato', () => {
  m.guardarEstaciones({ ...F(), lee: true })
  assert.equal(cajon.has(m.CLAVE_DE_ESTACIONES), false)
  assert.equal(cajon.size, 1)
})
test('si el aparato no puede guardar, lo dice y se sigue viendo', () => {
  lleno = true
  assert.equal(m.guardarEstaciones({ ...F(), roja: 20 }), false)
  assert.equal(m.cocinaGuardada().roja, 20)
})
test('lo guardado que no se entiende vale lo de fábrica', () => {
  for (const malo of [null, 7, 'x', {}, { estaciones: [] }, { estaciones: [{}] }]) assert.deepEqual(m.leerCocina(malo), F())
  const c = m.leerCocina({ estaciones: [{ id: 'a', nombre: 'Fuego', color: 'rojo' }, { id: 'b', nombre: 'Fría', general: true }, { id: 'c', nombre: 'Otra', general: true }], de: { mar: 'nadie', brasa: 'a' }, ambar: 20, roja: 10 })
  assert.equal(generales(c), 1)
  assert.equal(c.de.mar, 'b')
  assert.equal(c.de.brasa, 'a')
  assert.ok(m.COLORES.includes(c.estaciones[0].color))
  assert.deepEqual([c.ambar, c.roja], [F().ambar, F().roja])
})
test('mover la carta vale desde la próxima comanda: la que ya está no cambia de estación', () => {
  const antes = m.comandaDe(4, 60, [['arrachera', 1]])
  m.guardarEstaciones({ ...F(), de: { ...F().de, brasa: 'linea' } })
  assert.equal(antes.piezas[0].estacion, 'brasa')
  assert.equal(m.comandaDe(4, 0, [['arrachera', 1]]).piezas[0].estacion, 'linea')
})
test('una estación quitada sigue teniendo nombre para lo que ya tenía en el fuego', () => {
  m.guardarEstaciones(m.sinEstacion(F(), 'brasa'))
  assert.equal(m.laEstacion('brasa').nombre, 'Brasa')
})
test('los minutos que se dejaron deciden qué va atrasado', () => {
  assert.equal(m.urgenciaDe(9 * 60, F()), 'alerta')
  assert.equal(m.urgenciaDe(9 * 60, { ambar: 4, roja: 9 }), 'mal')
  assert.equal(m.urgenciaDe(7 * 60 + 59, F()), 'bien')
})
test('la comanda se dice con la alergia primero y sin lo cancelado', () => {
  const dice = m.comoSeDice('Mesa 7', [
    { cuantos: 1, nombre: 'Arrachera', detalle: 'Medio · sin cebolla' },
    { cuantos: 2, nombre: 'Tacos de lechón' },
    { cuantos: 0, nombre: 'Flan' },
    { cuantos: 1, nombre: 'Pesca del día', detalle: 'picante suave · «Alergia a la nuez»' },
  ])
  assert.equal(dice, 'Mesa siete. Alergia a la nuez. Arrachera, medio, sin cebolla. Dos de tacos de lechón. Pesca del día, picante suave.')
  assert.equal(m.comoSeDice('Privado', []), 'Privado.')
})

test('la voz encendida sigue encendida al recargar, aunque nadie haya cambiado las estaciones', () => {
  assert.deepEqual(m.leerCocina({ lee: true, avisa: true }), { ...F(), lee: true, avisa: true })
  assert.deepEqual(m.leerCocina({ lee: 'sí', avisa: 1 }), F())
})

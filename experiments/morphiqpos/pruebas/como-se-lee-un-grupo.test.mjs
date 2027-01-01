// «Sin cebolla» no puede leerse «cebolla»: la palabra que acompaña a cada opción sale del nombre que el negocio le puso a su pregunta, y la
// dicen igual la comanda, Cocina, el ticket y el teléfono del comensal.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'grupos-'))
  const outfile = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: `export { seLeeDe, conSuPalabra, grupoDe } from '~/data/secciones'; export { resumenDe } from '~/portal/datos/carta'; export { opcionesEnPalabras } from '~/site/datos/traducir-orden'`, resolveDir: SRC, loader: 'ts' },
    outfile, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'true' }, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.css': 'empty', '.glb': 'empty' },
  })
  m = await import(pathToFileURL(outfile).href)
})
after(() => rm(dir, { recursive: true, force: true }))

test('los nombres con que se pregunta qué quitar se leen «sin»', () => {
  for (const nombre of ['Sin', 'SIN', 'Sin…', 'Quitar', 'Ingredientes a quitar', '¿Qué le quitamos?', 'Quítale', '¿Qué le quito?', 'Retirar', 'Ingredientes por retirar', 'No poner', 'No ponerle', 'No le pongan', 'No lleva', 'Que no lleve', 'no  poner'])
    assert.equal(m.seLeeDe(nombre), 'sin', nombre)
})
test('los que no preguntan eso se quedan como estaban', () => {
  for (const nombre of ['Opciones sin gluten', 'Pan sin gluten', 'Cebolla', 'Término', 'Para llevar', 'Mosquito', 'Nopales', 'Guarnición', 'Sincronizada']) assert.equal(m.seLeeDe(nombre), undefined, nombre)
  for (const nombre of ['Extras', 'Extra', 'Agrégale', 'Adicionales']) assert.equal(m.seLeeDe(nombre), 'extras', nombre)
  for (const nombre of ['Picante', 'Nivel de picante', 'Picor']) assert.equal(m.seLeeDe(nombre), 'picante', nombre)
})
test('si la misma pregunta sirve para poner y para quitar, no se adivina', () => {
  for (const nombre of ['Agrega o quita', 'Quitar o agregar', 'Extras o quitar']) assert.equal(m.seLeeDe(nombre), undefined, nombre)
})
test('la palabra no se dice dos veces, ni donde no va', () => {
  const dice = (grupo, nombre) => m.conSuPalabra(m.seLeeDe(grupo), nombre)
  assert.equal(dice('Ingredientes a quitar', 'Cebolla'), 'sin cebolla')
  assert.equal(dice('Ingredientes a quitar', 'Sin cebolla'), 'sin cebolla')
  assert.equal(dice('Quitar', 'Nada'), 'con todo', '«sin nada» sería lo contrario')
  assert.equal(dice('Quitar', 'Con todo'), 'con todo')
  assert.equal(dice('Sin', 'Nopal'), 'sin nopal')
  assert.equal(dice('Extras', 'Aguacate'), 'con aguacate')
  assert.equal(dice('Extras', 'Con aguacate'), 'con aguacate')
  assert.equal(dice('Picante', 'Bravo'), 'picante bravo')
  assert.equal(dice('Término', 'Medio'), 'medio')
})
test('el punto de venta y el teléfono del comensal dicen lo mismo', () => {
  const grupos = [['Picante', 'Bravo'], ['Agrégale', 'Aguacate'], ['¿Qué le quitamos?', 'Cebolla']].map(([nombre, opcion], i) => ({ id: `g${i}`, nombre, tipo: 'multiple', obligatorio: false, minimo: null, maximo: null, opciones: [{ id: `o${i}`, nombre: opcion, precioCentavos: 0 }] }))
  const esperado = 'Picante bravo · con aguacate · sin cebolla · «Alergia al cacahuate»'
  const enElPos = m.opcionesEnPalabras(grupos.map((g) => ({ grupoId: g.id, grupo: g.nombre, opciones: g.opciones })), 'Alergia al cacahuate')
  const p = { grupos: grupos.map((g) => ({ id: g.id, ...m.grupoDe(g, (x) => x) })) }
  const enSuTelefono = m.resumenDe(p, Object.fromEntries(grupos.map((g) => [g.id, g.opciones.map((o) => o.id)])), 'Alergia al cacahuate')
  assert.equal(enElPos, esperado)
  assert.equal(enSuTelefono, esperado)
})

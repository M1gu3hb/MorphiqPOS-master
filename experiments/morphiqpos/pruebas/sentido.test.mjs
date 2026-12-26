// HACIA DÓNDE SE VA: entrar a un ajuste, regresar y brincar a otra sección no se sienten igual. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const FILA = ['mesas', 'orden', 'cocina', 'para-llevar', 'cobrar', 'corte', 'dashboard', 'negocio', '', 'componentes']
let va
before(async () => {
  const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'site/sentido.ts')], bundle: true, format: 'esm', write: false })
  const { sentidoDe } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
  va = (de, a, vino) => sentidoDe(de, a, FILA, vino)
})

test('entrar a un ajuste y regresar son contrarios', () => {
  assert.equal(va('configuracion', 'ticket'), 'entra')
  assert.equal(va('ticket', 'configuracion'), 'regresa')
})

test('un ajuste dentro de otro: se entra dos veces y se regresa a cualquiera de los dos', () => {
  assert.equal(va('portal-qr', 'codigos'), 'entra')
  assert.equal(va('codigos', 'portal-qr'), 'regresa')
  assert.equal(va('codigos', 'configuracion'), 'regresa')
})

test('las secciones siguen el orden de la barra, y atrás es lo contrario de adelante', () => {
  assert.equal(va('mesas', 'orden'), 'avanza')
  assert.equal(va('orden', 'mesas'), 'retrocede')
  assert.equal(va('cobrar', ''), 'avanza')
  assert.equal(va('dashboard', 'configuracion'), 'avanza')
  assert.equal(va('configuracion', 'dashboard'), 'retrocede')
})

test('un ajuste que se abrió desde una sección regresa a ella', () => {
  assert.equal(va('mesas', 'mapa-de-mesas'), 'entra')
  assert.equal(va('mapa-de-mesas', 'mesas', 'mesas'), 'regresa')
  assert.equal(va('mapa-de-mesas', 'mesas'), 'retrocede')
})

test('una pantalla nueva que nadie anotó es un ajuste', () => {
  assert.equal(va('configuracion', 'accesos'), 'entra')
  assert.equal(va('accesos', 'configuracion'), 'regresa')
  assert.equal(va('ticket', 'cajas'), 'entra')
})

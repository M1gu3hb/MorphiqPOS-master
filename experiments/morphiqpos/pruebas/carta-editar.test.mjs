// Cambiar la carta: el precio de muchos de una vez, el orden, dónde se ve cada platillo y sus opciones. Todo se deshace.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'carta-'))
  const salida = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: `export * from '~/data/carta-editar'; export * from '~/data/menu'; export * from '~/site/carta'; export { cocinaGuardada, guardarEstaciones } from '~/site/estaciones'; export { DE_FABRICA, conPlatilloEn } from '~/data/estaciones'; export { piezasDeLineas } from '~/data/cocina'; export { cartaDelMenu } from '~/portal/datos/carta'`, resolveDir: SRC, loader: 'ts' },
    outfile: salida, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'false' }, logLevel: 'silent',
  })
  m = await import(pathToFileURL(salida))
})
after(() => rm(dir, { recursive: true, force: true }))
const precio = (id) => m.cartaViva().find((p) => p.id === id).precio

test('sube o baja en porcentaje o en pesos, y cierra en cinco o en diez', () => {
  assert.equal(m.precioNuevo(118, { cuanto: 8, en: 'porcentaje', cierra: 5 }), 125)
  assert.equal(m.precioNuevo(118, { cuanto: 8, en: 'porcentaje', cierra: 1 }), 127)
  assert.equal(m.precioNuevo(118, { cuanto: 10, en: 'pesos', cierra: 1 }), 128)
  assert.equal(m.precioNuevo(385, { cuanto: -10, en: 'porcentaje', cierra: 10 }), 350)
  assert.equal(m.precioNuevo(20, { cuanto: -50, en: 'pesos', cierra: 5 }), 5, 'nunca queda en cero')
  assert.equal(m.precioNuevo(118, { cuanto: 0, en: 'porcentaje', cierra: 5 }), 118, 'sin cambio no redondea')
})

test('una subida nunca baja un precio, ni una baja lo sube, aunque el cierre jale para el otro lado', () => {
  for (let p = 40; p < 700; p += 7) {
    assert.ok(m.precioNuevo(p, { cuanto: 1, en: 'porcentaje', cierra: 10 }) >= p)
    assert.ok(m.precioNuevo(p, { cuanto: -1, en: 'porcentaje', cierra: 10 }) <= p)
  }
})

test('el lote cambia sólo los elegidos y se deshace de un toque', () => {
  const antes = m.cartaViva()
  const vuelve = m.ponerPrecios(new Map([['esquites', 125], ['guacamole', 155]]))
  assert.deepEqual([precio('esquites'), precio('guacamole'), precio('queso')], [125, 155, 165])
  vuelve()
  assert.deepEqual(m.cartaViva(), antes)
})

test('deshacer un precio no se lleva otro cambio que se hizo después', () => {
  const vuelve = m.editar('esquites', { precio: 130 })
  m.agotar('esquites', true)
  vuelve()
  const p = m.cartaViva().find((x) => x.id === 'esquites')
  assert.deepEqual([p.precio, p.agotado], [118, true])
  m.agotar('esquites', false)
})

test('se acomoda dentro de su sección y Orden lo toma así', () => {
  const vuelve = m.mover('betabel', 'esquites')
  assert.deepEqual(m.cartaViva().slice(0, 2).map((p) => p.id), ['betabel', 'esquites'])
  vuelve()
  assert.equal(m.cartaViva()[0].id, 'esquites')
  m.mover('esquites', null)
  assert.deepEqual(m.cartaViva().filter((p) => p.categoria === 'entradas').map((p) => p.id), ['guacamole', 'queso', 'sopa', 'betabel', 'esquites'], 'al final de su sección')
  m.mover('esquites', 'guacamole')
})

test('lo que no se ve en Orden sigue en el menú de la mesa, y al revés', () => {
  const vuelve = m.verEn('nieve', 'orden', false)
  assert.ok(!m.enCarta(m.cartaViva()).some((p) => p.id === 'nieve'))
  assert.ok(m.enCarta(m.cartaViva(), 'mesa').some((p) => p.id === 'nieve'))
  vuelve()
  assert.ok(m.enCarta(m.cartaViva()).some((p) => p.id === 'nieve'))
})

test('las opciones se escriben una vez y valen en todos los platillos que las usan', () => {
  assert.equal(m.usanGrupo(m.cartaViva(), 'extras').length, 8)
  const vuelve = m.ponerGrupo('extras', { ...m.GRUPOS.extras, opciones: m.GRUPOS.extras.opciones.map((o) => (o.id === 'queso' ? { ...o, precio: 40 } : o)) })
  const p = m.cartaViva().find((x) => x.id === 'ribeye')
  assert.equal(m.precioDe(p, { extras: ['queso'] }), p.precio + 40)
  vuelve()
  assert.equal(m.precioDe(p, { extras: ['queso'] }), p.precio + 35)
})

test('cambiar dónde se prepara un platillo llega a la comanda y se deshace', () => {
  const F = m.DE_FABRICA
  const va = (id) => m.piezasDeLineas('r9', [{ id: 'l1', platillo: id, cantidad: 1, opciones: {}, enviada: false }])[0].estacion
  m.guardarEstaciones(F)
  assert.equal(va('esquites'), 'linea')
  m.guardarEstaciones(m.conPlatilloEn(m.cocinaGuardada(), 'esquites', 'brasa'))
  assert.deepEqual([va('esquites'), va('guacamole')], ['brasa', 'linea'], 'los demás de su parte no se mueven')
  m.guardarEstaciones(m.conPlatilloEn(m.cocinaGuardada(), 'esquites', null))
  assert.equal(va('esquites'), 'linea')
})

test('un precio con centavos se sube en centavos enteros y termina en pesos', () => {
  assert.equal(m.precioNuevo(118.45, { cuanto: 10, en: 'porcentaje', cierra: 1 }), 130)
  assert.equal(m.precioNuevo(118.45, { cuanto: 0.05, en: 'pesos', cierra: 1 }), 119, 'justo a la mitad sube')
  assert.equal(m.precioNuevo(20.45, { cuanto: 10, en: 'porcentaje', cierra: 1 }), 23, '22.495 son 22.50')
})

test('lo que no se ve en el menú de la mesa no llega al portal', () => {
  const vuelve = m.verEn('nieve', 'mesa', false)
  assert.ok(!m.cartaDelMenu().some((p) => p.id === 'nieve'))
  vuelve()
  const nieve = m.cartaDelMenu().find((p) => p.id === 'nieve')
  assert.ok(nieve && !('oculto' in nieve))
})

// P28: el código es de una mesa del mapa, no de su número. Con la sesión y el mapa de verdad, sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'

import { abrePOS, m, prepara, t } from './portal-aparato.mjs'

prepara()
beforeEach(async () => {
  globalThis.localStorage = { getItem: (k) => t.guardado.get(k) ?? null, setItem: (k, v) => void t.guardado.set(k, String(v)), removeItem: (k) => void t.guardado.delete(k) }
  await abrePOS()
})
const guardados = () => JSON.parse(t.guardado.get('morphiqpos-codigos')).mesas
const llaveDe = (id) => guardados()[id].llave

test('cambiarle el número a una mesa no rompe su código, y el número que dejó no lo hereda nadie', () => {
  assert.ok(m.codigos.cambiaLlave(5))
  const llave = llaveDe('m5')
  assert.equal(m.mesaDeLlave(llave), 5)
  const cambio = m.mapa.nombrarMesa(5, '30')
  assert.ok(cambio.ok, cambio.porque)
  assert.equal(m.mesaDeLlave(llave), 30)
  assert.equal(m.mesaDelCodigo(m.direccionDeLlave(llave)), 30)
  assert.ok(m.mapa.deshacer().ok)
  assert.equal(m.mesaDeLlave(llave), 5)
})

test('al quitar la mesa su código ya no abre ninguna', () => {
  m.codigos.cambiaLlave(9)
  const llave = llaveDe('m9')
  assert.ok(m.mapa.quitarMesa(9).ok)
  assert.equal(m.mesaDeLlave(llave), null)
  assert.equal(m.mesaDelCodigo(m.direccionDeLlave(llave)), null)
})

test('cambiar el código cierra el de antes; deshacer lo regresa', () => {
  m.codigos.cambiaLlave(5)
  const era = llaveDe('m5')
  m.codigos.cambiaLlave(5)
  assert.equal(m.mesaDeLlave(era), null)
  assert.equal(m.mesaDeLlave(llaveDe('m5')), 5)
  m.codigos.regresa([{ n: 5, llave: era }])
  assert.equal(m.mesaDeLlave(era), 5)
})

test('lo impreso queda anotado en la mesa a la que se le imprimió, aunque cambie de número', () => {
  m.codigos.cambiaLlave(5)
  const llave = llaveDe('m5')
  m.codigos.quedanImpresos([{ n: 5, llave, nombre: 'Mesa 5' }])
  m.mapa.nombrarMesa(5, '30')
  assert.deepEqual(guardados().m5.impreso, { llave, nombre: 'Mesa 5' })
})

test('lo guardado a mano o a medias no abre nada', () => {
  for (const x of ['', '{', '[]', '{"mesas":3}', '{"mesas":{"m5":null}}', '{"mesas":{"__proto__":{"llave":"abc"}}}']) {
    t.guardado.set('morphiqpos-codigos', x)
    assert.equal(m.mesaDeLlave('abcdefghjkmnpq'), null)
  }
})

test('la dirección del código la atiende el portal, tras la misma puerta que lo demás', async () => {
  const { config } = await import('../../../middleware.js')
  const { rewrites } = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'))
  assert.equal(rewrites.find((r) => r.source === '/m/:llave')?.destination, '/morphiqpos/portal')
  assert.ok(config.matcher.includes('/m/:llave'))
})

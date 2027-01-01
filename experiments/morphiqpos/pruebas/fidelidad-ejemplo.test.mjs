// El ejemplo en pesos de las reglas y la tarjeta de prueba del editor (src/fidelidad/ejemplo.ts, prueba.ts).
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { trae } from './fidelidad-ayuda.mjs'

let m, J, P, T, V, W
before(async () => {
  m = await trae({ J: '~/fidelidad/ejemplo', P: '~/fidelidad/prueba', T: '~/fidelidad/textos', V: '~/fidelidad/datos/programa', W: '~/fidelidad/carteras' })
  ;({ J, P, T, V, W } = m)
})
after(() => m.fin())
const puntos = () => V.conJunta(V.DE_FABRICA, 'puntos')

test('en puntos se dice como lo diría cualquiera', () => {
  const x = J.ejemplo(puntos(), 45_000)
  assert.equal(x.grande, 'Con $100 junta 10 puntos. Con 80 gana un café de olla.')
  assert.equal(x.gana, 'Lo gana al consumir $800.')
  assert.equal(x.cuesta, 'De cada $100 que te consumen, regalas hasta $2.60.')
  assert.equal(x.mucho, false)
})
test('en visitas, qué se gana y en cuál', () => {
  const x = J.ejemplo(V.DE_FABRICA, 45_000)
  assert.equal(x.grande, 'Con 8 visitas gana un postre de la casa.')
  assert.equal(x.gana, 'Y en la visita 4, un café de olla.')
  assert.equal(x.cuesta, 'Con cuentas de $450, de cada $100 que te consumen regalas $1.39.')
})
test('si se está regalando de más, se dice', () => {
  const p = V.conPremio(V.DE_FABRICA, { ...V.DE_FABRICA.visitas.premios[1], costo: 90_000 })
  assert.equal(J.ejemplo(p, 45_000).mucho, true)
})
test('un premio sin costo escrito no presume que sale gratis', () => {
  const p = V.conPremio(V.DE_FABRICA, { ...V.DE_FABRICA.visitas.premios[1], costo: 0 })
  assert.equal(J.ejemplo(p, 45_000).cuesta, 'Escribe cuánto te cuesta dar un postre de la casa y te digo cuánto regalas.')
})
test('el promedio sale de sus cuentas; sin cuentas, $450', () => {
  assert.equal(J.cuentaDeSiempre([]), 45_000)
  assert.equal(J.cuentaDeSiempre([{ que: 'visita', consumo: 30_000 }, { que: 'puntos', consumo: 50_300 }, { que: 'canje' }]), 40_000)
})
test('la tarjeta de prueba sigue las reglas de verdad: suma, gana, se llena y canjea', () => {
  let x = P.nueva(V.DE_FABRICA, 3)
  assert.equal(P.avance(x, V.DE_FABRICA).saldo, 3)
  x = P.suma(x, V.DE_FABRICA)
  assert.deepEqual(P.avance(x, V.DE_FABRICA).ganados.map((g) => g.premio.nombre), ['Café de olla'])
  x = P.llena(x, V.DE_FABRICA)
  const a = P.avance(x, V.DE_FABRICA)
  assert.deepEqual([a.saldo, a.ganados.length], [0, 2])
  x = P.canjea(x, V.DE_FABRICA)
  assert.equal(P.avance(x, V.DE_FABRICA).ganados.length, 1)
})
test('la de prueba en puntos: junta para el primero, lo canjea y se lo cobran', () => {
  const p = puntos()
  let x = P.llena(P.nueva(p, 0), p)
  const antes = P.avance(x, p).saldo
  assert.ok(antes >= 300)
  x = P.canjea(x, p)
  assert.ok(P.avance(x, p).saldo < antes)
})
test('con mínimo y sin lo que no cuenta, la de prueba igual suma', () => {
  const p = { ...V.DE_FABRICA, visitas: { ...V.DE_FABRICA.visitas, minimo: 90_000 }, fuera: ['brasa', 'bebidas'] }
  assert.equal(P.avance(P.nueva(p, 2), p).saldo, 2)
})
test('cada «no» tiene su frase, con su dato', () => {
  assert.equal(T.dice({ ok: false, porque: 'no-llega', dato: 5_000 }, 'visitas'), 'A esa cuenta le faltan $50 para sumar.')
  assert.equal(T.dice({ ok: false, porque: 'no-alcanza', dato: 1 }, 'puntos'), 'Le falta 1 punto.')
  assert.equal(T.dice({ ok: false, porque: 'cambio', dato: 40 }, 'puntos'), 'Sus puntos cambiaron hace un momento. Ahora tiene 40.')
  assert.equal(T.dice({ ok: false, porque: 'cambio', dato: 4 }, 'visitas'), 'Sus visitas cambiaron hace un momento. Ahora tiene 4.')
  for (const k of Object.keys(T.DICE)) assert.ok(!T.dice({ ok: false, porque: k, dato: 3 }, 'puntos').includes('{'), k)
})
test('para las carteras: la forma de Google y de Apple, sin llaves y sin el secreto en Apple', () => {
  const p = puntos()
  const x = P.nueva(p, 3)
  const mia = P.mia(x, p)
  const de = { negocio: { nombre: 'La Cocina de Doña Esperanza', domicilio: '', contacto: '' }, cara: { diseno: 'cristal', cambios: {} }, programa: p, sitio: 'https://ejemplo.test', emisor: '1', enlace: 'abc' }
  const clase = W.claseDeGoogle(de)
  assert.match(clase.hexBackgroundColor, /^#[0-9a-f]{6}$/)
  assert.ok(clase.programName.length <= 20 && clase.issuerName.length <= 20)
  const objeto = W.objetoDeGoogle(de, mia)
  assert.equal(objeto.loyaltyPoints.balance.int, mia.avance.saldo)
  assert.equal(objeto.rotatingBarcode.valuePattern.includes('{totp_value_0}'), true)
  assert.equal(objeto.classId, clase.id)
  const pase = W.paseDeApple(de, mia)
  assert.match(pase.backgroundColor, /^rgb\(\d+, \d+, \d+\)$/)
  assert.ok(!JSON.stringify(pase).includes(mia.secreto), 'el secreto nunca sale a Apple')
  assert.ok(pase.barcodes[0].message.endsWith('.A'), 'el fijo: sólo dice quién es')
  for (const falta of ['passTypeIdentifier', 'teamIdentifier', 'authenticationToken']) assert.equal(pase[falta], undefined, `${falta} lo pone el servidor`)
})

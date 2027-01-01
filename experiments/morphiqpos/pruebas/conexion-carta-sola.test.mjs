// Lo que cambia en la carta se ve solo en los aparatos que ya están abiertos: el platillo nuevo, el precio y lo agotado, en la vuelta que
// sigue y dentro de la misma llamada de siempre. El reloj de las vueltas se adelanta lo que pidió esperar cada una.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { DE_LA_ORDEN, servidorConCuentas } from './conexion-orden-motor.mjs'

const PINES = { '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' }, '0907': { id: 'k', quien: 'Karla Prueba', rol: 'cocina' } }
const [MESERO, COCINA] = Object.keys(PINES)
const deVerdad = performance.now.bind(performance)
let pantalla, srv, a, m, adelanto, dadas, apaga, espera

before(async () => void (pantalla = await pantallaConMotor(DE_LA_ORDEN)))
after(() => pantalla.cerrar())
beforeEach(() => {
  ;[adelanto, dadas] = [0, 0]
  srv = servidorConCuentas({ ...PINES })
  a = aparato('tableta', srv)
  performance.now = () => deVerdad() + adelanto
  espera = window.setTimeout
  window.setTimeout = (f, ms) => {
    if (!/vuelta\d*\(\)/.test(String(f))) return espera(f, ms)
    // Se forma la que sigue cuando ya acabó la de antes.
    dadas++
    return espera(() => {
      adelanto += ms ?? 0
      f()
    }, 15)
  }
})
afterEach(() => {
  apaga?.()
  window.setTimeout = espera
  performance.now = deVerdad
})

async function enciende(pin, ruta) {
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(pin)).persona)
  m.asentar()
  m.ponerRuta(ruta)
  apaga = m.arrancarMotor()
  await vueltas(4)
  srv.llego.length = 0
}
async function vueltas(n) {
  const hasta = dadas + n
  for (let i = 0; i < 600 && dadas < hasta; i++) await new Promise((listo) => espera(listo, 5))
  assert.ok(dadas >= hasta, `${dadas} de ${hasta}`)
}
/** Las veces que la carta se pidió por su cuenta, fuera de la llamada de siempre. */
const aparte = () => srv.llego.filter((x) => x.ruta === 'carta' && !x.enPulso).length
const sopa = () => m.cartaViva().find((p) => p.id === 'p-sopa')
const nuevo = () => ({ ...structuredClone(srv.platillo('p-sopa')), id: 'p-nuevo', nombre: 'Costilla', precioCentavos: 21_000 })

for (const [quien, pin, ruta] of [['la mesera que toma una orden', MESERO, 'orden'], ['Cocina', COCINA, 'cocina']])
  test(`${quien} ve el platillo nuevo, el precio y lo agotado sin tocar nada y sin llamadas de más`, async () => {
    await enciende(pin, ruta)
    srv.carta.categorias[0].platillos.push(nuevo())
    await vueltas(2)
    assert.equal(m.cartaViva().find((p) => p.id === 'p-nuevo')?.nombre, 'Costilla')
    srv.platillo('p-sopa').precioCentavos = 9_900
    await vueltas(2)
    assert.equal(sopa().precio, 99)
    srv.platillo('p-sopa').agotado = true
    await vueltas(2)
    assert.equal(sopa().agotado, true)
    srv.platillo('p-sopa').agotado = false
    await vueltas(2)
    assert.ok(!sopa().agotado)
    assert.equal(aparte(), 0)
  })

test('si nada cambió, la carta no se vuelve a poner', async () => {
  await enciende(MESERO, 'orden')
  const antes = m.cartaViva()
  await vueltas(8)
  assert.equal(m.cartaViva(), antes)
  assert.equal(aparte(), 0)
})

test('sin red se queda la que había; al volver, llega lo que cambió', async () => {
  await enciende(MESERO, 'orden')
  a.red = { todo: 'noLlega' }
  srv.platillo('p-sopa').precioCentavos = 9_900
  await vueltas(3)
  assert.equal(sopa().precio, 83.5)
  a.red = {}
  await vueltas(3)
  assert.equal(sopa().precio, 99)
})

/** Cinco precios seguidos: cuántas vueltas tarda en verse cada uno. */
async function loQueTardan() {
  const son = []
  for (const precio of [91, 92, 93, 94, 95]) {
    srv.platillo('p-sopa').precioCentavos = precio * 100
    let van = 0
    while (sopa().precio !== precio && van < 12) {
      await vueltas(1)
      van++
    }
    son.push(van)
  }
  return son
}
const TROPIEZOS = {
  'un rato lento': async () => {
    adelanto += 25_000
    await vueltas(3)
  },
  'ir a Mesas y volver': async () => {
    m.ponerRuta('mesas')
    await vueltas(3)
    m.ponerRuta('orden')
    await vueltas(3)
  },
}
// Se repite porque la falla no salía siempre: dependía de a qué hora del minuto caía el tropiezo.
for (const [que, pasa] of Object.entries(TROPIEZOS))
  for (const vez of [1, 2, 3])
    test(`después de ${que}, lo que cambia se sigue viendo en la vuelta que sigue (${vez} de 3)`, async () => {
      await enciende(MESERO, 'orden')
      adelanto += vez * 7_000
      await pasa()
      const son = await loQueTardan()
      assert.ok(son.every((n) => n <= 2), son.join(' '))
    })

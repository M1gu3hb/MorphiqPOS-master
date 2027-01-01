// Negocio → Carta se ve sola: lo que otra persona cambia mientras la dueña la mira llega en la vuelta que sigue, también lo que se saca,
// dentro de la misma llamada de siempre y sin tocar lo que ella está guardando. El reloj de las vueltas se adelanta lo que pidió esperar
// cada una.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { cartaDeMentira } from './conexion-carta-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' } }
const [DUENA, MESERO] = Object.keys(PINES)
const deVerdad = performance.now.bind(performance)
let pantalla, srv, c, a, m, adelanto, dadas, apaga, espera, deja

before(async () => {
  pantalla = await pantallaConMotor(`
    export * as laCarta from '~/site/carta'
    export { cartaViva, CATEGORIAS, GRUPOS } from '~/data/menu'
    export { ponerRuta } from '~/site/router'`)
})
after(() => pantalla.cerrar())
beforeEach(() => {
  ;[adelanto, dadas] = [0, 0]
  srv = servidorDeMentira({ ...PINES })
  c = cartaDeMentira(srv)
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

async function enciende(pin = DUENA, ficha = null) {
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(pin)).persona)
  m.asentar()
  m.ponerRuta('negocio')
  apaga = m.arrancarMotor()
  deja = pin === DUENA ? m.laCarta.mirarCarta(ficha) : () => {}
  await vueltas(4)
  srv.llego.length = 0
}
async function vueltas(n) {
  const hasta = dadas + n
  for (let i = 0; i < 600 && dadas < hasta; i++) await new Promise((listo) => espera(listo, 5))
  assert.ok(dadas >= hasta, `${dadas} de ${hasta}`)
}
/** Cuántas vueltas tarda en verse. */
async function tarda(seVe) {
  for (let van = 0; van < 12; van++) {
    if (seVe()) return van
    await vueltas(1)
  }
  return Infinity
}
const DE_EDITAR = ['carta-para-editar', 'ficha-de-platillo']
const pedidas = () => srv.llego.filter((x) => DE_EDITAR.includes(x.ruta))
/** Las veces que se pidió por su cuenta, fuera de la llamada de siempre. */
const aparte = () => srv.llego.filter((x) => [...DE_EDITAR, 'carta'].includes(x.ruta) && !x.enPulso).length
const el = (id) => m.cartaViva().find((p) => p.id === id)
const sube = (id, cambio) => Object.assign(c.de(id), cambio, { version: c.de(id).version + 1 })

// Lo que otra persona hace, tal como queda en el servidor, y cómo se ve aquí.
const OTRA = {
  'cambió un precio': [() => sube('p-pastor', { precioCentavos: 4_500 }), () => el('p-pastor').precio === 45],
  'cambió uno que no se vende en las mesas': [() => sube('p-hongos', { nombre: 'Taco de huitlacoche' }), () => el('p-hongos').nombre === 'Taco de huitlacoche'],
  'lo marcó agotado': [() => (c.de('p-pastor').agotado = true), () => el('p-pastor').agotado],
  'agregó uno': [() => c.platillos.push({ ...structuredClone(c.de('p-pastor')), id: 'p-otro', nombre: 'Costilla' }), () => el('p-otro')?.nombre === 'Costilla'],
  'sacó uno de la carta': [() => sube('p-pastor', { activo: false }), () => el('p-pastor').baja],
  'regresó el que estaba fuera': [() => sube('p-viejo', { activo: true }), () => !el('p-viejo').baja],
  'le cambió el nombre a una sección': [() => (c.secciones[2].nombre = 'Para tomar'), () => m.CATEGORIAS.some((x) => x.nombre === 'Para tomar')],
  'quitó una pregunta': [
    () => {
      c.gruposQuitados.push(...c.grupos.splice(0))
      sube('p-ribeye', { grupoIds: [] })
    },
    () => !el('p-ribeye').grupos,
  ],
}
for (const [que, [hace, seVe]] of Object.entries(OTRA))
  test(`otra persona ${que}: se ve en la vuelta que sigue, sin llamadas de más`, async () => {
    await enciende()
    assert.ok(!seVe())
    hace()
    assert.ok((await tarda(seVe)) <= 2)
    assert.equal(aparte(), 0)
  })

test('lo que sólo dice la ficha abierta también: qué lleva y sus medidas', async () => {
  await enciende(DUENA, 'p-mezcal')
  sube('p-mezcal', { descripcion: 'De Oaxaca' })
  assert.ok((await tarda(() => el('p-mezcal').nota === 'De Oaxaca')) <= 2)
  sube('p-mezcal', { medidas: [...c.de('p-mezcal').medidas, { id: 'm-3', nombre: 'Botella', precioCentavos: 90_000, recetaPb: 10_000 }] })
  assert.ok((await tarda(() => el('p-mezcal').medidas.length === 3)) <= 2)
  assert.equal(aparte(), 0)
})

test('el que salió conserva lo que se sabía de él, y si vuelve no llega en blanco', async () => {
  await enciende(DUENA, 'p-mezcal')
  sube('p-mezcal', { descripcion: 'De Oaxaca' })
  await tarda(() => el('p-mezcal').nota === 'De Oaxaca')
  const { nota, medidas } = el('p-mezcal')
  sube('p-mezcal', { activo: false })
  assert.ok((await tarda(() => el('p-mezcal').baja)) <= 2)
  assert.deepEqual([el('p-mezcal').nota, el('p-mezcal').medidas], [nota, medidas])
  // La que salió ya no tiene ficha: se sigue viendo la carta, sin llamadas de más.
  deja()
  deja = m.laCarta.mirarCarta(null)
  await vueltas(3)
  srv.llego.length = 0
  await vueltas(4)
  assert.equal(aparte(), 0)
  const listo = m.laCarta.darDeBaja('p-mezcal', false)
  assert.deepEqual([el('p-mezcal').baja, el('p-mezcal').nota], [undefined, nota])
  assert.equal(await listo, true)
  assert.deepEqual([el('p-mezcal').baja, el('p-mezcal').nota, el('p-mezcal').medidas], [undefined, nota, medidas])
  assert.equal(await m.laCarta.editar('p-mezcal', { nota: 'De Guerrero' }).listo, true)
  assert.equal(c.de('p-mezcal').descripcion, 'De Guerrero')
})

test('al abrir otra ficha, la suya es la que se sigue viendo', async () => {
  await enciende(DUENA, 'p-mezcal')
  deja()
  deja = m.laCarta.mirarCarta('p-ribeye')
  await vueltas(2)
  srv.llego.length = 0
  sube('p-ribeye', { descripcion: 'Con nopales' })
  assert.ok((await tarda(() => el('p-ribeye').nota === 'Con nopales')) <= 2)
  assert.equal(aparte(), 0)
})

test('si nada cambió no se vuelve a pintar', async () => {
  await enciende(DUENA, 'p-mezcal')
  const antes = m.cartaViva()
  await vueltas(12)
  assert.equal(m.cartaViva(), antes)
  assert.equal(aparte(), 0)
})

test('lo que ella está guardando se queda a la vista, y lo de los demás llega al terminar', async () => {
  await enciende()
  let suelta
  a.red['guardar-platillo'] = { espera: new Promise((listo) => (suelta = listo)) }
  const suyo = m.laCarta.editar('p-pastor', { precio: 40 })
  sube('p-ribeye', { precioCentavos: 9_900 })
  await vueltas(3)
  assert.equal(el('p-pastor').precio, 40)
  suelta()
  assert.equal(await suyo.listo, true)
  assert.ok((await tarda(() => el('p-ribeye').precio === 99)) <= 2)
  assert.equal(el('p-pastor').precio, 40)
  assert.equal(c.de('p-pastor').precioCentavos, 4_000)
})

test('si otra persona lo regresa a como estaba antes de lo suyo, también se ve', async () => {
  await enciende()
  // Se guarda, y cómo quedó no llega: aquí se sigue teniendo la carta de antes, con lo suyo puesto.
  a.red['carta-para-editar'] = 'noLlega'
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 40 }).listo, true)
  assert.equal(el('p-pastor').precio, 40)
  sube('p-pastor', { precioCentavos: 3_800 })
  a.red = {}
  assert.ok((await tarda(() => el('p-pastor').precio === 38)) <= 4)
})

test('sin la llamada de siempre se sigue pidiendo por su cuenta, y no en cada vuelta', async () => {
  await enciende()
  a.red.pulso = 'noHay'
  const empezo = performance.now()
  await vueltas(12)
  const [van, cada] = [srv.llego.filter((x) => x.ruta === 'carta-para-editar' && !x.enPulso).length, 10_000]
  assert.ok(van >= 2 && van <= (performance.now() - empezo) / cada + 1, `${van} en ${Math.round((performance.now() - empezo) / 1000)} s`)
  sube('p-pastor', { precioCentavos: 4_500 })
  assert.ok((await tarda(() => el('p-pastor').precio === 45)) <= 4)
})

test('al salir de la carta se deja de pedir, y al volver se sigue viendo sola', async () => {
  await enciende(DUENA, 'p-mezcal')
  deja()
  m.ponerRuta('mesas')
  await vueltas(7)
  srv.llego.length = 0
  await vueltas(5)
  assert.equal(pedidas().length, 0)
  m.ponerRuta('negocio')
  deja = m.laCarta.mirarCarta('p-mezcal')
  await vueltas(3)
  srv.llego.length = 0
  sube('p-pastor', { precioCentavos: 4_500 })
  assert.ok((await tarda(() => el('p-pastor').precio === 45)) <= 2)
  assert.equal(aparte(), 0)
})

test('a quien no la edita no se le pide', async () => {
  await enciende(MESERO)
  await vueltas(6)
  assert.equal(pedidas().length, 0)
})

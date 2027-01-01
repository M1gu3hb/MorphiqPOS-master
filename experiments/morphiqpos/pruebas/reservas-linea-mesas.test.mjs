// Lo que entra en línea cae en Mesas, y lo que se hace en Mesas se anota en el libro. Con el punto de venta de verdad, en memoria.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { trae } from './reservas-linea-comun.mjs'

const cajon = new Map()
globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k), key: (i) => [...cajon.keys()][i] ?? null, get length() { return cajon.size } }
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
/** Lo que la pantalla le pide al navegador y aquí no importa. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
Object.assign(globalThis, { document: nada, window: globalThis, addEventListener() {}, removeEventListener() {}, matchMedia: () => nada, location: { pathname: '/morphiqpos/mesas', search: '', hash: '' } })

let m, tira
before(async () => {
  cajon.set('morphiqpos-reservas', JSON.stringify({ publicacion: { estado: 'publicada', enlace: 'tizne' }, ajustes: { elige: 'mapa' } }))
  ;({ m, tira } = await trae(['site/libro-en-linea', 'site/sesion', 'reservar/datos/fechas', 'reservar/datos/aparato']))
  await m.cuidaElLibro()
})
after(() => tira?.())

const CLAVE = 'morphiqpos-reservas-libro'
const libro = () => JSON.parse(cajon.get(CLAVE)).reservas
const deHoy = () => libro().filter((r) => r.nombre === 'Lucía Ejemplo')[0]
const mesaCon = (id) => m.sesion().mesas.find((x) => x.reserva?.enLinea === id)
const espera = () => new Promise((si) => setTimeout(si, 30))

test('la confirmada de esta noche cae en su mesa, y la de mañana no', () => {
  const r = deHoy()
  assert.equal(r.estado, 'confirmada')
  const mesa = mesaCon(r.id)
  assert.ok(mesa, 'está en el mapa')
  assert.deepEqual([mesa.estado, mesa.reserva.nombre, mesa.reserva.personas], ['reservada', 'Lucía Ejemplo', 2])
  const manana = libro().find((x) => x.nombre === 'Irene Prueba')
  assert.equal(mesaCon(manana.id), undefined)
})

test('la que espera respuesta no aparta mesa en el mapa', () => {
  const r = libro().find((x) => x.nombre === 'Tomás Muestra')
  assert.equal(r.estado, 'por-contestar')
  assert.equal(mesaCon(r.id), undefined)
})

test('no se dice que nadie ha reservado mientras alguien esté por llegar', () => {
  const dia = (...estados) => m.hayPorLlegar(estados.map((estado) => ({ estado })))
  assert.equal(dia(), false)
  assert.equal(dia('cancelada', 'rechazada', 'vencida', 'no-llego', 'sentada'), false)
  for (const e of ['confirmada', 'por-contestar', 'por-pagar']) assert.equal(dia('cancelada', e), true, e)
})

test('el piso que lee la página no cuenta dos veces la que entró en línea', () => {
  const piso = JSON.parse(cajon.get('morphiqpos-reservas-piso'))
  assert.ok(piso.mesas.find((x) => x.reserva?.enLinea === deHoy().id))
  assert.ok(!JSON.stringify(piso).includes('Lucía'), 'ni dice de quién es')
})

test('si alguien la mueve de mesa, el libro lo sabe', async () => {
  const r = deHoy()
  const de = mesaCon(r.id)
  const a = m.sesion().mesas.find((x) => x.estado === 'libre' && x.sillas >= 2)
  assert.ok(m.moverReserva(de.n, a.n))
  await espera()
  assert.notEqual(deHoy().mesa, r.mesa)
  assert.equal(mesaCon(r.id).n, a.n)
})

test('soltarla en el mapa no la borra del libro ni la vuelve a poner', async () => {
  const r = deHoy()
  const mesa = mesaCon(r.id)
  const antes = { ...mesa }
  m.liberarMesa(mesa.n)
  await espera()
  assert.equal(mesaCon(r.id), undefined)
  assert.equal(deHoy().estado, 'confirmada')
  assert.ok(m.restaurarReserva(antes))
  await espera()
  assert.ok(mesaCon(r.id), 'deshacer la regresa')
})

test('sentarla en su mesa la marca como que ya llegó; deshacerlo, la vuelve a esperar', async () => {
  const r = deHoy()
  const mesa = mesaCon(r.id)
  const antes = { ...mesa }
  m.abrirMesa(mesa.n, 2, mesa.mesero)
  await espera()
  assert.equal(deHoy().estado, 'sentada')
  assert.ok(m.restaurarMesa(antes, 'sentada'))
  await espera()
  assert.equal(deHoy().estado, 'confirmada')
  assert.ok(mesaCon(r.id))
})

test('si la cancelan en línea, su mesa se libera sola', async () => {
  const r = deHoy()
  const n = mesaCon(r.id).n
  assert.ok(await m.cancelaReserva(r.id))
  await espera()
  assert.equal(m.sesion().mesas.find((x) => x.n === n).estado, 'libre')
})

test('nada del libro le pisa la mesa a quien ya está sentado', async () => {
  const r = libro().find((x) => x.nombre === 'Grupo Ejemplo')
  const mesa = mesaCon(r.id) ?? m.sesion().mesas.find((x) => x.n === m.mesaDelLibro({ mesa: { id: r.mesa } }))
  m.abrirMesa(mesa.n, 3, 0)
  await espera()
  assert.equal(m.sesion().mesas.find((x) => x.n === mesa.n).estado, 'sentada')
})

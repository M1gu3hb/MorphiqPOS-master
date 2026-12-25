// Una reserva que ya dejó dinero, sentada: entra a la cuenta de su mesa como «Anticipo», una sola vez, y deshacer no pierde nada.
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
  ;({ m, tira } = await trae(['site/libro-en-linea', 'site/sesion', 'site/anticipo-en-la-cuenta', 'reservar/datos/fechas', 'reservar/datos/aparato']))
  await m.cuidaElLibro()
})
after(() => tira?.())

const deCaja = () => JSON.parse(cajon.get('morphiqpos-reservas-libro'))
const reserva = () => deCaja().reservas.find((r) => r.nombre === 'Grupo Ejemplo')
/** Lo que el libro dice que entró por ella, en centavos. */
const pagado = () => deCaja().pagos.filter((x) => x.reserva === reserva().id && x.estado === 'pagado').reduce((t, x) => t + x.monto, 0)
const mesaSuya = () => m.sesion().mesas.find((x) => x.reserva?.enLinea === reserva().id)
const espera = () => new Promise((si) => setTimeout(si, 40))
const anticipo = () => m.sesion().anticipos?.[n]
let n, reservada

test('sentarla pone en su cuenta lo que dejó, en centavos y con su folio', async () => {
  const r = reserva()
  assert.deepEqual([r.estado, pagado()], ['confirmada', 60000])
  n = m.mesaDelLibro({ mesa: { id: r.mesa } })
  // A esta hora del ejemplo su mesa puede traer gente: ya se fue.
  if (!mesaSuya() && m.sesion().mesas.find((x) => x.n === n).estado !== 'libre') assert.ok(m.liberarMesa(n))
  await espera()
  if (!mesaSuya()) assert.ok(m.reservarMesa(n, { hora: '21:00', nombre: r.nombre, personas: r.personas, enLinea: r.id }))
  await espera()
  reservada = { ...mesaSuya() }
  assert.equal(anticipo(), undefined, 'mientras se espera, la mesa no debe ni tiene nada')
  m.abrirMesa(n, r.personas, 0)
  await espera()
  assert.equal(reserva().estado, 'sentada')
  assert.deepEqual([anticipo()?.monto, anticipo()?.folio], [60000, r.folio])
})

test('el mismo folio no cuenta otra vez, ni en su mesa ni en otra', () => {
  const r = reserva()
  const otra = m.sesion().mesas.find((x) => x.n !== n && x.estado === 'libre').n
  m.abrirMesa(otra, 2, 0)
  for (const x of [n, otra]) assert.equal(m.dejaAnticipo(x, { monto: 60000, folio: r.folio, cliente: r.nombre }), false)
  assert.equal(m.sesion().anticipos[otra], undefined)
  assert.equal(anticipo().monto, 60000)
})

test('deshacer la regresa a esperar sin su dinero en la mesa, y al volver a sentarla entra completo', async () => {
  assert.ok(m.restaurarMesa(reservada, 'sentada'))
  await espera()
  assert.equal(anticipo(), undefined)
  assert.deepEqual([reserva().estado, pagado()], ['confirmada', 60000], 'el libro no olvida que ya pagó')
  m.abrirMesa(n, reserva().personas, 0)
  await espera()
  assert.deepEqual([reserva().estado, anticipo()?.monto], ['sentada', 60000])
})

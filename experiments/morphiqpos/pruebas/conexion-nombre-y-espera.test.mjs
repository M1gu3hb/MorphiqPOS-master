// Ponerle nombre a la cuenta de una mesa y deshacer haber sentado a un grupo, contra el servidor. El nombre no se guarda en el aparato.
// El servidor es de mentira (conexion-mesas.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = {
  '0902': { id: uuid(1002), quien: 'Ana Prueba', rol: 'mesero' },
  '0906': { id: uuid(1006), quien: 'Caro Prueba', rol: 'cajero' },
}
const [ANA] = Object.keys(PINES)
let pantalla, srv, t, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export { traerMesas } from '~/site/datos/mesas-vivas'
    export { traerEspera } from '~/site/datos/espera-viva'
    export { nombrarCuenta, nombreDeCuenta } from '~/site/datos/nombre-de-cuenta'`)
})
after(() => pantalla.cerrar())

beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(ANA)).persona)
  m.asentar()
  await m.traerMesas()
})
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)
const mesa = (n) => m.sesion().mesas.find((x) => x.n === n)
const mandadas = (ruta) => a.mandadas(ruta).map((x) => x.cuerpo)
const enLista = () => (m.sesion().espera ?? []).map((g) => [g.nombre, g.personas])
const guardado = () => [...a.local.values(), ...a.deLaPestana.values()].join()

// ─── El nombre ──────────────────────────────────────────────────────────────

test('se le pone nombre, se cambia y en blanco se quita', async () => {
  await m.abrirMesa(1, 2, 0)
  const { cuenta } = mesa(1)
  await m.nombrarCuenta(1, '  Familia de prueba ')
  assert.equal(await m.nombreDeCuenta(cuenta), 'Familia de prueba')
  await m.nombrarCuenta(1, '   ')
  assert.deepEqual(mandadas('nombrar-cuenta'), [{ cuentaId: cuenta, nombre: 'Familia de prueba' }, { cuentaId: cuenta, nombre: null }])
  assert.equal(await m.nombreDeCuenta(cuenta), null)
})

test('no cabe más de lo que el servidor guarda', async () => {
  await m.abrirMesa(1, 2, 0)
  await m.nombrarCuenta(1, 'x'.repeat(80))
  assert.equal(mandadas('nombrar-cuenta')[0].nombre.length, 60)
})

test('el nombre no se queda en el aparato, ni cuando no se sabe si pasó', async () => {
  await m.abrirMesa(1, 2, 0)
  a.red = { 'nombrar-cuenta': 'pierde', intento: 'noLlega' }
  const e = await fallo(m.nombrarCuenta(1, 'Familia de prueba'))
  assert.equal(e.name, 'NoSeSabe')
  assert.doesNotMatch(`${e.titulo} ${e.detalle}`, /Familia/)
  assert.match(guardado(), /cuenta\.nombrar/, 'sí queda que hay algo por saber')
  assert.doesNotMatch(guardado(), /Familia/)
})

test('si ya se cobró, no se nombra y se dice', async () => {
  await m.abrirMesa(1, 2, 0)
  Object.assign(t.de(1), { cuentaId: null, estado: 'limpieza' })
  const e = await fallo(m.nombrarCuenta(1, 'Familia de prueba'))
  assert.deepEqual([e.regla, e.detalle], ['ORDEN_NO_EDITABLE', 'Esa cuenta ya se cobró o se canceló.'])
})

test('si no hay conexión al leerlo, no se inventa', async () => {
  await m.abrirMesa(1, 2, 0)
  a.red = { cuenta: 'noLlega' }
  assert.equal(await m.nombreDeCuenta(mesa(1).cuenta), undefined)
})

// ─── Deshacer haberlos sentado ──────────────────────────────────────────────

async function sentados() {
  await m.anotarEspera('Grupo de prueba', 3)
  await m.anotarEspera('Otro grupo', 2)
  const [grupo] = m.sesion().espera
  const antes = mesa(1)
  await m.sentarEspera(grupo.id, 1)
  return { grupo, antes }
}

test('un solo comando suelta la mesa y los regresa a su lugar', async () => {
  const { grupo, antes } = await sentados()
  await m.regresarALaEspera(antes, grupo)
  assert.deepEqual(mandadas('regresar-a-la-espera'), [{ id: grupo.id }])
  assert.deepEqual([a.mandadas('liberar-mesa').length, a.mandadas('quitar-de-espera').length], [0, 0])
  assert.equal(mesa(1).estado, 'libre')
  assert.deepEqual(enLista(), [['Grupo de prueba', 3], ['Otro grupo', 2]])
})

test('si ya pidieron, siguen sentados y se dice por qué', async () => {
  const { grupo, antes } = await sentados()
  t.de(1).conPedido = true
  const e = await fallo(m.regresarALaEspera(antes, grupo))
  assert.equal(e.regla, 'MESA_NO_LIBERABLE')
  assert.doesNotMatch(`${e.titulo} ${e.detalle}`, /Grupo de prueba/, 'su nombre no sale en lo que se guarda')
  assert.ok(t.de(1).cuentaId)
  assert.deepEqual(enLista(), [['Otro grupo', 2]])
})

test('se perdió la respuesta: se pregunta, y la pantalla queda como el servidor', async () => {
  const { grupo, antes } = await sentados()
  a.red = { 'regresar-a-la-espera': 'pierde', intento: 'noLlega' }
  assert.equal((await fallo(m.regresarALaEspera(antes, grupo))).name, 'NoSeSabe')
  assert.doesNotMatch(guardado(), /Grupo de prueba/)
  a.red = {}
  await m.revisar()
  await m.traerMesas()
  await m.traerEspera()
  assert.equal(mesa(1).estado, 'libre')
  assert.equal(enLista().length, 2)
  assert.equal(a.mandadas('regresar-a-la-espera').length, 1)
})

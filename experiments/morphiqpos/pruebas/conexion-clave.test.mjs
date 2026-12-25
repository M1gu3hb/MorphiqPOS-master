// La clave de intento con una acción que NO tiene freno de negocio (un abono): si llega dos veces, se hace dos veces. Abrir la caja
// perdona, porque sólo puede haber una abierta; orden, cocina y cobro no. Es el molde que copian todas. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = {
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0905': { id: 'b', quien: 'Beto Prueba', rol: 'cajero' },
  '0906': { id: 'c2', quien: 'Caro Prueba', rol: 'cajero' },
}
let pantalla, srv, a, m
before(async () => void (pantalla = await pantallaConMotor()))
after(() => pantalla.cerrar())
const entra = async (con, pin) => {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
}
const cambiaA = async (pin) => (m.salir(), m.cerrar(), await entra(m, pin))
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await entra(m, '0902')
})

const abona = (centavos, con = m) => con.comando('abonar', { ruta: 'abonar', nombre: 'pago.abonar', arma: (n) => ({ sobre: 'cuenta 7', cuerpo: { cuentaId: '7', centavos: n }, si: 'El abono se guardó', no: 'El abono no se guardó' }), luego() {} })(centavos)
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)
const abonos = () => srv.abonos.map((x) => x.centavos)
const cuando = () => {
  let abre
  const p = new Promise((listo) => (abre = listo))
  return { p, abre }
}
const unRato = () => new Promise((listo) => setTimeout(listo, 20))
const SE_PIERDE = { abonar: 'pierde', intento: 'noLlega' }

test('otra cantidad con la primera todavía viajando: son dos gestos y se mandan los dos, en orden', async () => {
  const llega = cuando()
  a.red = { abonar: { espera: llega.p } }
  const van = [abona(100), abona(100), abona(200)]
  llega.abre()
  await Promise.all(van)
  assert.deepEqual(abonos(), [100, 200])
})

test('lo de antes estaba en duda y sí pasó: lo nuevo no se da por hecho ni se suma solo', async () => {
  a.red = SE_PIERDE
  await fallo(abona(100))
  a.red = {}
  const e = await fallo(abona(200))
  assert.ok(e instanceof m.NoSePudo)
  assert.equal(e.codigo, 'YA_HABIA_PASADO')
  assert.match(e.detalle, /sí se había guardado/)
  assert.deepEqual(abonos(), [100])
})

test('«no pasó» y venía en camino: entra uno solo, el que llegue primero, y si fue el de antes se dice', async () => {
  for (const [luego, primero, queda] of [[200, 'lo nuevo', [200]], [200, 'lo de antes', [100]], [100, 'lo nuevo', [100]], [100, 'lo de antes', [100]]]) {
    srv.abonos = []
    const tarde = cuando()
    a.red = { abonar: { tarde: tarde.p } }
    await fallo(abona(100))
    a.red = {}
    if (primero === 'lo de antes') {
      tarde.abre()
      await unRato()
    }
    if (luego !== 100 && primero === 'lo de antes') assert.equal((await fallo(abona(luego))).codigo, 'YA_HABIA_PASADO')
    else await abona(luego)
    tarde.abre()
    await unRato()
    assert.deepEqual(abonos(), queda)
  }
})

test('rechazado y corregido: va con la misma clave, que es como el motor sabe que ese cobro ya entró', async () => {
  srv.pierdeLaCuenta = true
  await fallo(abona(100))
  srv.pierdeLaCuenta = false
  await abona(90)
  const [uno, dos] = a.mandadas('abonar').map((x) => x.clave)
  assert.equal(uno, dos)
  assert.deepEqual(abonos(), [90])
})

test('tocar mientras se pregunta por lo de antes: si no había pasado, se manda', async () => {
  a.red = { todo: 'noLlega' }
  await fallo(abona(100))
  const contesta = cuando()
  a.red = { intento: { espera: contesta.p } }
  const van = [m.revisar(), abona(100)]
  contesta.abre()
  await Promise.all(van)
  assert.deepEqual(abonos(), [100])
})

test('dos pestañas: la otra no pregunta por lo que ésta acaba de mandar; y si las dos piden a la vez, a la que no entró se le dice', async () => {
  const llega = cuando()
  a.red = { abonar: { espera: llega.p } }
  const uno = abona(100)
  await unRato()
  const otra = await pantalla.abrir(a)
  await otra.revisar()
  assert.equal(a.mandadas('intento').length, 0)
  a.red = {}
  await abona(200, otra)
  llega.abre()
  assert.equal((await fallo(uno)).codigo, 'YA_HABIA_PASADO')
  assert.deepEqual(abonos(), [200])
})

test('cambia la persona con un envío viajando: lo que pide la nueva sí se manda, y a su nombre', async () => {
  const llega = cuando()
  a.red = { abonar: { espera: llega.p } }
  const uno = abona(100)
  await cambiaA('0905')
  const dos = abona(100)
  llega.abre()
  await Promise.all([uno, dos])
  assert.equal(srv.abonos.length, 2)
  assert.equal(srv.abonos[1].quien, 'Beto Prueba')
})

test('lo que esperaba su turno no se manda a nombre de quien entró después', async () => {
  const llega = cuando()
  a.red = { abonar: { espera: llega.p } }
  const van = [abona(100), fallo(abona(200))]
  await cambiaA('0905')
  llega.abre()
  assert.ok((await Promise.all(van))[1] instanceof m.NoSePudo)
  assert.deepEqual(abonos(), [100])
  assert.equal(m.gestoDe('abonar', 'cuenta 7'), undefined)
})

test('el «tu sesión terminó» de quien ya se fue no saca a quien está dentro', async () => {
  const llega = cuando()
  a.red = { abonar: { espera: llega.p } }
  const uno = fallo(abona(100))
  await cambiaA('0905')
  a.sesion = null
  llega.abre()
  assert.equal((await uno).codigo, 'NO_AUTENTICADO')
  assert.equal(m.dondeVa().fase, 'dentro')
})

test('dos personas con el mismo nombre y puesto no se heredan nada', async () => {
  a.red = SE_PIERDE
  await fallo(abona(100))
  a.red = {}
  await cambiaA('0906')
  assert.equal(m.hayDudas(), false)
  await cambiaA('0902')
  assert.equal(m.hayDudas(), true)
})

test('en duda, ni un brinco del reloj ni el almacenamiento lleno hacen que se mande otra vez', async () => {
  const ya = Date.now
  try {
    a.red = SE_PIERDE
    await fallo(abona(100))
    a.red = {}
    Date.now = () => ya() + 60 * 365 * 24 * 60 * 60_000
    await abona(100)
  } finally {
    Date.now = ya
  }
  assert.deepEqual(abonos(), [100])
  a.localStorage.setItem = () => {
    throw new Error('lleno')
  }
  a.red = SE_PIERDE
  await fallo(abona(300))
  a.red = {}
  await abona(300)
  assert.deepEqual(abonos(), [100, 300])
})

test('en el aparato no queda lo que se mandó, sólo una marca para reconocerlo', async () => {
  a.red = SE_PIERDE
  await fallo(m.comando('abonar', { ruta: 'abonar', nombre: 'pago.abonar', arma: () => ({ sobre: 'cuenta 7', cuerpo: { cuentaId: '7', centavos: 100, nombre: 'Ana Prueba', telefono: '5500000000' }, si: 'El abono se guardó', no: 'El abono no se guardó' }) })())
  const guardado = a.localStorage.getItem('morphiqpos-intentos')
  assert.match(guardado, /"huella"/)
  assert.doesNotMatch(guardado, /Ana Prueba|5500000000|centavos/)
})

test('una duda que no se puede aclarar no detiene a las demás', async () => {
  a.red = { ...SE_PIERDE, 'abrir-caja': 'pierde' }
  await fallo(abona(100))
  m.usarCaja('caja-1')
  await fallo(m.abrirTurno(1500, ''))
  a.red = {}
  srv.hechas.get(a.mandadas('abonar')[0].clave).de = 'alguien más'
  await fallo(m.revisar())
  assert.equal(m.gestoDe('abonar', 'cuenta 7').fase, 'nose')
  assert.equal(m.sesion().turno.fondo, 1500)
})

test('la sesión pasó a ser de alguien más (otra pestaña): no se le enseña lo que no pudo quien estaba', async () => {
  a.red = SE_PIERDE
  await fallo(abona(100))
  a.red = {}
  assert.equal(m.gestoDe('abonar', 'cuenta 7').fase, 'nose')
  a.sesion = PINES['0905']
  const para = m.arrancarMotor()
  for (let i = 0; i < 50 && m.personaActual()?.id !== 'b'; i++) await unRato()
  para()
  assert.equal(m.personaActual().id, 'b')
  assert.equal(m.gestoDe('abonar', 'cuenta 7'), undefined)
})

test('un PIN que nadie tomó antes del primer `await` truena en la prueba, no en el restaurante', () => {
  assert.throws(() => m.conPin('0902', async () => {}), /antes de cualquier/)
})

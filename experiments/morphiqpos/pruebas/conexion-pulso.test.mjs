// El vigía con el pulso, de punta a punta: qué le llega al servidor en cada vuelta de una pantalla abierta, a qué hora sale la
// siguiente, y cómo se duerme con el negocio cerrado. El reloj de las vueltas se adelanta: lo que cuenta es lo que pidió esperar.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { 4826: { quien: 'Memo', rol: 'mesero', id: 'e-memo' }, 3915: { quien: 'Berta', rol: 'cocina', id: 'e-berta' }, 5172: { quien: 'Ana', rol: 'gerente', id: 'e-ana' }, 6284: { quien: 'Beto', rol: 'gerente', id: 'e-beto' } }
const VUELTA = 4500
const ABIERTO = { semana: Array(7).fill([{ desde: 0, hasta: 2880 }]), cerrados: [], version: 2 }
/** Cierra hoy y los días de junto, para que a cualquier hora que corra esto esté cerrado. */
const CERRADO = {
  ...ABIERTO,
  cerrados: [-2, -1, 0, 1, 2].map((dias) => {
    const d = new Date(Date.now() + dias * 86_400_000)
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  }),
}
const deVerdad = performance.now.bind(performance)
const BRASA = { id: 'e-brasa', nombre: 'Parrilla', color: '#f2743a', general: true, orden: 0, enCurso: 0 }
const comanda = () => ({
  id: 'c1-e-brasa', pedidoId: 'c1:1', cuentaId: 'c1', mesa: 1, paraLlevar: null, ronda: 1, estacion: BRASA, atiende: 'Memo', esMia: false, estado: 'pendiente', cobrada: false, entro: new Date().toISOString(), empezo: null, salio: null, servida: null,
  platillos: [{ id: 'p1', renglonId: 'r1', nombre: 'Tacos', cantidad: 1, opciones: [], nota: null, medida: null, peso: null, paraLlevar: false, estado: 'pendiente', igualA: 'Tacos', tardaMinutos: null, listoEn: null, alergia: null, cancelado: null }],
})
let pantalla, m, a, srv, horario, comandas, esperas, oyen, para, adelanto, apagar

before(async () => {
  pantalla = await pantallaConMotor(`export { prefs } from '~/site/prefs'; export { llegoDelNegocio } from '~/site/datos/lugar'; export { empleoDe } from '~/site/datos/mesas-vivas'`)
})
after(() => pantalla.cerrar())
beforeEach(() => {
  horario = null
  comandas = []
  esperas = []
  oyen = new Map()
  adelanto = 0
  performance.now = () => deVerdad() + adelanto
  const espera = window.setTimeout
  srv = Object.assign(servidorDeMentira(PINES), {
    version: 'v1',
    apariencia: {},
    versionDelNegocio: () => srv.version,
    mas(ruta, _, { id }) {
      const si = (datos) => ({ ok: true, datos, correlationId: 'x', reintento: false })
      if (ruta === 'negocio') return si({ version: srv.contesta ?? srv.version, nombre: 'Prueba', direccion: null, telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario, apariencia: srv.apariencia })
      if (ruta === 'cocina') return si({ comandas, estaciones: [BRASA], minutos: { apurar: 8, atrasada: 14 }, porEstacion: false, huella: `h${comandas.length}`, ahora: new Date().toISOString() })
      if (ruta === 'equipo') return si({ equipo: ['Ana', 'Beto'].map((nombre) => ({ id: `e-${nombre.toLowerCase()}`, nombre, eresTu: id === `e-${nombre.toLowerCase()}` })) })
    },
  })
  a = aparato('tableta', srv)
  apagar = []
  window.addEventListener = document.addEventListener = (cual, f) => void oyen.set(cual, f)
  // Lo que falta para la siguiente vuelta se anota y se adelanta.
  window.setTimeout = (f, ms) => {
    if (!/vuelta\d*\(\)/.test(String(f))) return espera(f, ms)
    if (ms) esperas.push({ ms, a: Date.now() + ms })
    return espera(f, Math.min(ms, 20))
  }
  para = () => {
    window.setTimeout = espera
    performance.now = deVerdad
  }
})
afterEach(() => (apagar.forEach((apaga) => apaga()), para()))
async function enciende(pin) {
  m = await pantalla.abrir(a)
  await entra(pin)
}
async function entra(pin) {
  m.entrar((await m.puerta.probarPin(pin)).persona)
  m.asentar()
  srv.llego.length = 0
  esperas.length = 0
  apagar.push(m.arrancarMotor())
}
function sale() {
  m.salir()
  m.cerrar()
  apagar.pop()()
}
/** Hasta que se hayan programado tantas vueltas. */
async function vueltas(n) {
  const hasta = esperas.length + n
  for (let i = 0; i < 400 && esperas.length < hasta; i++) await new Promise((listo) => setImmediate(() => setTimeout(listo, 5)))
  assert.ok(esperas.length >= hasta, `${esperas.length} de ${hasta}`)
}
const salieron = () => srv.llego.filter((x) => !x.enPulso).map((x) => x.ruta)
/** Cae a la hora en punto del servidor, que aquí es la misma. */
const enPunto = ({ a: hora }, cada) => Math.min(hora % cada, cada - (hora % cada)) < 120

test('con el negocio abierto aunque nadie la toque, sigue a su paso', async () => {
  horario = ABIERTO
  adelanto = 10 * 60_000
  await enciende('4826')
  await vueltas(6)
  assert.ok(esperas.every((x) => x.ms <= VUELTA + 400), JSON.stringify(esperas))
})

test('una mesera con Mesas abierta: después de la primera vuelta, una sola llamada en cada una', async () => {
  await enciende('4826')
  await vueltas(1)
  assert.ok(salieron().includes('mesas') && !salieron().includes('pulso'))
  await vueltas(1)
  srv.llego.length = 0
  await vueltas(6)
  assert.deepEqual([...new Set(salieron())], ['pulso'])
  assert.ok(salieron().length >= 6)
  assert.ok(esperas.slice(3).every((x) => enPunto(x, VUELTA)), JSON.stringify(esperas))
})

const pidioNegocio = () => salieron().filter((x) => x === 'negocio').length

test('la apariencia que se cambió en otro aparato se ve en la siguiente vuelta, y sólo entonces se pide lo del negocio', async () => {
  await enciende('3915')
  await vueltas(4)
  srv.llego.length = 0
  await vueltas(5)
  assert.equal(pidioNegocio(), 0)
  Object.assign(srv, { version: 'v2', apariencia: { tema: 'dark', paleta: 'lima' } })
  await vueltas(2)
  assert.deepEqual([m.prefs().tema, m.prefs().paleta], ['dark', 'lima'])
  await vueltas(4)
  assert.equal(pidioNegocio(), 1)
})

test('si lo que trae el negocio no coincide con el pulso, no lo pide en cada vuelta', async () => {
  await enciende('4826')
  await vueltas(4)
  srv.llego.length = 0
  Object.assign(srv, { version: 'v2', contesta: 'otra' })
  await vueltas(8)
  assert.equal(pidioNegocio(), 1)
})

test('si el pulso no supo la versión del negocio, no lo pide en cada vuelta ni cuando vuelve a saberla', async () => {
  await enciende('4826')
  await vueltas(4)
  srv.llego.length = 0
  srv.version = null
  await vueltas(6)
  srv.version = 'v1'
  await vueltas(4)
  assert.equal(pidioNegocio(), 0)
  srv.version = 'v2'
  await vueltas(3)
  assert.equal(pidioNegocio(), 1)
})

test('si cambia justo cuando se pedía por rutina y luego se regresa a como estaba, también se ve', async () => {
  await enciende('3915')
  const pasan = async (n) => {
    for (let i = 0; i < n; i++) {
      adelanto += VUELTA
      await vueltas(1)
    }
  }
  await pasan(4)
  // Cada minuto se pide aunque el pulso diga que sigue igual, y esta vez lo que llega ya es lo nuevo.
  Object.assign(srv, { contesta: 'v2', apariencia: { tema: 'dark' } })
  await pasan(Math.ceil(60_000 / VUELTA) + 2)
  assert.equal(m.prefs().tema, 'dark')
  srv.version = 'v2'
  await pasan(2)
  Object.assign(srv, { version: 'v1', contesta: undefined, apariencia: { tema: 'light' } })
  await pasan(3)
  assert.equal(m.prefs().tema, 'light')
})

test('si no se pudo pedir, lo intenta en la que sigue', async () => {
  await enciende('4826')
  await vueltas(4)
  srv.llego.length = 0
  a.red = { negocio: 'noLlega' }
  Object.assign(srv, { version: 'v2', apariencia: { tema: 'dark' } })
  await vueltas(2)
  assert.equal(m.prefs().tema, 'light')
  a.red = {}
  await vueltas(2)
  assert.equal(m.prefs().tema, 'dark')
  assert.equal(pidioNegocio(), 1)
})

test('en Cocina también, y la comanda nueva se ve en la siguiente vuelta', async () => {
  await enciende('3915')
  await vueltas(4)
  srv.llego.length = 0
  await vueltas(3)
  assert.deepEqual([...new Set(salieron())], ['pulso'])
  assert.ok(!srv.llego.some((x) => x.ruta === 'mesas'), 'lo que a Cocina no le toca, ni junto')
  assert.equal(m.sesion().cocina.length, 0)
  comandas = [comanda()]
  srv.llego.length = 0
  await vueltas(1)
  assert.equal(m.sesion().cocina.length, 1)
  assert.ok(salieron().length <= 2 && salieron().every((x) => x === 'pulso'))
})

const toca = () => ['pointerdown', 'pointerup'].forEach((type) => oyen.get(type)({ type, isTrusted: true }))

test('el Wi-Fi sigue y el servidor no contesta: cada vez se espera más, pero nunca un minuto, y al volver sigue a su paso', async () => {
  horario = ABIERTO
  await enciende('3915')
  await vueltas(2)
  for (const falla of ['noLlega', 'cae']) {
    a.red.todo = falla
    // Lo que ya tenía deja de valer: si no, unas vueltas las contesta sin preguntar.
    adelanto += 5000
    esperas.length = 0
    await vueltas(8)
    const son = esperas.map((x) => x.ms).filter((ms) => ms > VUELTA + 400)
    assert.ok(son.length >= 6 && son.at(-1) > son[0] && son.every((ms) => ms <= 15_000), `${falla}: ${JSON.stringify(son)}`)
    delete a.red.todo
    comandas = falla === 'cae' ? [] : [comanda()]
    await vueltas(2)
    assert.equal(m.sesion().cocina.length, comandas.length, falla)
    assert.ok(esperas.at(-1).ms <= VUELTA + 400, `${falla}: ${esperas.at(-1).ms}`)
  }
})

test('con el negocio cerrado y nada vivo se duerme: no pregunta nada. Al tocarla, enseguida y como siempre', async () => {
  horario = CERRADO
  adelanto = 10 * 60_000
  await enciende('4826')
  await vueltas(6)
  srv.llego.length = 0
  await vueltas(6)
  assert.deepEqual(salieron(), [])
  toca()
  await vueltas(1)
  assert.deepEqual([...new Set(salieron())], ['pulso'])
  assert.equal(srv.llego.find((x) => !x.enPulso).cabeceras['x-morphiqpos-automatica'], undefined, 'y cuenta como uso')
  srv.llego.length = 0
  await vueltas(5)
  assert.ok(esperas.slice(-5).every((x) => x.ms <= VUELTA + 400), JSON.stringify(esperas))
  assert.ok(salieron().length >= 5)
})

test('dormida, si se vuelve a ver se pone al día aunque nadie la toque', async () => {
  horario = CERRADO
  adelanto = 10 * 60_000
  await enciende('4826')
  await vueltas(6)
  srv.llego.length = 0
  oyen.get('visibilitychange')()
  await vueltas(1)
  assert.ok(salieron().includes('pulso'), String(salieron()))
  srv.llego.length = 0
  await vueltas(4)
  assert.ok(salieron().length >= 4, 'y se queda despierta mientras alguien pueda estar viéndola')
})

test('dormida, cuando abre el negocio despierta sola', async () => {
  horario = CERRADO
  adelanto = 10 * 60_000
  await enciende('4826')
  await vueltas(6)
  srv.llego.length = 0
  m.llegoDelNegocio({ nombre: 'Prueba', direccion: null, telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario: ABIERTO })
  await vueltas(3)
  assert.ok(salieron().includes('pulso'))
})

test('dormida, cada rato ve si su sesión sigue: si ya venció o la cerraron desde otro aparato, vuelve a la entrada', async () => {
  horario = CERRADO
  adelanto = 10 * 60_000
  await enciende('5172')
  await vueltas(6)
  srv.llego.length = 0
  adelanto += 11 * 60_000
  await vueltas(2)
  assert.ok(salieron().length > 0)
  assert.equal(new Set(salieron()).size, salieron().length, 'una sola vuelta')
  assert.ok(srv.llego.every((x) => x.enPulso || x.cabeceras['x-morphiqpos-automatica'] === '1'), 'y no cuenta como uso')
  srv.llego.length = 0
  await vueltas(4)
  assert.deepEqual(salieron(), [], 'y se vuelve a dormir')
  assert.equal(m.dondeVa().fase, 'dentro')
  a.sesion = null
  adelanto += 11 * 60_000
  for (let i = 0; i < 100 && m.dondeVa().fase === 'dentro'; i++) await new Promise((listo) => setTimeout(listo, 10))
  assert.equal(m.dondeVa().fase, 'saliendo')
})

test('sale una persona y entra otra enseguida: lo que recibe es lo suyo', async () => {
  await enciende('5172')
  await vueltas(2)
  // El equipo se vuelve a pedir cada cinco minutos, y desde ahí va en el pulso que sigue.
  adelanto += 5 * 60_000
  await vueltas(2)
  assert.ok(srv.llego.some((x) => x.enPulso && x.ruta === 'equipo'))
  assert.equal(m.empleoDe(0), 'e-ana')
  sale()
  await entra('6284')
  await vueltas(1)
  assert.equal(m.empleoDe(0), 'e-beto')
})

test('Cocina no se duerme: la comanda que llega fuera de hora se ve en la siguiente vuelta', async () => {
  horario = CERRADO
  adelanto = 10 * 60_000
  await enciende('3915')
  await vueltas(8)
  assert.ok(esperas.every((x) => x.ms <= VUELTA + 400), JSON.stringify(esperas))
  comandas = [comanda()]
  await vueltas(2)
  assert.equal(m.sesion().cocina.length, 1)
})

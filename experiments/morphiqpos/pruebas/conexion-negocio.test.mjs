// Lo que el negocio dice de sí mismo, contra el servidor (MOTOR=1): nombre, dirección, teléfono, mensaje del ticket y ancho del
// rollo son de todos los aparatos; el logo y lo demás se quedan en éste. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, mesaEn, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: uuid(1002), quien: 'Ana Prueba', rol: 'mesero' },
  '0905': { id: uuid(1005), quien: 'Gabi Prueba', rol: 'gerente' },
}
const [DUENA, ANA, GERENTE] = Object.keys(PINES)
let pantalla, srv, t, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as vivo from '~/site/negocio-vivo'
    export { ajustesPapel, setMensaje, setCopias, quitarRenglon } from '~/site/papel-negocio'
    export { papelElegido, setPapel } from '~/ui/impresora'
    export { NEGOCIO } from '~/data/restaurante'
    export { TICKET } from '~/data/muestras'
    export { partesDeTicket, ticketDeMuestra } from '~/ui/papeles'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
/** Lo que se espera a que se deje de escribir, y lo que tarda en ir y volver. */
const seGuarda = async () => {
  await new Promise((r) => setTimeout(r, 700))
  await pasan()
}
async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  con.entrar(r.persona)
  con.asentar()
  await con.traerNegocio()
  await pasan()
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv, { mesas: [mesaEn(1, SALA, 15, 15)] })
  t.negocio = { nombre: 'Fonda de prueba', direccion: 'Calle Uno 10, Norte', telefono: '55 0000 0001', papel: { mensaje: 'Vuelve pronto', anchoMm: 58 }, horario: null }
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
const mandado = (de = a) => de.mandadas('guardar-negocio').map((x) => x.cuerpo)
const cambia = (cambio, con = m) => {
  const dijo = []
  con.vivo.cambiarNegocio(cambio, (bien) => dijo.push(bien))
  return dijo
}
const enPantalla = (con = m) => {
  const { nombre, domicilio, telefono } = con.vivo.negocio()
  return [nombre, domicilio, telefono, con.ajustesPapel().mensaje, con.papelElegido()]
}
const enElTicket = (con = m) => con.partesDeTicket(con.ticketDeMuestra(con.TICKET.lineas.slice(0, 1))).flatMap((p) => p.texto ?? [])
async function otro(pin) {
  const b = aparato('Tableta', srv)
  const mb = await pantalla.abrir(b)
  await entra(mb, pin)
  return { b, mb, vuelve: () => pantalla.usar(a), usa: () => pantalla.usar(b) }
}

test('al entrar llega lo del negocio, y el ticket lo dice sin pedir nada más', async () => {
  await entra(m, ANA)
  assert.deepEqual(enPantalla(), ['Fonda de prueba', 'Calle Uno 10, Norte', '55 0000 0001', 'Vuelve pronto', '58'])
  const dice = enElTicket()
  for (const renglon of ['Fonda de prueba', 'Calle Uno 10, Norte', 'Tel. 55 0000 0001', 'Vuelve pronto']) assert.ok(dice.includes(renglon), renglon)
  // Dónde se está sigue siendo la sucursal, no la colonia.
  assert.equal(m.NEGOCIO.sucursal, 'Centro')
})

test('lo que no ha puesto no sale en el ticket, ni sale lo del restaurante de muestra', async () => {
  t.negocio = { ...t.negocio, direccion: null, telefono: null }
  await entra(m, ANA)
  const dice = enElTicket().join(' | ')
  assert.doesNotMatch(dice, /Tel\.|RFC|Orizaba|@|MorphiqPOS/)
})

test('se manda sólo lo que cambió, y se ve en el otro aparato', async () => {
  const { mb, vuelve, usa } = await otro(ANA)
  vuelve()
  await entra(m, DUENA)
  const dijo = cambia({ telefono: '55 1111 2222' })
  await seGuarda()
  assert.deepEqual(dijo, [true])
  m.setMensaje('Buen provecho')
  m.setPapel('80')
  await seGuarda()
  assert.deepEqual(mandado(), [{ telefono: '55 1111 2222' }, { papel: { mensaje: 'Buen provecho', anchoMm: 80 } }])
  usa()
  await mb.traerNegocio()
  assert.deepEqual(enPantalla(mb), ['Fonda de prueba', 'Calle Uno 10, Norte', '55 1111 2222', 'Buen provecho', '80'])
})

test('el logo, el RFC y lo demás no viajan, y al recargar siguen en este aparato', async () => {
  await entra(m, DUENA)
  const punto = 'data:image/png;base64,AAAA'
  cambia({ rfc: 'XAXX010101000' })
  await seGuarda()
  cambia({ logo: { claro: punto, oscuro: punto, tinta: punto, forma: 1, formaTinta: 1, seLee: true } })
  m.setCopias('ticket', 2)
  await seGuarda()
  assert.deepEqual(mandado(), [])
  m = await pantalla.abrir(a)
  assert.equal(m.vivo.negocio().rfc, 'XAXX010101000')
  assert.equal(m.vivo.negocio().logo.claro, punto)
  assert.equal(m.ajustesPapel().copias.ticket, 2)
})

test('al recargar sin red se ve lo último que dijo el servidor', async () => {
  await entra(m, DUENA)
  a.red = { negocio: 'noLlega' }
  m = await pantalla.abrir(a)
  assert.deepEqual(enPantalla(), ['Fonda de prueba', 'Calle Uno 10, Norte', '55 0000 0001', 'Vuelve pronto', '58'])
  assert.equal(m.NEGOCIO.sucursal, 'Centro')
})

test('mientras el nombre está vacío no se manda; los espacios de más tampoco', async () => {
  await entra(m, DUENA)
  cambia({ nombre: '' })
  await seGuarda()
  cambia({ nombre: 'Fonda de prueba ' })
  await seGuarda()
  assert.deepEqual(mandado(), [])
  // Y a media palabra no se le quita el espacio a quien escribe.
  assert.equal(m.vivo.negocio().nombre, 'Fonda de prueba ')
})

test('sin red se queda como se dejó, se dice, y sale solo cuando vuelve', async () => {
  await entra(m, DUENA)
  a.red = { 'guardar-negocio': 'noLlega', negocio: 'noLlega' }
  const dijo = cambia({ telefono: '55 1111 2222' })
  await seGuarda()
  assert.deepEqual(dijo, [false])
  assert.equal(m.vivo.negocio().telefono, '55 1111 2222')
  a.red = {}
  await m.traerNegocio()
  await pasan()
  assert.deepEqual(dijo, [false, true])
  assert.equal(t.negocio.telefono, '55 1111 2222')
})

test('se pierde la respuesta: no se afirma nada, se guarda una vez y luego se ve', async () => {
  await entra(m, DUENA)
  a.red = { 'guardar-negocio': 'pierde', intento: 'noLlega' }
  const dijo = cambia({ telefono: '55 1111 2222' })
  await seGuarda()
  assert.deepEqual(dijo, [null])
  a.red = {}
  await m.revisar()
  await pasan()
  assert.equal(m.vivo.negocio().telefono, '55 1111 2222')
  assert.equal(mandado().length, 1)
})

test('a quien no le toca el servidor le dice que no, y todo vuelve a como estaba', async () => {
  await entra(m, GERENTE)
  const dijo = cambia({ nombre: 'Otro nombre' })
  await seGuarda()
  assert.deepEqual(dijo, [null])
  assert.deepEqual(enPantalla()[0], 'Fonda de prueba')
  assert.equal(t.negocio.nombre, 'Fonda de prueba')
})

test('lo que cambió otro aparato no pisa lo que aquí se está cambiando, ni se manda de regreso', async () => {
  await entra(m, DUENA)
  cambia({ telefono: '55 1111 2222' })
  t.negocio = { ...t.negocio, direccion: 'Calle Dos 20, Sur', telefono: '55 9999 9999' }
  await m.traerNegocio()
  assert.deepEqual(enPantalla().slice(1, 3), ['Calle Dos 20, Sur', '55 1111 2222'])
  await seGuarda()
  assert.deepEqual(mandado(), [{ telefono: '55 1111 2222' }])
  assert.equal(t.negocio.direccion, 'Calle Dos 20, Sur')
})

test('dos cambios seguidos llegan en su orden y queda el último', async () => {
  await entra(m, DUENA)
  cambia({ telefono: '55 1111 1111' })
  await new Promise((r) => setTimeout(r, 470))
  cambia({ telefono: '55 2222 2222' })
  await seGuarda()
  assert.equal(t.negocio.telefono, '55 2222 2222')
  assert.equal(m.vivo.negocio().telefono, '55 2222 2222')
})

test('lo que dejó a medias una persona no se manda con la sesión de otra', async () => {
  await entra(m, DUENA)
  cambia({ telefono: '55 1111 2222' })
  m.puerta.cerrarSesion()
  await entra(m, ANA)
  await seGuarda()
  assert.deepEqual(mandado(), [])
  assert.equal(m.vivo.negocio().telefono, '55 0000 0001')
})

test('lo de una persona contesta que no cuando ya está otra: no se le dice, y lo que ella escribe se guarda', async () => {
  await entra(m, GERENTE)
  let suelta
  a.red = { 'guardar-negocio': { espera: new Promise((r) => (suelta = r)), yaSalio: true } }
  const suyo = cambia({ telefono: '55 8888 8888' })
  await new Promise((r) => setTimeout(r, 500))
  m.salir()
  m.cerrar()
  a.red = {}
  await entra(m, DUENA)
  const dijo = cambia({ telefono: '55 7777 7777' })
  suelta()
  await pasan()
  assert.equal(m.vivo.negocio().telefono, '55 7777 7777')
  await seGuarda()
  assert.equal(t.negocio.telefono, '55 7777 7777')
  assert.deepEqual([suyo, dijo], [[], [true]])
})

test('sin mensaje, el ticket dice el de fábrica: se ve en cuanto se guarda', async () => {
  await entra(m, DUENA)
  m.setMensaje('')
  await seGuarda()
  assert.equal(t.negocio.papel.mensaje, '¡Gracias por tu visita!')
  assert.equal(m.ajustesPapel().mensaje, '¡Gracias por tu visita!')
})

test('deshacer regresa el dato en el servidor', async () => {
  await entra(m, DUENA)
  const antes = m.vivo.comoEsta()
  cambia({ telefono: '55 1111 2222' })
  await seGuarda()
  m.vivo.deshacerNegocio(antes, ['telefono'])
  await seGuarda()
  assert.equal(t.negocio.telefono, '55 0000 0001')
  assert.equal(mandado().length, 2)
})

test('la meta del día es del negocio: se ve en los dos aparatos, se quita, y no se queda escrita en ninguno', async () => {
  await entra(m, DUENA)
  assert.equal(m.vivo.negocio().metaDia, 0, 'nadie la ha puesto: no se inventa')
  cambia({ metaDia: 4_250_000 })
  await seGuarda()
  assert.deepEqual(mandado(), [{ metaDiaCentavos: 4_250_000 }])
  assert.equal(t.negocio.metaDiaCentavos, 4_250_000)
  const { mb, vuelve } = await otro(DUENA)
  assert.equal(mb.vivo.negocio().metaDia, 4_250_000)
  vuelve()
  for (const [clave, valor] of a.local) assert.doesNotMatch(valor, /4250000/, clave)
  cambia({ metaDia: 0 })
  await seGuarda()
  assert.deepEqual(mandado().at(-1), { metaDiaCentavos: null })
})

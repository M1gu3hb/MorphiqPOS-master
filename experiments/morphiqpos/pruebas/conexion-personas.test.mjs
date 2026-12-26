// PERSONAS CONTRA EL SERVIDOR (P10): añadir a alguien, su nombre, su puesto, su PIN, la baja, que vuelva y deshacer. Un PIN no se queda en
// ningún lado, ni su huella; dos toques o una respuesta perdida no hacen dos cosas; y a quien se da de baja se le cierra donde esté. El
// servidor es de mentira (conexion-personas-motor.mjs).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'
import { conPersonas } from './conexion-personas-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0903': { id: 'o', quien: 'Olga Prueba', rol: 'administrador' },
  '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' },
  '0905': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
}
const [DUENA, CAJERA, ADMINISTRA, GERENTE, MESERO] = Object.keys(PINES)
let pantalla, srv, a, b, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as gente from '~/site/datos/personas'
      export { empezarPersonas, traerPersonas } from '~/site/datos/personas-vivas'
      export { menuDe } from '~/site/configuracion'
      export { puede } from '~/site/routes'
      export { huella } from '~/site/datos/huella'
      export { traerVenta } from '~/site/datos/ventas-vivas'
      export { VENTA_DE_FABRICA } from '~/data/ventas'
      import Personas from '~/routes/personas'
      export const pintaPersonas = () => renderToStaticMarkup(createElement(Personas))
      import { Avisos } from '~/ui/aviso'
      export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    `)),
)
after(() => pantalla.cerrar())
async function entra(con, pin) {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
}
const cambiaA = async (con, pin) => (con.salir(), con.cerrar(), await entra(con, pin))
beforeEach(async () => {
  srv = servidorDeMentira(structuredClone(PINES))
  a = aparato('Oficina', srv)
  b = aparato('Piso', srv)
  conPersonas(srv, [a, b])
  m = await pantalla.abrir(a)
  await entra(m, DUENA)
  await m.traerPersonas()
})
const vivas = () => m.gente.personasVivas()
const quien = (corto) => vivas().personas.find((p) => p.corto === corto)
const enElServidor = (id) => srv.equipo.gente.find((p) => p.id === id)
/** Todo lo que quedó escrito en el aparato. */
const escrito = (x = a) => JSON.stringify([...x.local, ...x.deLaPestana])
const mandado = (ruta, x = a) => x.mandadas(ruta).map(({ cuerpo }) => cuerpo)
const cuando = () => {
  let abre
  const p = new Promise((listo) => (abre = listo))
  return { p, abre }
}
const unRato = () => new Promise((listo) => setTimeout(listo, 20))
/** Que de lo escrito no se pueda sacar ese PIN: ni tal cual, ni probándolos todos contra la huella que haya. */
function noQuedo(pin, cuerpo) {
  assert.ok(!escrito().includes(pin), 'el PIN quedó escrito')
  for (const i of JSON.parse(a.local.get('morphiqpos-intentos') ?? '[]')) {
    assert.equal(i.huella, m.huella(`${i.clave} ${JSON.stringify(cuerpo)}`), 'la huella lleva algo más que lo que se pidió')
    assert.ok(!escrito().includes(createHash('sha256').update(pin).digest('hex')))
  }
}

test('la lista es la del servidor: cada quien con su puesto, y ningún PIN viene en ella', () => {
  assert.deepEqual(vivas().personas.map((p) => [p.corto, p.puesto, p.conPin, p.esYo, p.seCambia]), [['Dora', 'dueno', true, true, true], ['Caro', 'cajero', true, false, true], ['Olga', 'administrador', true, false, true], ['Gil', 'gerente', true, false, true], ['Memo', 'mesero', true, false, true]])
  assert.equal(typeof quien('Caro').ultima, 'number')
  assert.equal(vivas().veoPin, true)
  assert.equal(vivas().puedeDeshacer, false)
  for (const pin of Object.keys(PINES)) assert.ok(!JSON.stringify(vivas()).includes(pin))
  assert.match(texto(m.pintaPersonas()), /Memo Prueba/)
})

test('lo del equipo no se escribe en el aparato', async () => {
  await m.gente.anadirPersona({ nombre: 'Zulema Nueva', puesto: 'mesero' })
  for (const algo of ['Zulema', 'Memo', 'Gil']) assert.ok(!escrito().includes(algo), algo)
})

test('añadir a alguien: contesta su PIN, con él entra, y no se queda en ningún lado', async () => {
  const h = await m.gente.anadirPersona({ nombre: '  Zulema   Nueva ', puesto: 'mesero' })
  assert.equal(h.ok, true)
  assert.deepEqual(mandado('anadir-persona'), [{ nombre: 'Zulema Nueva', puesto: 'mesero' }])
  assert.equal(quien('Zulema').id, h.id)
  assert.equal(quien('Zulema').ultima, null)
  assert.equal(h.pin, srv.equipo.dados[0])
  assert.ok(!escrito().includes(h.pin))
  assert.ok(!JSON.stringify(vivas()).includes(h.pin))
  assert.equal(vivas().puedeDeshacer, true)
  await cambiaA(m, h.pin)
  assert.equal(m.personaActual().nombre, 'Zulema Nueva')
})

test('el nombre vacío ni sale; el repetido lo dice el servidor', async () => {
  assert.deepEqual(await m.gente.anadirPersona({ nombre: ' ', puesto: 'mesero' }), { ok: false, porque: 'Escribe su nombre.' })
  assert.equal(mandado('anadir-persona').length, 0)
  const h = await m.gente.anadirPersona({ nombre: 'caro prueba', puesto: 'mesero' })
  assert.deepEqual([h.ok, h.porque], [false, 'Ya hay alguien con ese nombre. Ponle su apellido.'])
  assert.equal((await m.gente.ponerNombre('m', '')).ok, false)
})

test('quien va a mandar lleva el PIN de quien lo hace: sin él avisa que falta, con otro no pasa, y no queda escrito', async () => {
  const nueva = { nombre: 'Zulema Nueva', puesto: 'gerente' }
  const sin = await m.gente.anadirPersona(nueva)
  assert.deepEqual([sin.ok, sin.faltaPin], [false, true])
  const otro = await m.gente.anadirPersona({ ...nueva, conMiPin: CAJERA })
  assert.deepEqual([otro.ok, otro.porque, otro.faltaPin], [false, 'Ese PIN no es el tuyo.', undefined])
  assert.ok(!escrito().includes(CAJERA))
  const h = await m.gente.anadirPersona({ ...nueva, conMiPin: DUENA })
  assert.deepEqual([h.ok, h.autorizo], [true, 'Dora'])
  assert.equal(mandado('anadir-persona').at(-1).pinDeGerencia, DUENA)
  assert.ok(!escrito().includes(DUENA))
  // Lo que llevó PIN no se deshace de un toque.
  assert.equal(vivas().puedeDeshacer, false)
})

test('dos toques en «Añadir» añaden a una sola persona, y los dos reciben el mismo PIN', async () => {
  const nueva = { nombre: 'Zulema Nueva', puesto: 'mesero' }
  const [uno, dos] = await Promise.all([m.gente.anadirPersona(nueva), m.gente.anadirPersona(nueva)])
  assert.equal(uno.pin, dos.pin)
  assert.equal(mandado('anadir-persona').length, 1)
  assert.equal(srv.equipo.dados.length, 1)
})

test('se pierde la respuesta al añadir: queda una sola y, como su PIN no llegó, se le da otro', async () => {
  a.red = { 'anadir-persona': 'pierde' }
  const h = await m.gente.anadirPersona({ nombre: 'Zulema Nueva', puesto: 'mesero' })
  assert.equal(h.ok, true)
  assert.equal(srv.equipo.gente.filter((p) => p.nombre === 'Zulema Nueva').length, 1)
  assert.equal(h.pin, srv.equipo.dados.at(-1))
  assert.equal(srv.pines[h.pin].id, h.id)
})

test('se añadió y no hay cómo darle otro PIN: se dice que está, sin inventar un PIN', async () => {
  a.red = { 'anadir-persona': 'pierde', 'dar-pin': 'noLlega' }
  const h = await m.gente.anadirPersona({ nombre: 'Zulema Nueva', puesto: 'mesero' })
  assert.deepEqual([h.ok, h.pin, h.id], [true, null, quien('Zulema').id])
})

test('sin red no pasa nada y se dice; al volver, el mismo gesto lo hace una vez', async () => {
  a.red = { todo: 'noLlega' }
  const nueva = { nombre: 'Zulema Nueva', puesto: 'mesero' }
  const h = await m.gente.anadirPersona(nueva)
  assert.equal(h.ok, false)
  assert.ok(h.porque)
  assert.equal(srv.equipo.gente.length, 5)
  a.red = {}
  assert.equal((await m.gente.anadirPersona(nueva)).ok, true)
  assert.equal(srv.equipo.gente.filter((p) => p.nombre === 'Zulema Nueva').length, 1)
})

test('el PIN que se escoge viaja, y de él no queda ni la huella', async () => {
  a.red = { 'dar-pin': 'cae', intento: 'noLlega' }
  assert.equal((await m.gente.darPin('m', { pin: '4826' })).ok, false)
  assert.equal(mandado('dar-pin')[0].pin, '4826')
  assert.ok(JSON.parse(a.local.get('morphiqpos-intentos')).length > 0, 'tenía que quedar el intento')
  noQuedo('4826', { persona: 'm' })
})

test('el repetido y el que se adivina: el servidor dice que no, sin decir de quién es', async () => {
  const h = await m.gente.darPin('m', { pin: CAJERA })
  assert.deepEqual([h.ok, h.porque], [false, 'Ese PIN no se puede usar. Elige otro.'])
  assert.ok(!/Caro/.test(JSON.stringify(h)))
  assert.equal((await m.gente.darPin('m', { pin: '1111' })).porque, 'Ése se adivina. Elige otro.')
  assert.equal(srv.pines[MESERO].id, 'm')
  // Y con uno que sí, el de antes deja de entrar.
  const bien = await m.gente.darPin('m', { pin: '4826' })
  assert.deepEqual([bien.ok, bien.pin], [true, '4826'])
  assert.equal(srv.pines[MESERO], undefined)
  assert.ok(!escrito().includes('4826'))
})

test('escribe otro mientras el primero viaja: queda el último, y es el que se dice', async () => {
  const llega = cuando()
  a.red = { 'dar-pin': { espera: llega.p } }
  const van = [m.gente.darPin('m', { pin: '4826' }), m.gente.darPin('m', { pin: '5937' })]
  llega.abre()
  const [uno, dos] = await Promise.all(van)
  assert.deepEqual([uno.pin, dos.pin], ['4826', '5937'])
  assert.equal(srv.pines['5937'].id, 'm')
  assert.equal(srv.pines['4826'], undefined)
})

test('se pierde la respuesta con un PIN escogido y se escoge otro: queda el otro, no el que ya nadie sabe', async () => {
  a.red = { 'dar-pin': 'pierde', intento: 'noLlega' }
  assert.equal((await m.gente.darPin('m', { pin: '4826' })).ok, false)
  a.red = {}
  const h = await m.gente.darPin('m', { pin: '5937' })
  assert.deepEqual([h.ok, h.pin], [true, '5937'])
  assert.equal(srv.pines['5937'].id, 'm')
})

test('ver un PIN pide siempre el de quien lo ve, y si la respuesta se pierde se vuelve a pedir', async () => {
  assert.equal((await m.gente.verPin('m', CAJERA)).porque, 'Ese PIN no es el tuyo.')
  const h = await m.gente.verPin('m', DUENA)
  assert.deepEqual([h.ok, h.pin], [true, MESERO])
  assert.ok(!escrito().includes(MESERO))
  let veces = 0
  a.red = new Proxy({}, { get: (_, ruta) => (ruta === 'ver-pin' && ++veces === 1 ? 'pierde' : undefined) })
  assert.equal((await m.gente.verPin('m', DUENA)).pin, MESERO)
})

test('el puesto: hacia uno que manda pide PIN; el propio no se cambia; a quien se le cambia se le cierra la sesión', async () => {
  pantalla.usar(b)
  const n = await pantalla.abrir(b)
  await entra(n, MESERO)
  pantalla.usar(a)
  assert.equal((await m.gente.ponerPuesto('m', 'cajero')).ok, true)
  assert.equal(quien('Memo').puesto, 'cajero')
  assert.equal(b.sesion, null)
  assert.equal((await m.gente.ponerPuesto('m', 'gerente')).faltaPin, true)
  assert.equal((await m.gente.ponerPuesto('m', 'gerente', DUENA)).ok, true)
  assert.equal((await m.gente.ponerPuesto('d', 'mesero', DUENA)).porque, 'Tu propio puesto no lo puedes cambiar.')
})

test('la baja de quien manda pide PIN; la propia no se puede; con la caja abierta tampoco', async () => {
  assert.equal((await m.gente.bajaPersona('g')).faltaPin, true)
  assert.equal(enElServidor('g').activa, true)
  assert.equal((await m.gente.bajaPersona('g', DUENA)).ok, true)
  assert.equal(enElServidor('g').activa, false)
  assert.equal((await m.gente.bajaPersona('d', DUENA)).porque, 'No te puedes dar de baja.')
  enElServidor('c').caja = 'Barra'
  assert.equal((await m.gente.bajaPersona('c')).porque, 'Primero hay que hacer el corte de su caja, Barra.')
})

test('una baja: sale de la lista, se dice cuántas mesas soltó, y se deshace', async () => {
  enElServidor('m').mesas = 3
  const h = await m.gente.bajaPersona('m')
  assert.deepEqual([h.ok, h.mesas], [true, 3])
  assert.equal(quien('Memo'), undefined)
  assert.deepEqual(vivas().yaNoEstan.map((p) => [p.nombre, p.seCambia]), [['Memo Prueba', true]])
  assert.equal((await m.gente.deshacerPersonas()).ok, true)
  assert.equal(quien('Memo').puesto, 'mesero')
  assert.deepEqual(await m.gente.deshacerPersonas(), { ok: false, porque: 'No hay nada que deshacer.' })
})

test('que vuelva: con un PIN nuevo; si mandaba, con el de quien lo hace', async () => {
  await m.gente.bajaPersona('m')
  const h = await m.gente.regresaPersona('m')
  assert.equal(srv.pines[h.pin].id, 'm')
  assert.notEqual(h.pin, MESERO)
  await m.gente.bajaPersona('g', DUENA)
  assert.equal((await m.gente.regresaPersona('g')).faltaPin, true)
  assert.equal((await m.gente.regresaPersona('g', DUENA)).ok, true)
})

test('lo que otra persona cambió después ya no se deshace', async () => {
  await m.gente.ponerNombre('m', 'Memo Pérez')
  srv.equipo.ultimo = { cambio: '999', de: 'o', deshace: () => {} }
  const h = await m.gente.deshacerPersonas()
  assert.deepEqual([h.ok, h.porque], [false, 'Ese cambio ya no se puede deshacer.'])
  // Y al ponerse al día, ya no se ofrece.
  await unRato()
  assert.equal(vivas().puedeDeshacer, false)
})

test('dos personas cambian cosas distintas de alguien: quedan las dos', async () => {
  pantalla.usar(b)
  const n = await pantalla.abrir(b)
  await entra(n, ADMINISTRA)
  await n.traerPersonas()
  pantalla.usar(a)
  assert.equal((await m.gente.ponerNombre('m', 'Memo Pérez')).ok, true)
  pantalla.usar(b)
  assert.equal((await n.gente.ponerPuesto('m', 'cajero')).ok, true)
  assert.deepEqual([enElServidor('m').nombre, enElServidor('m').puesto], ['Memo Pérez', 'cajero'])
  assert.equal(n.gente.personasVivas().personas.find((p) => p.id === 'm').nombre, 'Memo Pérez')
  // Administración no toca a la dueña, y la pantalla ya no se lo ofrece.
  assert.equal(n.gente.personasVivas().personas.find((p) => p.id === 'd').seCambia, false)
})

test('entró otra persona mientras contestaba: el PIN no se le da a ella', async () => {
  const llega = cuando()
  a.red = { 'dar-pin': { espera: llega.p } }
  const va = m.gente.darPin('m')
  await unRato()
  m.salir()
  m.cerrar()
  llega.abre()
  const h = await va
  assert.equal(h.ok, false)
  assert.equal(h.pin, undefined)
  assert.equal(vivas(), null)
  await entra(m, ADMINISTRA)
  assert.equal(vivas(), null)
})

test('una respuesta vieja no pisa a la nueva', async () => {
  const llega = cuando()
  a.red = { personas: { espera: llega.p } }
  const vieja = m.traerPersonas()
  await unRato()
  a.red = {}
  await m.gente.ponerNombre('m', 'Memo Pérez')
  enElServidor('m').nombre = 'Otro'
  llega.abre()
  await vieja
  assert.equal(quien('Memo').nombre, 'Memo Pérez')
})

test('lo que llega espera a que se suelte lo que se está tocando, y si nada cambió no se vuelve a pintar', async () => {
  const antes = vivas()
  await m.traerPersonas()
  assert.equal(vivas(), antes)
  const suelta = cuando()
  enElServidor('m').nombre = 'Memo Pérez'
  const va = m.traerPersonas(() => suelta.p)
  await unRato()
  assert.equal(quien('Memo').nombre, 'Memo Prueba')
  suelta.abre()
  await va
  assert.equal(quien('Memo').nombre, 'Memo Pérez')
})

test('a quien se da de baja se le cierra en la siguiente vuelta, y lo que tenía formado no sale con la sesión de quien entra', async () => {
  pantalla.usar(b)
  const n = await pantalla.abrir(b)
  await entra(n, MESERO)
  const para = n.arrancarMotor()
  await unRato()
  pantalla.usar(a)
  await m.gente.bajaPersona('m')
  pantalla.usar(b)
  assert.equal(b.sesion, null)
  for (let i = 0; i < 700 && n.dondeVa().fase === 'dentro'; i++) await new Promise((listo) => setTimeout(listo, 10))
  assert.equal(n.dondeVa().fase, 'saliendo')
  n.cerrar()
  await entra(n, CAJERA)
  assert.equal(n.personaActual().nombre, 'Caro Prueba')
  // Su PIN ya no abre.
  n.salir()
  n.cerrar()
  assert.equal((await n.puerta.probarPin(MESERO)).persona, null)
  para()
})

test('al cambiarse el nombre, la pantalla la llama por el nuevo en la siguiente vuelta', async () => {
  const para = m.arrancarMotor()
  await unRato()
  await m.gente.ponerNombre('d', 'Dora Nueva')
  for (let i = 0; i < 700 && m.personaActual().nombre !== 'Dora Nueva'; i++) await new Promise((listo) => setTimeout(listo, 10))
  assert.equal(m.personaActual().nombre, 'Dora Nueva')
  para()
})

test('al gerente ni se le ofrece ni se le pide al servidor: se le dice quién las cambia', async () => {
  const ofrece = () => m.menuDe('mesas').usadas.some((s) => s.id === 'personas')
  assert.equal(ofrece(), true)
  await cambiaA(m, GERENTE)
  assert.equal(ofrece(), false)
  const antes = mandado('personas').length
  await m.traerPersonas()
  assert.equal(mandado('personas').length, antes)
  assert.match(texto(m.pintaPersonas()), /la dueña o la administración/)
})

test('si no llegan, la pantalla lo dice; al llegar, se quita', async () => {
  m.empezarPersonas(m.personaActual())
  a.red = { personas: 'noLlega' }
  await m.traerPersonas().catch(() => {})
  assert.match(texto(m.pintaPersonas()), /No hay conexión/)
  a.red = {}
  await m.traerPersonas()
  assert.match(texto(m.pintaPersonas()), /Memo Prueba/)
})

test('mientras no se sabe hasta cuánto descuenta, no se dice que no', async () => {
  srv.equipo.gente.sort((x, y) => (y.id === 'm') - (x.id === 'm'))
  await m.traerPersonas()
  assert.match(texto(m.pintaPersonas()), /Memo está en/)
  assert.doesNotMatch(texto(m.pintaPersonas()), /Descuenta/)
  srv.temas = { 'ajustes-de-venta': { hace: () => m.VENTA_DE_FABRICA } }
  await m.traerVenta()
  assert.match(texto(m.pintaPersonas()), /Descuenta (hasta|con|no)/)
})

test('alguien de almacén se ve con su puesto, aunque aquí no se dé', async () => {
  srv.equipo.gente.push({ id: 'x', nombre: 'Xola Prueba', puesto: 'almacen', activa: true, ultima: null })
  await m.traerPersonas()
  assert.equal(quien('Xola').puesto, 'almacen')
  assert.match(texto(m.pintaPersonas()), /Xola Prueba/)
  assert.ok(!vivas().doy.includes('almacen'))
  assert.equal((await m.gente.ponerPuesto('x', 'mesero')).ok, true)
})

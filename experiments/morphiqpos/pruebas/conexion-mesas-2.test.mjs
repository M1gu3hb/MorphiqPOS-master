// La segunda parte de Mesas contra el servidor (MOTOR=1): quién atiende cada mesa de fijo, cerrar una sección, el mapa de siempre,
// la lista de espera y el horario. El servidor es de mentira (conexion-mesas.mjs). Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, mesaEn, PISO, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: uuid(1002), quien: 'Ana Prueba', rol: 'mesero' },
  '0903': { id: uuid(1003), quien: 'Beto Prueba', rol: 'mesero' },
  '0905': { id: uuid(1005), quien: 'Gabi Prueba', rol: 'gerente' },
  '0906': { id: uuid(1006), quien: 'Caro Prueba', rol: 'cajero' },
}
const [DUENA, ANA, BETO, GERENTE, CAJERA] = Object.keys(PINES)
const TERRAZA = uuid(902)
let pantalla, srv, t, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as mapa from '~/site/mapa'
    export { traerMesas } from '~/site/datos/mesas-vivas'
    export { traerEspera } from '~/site/datos/espera-viva'
    export { aDeshoras, horaDentro } from '~/data/horas'
    export { abreHoy } from '~/site/datos/mesas-vivas'
    export { MESEROS } from '~/data/restaurante'
    export { zonas } from '~/site/sesion'`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  con.entrar(r.persona)
  con.asentar()
  await con.traerMesas()
  await pasan()
}
/** Dos secciones: la sala, con la 1 a la 4, y la terraza, con la 5 y la 6. */
const mesas = () => [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 40, 15), mesaEn(3, SALA, 15, 45), mesaEn(4, SALA, 40, 45), mesaEn(5, TERRAZA, 75, 15), mesaEn(6, TERRAZA, 75, 45)]
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv, { mesas: mesas(), zonas: [{ id: SALA, nombre: 'Salón', orden: 0, pisoId: PISO }, { id: TERRAZA, nombre: 'Terraza', orden: 1, pisoId: PISO }] })
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
const fallo = async (f) => {
  try {
    await f()
  } catch (e) {
    return e
  }
  assert.fail('tenía que decir que no')
}
const mesa = (n, con = m) => con.sesion().mesas.find((x) => x.n === n)
const enElMapa = (n, con = m) => con.mapa.mapa().mesas.find((x) => x.n === n)
const seccion = (id, con = m) => con.mapa.mapa().secciones.find((x) => x.id === id)
const lugarDe = (nombre, con = m) => con.MESEROS.findIndex((x) => x.nombre === nombre)
const quien = (i, con = m) => con.MESEROS[i].nombre
const mandadas = (ruta, de = a) => de.mandadas(ruta).map((x) => x.cuerpo)
const fijo = (pin) => ({ id: PINES[pin].id, nombre: PINES[pin].quien })
const ocupa = (n, mas) => Object.assign(t.de(n), { cuentaId: uuid(60 + n), estado: 'ocupada', personas: 2, atiende: 'Beto Prueba', ...mas })
async function otro(pin) {
  const b = aparato('Tableta', srv)
  const mb = await pantalla.abrir(b)
  await entra(mb, pin)
  return { b, mb, vuelve: () => pantalla.usar(a), usa: () => pantalla.usar(b) }
}
async function editando(pin = DUENA) {
  await entra(m, pin)
  m.mapa.empezarAEditar()
  await pasan()
}

// ─── Quién atiende de fijo ──────────────────────────────────────────────────

test('la mesa libre dice quién la tiene de fijo; la que tiene gente, quién la atiende', async () => {
  t.de(1).deFijo = fijo(ANA)
  t.de(2).deFijo = fijo(ANA)
  ocupa(2)
  await editando()
  assert.equal(quien(mesa(1).mesero), 'Ana Prueba')
  assert.equal(quien(mesa(2).mesero), 'Beto Prueba')
  // En el mapa, la fija: es lo que ahí se cambia.
  assert.equal(quien(enElMapa(2).mesero), 'Ana Prueba')
  assert.equal(m.MESEROS[enElMapa(3).mesero].nadie, true)
})

test('al recargar sigue diciendo quién, antes de que conteste el servidor', async () => {
  t.de(1).deFijo = fijo(ANA)
  await entra(m, DUENA)
  a.red = { mesas: 'noLlega', equipo: 'noLlega' }
  m = await pantalla.abrir(a)
  await pasan()
  assert.equal(quien(mesa(1).mesero), 'Ana Prueba')
})

test('ponerla de fijo: viaja sólo esa mesa, con el id de quien es', async () => {
  await editando()
  assert.equal(m.mapa.ponerQuienAtiende(3, lugarDe('Ana Prueba')).ok, true)
  await pasan(60)
  assert.equal(mandadas('guardar-mapa').length, 1)
  assert.deepEqual(mandadas('guardar-mapa')[0].mesas.map((x) => [x.numero, x.deFijoId]), [[3, uuid(1002)]])
  assert.equal(t.de(3).deFijo.nombre, 'Ana Prueba')
  assert.equal(quien(mesa(3).mesero), 'Ana Prueba')
})

test('mover una mesa no dice nada de quién la atiende', async () => {
  t.de(4).deFijo = fijo(ANA)
  await editando()
  m.mapa.correrMesa(4, 0, 10)
  await pasan(60)
  assert.equal('deFijoId' in mandadas('guardar-mapa')[0].mesas[0], false)
  assert.equal(t.de(4).deFijo.nombre, 'Ana Prueba')
})

test('dejarla sin nadie, y deshacerlo', async () => {
  t.de(4).deFijo = fijo(ANA)
  await editando()
  m.mapa.ponerQuienAtiende(4, 1)
  await pasan(60)
  assert.equal(mandadas('guardar-mapa')[0].mesas[0].deFijoId, null)
  assert.equal(t.de(4).deFijo, null)
  m.mapa.deshacer()
  await pasan(60)
  assert.equal(t.de(4).deFijo.nombre, 'Ana Prueba')
})

test('toda la sección a una persona: en un solo envío', async () => {
  await editando()
  m.mapa.ponerQuienAtiendeSeccion(TERRAZA, lugarDe('Beto Prueba'))
  await pasan(60)
  assert.equal(mandadas('guardar-mapa').length, 1)
  assert.deepEqual([5, 6].map((n) => t.de(n).deFijo?.nombre), ['Beto Prueba', 'Beto Prueba'])
})

test('una mesa nueva en una sección vacía no queda de fijo a nombre de quien dibuja', async () => {
  t.mesas = t.mesas.filter((x) => x.zonaId !== TERRAZA)
  await editando()
  m.mapa.anadirMesa(TERRAZA)
  await pasan(60)
  assert.equal(t.mesas.at(-1).deFijo ?? null, null)
})

test('otra persona cambió quién la atiende mientras aquí se movía: quedan las dos cosas', async () => {
  await editando()
  t.de(4).deFijo = fijo(ANA)
  t.version++
  m.mapa.correrMesa(4, 0, 10)
  await pasan(80)
  assert.equal(t.de(4).acomodo.y, 55)
  assert.equal(t.de(4).deFijo.nombre, 'Ana Prueba')
})

test('sin la lista del equipo no se manda a medias: se pide, y si no llega se dice', async () => {
  t.de(1).deFijo = fijo(ANA)
  a.red = { equipo: 'cae' }
  await editando()
  m.mapa.ponerQuienAtiende(3, lugarDe('Ana Prueba'))
  await pasan(60)
  assert.equal(mandadas('guardar-mapa').length, 0)
  assert.equal(t.de(3).deFijo, null)
  assert.notEqual(quien(enElMapa(3).mesero), 'Ana Prueba')
})

// ─── Abrirla ────────────────────────────────────────────────────────────────

test('la mesera abre la de otra: es suya, y no manda a nombre de quién', async () => {
  t.de(1).deFijo = fijo(BETO)
  await entra(m, ANA)
  await m.abrirMesa(1, 2, 0)
  assert.deepEqual(mandadas('abrir-mesa'), [{ mesaId: uuid(1), personas: 2 }])
  assert.equal(quien(mesa(1).mesero), 'Ana Prueba')
})

test('la caja se escoge a sí misma: manda su id y queda a su nombre, no de quien la tiene fija', async () => {
  t.de(1).deFijo = fijo(BETO)
  await entra(m, CAJERA)
  await m.abrirMesa(1, 2, 0)
  assert.equal(mandadas('abrir-mesa')[0].meseroId, uuid(1006))
  assert.equal(t.de(1).atiende, 'Caro Prueba')
})

test('la caja la deja a quien la tiene fija, aunque todavía no llegue el equipo', async () => {
  t.de(1).deFijo = fijo(BETO)
  a.red = { equipo: 'noLlega' }
  await entra(m, CAJERA)
  await m.abrirMesa(1, 2, mesa(1).mesero)
  assert.equal(t.de(1).atiende, 'Beto Prueba')
})

test('la caja se escoge a sí misma sin que haya llegado el equipo: si es de otro, se dice y no se abre', async () => {
  t.de(1).deFijo = fijo(BETO)
  a.red = { equipo: 'noLlega' }
  await entra(m, CAJERA)
  assert.equal((await fallo(() => m.abrirMesa(1, 2, 0))).codigo, 'SIN_EQUIPO')
  assert.equal(t.de(1).cuentaId, null)
  await m.abrirMesa(2, 2, 0)
  assert.equal(t.de(2).atiende, 'Caro Prueba')
})

// ─── Cerrar una sección ─────────────────────────────────────────────────────

test('cerrarla: sus mesas dejan de estar aquí y en el otro aparato, y al abrirla vuelven', async () => {
  await editando()
  const r = await m.mapa.abrirSeccion(TERRAZA, false)
  assert.equal(r.ok, true)
  assert.deepEqual(r.quedan, [])
  assert.deepEqual(mandadas('cerrar-seccion'), [{ zonaId: TERRAZA, cerrada: true }])
  assert.equal(seccion(TERRAZA).apagada, true)
  assert.equal(mesa(5), undefined)
  assert.equal(m.zonas()[TERRAZA], undefined)
  // En el editor siguen dibujadas.
  assert.ok(enElMapa(5))
  const { mb, vuelve } = await otro(ANA)
  assert.equal(mesa(5, mb), undefined)
  vuelve()
  await m.mapa.abrirSeccion(TERRAZA, true)
  assert.ok(mesa(5))
  assert.equal(mandadas('guardar-mapa').length, 0)
})

test('con gente o con reserva se cierra: esas mesas siguen a la vista y se dice cuáles', async () => {
  ocupa(5)
  t.de(6).reserva = { id: uuid(7001), hora: '20:30', nombre: 'Nombre de prueba', personas: 2 }
  await editando()
  const r = await m.mapa.abrirSeccion(TERRAZA, false)
  assert.deepEqual(r.quedan, [{ n: 5, porque: 'gente' }, { n: 6, porque: 'reserva', hora: '20:30' }])
  assert.equal(mesa(5).estado, 'comiendo')
  assert.equal(mesa(6).estado, 'reservada')
  assert.equal(m.zonas()[TERRAZA].nombre, 'Terraza')
  await m.abrirMesa(6, 2, 0)
  assert.equal(t.de(6).estado, 'esperando_orden')
})

test('el gerente de turno cierra y abre la sección; el mapa no lo cambia', async () => {
  await editando(GERENTE)
  assert.equal((await m.mapa.abrirSeccion(TERRAZA, false)).ok, true)
  assert.equal(t.zonas[1].cerrada, true)
  assert.equal(m.mapa.correrMesa(1, 0, 10).ok, false)
  assert.equal(m.mapa.ponerQuienAtiende(1, lugarDe('Ana Prueba')).ok, false)
  assert.equal(m.mapa.mapa().deSiempre, undefined)
})

test('al gerente de turno se le dice desde el primer toque, aunque el mapa no haya llegado; a la dueña no', async () => {
  a.red = { mapa: 'noLlega' }
  await editando(GERENTE)
  const no = m.mapa.correrMesa(1, 0, 10)
  assert.equal(no.ok, false)
  assert.match(no.porque, /El mapa lo cambia/)
  a.red = {}
  // Al recargar sigue sabiéndolo, antes de que conteste el servidor.
  m = await pantalla.abrir(a)
  assert.equal(m.personaActual().deTurno, true)
  m.puerta.cerrarSesion()
  await editando(DUENA)
  assert.equal(m.personaActual().deTurno, undefined)
  assert.equal(m.mapa.correrMesa(1, 0, 10).ok, true)
})

test('lo que movió una persona contesta cuando ya está otra: lo de la otra no se pierde, ni se le dice', async () => {
  await editando(DUENA)
  let suelta
  a.red = { 'guardar-mapa': { espera: new Promise((r) => (suelta = r)), yaSalio: true } }
  assert.equal(m.mapa.correrMesa(1, 0, 10).ok, true)
  await pasan()
  m.salir()
  m.cerrar()
  a.red = {}
  srv.pines['0901'] = { ...srv.pines['0901'], id: uuid(1999), quien: 'Otra Prueba' }
  await editando(DUENA)
  assert.equal(m.mapa.correrMesa(4, 0, 10).ok, true)
  const y = enElMapa(4).y
  suelta()
  await pasan(120)
  assert.equal(t.de(4).acomodo.y, y)
  assert.equal(enElMapa(4).y, y)
})

test('a quien no le toca, el servidor le dice que no y la sección sigue como estaba', async () => {
  await editando(CAJERA)
  const e = await fallo(() => m.mapa.abrirSeccion(TERRAZA, false))
  assert.equal(e.codigo, 'SIN_PERMISO')
  assert.equal(seccion(TERRAZA).apagada, undefined)
  assert.ok(mesa(5))
})

test('se ve al momento y, sin red, regresa', async () => {
  await editando()
  a.red['cerrar-seccion'] = 'noLlega'
  const va = m.mapa.abrirSeccion(TERRAZA, false)
  assert.equal(seccion(TERRAZA).apagada, true)
  await fallo(() => va)
  assert.equal(seccion(TERRAZA).apagada, undefined)
  assert.ok(mesa(5))
})

test('con una sección cerrada se sigue acomodando, deshaciendo y guardando: lo cerrado no viaja con el mapa', async () => {
  await editando()
  await m.mapa.abrirSeccion(TERRAZA, false)
  m.mapa.correrMesa(4, 0, 10)
  await pasan(60)
  assert.equal(t.de(4).acomodo.y, 55)
  assert.equal(t.zonas[1].cerrada, true)
  assert.equal(seccion(TERRAZA).apagada, true)
  assert.equal(m.mapa.deshacer().ok, true)
  await pasan(60)
  assert.equal(t.de(4).acomodo.y, 45)
  assert.equal(seccion(TERRAZA).apagada, true)
  assert.deepEqual([...new Set(mandadas('guardar-mapa').flatMap(Object.keys))].sort(), ['mesas', 'version'])
})

test('una sección recién dibujada se guarda antes de cerrarla', async () => {
  await editando()
  const { seccion: nueva } = m.mapa.seccionNueva(PISO)
  await m.mapa.abrirSeccion(nueva, false)
  assert.equal(t.zonas.find((z) => z.id === nueva).cerrada, true)
})

// ─── El mapa de siempre ─────────────────────────────────────────────────────

test('sin marcar ninguno no hay a cuál volver; al marcarlo se sabe desde cuándo', async () => {
  await editando()
  assert.equal(m.mapa.mapa().deSiempre, null)
  await m.mapa.marcarDeSiempre()
  assert.deepEqual(mandadas('marcar-mapa-de-siempre'), [{ version: 'v1' }])
  assert.equal(m.mapa.mapa().deSiempre, t.siempre.cuando)
})

test('antes de marcarlo se guarda lo último que se movió', async () => {
  await editando()
  m.mapa.correrMesa(4, 0, 10)
  await m.mapa.marcarDeSiempre()
  assert.equal(t.siempre.mesas.find((x) => x.numero === 4).acomodo.y, 55)
})

test('volver al de siempre, y deshacerlo: queda como estaba, con sus mesas y quién las atiende', async () => {
  await editando()
  await m.mapa.marcarDeSiempre()
  m.mapa.correrMesa(4, 0, 10)
  m.mapa.quitarMesa(3)
  m.mapa.anadirMesa(SALA)
  m.mapa.ponerQuienAtiende(1, lugarDe('Beto Prueba'))
  await pasan(120)
  const antes = JSON.stringify(t.mesas.map(({ id, numero, zonaId, deFijo, acomodo }) => [id, numero, zonaId, deFijo, acomodo]).sort())
  await m.mapa.volverAlDeSiempre()
  assert.equal(t.de(4).acomodo.y, 45)
  assert.ok(t.de(3))
  assert.equal(t.de(1).deFijo, null)
  assert.equal(enElMapa(4).y, 45)
  assert.equal(m.mapa.mapa().puedeDeshacer, true)
  assert.equal(m.mapa.deshacerElRegreso().ok, true)
  await pasan(120)
  assert.equal(JSON.stringify(t.mesas.map(({ id, numero, zonaId, deFijo, acomodo }) => [id, numero, zonaId, deFijo, acomodo]).sort()), antes)
})

test('se pierde la respuesta al volver: se pregunta, y también se puede deshacer', async () => {
  await editando()
  await m.mapa.marcarDeSiempre()
  m.mapa.correrMesa(4, 0, 10)
  await pasan(60)
  a.red['volver-al-mapa-de-siempre'] = 'pierde'
  await m.mapa.volverAlDeSiempre()
  assert.equal(mandadas('volver-al-mapa-de-siempre').length, 1)
  assert.equal(m.mapa.deshacer().ok, true)
  await pasan(80)
  assert.equal(t.de(4).acomodo.y, 55)
})

test('otra persona cambió el mapa: no se vuelve sin verlo, y al repetir sí', async () => {
  await editando()
  await m.mapa.marcarDeSiempre()
  t.mesas[0].acomodo.y = 30
  t.version++
  const e = await fallo(() => m.mapa.volverAlDeSiempre())
  assert.equal(e.regla, 'CONFIGURACION_CONFLICTO')
  await pasan()
  assert.equal(enElMapa(1).y, 30)
  await m.mapa.volverAlDeSiempre()
  assert.equal(t.de(1).acomodo.y, 15)
  assert.equal(m.mapa.deshacer().ok, true)
  await pasan(80)
  assert.equal(t.de(1).acomodo.y, 30)
})

test('una mesa con gente que en el de siempre no está: el servidor dice que no y nada se mueve', async () => {
  await editando()
  await m.mapa.marcarDeSiempre()
  m.mapa.anadirMesa(SALA)
  await pasan(60)
  ocupa(7)
  await m.traerMesas()
  const e = await fallo(() => m.mapa.volverAlDeSiempre())
  assert.match(e.detalle, /mesa 7/)
  assert.ok(enElMapa(7))
})

test('desde el panel, volver al de ejemplo no toca el del negocio', async () => {
  await editando()
  assert.equal(m.mapa.restablecerMapa().ok, false)
  assert.equal(mandadas('guardar-mapa').length, 0)
})

// ─── La lista de espera ─────────────────────────────────────────────────────

const enLista = (con = m) => (con.sesion().espera ?? []).map(({ nombre, personas }) => [nombre, personas])

test('anotar, y verla en el otro aparato en su orden y con los minutos de aquí', async () => {
  await entra(m, ANA)
  await m.anotarEspera('Grupo de prueba', 3)
  assert.deepEqual(mandadas('anotar-en-espera'), [{ nombre: 'Grupo de prueba', personas: 3 }])
  t.espera[0].llego = new Date(Date.now() - 12 * 60_000).toISOString()
  t.espera.push({ id: uuid(8900), nombre: 'Otro grupo', personas: 2, llego: new Date().toISOString(), estado: 'esperando' })
  const { mb } = await otro(CAJERA)
  await mb.traerEspera()
  assert.deepEqual(enLista(mb), [['Grupo de prueba', 3], ['Otro grupo', 2]])
  assert.equal(Math.round((Date.now() - mb.sesion().espera[0].llego) / 60_000), 12)
})

test('ningún nombre se queda en el aparato, ni cuando se pierde la respuesta; al salir se van de la pantalla', async () => {
  await entra(m, ANA)
  a.red = { 'anotar-en-espera': 'pierde', intento: 'noLlega' }
  assert.equal((await fallo(() => m.anotarEspera('Nombre de prueba', 2))).name, 'NoSeSabe')
  a.red = {}
  await m.revisar()
  assert.equal(t.espera.length, 1)
  assert.deepEqual(enLista(), [['Nombre de prueba', 2]])
  await m.traerMesas()
  assert.doesNotMatch([...a.local.values(), ...a.deLaPestana.values()].join(), /Nombre de prueba/)
  m.puerta.cerrarSesion()
  assert.deepEqual(enLista(), [])
})

test('doble toque anota una vez', async () => {
  await entra(m, ANA)
  await Promise.all([m.anotarEspera('Grupo de prueba', 3), m.anotarEspera('Grupo de prueba', 3)])
  assert.equal(t.espera.length, 1)
})

test('sentarlos: la mesa se abre con ellos y salen de la lista; deshacerlo los regresa a su lugar', async () => {
  await entra(m, ANA)
  await m.anotarEspera('Grupo de prueba', 3)
  await m.anotarEspera('Otro grupo', 2)
  const [grupo] = m.sesion().espera
  const libre = mesa(1)
  await m.sentarEspera(grupo.id, 1)
  assert.deepEqual(mandadas('sentar-de-espera'), [{ id: grupo.id, mesaId: uuid(1) }])
  assert.equal(mesa(1).comensales, 3)
  assert.equal(quien(mesa(1).mesero), 'Ana Prueba')
  assert.deepEqual(enLista(), [['Otro grupo', 2]])
  await m.restaurarMesa(libre, 'sentada')
  await m.regresarEspera(grupo)
  assert.equal(mesa(1).estado, 'libre')
  assert.deepEqual(enLista(), [['Grupo de prueba', 3], ['Otro grupo', 2]])
})

test('dos aparatos sientan al mismo grupo: uno gana, y el otro lo dice y ya no lo enseña', async () => {
  await entra(m, ANA)
  await m.anotarEspera('Grupo de prueba', 3)
  const { mb, vuelve, usa } = await otro(BETO)
  await mb.traerEspera()
  const [grupo] = mb.sesion().espera
  vuelve()
  await m.sentarEspera(grupo.id, 1)
  usa()
  const e = await fallo(() => mb.sentarEspera(grupo.id, 2))
  assert.equal(e.detalle, 'A ese grupo ya lo sentaron.')
  await pasan()
  assert.deepEqual(enLista(mb), [])
  assert.equal(t.de(2).cuentaId, null)
})

test('quitar y regresar', async () => {
  await entra(m, CAJERA)
  await m.anotarEspera('Grupo de prueba', 3)
  const [grupo] = m.sesion().espera
  await m.quitarEspera(grupo.id)
  assert.deepEqual(enLista(), [])
  await m.regresarEspera(grupo)
  assert.deepEqual(mandadas('quitar-de-espera'), [{ id: grupo.id }, { id: grupo.id, regresar: true }])
  assert.deepEqual(enLista(), [['Grupo de prueba', 3]])
})

test('lo que contesta tarde, cuando ya entró otra persona, no se le enseña', async () => {
  await entra(m, ANA)
  await m.anotarEspera('Grupo de prueba', 3)
  const va = m.traerEspera()
  m.puerta.cerrarSesion()
  await va
  assert.deepEqual(enLista(), [])
})

test('lo que venía después de sentar, con el nombre de quien espera, no le sale a quien entró después', async () => {
  await entra(m, ANA)
  await m.anotarEspera('Nombre de prueba', 2)
  await m.anotarEspera('Otro grupo', 2)
  const [uno, dos] = m.sesion().espera
  const dicho = []
  m.despues(m.sentarEspera(uno.id, 1), () => dicho.push(uno.nombre))
  await pasan()
  assert.deepEqual(dicho, ['Nombre de prueba'])
  m.despues(m.sentarEspera(dos.id, 2), () => dicho.push(dos.nombre))
  m.salir()
  m.cerrar()
  await entra(m, BETO)
  await pasan()
  assert.deepEqual(dicho, ['Nombre de prueba'])
})

// ─── El horario ─────────────────────────────────────────────────────────────

test('fuera del horario el servidor dice que no y por qué; al confirmarlo se manda', async () => {
  t.abre = [{ desde: 13 * 60, hasta: 22 * 60 }]
  await entra(m, ANA)
  const r = { hora: '23:30', nombre: 'Nombre de prueba', personas: 2 }
  const e = await fallo(() => m.reservarMesa(1, r))
  assert.equal(e.fueraDeHorario, true)
  assert.equal('fueraDeHorario' in mandadas('reservar-mesa')[0], false)
  await m.reservarMesa(1, r, true)
  assert.equal(mandadas('reservar-mesa')[1].fueraDeHorario, true)
  assert.equal(mesa(1).estado, 'reservada')
})

test('deshacer que se canceló una de fuera de horario no pregunta otra vez', async () => {
  t.abre = []
  await entra(m, ANA)
  await m.reservarMesa(1, { hora: '20:00', nombre: 'Nombre de prueba', personas: 2 }, true)
  await m.traerMesas()
  const antes = mesa(1)
  await m.liberarMesa(1)
  await m.restaurarReserva(antes)
  assert.equal(mesa(1).reserva.hora, '20:00')
})

test('deshacer que se canceló una de dentro del horario no dice que era fuera', async () => {
  t.abre = [{ desde: 13 * 60, hasta: 25 * 60 }]
  await entra(m, ANA)
  await m.reservarMesa(1, { hora: '20:00', nombre: 'Nombre de prueba', personas: 2 })
  const antes = mesa(1)
  await m.liberarMesa(1)
  await m.restaurarReserva(antes)
  assert.equal(mesa(1).reserva.hora, '20:00')
  assert.equal('fueraDeHorario' in mandadas('reservar-mesa').at(-1), false)
})

test('a qué horas abre hoy: la hora en que cierra ya no, y la madrugada es de esta noche', async () => {
  const abre = [{ desde: 13 * 60, hasta: 17 * 60 }, { desde: 19 * 60, hasta: 25 * 60 }]
  const casos = { 780: true, 1019: true, 1020: false, 1100: false, 1200: true, 30: true, 60: false, 700: false }
  for (const [min, dentro] of Object.entries(casos)) assert.equal(m.horaDentro(abre, Number(min)), dentro, min)
  assert.equal(m.horaDentro([], 800), false)
  // Sin horario puesto no limita nada.
  assert.equal(m.horaDentro(null, 800), true)
  assert.equal(m.horaDentro(undefined, 800), true)
  assert.equal(m.aDeshoras(abre, 1100), 'A las 18:20 el negocio está cerrado. Hoy abre de 13:00 a 17:00 y de 19:00 a 01:00.')
  assert.equal(m.aDeshoras([], 1100), 'Hoy el negocio no abre.')
  t.abre = abre
  await entra(m, ANA)
  assert.deepEqual(m.abreHoy(), abre)
})

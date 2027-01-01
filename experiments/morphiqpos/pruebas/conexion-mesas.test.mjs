// Mesas y su mapa contra el servidor (MOTOR=1), con la red fallando en cada punto: una mesa la abre uno solo, lo que hace un
// aparato se ve en el otro, y el mapa se guarda de uno en uno. El servidor es de mentira (conexion-mesas.mjs). Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, PISO, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: uuid(1002), quien: 'Ana Prueba', rol: 'mesero' },
  '0903': { id: uuid(1003), quien: 'Beto Prueba', rol: 'mesero' },
  '0904': { id: uuid(1004), quien: 'Kike Prueba', rol: 'cocina' },
}
const [DUENA, ANA, BETO] = Object.keys(PINES)
let pantalla, srv, t, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as mapa from '~/site/mapa'
    export { noHayMesas, traerMesas } from '~/site/datos/mesas-vivas'
    import { SinMesas } from '~/ui/mesas/sin-mesas'
    export const pintaSinMesas = () => renderToStaticMarkup(createElement(SinMesas, { donde: 'Cobrar' }))
    export { MESEROS } from '~/data/restaurante'
    export { ponerRuta, rutaActual } from '~/site/router'
    export { avisarAtendida, conQuienQuedo } from '~/ui/mesas/quien-quedo'
    export { cuentaDe as bolsaNumero } from '~/data/llevar'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))`)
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
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await entra(m, ANA)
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
const lugarDe = (nombre, con = m) => con.MESEROS.findIndex((x) => x.nombre === nombre)
const mandadas = (ruta, de = a) => de.mandadas(ruta).map((x) => x.cuerpo)
const guardadas = () => a.local.get('morphiqpos-intentos') ?? '[]'
async function otro(pin = BETO) {
  const b = aparato('Tableta', srv)
  const mb = await pantalla.abrir(b)
  await entra(mb, pin)
  return { b, mb, vuelve: () => pantalla.usar(a), usa: () => pantalla.usar(b) }
}

// ─── Abrir ──────────────────────────────────────────────────────────────────

test('abre a nombre de quien entró, y la cuenta queda con su gente', async () => {
  await m.abrirMesa(1, 3, 0)
  assert.deepEqual(mandadas('abrir-mesa'), [{ mesaId: uuid(1), personas: 3 }])
  assert.equal(mesa(1).comensales, 3)
  assert.equal(mesa(1).mesero, 0)
  assert.equal(guardadas(), '[]')
})

test('a nombre de otra persona del piso: se dice quién, y cocina no está en la lista', async () => {
  assert.equal(lugarDe('Kike Prueba'), -1)
  await m.abrirMesa(1, 2, lugarDe('Beto Prueba'))
  assert.equal(mandadas('abrir-mesa')[0].meseroId, uuid(1003))
  assert.equal(m.MESEROS[mesa(1).mesero].nombre, 'Beto Prueba')
})

test('doble toque: sale una vez', async () => {
  const [uno, dos] = [m.abrirMesa(1, 2, 0), m.abrirMesa(1, 2, 0)]
  assert.equal(m.gestoDe('abrirMesa', '1').fase, 'enviando')
  await Promise.all([uno, dos])
  assert.equal(mandadas('abrir-mesa').length, 1)
})

test('dos meseros abren la misma: gana uno, y al otro se le dice de quién es y ya la ve ocupada', async () => {
  const { mb, vuelve, usa } = await otro()
  vuelve()
  await m.abrirMesa(1, 2, 0)
  usa()
  assert.equal(mesa(1, mb).estado, 'libre')
  const e = await fallo(() => mb.abrirMesa(1, 4, 0))
  assert.equal(e.titulo, 'Mesa 1 no se abrió')
  assert.equal(e.detalle, 'La mesa 1 ya la abrió Ana Prueba.')
  await pasan()
  assert.equal(mesa(1, mb).comensales, 2)
  assert.equal(mb.MESEROS[mesa(1, mb).mesero].nombre, 'Ana Prueba')
  assert.equal(t.de(1).personas, 2)
})

test('se pierde la respuesta: pregunta, y no abre dos veces', async () => {
  a.red['abrir-mesa'] = 'pierde'
  await m.abrirMesa(1, 2, 0)
  assert.equal(mandadas('intento').length, 1)
  assert.equal(mandadas('abrir-mesa').length, 1)
  assert.equal(mesa(1).comensales, 2)
})

test('se pierde y no hay con quién hablar: no se da por hecho, y al volver la red se sabe', async () => {
  a.red['abrir-mesa'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(() => m.abrirMesa(1, 2, 0))
  assert.equal(m.gestoDe('abrirMesa', '1').fase, 'nose')
  assert.equal(mesa(1).estado, 'libre')
  a.red = {}
  await m.revisar()
  await pasan()
  assert.equal(mesa(1).comensales, 2)
  assert.equal(mandadas('abrir-mesa').length, 1)
})

test('una respuesta vieja de las mesas no tapa a la nueva', async () => {
  let suelta
  const real = a.fetch
  a.fetch = async (url, x) => {
    const r = await real(url, x)
    if (url.endsWith('/mesas') && !suelta) await new Promise((listo) => (suelta = listo))
    return r
  }
  const vieja = m.traerMesas()
  await pasan()
  await m.abrirMesa(1, 2, 0)
  suelta()
  await vieja
  assert.equal(mesa(1).comensales, 2)
})

test('cocina no pide la lista del equipo; a quien se le negó no la pide a cada rato', async () => {
  const { b, mb } = await otro('0904')
  await mb.traerMesas()
  await pasan()
  assert.equal(mandadas('equipo', b).length, 0)
  pantalla.usar(a)
  for (let i = 0; i < 3; i++) await m.traerMesas()
  assert.equal(mandadas('equipo').length, 1)
})

// ─── Soltar, mover y pasar ──────────────────────────────────────────────────

test('liberar, y dejar limpia', async () => {
  await m.abrirMesa(1, 2, 0)
  await m.liberarMesa(1)
  assert.equal(mesa(1).estado, 'libre')
  t.de(2).estado = 'limpieza'
  await m.traerMesas()
  assert.equal(mesa(2).estado, 'limpiar')
  await m.limpiarMesa(2)
  assert.equal(mesa(2).estado, 'libre')
})

test('cambiar de mesa se lleva la cuenta; deshacerlo la regresa y deja libre la que probaron', async () => {
  await m.abrirMesa(1, 2, 0)
  const cuentaId = t.de(1).cuentaId
  await m.moverCuenta(1, 3)
  assert.equal(mesa(1).estado, 'limpiar')
  assert.equal(mesa(3).comensales, 2)
  await m.moverCuenta(3, 1)
  assert.deepEqual(mandadas('cambiar-mesa'), [
    { cuentaId, mesaId: uuid(3) },
    { cuentaId, mesaId: uuid(1), deshacer: true },
  ])
  assert.equal(mesa(1).comensales, 2)
  assert.equal(mesa(3).estado, 'libre')
})

test('pasar a otra persona: el otro aparato la ve suya', async () => {
  await m.abrirMesa(1, 2, 0)
  await m.pasarMesa(1, lugarDe('Beto Prueba'))
  const { mb } = await otro()
  assert.equal(mesa(1, mb).mesero, 0)
})

test('pedir la cuenta, arrepentirse y llevarla', async () => {
  await m.abrirMesa(1, 2, 0)
  const antes = mesa(1)
  await m.pedirCuenta(1)
  assert.equal(mesa(1).estado, 'cuenta')
  await m.restaurarMesa(antes, 'cuenta')
  assert.notEqual(mesa(1).estado, 'cuenta')
  await m.pedirCuenta(1)
  await m.llevarCuenta(1)
  assert.deepEqual(mandadas('pedir-cuenta').map((c) => c.pedida), [true, false, true])
  assert.equal(t.de(1).cuentaEnMesa, true)
})

test('la llaman desde la mesa: se ve, y al atenderla sólo se apaga lo que se vio', async () => {
  await m.abrirMesa(1, 2, 0)
  const hasta = new Date().toISOString()
  t.de(1).llamada = { motivo: 'mesero', desde: hasta, hasta }
  await m.traerMesas()
  assert.equal(mesa(1).estado, 'llamando')
  await m.atender(1)
  assert.deepEqual(mandadas('atender-mesa'), [{ mesaId: uuid(1), hasta }])
  assert.notEqual(mesa(1).estado, 'llamando')
})

/** Se abrió sola desde un teléfono, y llama. `atiende`: de quién es, si es de alguien. */
async function llamaSola(con, n, atiende = null) {
  const hasta = new Date().toISOString()
  Object.assign(t.de(n), { estado: 'ocupada', personas: 2, ocupadaDesde: hasta, cuentaId: uuid(5000 + ++t.serie), atiende, llamada: { motivo: 'mesero', desde: hasta, hasta } })
  await con.traerMesas()
}

test('atender una que no es de nadie: se queda contigo, y se dice', async () => {
  await llamaSola(m, 1)
  const antes = mesa(1)
  assert.equal(m.MESEROS[antes.mesero].nadie, true)
  await m.atender(1)
  assert.equal(t.de(1).atiende, 'Ana Prueba')
  assert.equal(mesa(1).mesero, 0)
  m.avisarAtendida(antes)
  assert.match(avisos(), /Mesa 1 atendida\s*Ahora la atiendes tú/)
})

test('si la llaman y aún no se abre, sigue sin ser de nadie y no se dice de quién es', async () => {
  const hasta = new Date().toISOString()
  t.de(1).llamada = { motivo: 'mesero', desde: hasta, hasta }
  await m.traerMesas()
  const antes = mesa(1)
  await m.atender(1)
  assert.equal(t.de(1).atiende, null)
  assert.equal(m.MESEROS[mesa(1).mesero].nadie, true)
  assert.equal(m.conQuienQuedo(antes), undefined)
})

test('atender una que ya es de alguien: no cambia de manos, ni se dice nada', async () => {
  await llamaSola(m, 1, 'Beto Prueba')
  const antes = mesa(1)
  await m.atender(1)
  assert.equal(t.de(1).atiende, 'Beto Prueba')
  assert.notEqual(mesa(1).estado, 'llamando')
  assert.equal(m.conQuienQuedo(antes), undefined)
})

test('la toca quien no es mesero: deja de llamar, sigue sin nadie y no se dice de quién es', async () => {
  const { mb } = await otro(DUENA)
  await llamaSola(mb, 1)
  const antes = mesa(1, mb)
  await mb.atender(1)
  assert.equal(t.de(1).atiende, null)
  assert.notEqual(mesa(1, mb).estado, 'llamando')
  mb.avisarAtendida(antes)
  assert.match(avisos(mb), /Mesa 1 atendida/)
  assert.doesNotMatch(avisos(mb), /atiende/)
})

test('dos meseros la tocan a la vez: se queda con uno, y al otro se le dice con quién', async () => {
  await llamaSola(m, 1)
  const antes = mesa(1)
  const { b, mb, usa, vuelve } = await otro()
  const suya = mesa(1, mb)
  assert.equal(mb.MESEROS[suya.mesero].nadie, true)
  vuelve()
  const una = m.atender(1)
  usa()
  const dos = mb.atender(1)
  await Promise.all([una, dos])
  await mb.traerMesas()
  const gano = t.de(1).atiende
  assert.ok(['Ana Prueba', 'Beto Prueba'].includes(gano))
  assert.equal(mb.MESEROS[mesa(1, mb).mesero].nombre, gano)
  const dice = { 'Ana Prueba': ['Ahora la atiendes tú', 'Ya la atiende Ana'], 'Beto Prueba': ['Ya la atiende Beto', 'Ahora la atiendes tú'] }[gano]
  assert.equal(mb.conQuienQuedo(suya), dice[1])
  vuelve()
  await m.traerMesas()
  assert.equal(m.conQuienQuedo(antes), dice[0])
  assert.deepEqual([mandadas('atender-mesa').length, mandadas('atender-mesa', b).length], [1, 1])
})

test('si ya no está la cuenta que se iba a mover, no sale nada', async () => {
  const e = await fallo(() => m.moverCuenta(1, 2))
  assert.equal(e.codigo, 'YA_NO_ESTA')
  assert.equal(mandadas('cambiar-mesa').length, 0)
})

// ─── Unir y separar ─────────────────────────────────────────────────────────

test('unir: manda la que tiene la cuenta; con tres, la lista va completa; separar las suelta', async () => {
  await m.abrirMesa(2, 2, 0)
  const hecho = await m.unirMesas(1, 2)
  assert.deepEqual([hecho.ok, hecho.principal, hecho.nuevas], [true, 2, [1]])
  assert.deepEqual(mandadas('unir-mesas'), [{ mesas: [uuid(2), uuid(1)] }])
  assert.equal(mesa(1).unidaCon, 2)
  await m.unirMesas(3, 2)
  assert.deepEqual(mesa(3).grupo, [2, 1, 3])
  await m.separarMesas(1)
  assert.deepEqual([1, 2, 3].map((n) => mesa(n).unidaCon), [undefined, undefined, undefined])
  assert.equal(mesa(2).comensales, 2)
})

test('las dos con consumo: se pregunta antes, sin mandar nada', async () => {
  await m.abrirMesa(1, 2, 0)
  await m.abrirMesa(2, 2, 0)
  t.de(1).consumoCentavos = 10_000
  t.de(2).consumoCentavos = 20_000
  await m.traerMesas()
  const hecho = m.unirMesas(1, 2)
  assert.equal(hecho.ok, false)
  assert.ok(hecho.cuentas)
  assert.equal(mandadas('unir-mesas').length, 0)
  const junto = await m.unirMesas(1, 2, { juntarCuentas: true })
  assert.equal(junto.ok, true)
  assert.equal(mandadas('unir-mesas').length, 1)
})

test('deshacer la unión de un par las separa', async () => {
  await m.abrirMesa(1, 2, 0)
  const hecho = await m.unirMesas(1, 2)
  assert.equal(mesa(2).unidaCon, 1)
  await m.deshacerUnion(m.sesion(), hecho.principal, hecho.nuevas[0])
  assert.deepEqual([mesa(2).unidaCon, mesa(1).comensales], [undefined, 2])
})

// ─── Reservas del salón y fuera de servicio ─────────────────────────────────

test('reservar, moverla, cancelarla y regresarla', async () => {
  await m.reservarMesa(1, { hora: '20:30', nombre: 'Fam. Prueba', personas: 4 })
  assert.equal(mesa(1).estado, 'reservada')
  assert.equal(mesa(1).reserva.nombre, 'Fam. Prueba')
  await m.moverReserva(1, 2)
  assert.equal(mesa(1).estado, 'libre')
  const antes = mesa(2)
  await m.liberarMesa(2)
  assert.equal(mandadas('liberar-mesa').length, 0)
  assert.equal(mandadas('cancelar-reserva').length, 1)
  assert.equal(mesa(2).estado, 'libre')
  await m.restaurarReserva(antes)
  assert.equal(mesa(2).reserva.hora, '20:30')
})

test('sentar a quien reservó', async () => {
  await m.reservarMesa(1, { hora: '20:30', nombre: 'Fam. Prueba', personas: 4 })
  await m.abrirMesa(1, 4, mesa(1).mesero)
  assert.equal(mesa(1).comensales, 4)
  assert.equal(t.de(1).reserva, null)
})

test('lo que se queda guardado en el aparato mientras no se sabe no lleva nombres', async () => {
  a.red['reservar-mesa'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(() => m.reservarMesa(1, { hora: '20:30', nombre: 'Fam. Secreta', personas: 4 }))
  assert.match(guardadas(), /reservar-mesa/)
  assert.doesNotMatch(guardadas(), /Secreta/)
})

test('fuera de servicio y de regreso', async () => {
  const antes = mesa(4)
  await m.ponerFuera(4, 'Silla rota')
  assert.equal(mesa(4).estado, 'fuera')
  await m.restaurarMesa(antes, 'fuera')
  assert.equal(mesa(4).estado, 'libre')
})

test('lo que no es de esta pantalla y lo que no se puede deshacer contestan que falta', () => {
  for (const f of ['llamar', 'servirMesa']) assert.throws(() => m[f]({}), (e) => e instanceof m.Todavia, f)
  assert.throws(() => m.restaurarMesa({ ...mesa(1), estado: 'comiendo', comensales: 2 }, 'libre'), (e) => e instanceof m.Todavia)
})

// ─── El mapa ────────────────────────────────────────────────────────────────

const enElMapa = (n, con = m) => con.mapa.mapa().mesas.find((x) => x.n === n)
async function comoDuena() {
  await entra(m, DUENA)
  m.mapa.empezarAEditar()
  await pasan()
}

test('mover una mesa: se ve ya, se manda sólo ella, y el otro aparato la ve ahí', async () => {
  await comoDuena()
  assert.equal(m.mapa.correrMesa(4, 0, 10).ok, true)
  assert.equal(enElMapa(4).y, 25)
  assert.equal(mesa(4).y, 25)
  await pasan()
  const [cuerpo] = mandadas('guardar-mapa')
  assert.equal(cuerpo.version, 'v1')
  assert.deepEqual(Object.keys(cuerpo).sort(), ['mesas', 'version'])
  assert.deepEqual(cuerpo.mesas.map((x) => x.numero), [4])
  assert.equal(m.mapa.mapa().guardado, true)
  const { mb } = await otro()
  assert.equal(mesa(4, mb).y, 25)
})

test('lo que se mueve mientras se guarda va junto en el siguiente, sin perderse', async () => {
  await comoDuena()
  let sigue
  a.red['guardar-mapa'] = { espera: new Promise((r) => (sigue = r)) }
  m.mapa.correrMesa(4, 0, 10)
  await pasan()
  m.mapa.correrMesa(4, 0, 10)
  m.mapa.correrMesa(3, 0, 10)
  a.red = {}
  sigue()
  await pasan(80)
  assert.deepEqual(mandadas('guardar-mapa').map((c) => c.mesas.map((x) => [x.numero, x.acomodo.y])), [[[4, 25]], [[3, 25], [4, 35]]])
  assert.deepEqual([t.de(3).acomodo.y, t.de(4).acomodo.y], [25, 35])
})

test('añadir, deshacer y rehacer: cada paso queda en el servidor', async () => {
  await comoDuena()
  m.mapa.anadirMesa(SALA)
  await pasan(60)
  assert.equal(t.mesas.length, 5)
  assert.equal(m.sesion().mesas.length, 5)
  m.mapa.deshacer()
  await pasan(60)
  assert.equal(t.mesas.length, 4)
  m.mapa.rehacer()
  await pasan(60)
  assert.equal(t.mesas.length, 5)
})

test('un piso y su sección se crean y se van', async () => {
  await comoDuena()
  assert.equal(m.mapa.pisoNuevo().ok, true)
  await pasan(60)
  assert.deepEqual([t.pisos.length, t.zonas.length], [2, 2])
  const suya = t.zonas.find((z) => z.pisoId !== PISO)
  assert.equal(m.mapa.nombrarSeccion(suya.id, 'Terraza').ok, true)
  await pasan(60)
  assert.equal(t.zonas.find((z) => z.id === suya.id).nombre, 'Terraza')
  assert.equal(m.mapa.quitarSeccion(suya.id).ok, true)
  await pasan(60)
  assert.equal(t.zonas.length, 1)
})

test('cuando se acaba de guardar, lo dibujado no brinca', async () => {
  await comoDuena()
  m.mapa.seccionNueva(PISO)
  const antes = JSON.stringify([m.mapa.mapa().pestanas, m.mapa.mapa().secciones])
  await pasan(80)
  assert.equal(t.zonas.length, 2)
  assert.equal(JSON.stringify([m.mapa.mapa().pestanas, m.mapa.mapa().secciones]), antes)
})

test('otro aparato cambió el mapa: quedan los dos cambios', async () => {
  await comoDuena()
  t.mesas[0].acomodo.y = 30
  t.version++
  m.mapa.correrMesa(4, 0, 10)
  await pasan(80)
  assert.deepEqual([t.de(1).acomodo.y, t.de(4).acomodo.y], [30, 25])
  assert.equal(enElMapa(1).y, 30)
})

test('el servidor dice que no: la mesa regresa y ya no hay nada que deshacer', async () => {
  await comoDuena()
  Object.assign(t.de(4), { cuentaId: uuid(66), estado: 'ocupada', personas: 2 })
  assert.equal(m.mapa.quitarMesa(4).ok, true)
  assert.equal(enElMapa(4), undefined)
  await pasan(80)
  assert.ok(enElMapa(4))
  assert.equal(m.mapa.mapa().puedeDeshacer, false)
  assert.equal(m.mapa.mapa().guardado, true)
})

test('sin red se sigue viendo lo movido, dice que no se guardó, y se manda solo al volver', async () => {
  await comoDuena()
  a.red['guardar-mapa'] = 'noLlega'
  m.mapa.correrMesa(4, 0, 10)
  await pasan(60)
  assert.equal(m.mapa.mapa().guardado, false)
  assert.equal(enElMapa(4).y, 25)
  a.red = {}
  await m.traerMesas()
  await pasan(80)
  assert.equal(m.mapa.mapa().guardado, true)
  assert.equal(t.de(4).acomodo.y, 25)
})

test('se perdió la respuesta al guardar: no se manda dos veces', async () => {
  await comoDuena()
  a.red['guardar-mapa'] = 'pierde'
  m.mapa.anadirMesa(SALA)
  await pasan(80)
  assert.equal(t.mesas.length, 5)
  assert.equal(mandadas('guardar-mapa').length, 1)
  assert.equal(m.mapa.mapa().guardado, true)
})

test('a quien no es de la dirección se le dice antes de que mueva algo', async () => {
  m.mapa.empezarAEditar()
  await pasan()
  const hecho = m.mapa.correrMesa(4, 0, 10)
  assert.equal(hecho.ok, false)
  assert.equal(enElMapa(4).y, 15)
  assert.equal(mandadas('guardar-mapa').length, 0)
})

test('mientras alguien edita, abrir una mesa en otro aparato se ve y no le estorba', async () => {
  await comoDuena()
  a.red['guardar-mapa'] = 'noLlega'
  m.mapa.correrMesa(4, 0, 10)
  await pasan(60)
  Object.assign(t.de(1), { cuentaId: uuid(67), estado: 'ocupada', personas: 3, atiende: 'Beto Prueba' })
  await m.traerMesas()
  assert.equal(mesa(1).comensales, 3)
  assert.equal(enElMapa(4).y, 25)
})

test('recargar pinta el mismo mapa antes de que conteste el servidor', async () => {
  const antes = m.sesion().mesas.map(({ id, x, y, zona }) => [id, x, y, zona])
  a.red.mesas = 'noLlega'
  m = await pantalla.abrir(a)
  await pasan()
  assert.deepEqual(m.sesion().mesas.map(({ id, x, y, zona }) => [id, x, y, zona]), antes)
})

// ─── Recargar a media orden ──────────────────────────────────────────────────

/** Ana atiende la 3 en Orden. Mientras recarga, pasa `mientras`; el servidor contesta cuando se le pide. */
async function recargaEnLaTres(mientras = () => {}) {
  await m.abrirMesa(3, 2, 0)
  m.ponerRuta('orden')
  m.elegirMesa(3)
  await pasan()
  mientras()
  a.red.mesas = 'noLlega'
  m = await pantalla.abrir(a)
  m.ponerRuta('orden')
  await pasan()
  const alLlegar = m.sesion().mesa
  a.red = {}
  await m.traerMesas()
  await pasan()
  return alLlegar
}
const avisos = (con = m) => texto(con.pintaAvisos())

test('recargar a media orden regresa a la mesa que se atendía, desde antes de que conteste el servidor', async () => {
  assert.equal(await recargaEnLaTres(), 3)
  assert.equal(m.sesion().mesa, 3)
  assert.equal(m.rutaActual(), 'orden')
  assert.doesNotMatch(avisos(), /[Mm]esa 3/)
})

test('si mientras tanto cerraron su cuenta, lo dice y lleva al mapa', async () => {
  await recargaEnLaTres(() => Object.assign(t.de(3), { estado: 'limpieza', cuentaId: null, atiende: null, personas: 0 }))
  assert.match(avisos(), /La cuenta de la mesa 3 ya se cerró/)
  assert.equal(m.rutaActual(), 'mesas')
})

test('si ya hay otra gente en esa mesa, no se le anota a ella', async () => {
  await recargaEnLaTres(() => Object.assign(t.de(3), { cuentaId: uuid(7777) }))
  assert.match(avisos(), /La cuenta de la mesa 3 ya se cerró/)
  assert.equal(m.rutaActual(), 'mesas')
})

test('si la pasaron a otra persona, dice a quién y lleva al mapa', async () => {
  await recargaEnLaTres(() => Object.assign(t.de(3), { atiende: 'Beto Prueba' }))
  assert.match(avisos(), /Ahora la mesa 3 la atiende Beto Prueba/)
  assert.equal(m.rutaActual(), 'mesas')
})

test('si cambiaron a su gente de mesa, dice a cuál', async () => {
  await recargaEnLaTres(() => {
    Object.assign(t.de(4), { estado: 'esperando_orden', cuentaId: t.de(3).cuentaId, atiende: 'Ana Prueba', personas: 2 })
    Object.assign(t.de(3), { estado: 'limpieza', cuentaId: null, atiende: null, personas: 0 })
  })
  assert.match(avisos(), /La gente de la mesa 3 ahora está en la mesa 4/)
  assert.equal(m.rutaActual(), 'mesas')
})

test('si quien ayuda recarga en la mesa de otra persona, ahí sigue; y quien entra después no la hereda', async () => {
  await recargaEnLaTres(() => {})
  Object.assign(t.de(3), { atiende: 'Beto Prueba' })
  await m.traerMesas()
  m.elegirMesa(1)
  m.elegirMesa(3)
  await pasan()
  m = await pantalla.abrir(a)
  m.ponerRuta('orden')
  await m.traerMesas()
  await pasan()
  assert.equal(m.sesion().mesa, 3)
  assert.equal(m.rutaActual(), 'orden')
  await m.salir()
  await pasan()
  await entra(m, BETO)
  assert.equal(m.sesion().mesa, 1)
})

test('recargar mientras se toma un pedido para llevar va a su lista, no a la mesa de antes', async () => {
  await m.abrirMesa(3, 2, 0)
  m.elegirMesa(3)
  await pasan()
  m.ponerRuta('orden')
  m.elegirMesa(m.bolsaNumero({ numero: 12 }))
  await pasan()
  a.red.mesas = 'noLlega'
  globalThis.location = { pathname: '/morphiqpos/orden' }
  try {
    m = await pantalla.abrir(a)
  } finally {
    delete globalThis.location
  }
  assert.equal(m.rutaActual(), 'para-llevar')
  await pasan()
  assert.equal(m.sesion().mesa, 1)
})

// ─── Nada se da por hecho ───────────────────────────────────────────────────

test('mientras llegan las mesas, Orden y Cobrar lo dicen: no que falta ponerlas', async () => {
  const caja = aparato('Caja', srv)
  caja.red = { mesas: 'noLlega' }
  const otra = await pantalla.abrir(caja)
  otra.entrar((await otra.puerta.probarPin(DUENA)).persona)
  otra.asentar()
  const dice = () => texto(otra.pintaSinMesas())
  assert.match(dice(), /Trayendo las mesas/)
  assert.doesNotMatch(dice(), /Todavía no hay mesas|Añade la primera/)
  otra.noHayMesas('Tu puesto no ve las mesas.')
  assert.match(dice(), /Tu puesto no ve las mesas\./)
  assert.doesNotMatch(dice(), /Todavía no hay mesas|Añade la primera/)
  // Ya contestó, y de verdad no hay ninguna.
  caja.red = {}
  t.mesas = []
  await otra.traerMesas()
  assert.match(dice(), /Todavía no hay mesas Añade la primera en el mapa de mesas\. Abrir el mapa/)
})

test('abrir llega tarde: se dice, y abrirla otra vez más tarde sí la abre', async () => {
  let suelta
  a.red = { 'abrir-mesa': { tarde: new Promise((r) => (suelta = r)) } }
  await fallo(() => m.abrirMesa(1, 2, 0))
  a.red = {}
  suelta()
  await pasan()
  await m.revisar()
  assert.notEqual(mesa(1).estado, 'libre')
  await m.liberarMesa(1)
  assert.equal(mesa(1).estado, 'libre')
  await m.abrirMesa(1, 2, 0)
  assert.notEqual(mesa(1).estado, 'libre')
})
test('abrir a nombre de alguien que no se sabe quién es no la abre a nombre de quien entró', async () => {
  // Se sabe que hay un Beto porque atiende la 3; quién es, todavía no.
  Object.assign(t.de(3), { cuentaId: uuid(83), estado: 'ocupada', personas: 2, atiende: 'Beto Prueba' })
  const b = aparato('Tableta', srv)
  b.red = { equipo: 'noLlega' }
  const mb = await pantalla.abrir(b)
  await entra(mb, ANA)
  assert.equal((await fallo(() => mb.abrirMesa(1, 2, lugarDe('Beto Prueba', mb)))).codigo, 'SIN_EQUIPO')
  assert.equal(t.de(1).cuentaId, null)
})
test('a nombre de quién está una reserva no se queda en el aparato', async () => {
  await m.reservarMesa(2, { hora: '20:00', nombre: 'Nombre de prueba', personas: 2 })
  await m.traerMesas()
  assert.equal(mesa(2).reserva.nombre, 'Nombre de prueba')
  assert.doesNotMatch([...a.local.values(), ...a.deLaPestana.values()].join(), /Nombre de prueba/)
})
test('dos con cuenta: sin el sí no se juntan, y con el sí el servidor se entera', async () => {
  for (const n of [1, 2]) Object.assign(t.de(n), { cuentaId: uuid(80 + n), estado: 'ocupada', personas: 2, consumoCentavos: 10_000, atiende: 'Ana Prueba' })
  await m.traerMesas()
  assert.ok((await m.unirMesas(1, 2)).cuentas)
  assert.equal(mandadas('unir-mesas').length, 0)
  assert.equal((await m.unirMesas(1, 2, { juntarCuentas: true })).ok, true)
  assert.equal(mandadas('unir-mesas')[0].juntarCuentas, true)
})
test('una con sólo lo invitado también es cuenta: el servidor pide el sí y se pregunta', async () => {
  for (const n of [1, 2]) Object.assign(t.de(n), { cuentaId: uuid(80 + n), estado: 'ocupada', personas: 2, consumoCentavos: n === 1 ? 10_000 : 0, conPedido: true, atiende: 'Ana Prueba' })
  await m.traerMesas()
  const pide = await m.unirMesas(1, 2)
  assert.equal(pide.ok, false)
  assert.ok(pide.cuentas)
  assert.equal((await m.unirMesas(1, 2, { juntarCuentas: true })).ok, true)
})

// Configuración → Ventas y cobro contra el servidor: lo que se cambia se guarda allá, junto y una vez; «Guardado» sólo si de verdad quedó;
// el IVA y quién cobra llevan el PIN de administración; y lo que no se pudo guardar no se queda pintado. El servidor es de mentira
// (conexion-cobro-motor.mjs); con el de verdad lo recorre el guion de la entrega.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { AJUSTES, DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'g', quien: 'Gema Prueba', rol: 'gerente' },
  '0906': { id: 'e', quien: 'Eva Prueba', rol: 'administrador' },
}
const [DUENA, GERENTE, ADMIN] = Object.keys(PINES)
const RUTA = 'fijar-ajustes-de-venta'
let pantalla, srv, a, m
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(`${DEL_COBRO}
    export * as vc from '~/site/ventas'
    export { abrirVentas } from '~/site/datos/ventas-vivas'
    import VentasYCobro from '~/routes/ventas-y-cobro'
    export const enVentas = () => renderToStaticMarkup(createElement(VentasYCobro))`)
})
after(() => pantalla.cerrar())
async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  return con
}
beforeEach(async () => {
  srv = servidorQueCobra({ ...PINES })
  a = aparato('Oficina', srv)
  m = await abre(a, DUENA)
  await m.traerVenta()
})
const cuerpos = (de = a) => de.mandadas(RUTA).map((x) => x.cuerpo)
const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms))

test('mientras no contesta el servidor no se enseña nada inventado; luego, lo suyo', async () => {
  const con = await abre(aparato('Otra', srv), DUENA)
  assert.equal(con.vc.ventasVivas(), null)
  assert.match(con.enVentas(), /aria-label="Cargando"/)
  srv.ajustes.cuentasAbiertas = 4
  srv.ajustes.propina.puesta = 15
  await con.traerVenta()
  const v = con.vc.ventasVivas()
  assert.equal(v.propina.puesta, 15)
  assert.equal(v.cuentasAbiertas, 4)
  assert.match(texto(con.enVentas()), /la propina sale en 15/)
})

test('lo que se toca seguido va en un solo envío, y sólo lo que cambió', async () => {
  const primero = m.vc.ponerPropina(10)
  m.vc.ponerForma('transferencia', false)
  const ultimo = m.vc.ponerTope('mesero', 2000)
  assert.equal(m.vc.ventasVivas().propina.puesta, 10, 'se ve al instante')
  assert.deepEqual([await primero.va, await ultimo.va], [false, true], 'se guardó con lo último')
  assert.deepEqual(cuerpos(), [{ formasDePago: ['efectivo', 'tarjeta'], propina: { puesta: 10 }, descuentos: { topes: { mesero: { puntosBase: 2000, centavos: null } } } }])
  assert.equal(srv.ajustes.propina.puesta, 10)
  assert.equal(srv.ajustes.propina.elige, 'cliente')
  assert.equal(a.local.get('morphiqpos-ventas'), undefined, 'no se guarda en el aparato')
})

test('tocar algo y regresarlo antes de que salga no manda nada', async () => {
  m.vc.ponerAlDividir('platillos')
  assert.equal(await m.vc.ponerAlDividir('iguales').va, true)
  assert.deepEqual(cuerpos(), [])
})

test('«Deshacer» regresa el último cambio, también en el servidor', async () => {
  await m.vc.ponerPropina(20).va
  assert.equal(m.vc.ventasVivas().puedeDeshacer, true)
  await m.vc.deshacerVentas().va
  assert.equal(srv.ajustes.propina.puesta, AJUSTES.propina.puesta)
  assert.equal(m.vc.ventasVivas().puedeDeshacer, false)
})

test('el IVA va con el PIN de administración: con otro no cambia nada; con el suyo, y se puede deshacer con PIN', async () => {
  const iva = { puntosBase: 800, incluido: false }
  for (const malo of [GERENTE, '0999']) {
    const r = await m.vc.ponerIva(iva, malo)
    assert.equal(r.ok, false)
    assert.match(r.porque, /administración/)
    assert.deepEqual(m.vc.ventasVivas().iva, AJUSTES.iva)
  }
  assert.deepEqual(srv.ajustes.iva, AJUSTES.iva)
  assert.equal((await m.vc.ponerIva(iva, ADMIN)).ok, true)
  assert.deepEqual(srv.ajustes.iva, iva)
  assert.deepEqual(m.vc.ventasVivas().iva, iva)
  assert.equal(m.vc.ventasVivas().deshacerPidePin, true)
  assert.equal(m.vc.deshacerVentas().ok, false)
  assert.equal((await m.vc.deshacerVentasConPin(DUENA)).ok, true)
  assert.deepEqual(srv.ajustes.iva, AJUSTES.iva)
  // El PIN viaja con lo que se pide y no se queda en el aparato.
  assert.doesNotMatch(JSON.stringify([...a.local, ...a.deLaPestana]), new RegExp(`${ADMIN}|${GERENTE}`))
})

test('quién cobra también lleva PIN, y no se lleva entre las patas lo que está por salir', async () => {
  const va = m.vc.ponerPropina(10)
  assert.equal((await m.vc.ponerQuienCobra('caja', DUENA)).ok, true)
  assert.equal(m.vc.ventasVivas().cobran, 'caja')
  assert.equal(m.vc.ventasVivas().propina.puesta, 10)
  await va.va
  assert.equal(srv.ajustes.cobran, 'caja')
  assert.equal(srv.ajustes.propina.puesta, 10)
})

test('sin red se ve, se dice que no se guardó y se puede reintentar; al salir de la pantalla vuelve lo del servidor', async () => {
  const salir = m.abrirVentas()
  a.red.todo = 'noLlega'
  await assert.rejects(m.vc.ponerPropina(20).va)
  assert.equal(m.vc.ventasVivas().guardado, false)
  assert.equal(m.vc.ventasVivas().propina.puesta, 20)
  assert.match(texto(m.enVentas()), /No se guardó Reintentar/)
  a.red.todo = undefined
  assert.equal(await m.vc.reintentarGuardarVentas().va, true)
  assert.equal(srv.ajustes.propina.puesta, 20)
  assert.equal(m.vc.ventasVivas().guardado, true)
  a.red.todo = 'noLlega'
  await assert.rejects(m.vc.ponerPropina(10).va)
  salir()
  assert.equal(m.vc.ventasVivas().propina.puesta, 20)
  assert.equal(m.vc.ventasVivas().guardado, true)
})

test('si falla cuando ya se salieron de la pantalla, Cobrar no se queda con lo que nunca se guardó', async () => {
  const salir = m.abrirVentas()
  a.red.todo = 'noLlega'
  const { va } = m.vc.ponerPropina(20)
  salir()
  await assert.rejects(va)
  assert.equal(m.vc.ventasVivas().propina.puesta, AJUSTES.propina.puesta)
  assert.equal(m.vc.ventasVivas().guardado, true)
})

test('se pierde la respuesta: se pregunta, y se guarda una sola vez', async () => {
  a.red[RUTA] = 'pierde'
  assert.equal(await m.vc.ponerPropina(20).va, true)
  assert.equal(a.mandadas(RUTA).length, 1)
  assert.equal(srv.ajustes.propina.puesta, 20)
  assert.equal(m.vc.ventasVivas().guardado, true)
})

test('si el servidor dice que no, vuelve a verse lo que de verdad hay', async () => {
  srv.pines[DUENA].rol = 'gerente'
  await assert.rejects(m.vc.ponerForma('tarjeta', false).va, /permiso/)
  assert.deepEqual(m.vc.ventasVivas().formasDePago, AJUSTES.formasDePago)
  assert.equal(m.vc.ventasVivas().guardado, true)
  srv.pines[DUENA].rol = 'dueno'
})

test('lo que cambia otra persona se ve, y no se pisa: cada quien manda sólo lo suyo', async () => {
  const va = m.vc.ponerPropina(20)
  srv.ajustes.alDividir = 'platillos'
  await m.traerVenta()
  assert.equal(m.vc.ventasVivas().propina.puesta, 20, 'lo que llega no pisa lo que se está cambiando')
  await va.va
  assert.deepEqual(cuerpos().at(-1), { propina: { puesta: 20 } })
  assert.equal(srv.ajustes.alDividir, 'platillos')
  assert.equal(m.vc.ventasVivas().alDividir, 'platillos')
})

test('lo que dejó a medias una persona no sale con la sesión de otra', async () => {
  const va = m.vc.ponerPropina(20)
  m.salir()
  m.entrar((await m.puerta.probarPin(ADMIN)).persona)
  m.asentar()
  assert.equal(await va.va, false)
  await pausa(50)
  assert.deepEqual(cuerpos(), [])
  await m.traerVenta()
  assert.equal(m.vc.ventasVivas().propina.puesta, AJUSTES.propina.puesta)
})

test('anotar billetes se guarda en el servidor, y al recargar sigue como se dejó', async () => {
  assert.equal(m.vc.ponerBilletes(true).ok, true)
  assert.equal(m.vc.ventasVivas().anotarBilletes, true)
  await pausa(700)
  assert.deepEqual(cuerpos(), [{ anotarBilletes: true }])
  assert.equal(srv.ajustes.anotarBilletes, true)
  await m.traerVenta()
  assert.equal(m.vc.ventasVivas().anotarBilletes, true)
})

test('cobro con terminal nace apagado, y se prende y se apaga en el servidor', async () => {
  srv.ajustes.cobroConTerminal = undefined
  await m.traerVenta()
  assert.equal(m.vc.ventasVivas().cobroConTerminal, false)
  for (const aparte of [true, false]) {
    assert.equal(m.vc.ponerTerminalAparte(aparte).ok, true)
    await pausa(700)
    assert.equal(srv.ajustes.cobroConTerminal, aparte)
    await m.traerVenta()
    assert.equal(m.vc.ventasVivas().cobroConTerminal, aparte)
  }
  assert.deepEqual(cuerpos(), [{ cobroConTerminal: true }, { cobroConTerminal: false }])
})

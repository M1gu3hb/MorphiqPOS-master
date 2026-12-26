// Los pedidos para llevar contra el servidor, de principio a fin (cobrarlos es otra entrega): la bolsa se abre una vez aunque se pierda la
// respuesta, cada quien ve las mismas, y ni el nombre ni el teléfono se quedan en el aparato. Servidor de mentira: conexion-orden-motor.mjs.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando, DE_LA_ORDEN, dichoEn, servidorConCuentas } from './conexion-orden-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' } }
const [DUENA, MESERO] = Object.keys(PINES)
let pantalla, srv, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`${DE_LA_ORDEN}
    export { enCarta } from '~/site/carta'
    export { traerCarta } from '~/site/datos/carta-viva'`)),
)
after(() => pantalla.cerrar())
beforeEach(async () => {
  srv = servidorConCuentas({ ...PINES })
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  const { persona } = await m.puerta.probarPin(MESERO)
  m.entrar(persona)
  m.asentar()
  m.ponerRuta('para-llevar')
  await m.traerPedidos()
})

// Son las 14:00 en el negocio (20:00 UTC).
const DATOS = { nombre: 'Rosa Prueba', telefono: '55 5010 0127', para: 14 * 60 + 25 }
const abre = async (datos = DATOS, gesto = 'bolsa-1') => {
  const p = await m.repisa.abrirBolsaNueva(gesto, datos)
  m.repisa.atender(p)
  return p
}
const bolsas = () => m.repisa.pedidosConSuCuenta(m.sesion())
const guardado = async () => {
  await cuando(() => !m.hayPorGuardar(), 'guardarlo todo')
  await m.traerPedidos()
}
const mandada = async () => {
  const p = await abre()
  const n = m.paraLlevar.cuentaDe(p)
  m.agregar(n, 'p-sopa', {})
  m.agregar(n, 'p-refresco', {}, 2)
  m.enviarACocina(n)
  await guardado()
  return { p: bolsas().find((x) => x.id === p.id), n }
}
const guardadoEnElAparato = () => [...a.local.values(), ...a.deLaPestana.values()].join()
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)

test('abre la bolsa con el número del servidor y se atiende como una mesa', async () => {
  const p = await abre()
  assert.deepEqual(a.mandadas('abrir-para-llevar')[0].cuerpo, { nombre: 'Rosa Prueba', telefono: '55 5010 0127', prometida: '14:25' })
  assert.deepEqual([p.numero, p.nombre, m.paraLlevar.horaDe(p.para), p.lineas], [1, 'Rosa Prueba', '14:25', []])
  const n = m.paraLlevar.cuentaDe(p)
  assert.equal(m.sesion().mesa, n)
  m.agregar(n, 'p-sopa', {})
  await guardado()
  assert.deepEqual(srv.vivos(p.id).map((r) => r.nombre), ['Sopa de fideo'])
  assert.equal(m.sesion().mesa, n, 'llegan las mesas y las bolsas, y sigue en la suya')
  await m.traerMesas()
  assert.equal(m.sesion().mesa, n)
  assert.equal(m.lineasDe(m.sesion(), n).length, 1)
})

test('en el aparato no queda ni el nombre ni el teléfono, tampoco con la respuesta perdida', async () => {
  a.red = { 'abrir-para-llevar': 'pierde', intento: 'noLlega' }
  assert.equal((await fallo(abre())).name, 'NoSeSabe')
  assert.ok(a.local.get('morphiqpos-intentos'))
  assert.doesNotMatch(guardadoEnElAparato(), /Rosa|5010/)
  a.red = {}
  // Se toca otra vez: es la misma bolsa.
  assert.equal((await abre()).numero, 1)
  assert.equal(srv.veces['abrir-para-llevar'], 1)
  assert.equal(bolsas().length, 1)
  assert.doesNotMatch(guardadoEnElAparato(), /Rosa|5010/)
})

test('doble toque es una bolsa; otra bolsa es otra', async () => {
  await Promise.all([abre(), abre()])
  assert.equal(bolsas().length, 1)
  await abre({ nombre: '', para: 14 * 60 + 40 }, 'bolsa-2')
  assert.deepEqual(bolsas().map((p) => [p.numero, p.nombre]), [[1, 'Rosa Prueba'], [2, '']])
  assert.deepEqual(a.mandadas('abrir-para-llevar').at(-1).cuerpo, { nombre: null, telefono: null, prometida: '14:40' })
})

test('se manda, cocina la termina y queda lista en la repisa', async () => {
  const { p, n } = await mandada()
  assert.deepEqual(p.lineas.map((l) => [l.platillo, l.cantidad, l.lista, l.sinMandar]), [['p-sopa', 1, false, undefined], ['p-refresco', 2, false, undefined]])
  assert.equal(p.total, 167.5)
  srv.pasan(8)
  srv.cocinar(p.id, 1, 'listo')
  srv.pasan(4)
  await m.traerCocina()
  await m.traerPedidos()
  const [lista] = bolsas()
  assert.ok(m.paraLlevar.estaLista(lista))
  assert.equal(lista.desde, 14 * 60 + 8)
  assert.equal(m.paraLlevar.MINUTO_AHORA, 14 * 60 + 12)
  assert.equal(m.paraLlevar.cuentaDe(lista), n)
})

test('corregir manda sólo lo que cambió', async () => {
  const p = await abre()
  await m.repisa.corregirBolsa(p, { nombre: 'Rosa Prueba', telefono: undefined, para: 15 * 60 })
  assert.deepEqual(a.mandadas('cambiar-para-llevar')[0].cuerpo, { cuentaId: p.id, telefono: null, prometida: '15:00' })
  assert.deepEqual([bolsas()[0].telefono, bolsas()[0].para], [undefined, 15 * 60])
  await m.repisa.corregirBolsa(bolsas()[0], { nombre: 'Rosa Prueba', telefono: undefined, para: 15 * 60 })
  assert.equal(a.mandadas('cambiar-para-llevar').length, 1)
})

test('sin cobrar no se entrega; cobrada sí, y sale de la repisa cuando acaba su gesto', async () => {
  const { p } = await mandada()
  srv.cocinar(p.id, 1, 'listo')
  await m.traerPedidos()
  const e = await fallo(m.repisa.entregarBolsa(p))
  assert.match(e.detalle, /Falta cobrarlo/)
  assert.equal(bolsas().length, 1)
  const c = srv.cuentas.get(p.id)
  c.estado = 'pagada'
  c.pagos = [{ metodo: 'efectivo', montoCentavos: 16_750, propinaCentavos: 1000, devuelto: false }]
  await m.traerPedidos()
  assert.deepEqual([bolsas()[0].pagado, bolsas()[0].propina, bolsas()[0].total], ['Efectivo', 10, 167.5])
  const quitar = await m.repisa.entregarBolsa(bolsas()[0])
  assert.equal(bolsas().length, 1, 'se queda mientras se va')
  quitar()
  assert.equal(bolsas().length, 0)
})

test('cancelar: sin mandar no pide PIN; ya en cocina, uno solo para toda la bolsa', async () => {
  const vacia = await abre()
  m.agregar(m.paraLlevar.cuentaDe(vacia), 'p-sopa', {})
  await guardado()
  const libre = async (hacer) => (await hacer(), true)
  ;(await m.repisa.cancelarBolsa(vacia, libre, 'Ya no lo quiso'))()
  assert.equal(bolsas().length, 0)

  const p = await abre(DATOS, 'bolsa-2')
  const n = m.paraLlevar.cuentaDe(p)
  m.agregar(n, 'p-sopa', {})
  m.agregar(n, 'p-refresco', {})
  m.enviarACocina(n)
  await guardado()
  assert.equal((await fallo(m.repisa.cancelarBolsa(p, libre, 'Ya no lo quiso'))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  assert.equal(bolsas().length, 1)
  ;(await m.repisa.cancelarBolsa(p, async (hacer) => (await m.conPin(DUENA, hacer), true), 'Ya no lo quiso'))()
  assert.equal(bolsas().length, 0)
  assert.equal(srv.cuentas.get(p.id).estado, 'cancelada')
  assert.deepEqual(srv.cuentas.get(p.id).renglones.map((r) => r.cancelado?.motivo), ['Ya no lo quiso', 'Ya no lo quiso'])
  assert.notEqual(m.sesion().mesa, n, 'ya no se está en una cuenta que no existe')
})

test('la de ayer con el mismo número no se confunde con la de hoy', async () => {
  const hoy = await abre()
  srv.abrirCuenta({ deOtroDia: true, paraLlevar: { numero: 1, nombre: 'Ayer Prueba', telefono: null, prometida: null } })
  await m.traerPedidos()
  const [una, otra] = [bolsas().find((p) => p.id === hoy.id), bolsas().find((p) => p.id !== hoy.id)]
  assert.equal(otra.deAyer, true)
  assert.notEqual(m.paraLlevar.cuentaDe(una), m.paraLlevar.cuentaDe(otra))
  assert.equal(m.paraLlevar.cuentaDe(una), m.paraLlevar.cuentaDe(hoy))
  assert.equal(m.paraLlevar.bolsaDe(m.paraLlevar.cuentaDe(otra)), 1)
})

test('otro aparato la entrega mientras se atiende: se va de aquí y se regresa a las mesas', async () => {
  const { p, n } = await mandada()
  Object.assign(srv.cuentas.get(p.id), { estado: 'pagada' })
  srv.cocinar(p.id, 1, 'entregado')
  await m.traerPedidos()
  assert.equal(bolsas().length, 0)
  assert.notEqual(m.sesion().mesa, n)
  assert.ok(!m.sesion().mesas.some((x) => x.n === n))
  assert.equal(dichoEn(m.avisos()).includes('undefined'), false)
})

for (const [que, red] of [
  ['se perdió la respuesta y al volver se supo que pasó', { 'abrir-para-llevar': 'pierde', intento: 'noLlega' }],
  ['llegó tarde', { 'abrir-para-llevar': 'tarde' }],
]) {
  test(`la bolsa ${que}: tocar otra vez entra a ésa, no abre otra`, async () => {
    let suelta
    const tarde = new Promise((r) => (suelta = r))
    a.red = red['abrir-para-llevar'] === 'tarde' ? { 'abrir-para-llevar': { tarde } } : red
    await fallo(m.repisa.abrirBolsaNueva('g1', DATOS))
    a.red = {}
    suelta()
    await new Promise((r) => setTimeout(r, 30))
    await m.revisar()
    await m.traerPedidos()
    const suya = await m.repisa.abrirBolsaNueva('g1', DATOS)
    assert.equal(srv.numero, 1)
    assert.equal(suya.numero, 1)
    await m.repisa.abrirBolsaNueva('g2', DATOS)
    assert.equal(srv.numero, 2, 'otra bolsa es otro gesto, aunque sea para la misma persona')
  })
}

test('en la bolsa se ofrece lo de para llevar y en la mesa lo de la mesa, también al recargar y sin red', async () => {
  const suya = srv.carta.categorias
  const sin = (id) => ({ categorias: suya.map((c) => ({ ...c, platillos: c.platillos.filter((p) => p.id !== id) })).filter((c) => c.platillos.length) })
  srv.paraLlevar = sin('p-mezcal')
  srv.carta = sin('p-cabrito')
  const ofrece = (donde) => m.enCarta(m.cartaViva(), donde).map((p) => p.id)
  const donde = () => a.mandadas('carta').map((x) => x.cuerpo.donde)
  // Hasta aquí sólo se vio la repisa.
  assert.deepEqual([...new Set(donde())], ['llevar'])
  const n = m.paraLlevar.cuentaDe(await abre())
  m.ponerRuta('orden')
  await m.traerOrdenes()
  await m.traerCarta()
  assert.equal(donde().at(-1), 'llevar')
  await m.traerPedidos()
  m.elegirMesa(1)
  await m.traerOrdenes()
  assert.equal(donde().at(-1), 'orden')
  assert.ok(ofrece('orden').includes('p-mezcal'))
  assert.ok(!ofrece('orden').includes('p-cabrito'))
  // De regreso a la bolsa la suya ya se conoce: se pone de inmediato, aunque no haya red.
  srv.paraLlevar = sin('p-refresco')
  a.red.todo = 'noLlega'
  m.elegirMesa(n)
  assert.ok(ofrece('llevar').includes('p-cabrito'))
  assert.ok(!ofrece('llevar').includes('p-mezcal'))
  a.red = {}
  // Al recargar en una mesa no aparece la de la bolsa.
  m.elegirMesa(1)
  await m.traerOrdenes()
  const otra = await pantalla.abrir(a)
  const { persona } = await otra.puerta.probarPin(MESERO)
  otra.entrar(persona)
  otra.asentar()
  assert.ok(otra.enCarta(otra.cartaViva()).some((p) => p.id === 'p-mezcal'))
})

test('la carta de la mesa que llega tarde no se le pone a la bolsa', async () => {
  const suya = srv.carta
  srv.paraLlevar = { categorias: suya.categorias.map((c) => ({ ...c, platillos: c.platillos.filter((p) => p.id !== 'p-mezcal') })) }
  const n = m.paraLlevar.cuentaDe(await abre())
  m.ponerRuta('orden')
  m.elegirMesa(1)
  let suelta
  a.red.carta = { espera: new Promise((r) => (suelta = r)) }
  const pide = m.traerOrdenes()
  a.red = {}
  m.elegirMesa(n)
  await m.traerCarta()
  suelta()
  await pide.catch(() => undefined)
  assert.ok(!m.enCarta(m.cartaViva(), 'llevar').some((p) => p.id === 'p-mezcal'))
  assert.ok(m.enCarta(m.cartaViva(), 'llevar').some((p) => p.id === 'p-sopa'))
})

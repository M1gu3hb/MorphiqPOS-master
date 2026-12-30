// La tarjeta que se manda a la terminal queda dicha en el servidor: si se apaga la caja a la mitad, el corte la enseña. Avisarlo nunca
// detiene el cobro, y si no llegó se repite con su misma clave. El servidor es de mentira (conexion-cobro-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { AJUSTES, DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor, texto } from './conexion-motor.mjs'
import { cuando } from './conexion-orden-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0905': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
}
const [DUENA, CAJERA, MESERO] = Object.keys(PINES)
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(`${DEL_COBRO}
    import { Hoja } from '~/ui/hoja'
    import { NoSeSabe } from '~/ui/cobro/no-se-sabe'
    export const elPie = (puede) => {
      const de = NoSeSabe({ abierta: true, mesa: 1, monto: 10, puede, alCerrar() {}, alNoPaso() {}, alDejar() {} })
      return renderToStaticMarkup(de.props.pie)
    }
    export { puede } from '~/site/routes'`)
})
after(() => pantalla.cerrar())

async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  await entra(con, pin)
  return con
}
async function entra(con, pin) {
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  con.ponerRuta('cobrar')
  await con.traerCajas()
  await con.traerVenta()
  await con.traerMesas()
  await con.traerPedidos()
  await con.traerOrdenes()
}
/** La mesa 1 debe $608.00. */
const TOTAL = 60_800
async function empieza({ cobran = 'todos', pin = CAJERA } = {}) {
  srv = servidorQueCobra({ ...PINES }, { ...AJUSTES, cobran })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  const pide = (ruta, cuerpo) => {
    const r = srv.mas(ruta, cuerpo, { ...PINES[DUENA], clave: `directo-${ruta}` })
    assert.ok(r.ok, JSON.stringify(r.error))
  }
  pide('guardar-renglones', { cuentaId: cuenta, agregar: [['p-sopa', 2], ['p-filete', 1], ['p-refresco', 3]].map(([productoId, cantidad]) => ({ productoId, cantidad, opciones: productoId === 'p-filete' ? ['o-medio'] : [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false })) })
  pide('enviar-cocina', { cuentaId: cuenta })
  a = aparato('Caja', srv)
  m = await abre(a, pin)
}
beforeEach(() => empieza())

const enTerminal = (con = m) => con.sesion().enTerminal?.[1]?.vuelta
const avisos = () => a.mandadas('tarjeta-en-terminal')
/** Se toca «Cobrar» con tarjeta. Contesta el id de ese cobro. */
async function pasa(con = m, propina = 0) {
  const c = con.cobroDe(con.sesion(), 1, { propina: { modo: 'pct', valor: propina }, partes: 1, modo: 'iguales', reparto: {} })
  await con.tarjeta.pasarTarjeta(con.tomarCobro(con.sesion(), 1, c, 'tarjeta'))
  assert.equal(enTerminal(con).fase, 'recibido', 'la terminal ya la tiene')
  return enTerminal(con).trabajo.id
}
const pasan = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}

test('al mandarla se le dice al servidor, con la misma referencia y el mismo monto de su cobro', async () => {
  const id = await pasa(m, 10)
  await cuando(() => srv.mandadas.length === 1)
  const [{ cuerpo, clave }] = avisos()
  assert.deepEqual(cuerpo, { cuentaId: cuenta, referencia: m.tarjeta.referenciaDe(id), montoCentavos: TOTAL + 6080 })
  assert.notEqual(clave, id, 'es otro comando: no gasta la clave del cobro')
  assert.equal(srv.enLaTerminal().length, 1)
  m.tarjeta.yaPaso(1)
  await cuando(() => srv.entro(cuenta) === TOTAL + 6080)
  assert.equal(a.mandadas('cobrar')[0].cuerpo.pagos[0].referencia, cuerpo.referencia)
  assert.deepEqual(srv.enLaTerminal(), [], 'ya está en su cuenta')
})

test('sin conexión el cobro sigue igual, y al volver se avisa una sola vez', async () => {
  a.red = { 'tarjeta-en-terminal': 'noLlega' }
  await pasa()
  await pasan()
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(enTerminal().fase, 'recibido')
  assert.equal(srv.mandadas.length, 0)
  a.red = {}
  await m.tarjeta.avisarDeLasTarjetas()
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(srv.mandadas.length, 1)
  assert.equal(avisos().length, 1, 'ya se supo: no se repite')
})

test('si se perdió la respuesta se repite con su misma clave: queda escrito una vez', async () => {
  a.red = { 'tarjeta-en-terminal': 'pierde' }
  await pasa()
  await cuando(() => avisos().length === 1)
  await pasan()
  a.red = {}
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(avisos().length, 2)
  assert.equal(new Set(avisos().map((x) => x.clave)).size, 1)
  assert.equal(srv.mandadas.length, 1)
})

test('se recargó antes de que llegara: se avisa al volver', async () => {
  a.red = { 'tarjeta-en-terminal': 'noLlega' }
  const id = await pasa()
  await pasan()
  a.red = {}
  const otra = await pantalla.abrir(a)
  otra.prepararMotor()
  await otra.tarjeta.avisarDeLasTarjetas()
  assert.deepEqual(srv.mandadas.map((x) => x.referencia), [otra.tarjeta.referenciaDe(id)])
  assert.equal(enTerminal(otra).trabajo.id, id, 'y sigue pendiente aquí')
})

test('lo que mandó una persona no sale con la sesión de otra', async () => {
  a.red = { 'tarjeta-en-terminal': 'noLlega' }
  await pasa()
  await pasan()
  a.red = {}
  await entra(m, DUENA)
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(srv.mandadas.length, 0)
  await entra(m, CAJERA)
  await m.tarjeta.avisarDeLasTarjetas()
  assert.deepEqual(srv.mandadas.map((x) => x.quien), ['Caro Prueba'])
})

test('si el servidor dice que no, el cobro no se detiene ni se vuelve a avisar', async () => {
  await empieza({ pin: MESERO })
  srv.ajustes.cobran = 'caja'
  await pasa()
  await cuando(() => avisos().length === 1)
  await pasan()
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(avisos().length, 1)
  assert.equal(enTerminal().fase, 'recibido')
  assert.equal(srv.mandadas.length, 0)
})

test('ya resuelta no se avisa: ni la que pasó ni la que no', async () => {
  a.red = { 'tarjeta-en-terminal': 'noLlega' }
  await pasa()
  await m.tarjeta.dijoQueNoPaso(1)
  a.red = {}
  await m.tarjeta.avisarDeLasTarjetas()
  assert.equal(avisos().length, 0)
  assert.equal(srv.noPasaron.length, 1)
})

test('lo que se guarda en el aparato no lleva nombres', async () => {
  a.red = { 'tarjeta-en-terminal': 'noLlega' }
  await pasa()
  await pasan()
  assert.match(a.local.get('morphiqpos-en-terminal'), /"aviso"/)
  assert.doesNotMatch([...a.local.values()].join(), /Dora|Caro|Memo/)
})

test('«No pasó» sólo le sale a quien puede cobrar', async () => {
  assert.match(texto(m.elPie(true)), /No pasó/)
  assert.doesNotMatch(texto(m.elPie(false)), /No pasó/)
  srv.ajustes.cobran = 'caja'
  await entra(m, MESERO)
  assert.equal(m.puede('mesero', 'cobrar'), false)
  assert.equal(m.puede('caja', 'cobrar'), true)
})

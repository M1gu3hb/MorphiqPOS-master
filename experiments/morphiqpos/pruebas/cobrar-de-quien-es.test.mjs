// De quién es la cuenta que se cobra: el recibo, el ticket que se manda y el aviso de su tarjeta dicen el nombre del cliente que tenía al
// tocar «Cobrar», aunque el servidor suelte la mesa antes de que acabe el dibujo; y nunca el de otro. Cobrar, de verdad y sin navegador;
// el servidor, de mentira (conexion-cobro-motor.mjs).
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando } from './conexion-orden-motor.mjs'
import { conGanchos, piezas } from './pantalla-viva.mjs'

const GERENTE = '0905'
const QUIEN = { id: 'g', quien: 'Gero Prueba', rol: 'gerente' }
const LOLA = { id: 'cli-1', nombre: 'Lola Prueba', telefono: '5550001122' }
const BETO = { id: 'cli-2', nombre: 'Beto Prueba', telefono: '5550003344' }
const enLista = (c) => ({ ...c, termina: null, nota: null, visitas: 7, gastadoCentavos: 0, ultima: null, ultimoPedido: '', mesa: null })

let pantalla, srv, a, m, viva, dicho, alCobrar
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(
    `${DEL_COBRO}
    import { vivir } from 'react'
    export { ponerCliente } from '~/site/sesion'
    export { textoDeTicket } from '~/site/compartir'
    export const abrirCobrar = () => vivir(Cobrar, ['Cobrar', 'ConMesa', 'Cuenta', 'EstadoVuelta'])`,
    {
      react: conGanchos({
        '~/momentos': 'export const momento = () => {}',
        '~/ui/aviso': 'export const avisar = (x) => (globalThis.AVISADO(x), 0)',
        '~/site/prefs': "export * from 'de-verdad'; export const animacionActiva = (cual) => cual === 'cobro'",
      }),
    },
  )
})
after(() => pantalla.cerrar())

let serie = 0
const pide = (ruta, cuerpo) => assert.ok(srv.mas(ruta, cuerpo, { ...QUIEN, clave: `directo-${++serie}` }).ok)
beforeEach(async () => {
  dicho = []
  globalThis.AVISADO = (x) => dicho.push(x.titulo)
  alCobrar = () => {}
  srv = servidorQueCobra({ [GERENTE]: QUIEN })
  srv.abreCaja('Caja')
  const { ver, hacen } = srv
  srv.ver = (id, quien) => ({ ...ver(id, quien), clienteId: srv.cuentas.get(id).clienteId ?? null })
  srv.leen.cuenta = ({ cuentaId }, quien) => srv.ver(cuentaId, quien)
  srv.leen.clientes = ({ cliente }) => ({ clientes: [LOLA, BETO].filter((c) => !cliente || c.id === cliente).map(enLista), siguiente: null, faltanCifras: false })
  hacen['cliente-de-la-cuenta'] = ['cuenta.poner_cliente', ({ cuentaId, clienteId }, quien) => ((srv.cuentas.get(cuentaId).clienteId = clienteId), srv.ver(cuentaId, quien))]
  const [comando, cobrar] = hacen.cobrar
  hacen.cobrar = [comando, (cuerpo, quien) => {
    alCobrar(cuerpo)
    const r = cobrar(cuerpo, quien)
    return r.cuenta.clienteId ? { ...r, tarjeta: { cuanto: 1, gano: [{ nombre: 'Mezcal espadín' }], avance: { como: 'visitas' } } } : r
  }]
  for (const { cuentaId } of srv.mesas.filter((x) => x.cuentaId)) {
    pide('guardar-renglones', { cuentaId, agregar: [{ productoId: 'p-sopa', cantidad: 2, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
    pide('enviar-cocina', { cuentaId })
  }
  a = aparato('Caja', srv)
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(GERENTE)).persona)
  m.asentar()
  m.ponerRuta('cobrar')
  for (const trae of [m.traerVenta, m.traerMesas, m.traerCajas, m.traerOrdenes]) await trae()
})
afterEach(() => viva?.salir())

const alDia = async () => (await m.traerMesas(), await m.traerOrdenes())
const elRecibo = () => piezas(viva.arbol()).find((e) => e.props.recibo?.ticket)?.props.recibo
/** Cobra esa mesa de un toque. `antes`: lo que pasa después de abrirla y antes de tocar «Cobrar». */
async function cobra(mesa, antes = () => {}) {
  viva?.salir()
  m.elegirMesa(mesa)
  viva = m.abrirCobrar()
  const pieza = (f) => piezas(viva.arbol()).find(f)
  await cuando(() => pieza((e) => e.props.etiqueta === 'Forma de pago'))
  await antes()
  const { cuentaId } = srv.mesas[mesa - 1]
  pieza((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar('tarjeta')
  pieza((e) => e.type?.name === 'BotonLiquido' && e.props.className?.includes('w-full')).props.onClick()
  await cuando(() => srv.cuentas.get(cuentaId).estado === 'pagada')
  // El servidor ya soltó la mesa, y aquí se sabe antes de que acabe el dibujo.
  await alDia()
  assert.equal(elRecibo(), undefined, 'el dibujo del cobro sigue')
  assert.equal(m.sesion().cuentas?.[mesa], undefined, 'la mesa ya no tiene cuenta')
  await cuando(() => elRecibo())
  return elRecibo()
}
const loQueDice = (r) => ({ cliente: r.cliente, enElTicket: r.ticket.cliente })
const avisos = () => dicho.filter((t) => /ganó|en su tarjeta/.test(t))
const DE_LOLA = { cliente: { nombre: 'Lola Prueba', telefono: '55 5000 1122' }, enElTicket: 'Lola Prueba' }
const DE_BETO = { cliente: { nombre: 'Beto Prueba', telefono: '55 5000 3344' }, enElTicket: 'Beto Prueba' }
const DE_NADIE = { cliente: undefined, enElTicket: undefined }

test('la mesa se suelta antes de que acabe el dibujo: el recibo, el ticket y el aviso conservan al cliente', async () => {
  const r = await cobra(1, () => m.ponerCliente(1, LOLA.id))
  assert.deepEqual(loQueDice(r), DE_LOLA)
  assert.deepEqual(avisos(), ['Lola Prueba ganó Mezcal espadín'])
})

test('la que se cobra enseguida, sin cliente, no hereda al de la anterior: ni otra mesa ni la misma con gente nueva', async () => {
  assert.deepEqual(loQueDice(await cobra(1, () => m.ponerCliente(1, LOLA.id))), DE_LOLA)
  dicho = []
  const otra = await cobra(2)
  assert.deepEqual(loQueDice(otra), DE_NADIE)
  assert.doesNotMatch(m.textoDeTicket(otra.ticket), /Lola|5550001122|55 5000/)
  const cuentaId = srv.abrirCuenta({ mesas: [1] })
  srv.mesas[0].cuentaId = cuentaId
  pide('guardar-renglones', { cuentaId, agregar: [{ productoId: 'p-refresco', cantidad: 1, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
  pide('enviar-cocina', { cuentaId })
  await alDia()
  assert.deepEqual(loQueDice(await cobra(1)), DE_NADIE)
  assert.deepEqual(avisos(), [])
})

test('si lo cambian o lo quitan antes de tocar «Cobrar», vale lo último', async () => {
  const cambiado = await cobra(1, async () => (await m.ponerCliente(1, LOLA.id), await m.ponerCliente(1, BETO.id)))
  assert.deepEqual(loQueDice(cambiado), DE_BETO)
  assert.deepEqual(avisos(), ['Beto Prueba ganó Mezcal espadín'])
  dicho = []
  const quitado = await cobra(2, async () => (await m.ponerCliente(2, LOLA.id), await m.ponerCliente(2, null)))
  assert.deepEqual(loQueDice(quitado), DE_NADIE)
  assert.deepEqual(avisos(), [])
})

test('si otra caja lo cambió cuando ya iba el cobro, no se dice ningún nombre: el de aquí ya no es el suyo', async () => {
  alCobrar = ({ cuentaId }) => (srv.cuentas.get(cuentaId).clienteId = BETO.id)
  const r = await cobra(1, () => m.ponerCliente(1, LOLA.id))
  assert.deepEqual(loQueDice(r), DE_NADIE)
  assert.deepEqual(avisos(), ['Su cliente ganó Mezcal espadín'])
})

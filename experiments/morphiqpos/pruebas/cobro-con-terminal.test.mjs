// «Cobro con terminal» (Ventas y cobro). Apagado, como sale de fábrica: la tarjeta se anota de un toque. Prendido: la terminal va aparte y
// quien cobra dice «Ya pasó» o «No pasó». Apagarlo no esconde lo que se quedó por decir. Cobrar, de verdad y sin navegador; el
// servidor, de mentira (conexion-cobro-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { AJUSTES, DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando } from './conexion-orden-motor.mjs'
import { conGanchos, piezas, texto } from './pantalla-viva.mjs'

const CAJERA = '0905'
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(
    `${DEL_COBRO}
    import { vivir } from 'react'
    export const abrirCobrar = () => vivir(Cobrar, ['Cobrar', 'ConMesa', 'Cuenta', 'ConTarjeta', 'EstadoVuelta'])`,
    { react: conGanchos({ '~/momentos': 'export const momento = () => {}', '~/site/prefs': "export * from 'de-verdad'; export const animacionActiva = () => false" }) },
  )
})
after(() => pantalla.cerrar())

/** La página abierta en ese aparato, con lo que tenga guardado. */
async function abre() {
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(CAJERA)).persona)
  m.asentar()
  m.ponerRuta('cobrar')
  await m.traerVenta()
  await m.traerMesas()
  await m.traerCajas()
  await m.traerOrdenes()
  m.elegirMesa(1)
  const p = m.abrirCobrar()
  await cuando(() => piezas(p.arbol()).some((e) => e.props.etiqueta === 'Forma de pago'))
  const todas = () => piezas(p.arbol())
  const limpio = (e) => texto(e).replace(/\s+/g, ' ').trim()
  const boton = () => todas().find((e) => e.type?.name === 'BotonLiquido' && e.props.className?.includes('w-full'))
  return {
    /** La hoja que pregunta si pasó. */
    pregunta: () => todas().find((e) => e.type?.name === 'NoSeSabe').props,
    lee: () => limpio(p.arbol()),
    boton: () => limpio(boton()),
    tocar: () => boton().props.onClick(),
    conTarjeta: () => todas().find((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar('tarjeta'),
    /** El botón chico que dice eso, si está. */
    chico: (que) => todas().find((e) => e.type?.name === 'Boton' && que.test(limpio(e))),
  }
}
async function empieza(cobroConTerminal) {
  srv = servidorQueCobra({ [CAJERA]: { id: 'c', quien: 'Caro Prueba', rol: 'cajero' } }, { ...AJUSTES, cobroConTerminal })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  let n = 0
  const pide = (ruta, cuerpo) => assert.ok(srv.mas(ruta, cuerpo, { id: 'c', quien: 'Caro Prueba', rol: 'cajero', clave: `directo-${++n}` }).ok)
  pide('guardar-renglones', { cuentaId: cuenta, agregar: [{ productoId: 'p-sopa', cantidad: 2, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
  pide('enviar-cocina', { cuentaId: cuenta })
  a = aparato('Caja', srv)
  return abre()
}
const TOTAL = 8350 * 2
const estado = () => srv.cuentas.get(cuenta).estado
const cobros = () => a.mandadas('cobrar')
const enTerminal = () => m.sesion().enTerminal?.[1]?.vuelta.fase

test('apagado: con tarjeta se cobra de un toque, sin preguntar si pasó', async () => {
  const c = await empieza(false)
  c.conTarjeta()
  assert.match(c.lee(), /Cóbrala en la terminal/)
  assert.doesNotMatch(c.lee(), /Ya pasó|No pasó|Terminal lista/)
  assert.match(c.boton(), /^Cobrar · \$167\.00/)
  c.tocar()
  assert.doesNotMatch(c.lee(), /Ya pasó|No pasó/)
  await cuando(() => estado() === 'pagada')
  assert.deepEqual([cobros().length, cobros()[0].cuerpo.pagos], [1, [{ metodo: 'tarjeta', montoCentavos: TOTAL, propinaCentavos: 0 }]])
  assert.deepEqual([srv.entro(cuenta), enTerminal(), a.local.has('morphiqpos-en-terminal')], [TOTAL, undefined, false])
})

test('apagado y sin respuesta: se dice, y repetirlo es el mismo cobro', async () => {
  const c = await empieza(false)
  c.conTarjeta()
  a.red = { cobrar: 'pierde', intento: 'noLlega' }
  // Lo que no se supo sale sin atrapar: en la página lo dice datos/vigia.ts.
  const deLaPrueba = process.listeners('unhandledRejection')
  process.removeAllListeners('unhandledRejection')
  const dicho = new Promise((listo) => process.once('unhandledRejection', listo))
  c.tocar()
  assert.ok((await dicho) instanceof m.NoSeSabe)
  deLaPrueba.forEach((f) => process.on('unhandledRejection', f))
  await cuando(() => /Reintentar cobro/.test(c.boton()))
  assert.equal(srv.entro(cuenta), TOTAL, 'sí llegó, y aquí no se sabe')
  a.red = {}
  c.tocar()
  await cuando(() => cobros().length > 1 && !/Reintentar|Cobrando/.test(c.boton()))
  const claves = new Set(cobros().map((x) => x.clave))
  assert.deepEqual([claves.size, srv.entro(cuenta), estado()], [1, TOTAL, 'pagada'])
})

test('prendido: nada se cobra hasta que alguien dice «Ya pasó»', async () => {
  const c = await empieza(true)
  c.conTarjeta()
  c.tocar()
  await cuando(() => enTerminal() === 'recibido')
  assert.match(c.lee(), /Pasa la tarjeta por \$167\.00/)
  assert.match(c.boton(), /^Ya pasó/)
  assert.ok(c.chico(/No pasó/))
  assert.deepEqual([srv.entro(cuenta), cobros().length], [0, 0])
  c.tocar()
  await cuando(() => estado() === 'pagada')
  assert.deepEqual([srv.entro(cuenta), cobros().length], [TOTAL, 1])
})

test('apagarlo con una tarjeta por decir no la esconde: sigue ahí, también al recargar, y se resuelve', async () => {
  let c = await empieza(true)
  c.conTarjeta()
  c.tocar()
  await cuando(() => enTerminal() === 'recibido')
  srv.ajustes.cobroConTerminal = false
  await m.traerVenta()
  assert.match(c.boton(), /^Ya pasó/)
  c = await abre()
  assert.match(c.boton(), /^Ya pasó/)
  c.chico(/No pasó/).props.onClick()
  assert.equal(c.pregunta().abierta, true)
  c.pregunta().alNoPaso()
  await cuando(() => enTerminal() === undefined)
  assert.equal(srv.entro(cuenta), 0)
  // Ya resuelta, la siguiente es de un toque.
  c.conTarjeta()
  c.tocar()
  await cuando(() => estado() === 'pagada')
  assert.equal(srv.entro(cuenta), TOTAL)
})

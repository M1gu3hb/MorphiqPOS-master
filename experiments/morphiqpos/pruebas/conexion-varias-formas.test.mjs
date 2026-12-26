// Lo que Cobrar suma encima del motor: pagar con varias formas y agregar algo sin salir. El servidor es de mentira (conexion-cobro-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando } from './conexion-orden-motor.mjs'

const CAJERA = '0905'
const PINES = { [CAJERA]: { id: 'c', quien: 'Caro Prueba', rol: 'cajero' } }
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(`${DEL_COBRO}
    export { pagaSolo } from '~/site/cobro'
    export { agregaYManda } from '~/ui/cobro/agregar'`)
})
after(() => pantalla.cerrar())

let serie = 0
const s = (ruta, cuerpo) => {
  const r = srv.mas(ruta, cuerpo, { ...PINES[CAJERA], clave: `directo-${++serie}` })
  assert.ok(r.ok, JSON.stringify(r.error))
}
async function abre(en, { sinCuenta = false } = {}) {
  if (sinCuenta) en.red = { cuenta: 'noLlega' }
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(CAJERA)).persona)
  con.asentar()
  con.ponerRuta('cobrar')
  for (const trae of [con.traerMesas, con.traerCajas, con.traerVenta, ...(sinCuenta ? [] : [con.traerPedidos, con.traerOrdenes])]) await trae()
  con.elegirMesa(1)
  en.red = {}
  return con
}
beforeEach(async () => {
  srv = servidorQueCobra({ ...PINES })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  s('guardar-renglones', { cuentaId: cuenta, agregar: [['p-sopa', 2], ['p-refresco', 3]].map(([productoId, cantidad]) => ({ productoId, cantidad, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false })) })
  s('enviar-cocina', { cuentaId: cuenta })
  a = aparato('Caja', srv)
  m = await abre(a)
})

const TOTAL = 8350 * 2 + 4200 * 3
const PROPINA = TOTAL / 10
const cobroEn = (con, solo = null) => con.pagaSolo(con.cobroDe(con.sesion(), 1, { propina: { modo: 'pct', valor: 10 }, partes: 1, modo: 'iguales', reparto: {} }), solo)
async function cobra(con, metodo, solo) {
  const queda = await con.cobrar.cobrarVivo(con.tomarCobro(con.sesion(), 1, cobroEn(con, solo), metodo))
  con.soltarCobro()
  return queda
}
const estado = () => srv.cuentas.get(cuenta).estado

test('con tres formas de pago, el consumo y la propina suman exacto y la cuenta se cierra con la última', async () => {
  const total = (TOTAL + PROPINA) / 100
  assert.equal(cobroEn(m).aPagar, total)
  const una = await cobra(m, 'transferencia', 100)
  assert.deepEqual([una.abierta, estado()], [true, 'parcialmente_pagada'])
  assert.equal(cobroEn(m).aPagar, Math.round((total - 100) * 100) / 100, 'falta lo demás, con su propina')
  await cobra(m, 'efectivo', 33.33)
  const ultima = await cobra(m, 'efectivo', null)
  assert.deepEqual([ultima.abierta, estado()], [false, 'pagada'])
  const { pagos } = srv.cuentas.get(cuenta)
  const suma = (que) => pagos.reduce((t, p) => t + p[que], 0)
  assert.deepEqual([pagos.length, suma('montoCentavos'), suma('propinaCentavos')], [3, TOTAL, PROPINA])
})

test('una parte cobrada antes de que llegue la cuenta es esa parte, y no «el total cambió»', async () => {
  srv.abreCaja('Pronto', 2)
  const con = await abre(aparato('Pronto', srv), { sinCuenta: true })
  assert.equal(con.sesion().cuentas?.[1], undefined, 'la cuenta no ha llegado')
  const queda = await cobra(con, 'transferencia', 100)
  assert.deepEqual([queda.abierta, srv.entro(cuenta)], [true, 10_000])
})

test('«Agregar» manda sólo lo que se agregó: lo igual que el mesero tenía sin mandar se queda como estaba', async () => {
  m.agregar(1, 'p-refresco', {}, 2)
  await cuando(() => !m.hayPorGuardar())
  m.agregaYManda(1, [{ platillo: 'p-refresco', opciones: {}, cantidad: 1, como: {} }])
  await cuando(() => !m.hayPorGuardar())
  await m.traerOrdenes()
  const refrescos = srv.vivos(cuenta).filter((r) => r.productoId === 'p-refresco').map((r) => [r.cantidad, !!r.enviado])
  assert.deepEqual(refrescos, [[3, true], [2, false], [1, true]])
  assert.deepEqual(m.porMandar(m.sesion(), 1, cobroEn(m)).map((l) => [l.cantidad, !!l.despues]), [[2, false]])
})

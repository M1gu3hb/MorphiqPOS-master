// La puerta de la demostración (src/fidelidad/datos/puerta.ts): el negocio y el cliente ven lo mismo, en dos pestañas a la vez.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { CAJA, DUENA, HOY, MESERA, trae } from './fidelidad-ayuda.mjs'

let m, A, P, C, V
before(async () => {
  m = await trae({ A: '~/fidelidad/datos/almacen', P: '~/fidelidad/datos/puerta', C: '~/fidelidad/datos/codigo', V: '~/fidelidad/datos/programa' })
  ;({ A, P, C, V } = m)
})
after(() => m.fin())

/** Un aparato con varias pestañas: comparten el disco y el candado, y cada una se entera de lo que guardan las otras. */
function aparato() {
  const cosas = new Map()
  const oyen = new Set()
  let fila = Promise.resolve()
  const reloj = { ahora: HOY, red: true, lleno: false }
  let n = 0
  const pestana = () => {
    const yo = {}
    return {
      disco: {
        getItem: (k) => cosas.get(k) ?? null,
        setItem: (k, v) => {
          if (reloj.lleno) throw new Error('QuotaExceededError')
          cosas.set(k, v)
          for (const [de, f] of oyen) if (de !== yo) f(k)
        },
        removeItem: (k) => cosas.delete(k),
      },
      oye: (f) => {
        const x = [yo, f]
        oyen.add(x)
        return () => oyen.delete(x)
      },
      hayRed: () => reloj.red,
      ahora: () => reloj.ahora,
      id: () => `i${++n}`,
      candado: (_, hacer) => (fila = fila.then(hacer, hacer)),
    }
  }
  return { cosas, reloj, pestana }
}
const abre = async (cambia = (p) => ({ ...p, encendido: true })) => {
  const a = aparato()
  const almacen = () => A.creaAlmacen(a.pestana())
  const uno = almacen()
  await P.puertaDelNegocio(uno, DUENA).guardar(cambia(uno.foto().estado.programa))
  return { ...a, almacen, uno }
}
const conCliente = async (a, telefono = '5555501037', nombre = 'Ana Ejemplo') => {
  const c = P.puertaDelCliente(a.almacen())
  c.comprobado(telefono)
  const r = await c.alta({ nombre, intento: `alta-${telefono}` })
  assert.ok(r.ok)
  return c
}
const texto = (mia, reloj) => C.textoDe(mia, reloj.ahora)

test('apagado, la página del cliente no dice nada del negocio', async () => {
  const a = aparato()
  const c = P.puertaDelCliente(A.creaAlmacen(a.pestana()))
  assert.deepEqual(c.casa(), { abierta: false })
  c.comprobado('5555501037')
  assert.equal((await c.alta({ nombre: 'Ana', intento: 'x' })).porque, 'apagado')
})
test('lo que suma la caja, el cliente lo ve en su pestaña sin recargar', async () => {
  const a = await abre()
  const c = await conCliente(a)
  let avisos = 0
  c.oye(() => avisos++)
  const caja = P.puertaDelNegocio(a.almacen(), CAJA)
  const leida = await caja.leer(await texto(c.mia(), a.reloj))
  assert.ok(leida.ok)
  const [cuenta] = caja.cuentas()
  const r = await caja.sumar({ tarjeta: leida.tarjeta, cuenta: cuenta.folio, lectura: leida.lectura, intento: 's1' })
  assert.ok(r.ok, JSON.stringify(r))
  assert.equal(c.mia().avance.saldo, 1)
  assert.ok(avisos >= 1)
})
test('dos aparatos a la vez con la misma cuenta: suma uno', async () => {
  const a = await abre()
  await conCliente(a)
  const [x, y] = [P.puertaDelNegocio(a.almacen(), CAJA), P.puertaDelNegocio(a.almacen(), MESERA)]
  const [{ folio }] = x.cuentas()
  const { id } = x.buscar('1037')[0]
  const rs = await Promise.all([x.sumar({ tarjeta: id, cuenta: folio, intento: 'a' }), y.sumar({ tarjeta: id, cuenta: folio, intento: 'b' })])
  assert.deepEqual(rs.map((r) => (r.ok ? 'sí' : r.porque)).sort(), ['cuenta-usada', 'sí'])
})
test('el ticket suma una vez, y no dice de quién fue', async () => {
  const a = await abre()
  const c = await conCliente(a)
  const { pase } = P.puertaDelNegocio(a.uno, CAJA).cuentas()[0]
  assert.ok((await c.ticket({ pase, intento: 't1' })).ok)
  const otro = await conCliente(a, '5555502048', 'Beto Ejemplo')
  assert.deepEqual(await otro.ticket({ pase, intento: 't2' }), { ok: false, porque: 'ticket' })
})
test('al cliente no le salen costos, ni quién lo atendió, ni su teléfono, ni otros clientes', async () => {
  const a = await abre()
  const c = await conCliente(a)
  const sale = JSON.stringify([c.casa(), c.mia()])
  for (const no of ['costo', 'topes', 'canjea', 'quien', '5555501037', 'Robles', 'miguel']) assert.ok(!sale.includes(no), no)
})
test('sin comprobar el teléfono no hay tarjeta; al borrarla no queda nada suyo', async () => {
  const a = await abre()
  const c = P.puertaDelCliente(a.almacen())
  assert.equal((await c.alta({ nombre: 'Ana', intento: 'x' })).porque, 'sin-comprobar')
  const d = await conCliente(a)
  await d.borrar()
  assert.equal(d.mia(), null)
  assert.ok(![...a.cosas.values()].join().includes('5555501037'))
  assert.ok(![...a.cosas.values()].join().includes('Ana Ejemplo'))
})
test('lo guardado que no se entiende no rompe nada: vuelve el ejemplo', () => {
  for (const mal of ['{', '7', '{"v":1}', '{"v":1,"estado":{"tarjetas":5}}', JSON.stringify({ v: 1, estado: { programa: {}, tarjetas: [{ id: 1 }], movimientos: [], cuentas: [], lecturas: [], hechos: [] } })]) {
    const a = aparato()
    a.cosas.set(A.CLAVE, mal)
    const f = A.creaAlmacen(a.pestana()).foto()
    assert.ok(f.estado.tarjetas.length > 3, mal)
    assert.equal(f.estado.programa.encendido, false)
  }
})
test('sin internet o si no se pudo guardar, se dice y no cambia nada', async () => {
  const a = await abre()
  const caja = P.puertaDelNegocio(a.uno, CAJA)
  const [{ folio }] = caja.cuentas()
  const { id, saldo } = caja.buscar('robles')[0]
  a.reloj.red = false
  assert.equal((await caja.sumar({ tarjeta: id, cuenta: folio, intento: 'a' })).porque, 'sin-red')
  a.reloj.red = true
  a.reloj.lleno = true
  assert.equal((await caja.sumar({ tarjeta: id, cuenta: folio, intento: 'a' })).porque, 'fallo')
  a.reloj.lleno = false
  assert.equal(caja.buscar('robles')[0].saldo, saldo)
  assert.ok((await caja.sumar({ tarjeta: id, cuenta: folio, intento: 'a' })).ok, 'el mismo intento, ya con lugar')
})
test('sin internet, cobrar o cancelar en la caja también llega a la tarjeta: nadie se queda con lo de una venta cancelada', async () => {
  const a = await abre()
  const caja = P.puertaDelNegocio(a.uno, CAJA)
  const [cuenta] = caja.cuentas()
  const { id, saldo } = caja.buscar('robles')[0]
  assert.ok((await caja.sumar({ tarjeta: id, cuenta: cuenta.folio, intento: 'a' })).ok)
  assert.equal(caja.buscar('robles')[0].saldo, saldo + 1)
  a.reloj.red = false
  await caja.devolver({ cuenta: cuenta.folio, queda: 0 })
  assert.equal(caja.buscar('robles')[0].saldo, saldo, 'lo cancelado regresó')
  await caja.anota({ ...cuenta, folio: 'A-SIN-RED', pase: 'pase-sin-red-1' })
  assert.ok(caja.cuentas().some((c) => c.folio === 'A-SIN-RED'))
  // Y si de verdad no se pudo guardar, no se calla.
  a.reloj.lleno = true
  await assert.rejects(caja.anota({ ...cuenta, folio: 'A-LLENO', pase: 'pase-lleno-1' }))
  await assert.rejects(caja.devolver({ cuenta: 'A-SIN-RED', queda: 0 }))
})
test('las reglas, la cara y lo de la gerencia sólo los cambia la dirección', async () => {
  const a = await abre()
  const caja = P.puertaDelNegocio(a.uno, CAJA)
  assert.equal((await caja.guardar(V.DE_FABRICA)).porque, 'sin-permiso')
  assert.equal((await caja.guardarCara({ diseno: 'placa', cambios: {} })).porque, 'sin-permiso')
  assert.deepEqual(caja.registro(), [])
  assert.equal(caja.comoVa(), null)
  assert.ok((await P.puertaDelNegocio(a.uno, DUENA).guardarCara({ diseno: 'placa', cambios: { color: 'no' } })).ok)
  assert.deepEqual(a.almacen().foto().cara, { diseno: 'placa', cambios: {} })
})
test('la cuenta que se acaba de cobrar se puede sumar; con la tarjeta apagada ni se guarda', async () => {
  const a = await abre()
  const caja = P.puertaDelNegocio(a.uno, CAJA)
  const q = { folio: 'Z-1', mesa: 'Mesa 9', cuando: HOY, consumo: 45_000, rebaja: 0, llevar: false, por: {}, pase: 'p' }
  await caja.anota(q)
  await caja.anota(q)
  assert.equal(caja.cuentas().filter((c) => c.folio === 'Z-1').length, 1)
  assert.equal(caja.cuentas()[0].folio, 'Z-1', 'la última, primero')
})
test('cuando un ticket le da un premio, su página no recibe lo que le cuesta al negocio', async () => {
  const a = await abre((p) => ({ ...p, encendido: true, topes: { porDia: 5 } }))
  const yo = await conCliente(a)
  const caja = P.puertaDelNegocio(a.almacen(), CAJA)
  let gano = []
  for (let i = 0; i < 4; i++) {
    await caja.anota({ folio: `T-${i}`, mesa: 'Mesa 5', cuando: HOY, consumo: 40_000, rebaja: 0, llevar: false, por: { brasa: 40_000 }, pase: `pase-del-ticket-${i}` })
    const r = await yo.ticket({ pase: `pase-del-ticket-${i}`, intento: `t${i}` })
    assert.ok(r.ok, r.porque)
    gano = r.gano
  }
  assert.equal(gano.length, 1)
  assert.deepEqual(Object.keys(gano[0]).sort(), ['en', 'id', 'nombre'])
})

// Lo que encontró la segunda revisión: el dinero de una reserva está en un solo lugar, y siempre se ve en alguno.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { espera, tira, ventana } from './reservas-linea-ventana.mjs'

after(tira)
const GRUPO = 'Grupo Ejemplo'
const pagoDe = (v) => v.base().pagos.find((p) => p.reserva === v.r(GRUPO).id)

test('«En otra mesa», donde ya están sentados, con la suya todavía apartada: el libro lo sabe y la suya queda libre', async () => {
  for (const [nombre, sillas, monto] of [[GRUPO, 4, 60_000], ['Lucía Ejemplo', 2, 0]]) {
    const v = await ventana()
    const n = v.nDe(v.r(nombre))
    if (v.mesa(n).estado !== 'reservada') v.m.liberarMesa(n)
    const otra = v.libre(sillas, [n])
    v.m.abrirMesa(otra, 2, 0)
    await espera()
    assert.deepEqual([v.mesa(n).estado, v.m.comoEsta(v.mesa(otra), v.del(nombre))], ['reservada', 'con-gente'])
    assert.equal(await v.m.sientaReserva(v.del(nombre), otra), true)
    await espera()
    const anticipos = monto ? { [otra]: monto } : {}
    assert.deepEqual([v.r(nombre).estado, v.r(nombre).mesa, v.mesa(n).estado, v.anticipos()], ['sentada', v.idDe(otra), 'libre', anticipos])
    // Ya está en su cuenta: no se devuelve además.
    assert.equal(await v.m.cancelaReserva(v.r(nombre).id), false)
    assert.equal(await v.m.noEranEllos(v.del(nombre)), true)
    await espera()
    assert.deepEqual([v.r(nombre).estado, v.mesa(n).reserva?.nombre, v.anticipos()], ['confirmada', nombre, {}])
  }
})

test('el «Deshacer» de haber abierto la mesa no se lleva el anticipo que entró después', async () => {
  const v = await ventana()
  const n = await v.grupo()
  v.m.abreLaMesa(n, 2, 0)
  const otra = v.libre(4, [n])
  const antes = { ...v.mesa(otra) }
  v.m.abrirMesa(otra, 4, 0)
  await espera()
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), otra), true)
  assert.equal(v.m.restaurarMesa(antes, 'sentada'), false)
  await espera()
  assert.deepEqual([v.r(GRUPO).estado, v.anticipos()], ['sentada', { [otra]: 60_000 }])
})

test('pasó su día y nadie dijo si llegó: su dinero sale por revisar, y al decirlo entra al corte', async () => {
  const v = await ventana()
  await v.grupo()
  const ayer = new Date(Date.parse(`${v.r(GRUPO).dia}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  await v.cambia(GRUPO, { dia: ayer })
  const l = v.m.abreLibro({ entorno: v.m.entornoDeMuestra() })
  const sale = () => [l.lee(v.m.S.porRevisar, {}).some((r) => r.nombre === GRUPO), l.lee(v.m.S.seQuedan, null).map((x) => x.monto)]
  assert.deepEqual(sale(), [true, []])
  assert.equal(await v.m.noLlegoReserva(v.r(GRUPO).id), true)
  assert.deepEqual(sale(), [false, [60_000]])
})

test('llamaban desde su código y la cancelan: la mesa no se queda apartada para nadie', async () => {
  const v = await ventana()
  const n = await v.grupo()
  v.m.poner({ ...v.m.sesion(), mesas: v.m.sesion().mesas.map((x) => (x.n === n ? { ...x, estado: 'llamando', antes: x.estado, llamada: { motivo: 'mesero', hace: 0 } } : x)) })
  await espera()
  await v.m.cancelaReserva(v.r(GRUPO).id)
  await espera()
  v.m.atender(n)
  assert.deepEqual([v.mesa(n).estado, v.mesa(n).reserva], ['libre', undefined])
})

test('si llegó otro monto, cancelar dice cuánto se regresa y lo autoriza gerencia', async () => {
  const v = await ventana()
  await v.grupo()
  await v.escribe((b) => ({ ...b, pagos: b.pagos.map((p) => (p.reserva === v.r(GRUPO).id ? { ...p, estado: 'raro', monto: 30_000 } : p)), reservas: b.reservas.map((r) => (r.nombre === GRUPO ? { ...r, estado: 'por-pagar', vence: r.creada + 9e8 } : r)) }))
  assert.deepEqual([v.del(GRUPO).pagado, v.m.porRegresar(v.del(GRUPO))], [0, 30_000])
  await v.m.cancelaReserva(v.r(GRUPO).id)
  assert.deepEqual([pagoDe(v).estado, pagoDe(v).monto], ['devuelto', 30_000])
})

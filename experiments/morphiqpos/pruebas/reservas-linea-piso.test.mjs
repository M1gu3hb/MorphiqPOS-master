// De la reserva a la mesa, con el dinero de por medio. Con el punto de venta de verdad, en memoria.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { cajon, espera, tira, ventana } from './reservas-linea-ventana.mjs'

after(tira)
const GRUPO = 'Grupo Ejemplo'
const estado = (v, nombre = GRUPO) => v.r(nombre).estado
const pagoDe = (v) => v.base().pagos.find((p) => p.reserva === v.r(GRUPO).id)
/** Su mesa, con otra gente que nadie ha dicho que sea la de la reserva. */
async function conOtros() {
  const v = await ventana()
  const n = await v.grupo()
  v.m.abreLaMesa(n, 2, 0)
  await espera()
  return { v, n }
}

test('en su mesa se sentaron otros que pidieron por el código: ni llegó, ni entra su anticipo', async () => {
  const { v, n } = await conOtros()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).estado], ['confirmada', {}, 'sentada'])
  // Se van, y su mesa vuelve a esperarla con su dinero completo.
  v.m.liberarMesa(n)
  await espera()
  assert.equal(v.mesa(n).reserva?.enLinea, v.r(GRUPO).id)
  v.m.abrirMesa(n, 6, 0)
  await espera()
  assert.deepEqual([estado(v), v.anticipos()], ['sentada', { [n]: 60_000 }])
})

test('piden por el código y nadie ha abierto la mesa: tampoco', async () => {
  const v = await ventana()
  const n = await v.grupo()
  v.m.poner({ ...v.m.sesion(), mesas: v.m.sesion().mesas.map((x) => (x.n === n ? { ...x, estado: 'llamando', antes: x.estado, llamada: { motivo: 'mesero', hace: 0 } } : x)) })
  await espera()
  assert.deepEqual([estado(v), v.anticipos()], ['confirmada', {}])
})

test('sí eran ellos: se dice, entra su anticipo una vez, y se puede deshacer', async () => {
  const { v, n } = await conOtros()
  const r = v.del(GRUPO)
  assert.deepEqual(await Promise.all([v.m.sientaReserva(r, n), v.m.sientaReserva(r, n)]), [true, false])
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).reserva], ['sentada', { [n]: 60_000 }, undefined])
  assert.equal(await v.m.noEranEllos(v.del(GRUPO)), true)
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).estado], ['confirmada', {}, 'sentada'])
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), n), true)
  await espera()
  assert.deepEqual(v.anticipos(), { [n]: 60_000 })
})

test('su mesa está ocupada: se escoge otra libre, y ahí entra su anticipo', async () => {
  const { v, n } = await conOtros()
  const otra = v.libre(6, [n]) ?? v.libre(4, [n])
  const r = v.del(GRUPO)
  assert.deepEqual([v.m.comoEsta(v.mesa(n), r), v.m.comoEsta(v.mesa(otra), r)], ['con-gente', 'lista'])
  assert.equal(await v.m.sientaReserva(r), false, 'sin decir dónde, no abre la de otros')
  assert.equal(await v.m.sientaReserva(r, otra), true)
  await espera()
  assert.deepEqual([estado(v), v.r(GRUPO).mesa, v.mesa(otra).estado, v.anticipos()], ['sentada', v.idDe(otra), 'sentada', { [otra]: 60_000 }])
  assert.equal(v.mesa(n).reserva, undefined, 'la suya ya no la espera')
  assert.equal(v.mesa(n).estado, 'sentada', 'y a los otros no se les movió nada')
  assert.equal(await v.m.noEranEllos(v.del(GRUPO), { ...v.mesa(otra), estado: 'libre', comensales: 0 }), true)
  await espera()
  assert.deepEqual([estado(v), v.r(GRUPO).mesa, v.mesa(otra).estado, v.anticipos()], ['confirmada', v.idDe(n), 'libre', {}])
})

test('borraron su mesa del mapa: se le pone otra, o se sienta donde haya', async () => {
  const v = await ventana()
  await v.cambia(GRUPO, { mesa: 'ya-no-existe' })
  const r = v.del(GRUPO)
  assert.equal(r.mesa, null)
  const libre = v.libre(6) ?? v.libre(4)
  assert.equal(await v.m.poneMesaDe(r.id, libre), true)
  await espera()
  assert.equal(v.r(GRUPO).mesa, v.idDe(libre))
  await v.cambia(GRUPO, { mesa: null })
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), libre), true)
  await espera()
  assert.deepEqual([estado(v), v.anticipos()], ['sentada', { [libre]: 60_000 }])
})

test('no se le quita el lugar a otra: ni a la que ya viene en línea, ni a la que apartó la casa', async () => {
  const { v, n } = await conOtros()
  const otra = v.libre(4, [n])
  const l = v.r('Lucía Ejemplo')
  await v.escribe((b) => ({ ...b, reservas: [...b.reservas, { ...l, id: 'en-un-rato', llave: 'z'.repeat(43), folio: 'ZZZZZZZ', nombre: 'Viene En Un Rato', telefono: '5555500199', min: v.ahora() + 95, hasta: v.ahora() + 185, mesa: v.idDe(otra) }] }))
  assert.equal(v.mesa(otra).estado, 'libre', 'todavía no cae')
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), otra), false)
  assert.equal(v.mesa(otra).estado, 'libre')
  const casa = v.libre(1, [n, otra])
  v.m.reservarMesa(casa, { hora: '21:00', nombre: 'Por teléfono', personas: 1 })
  await espera()
  assert.equal(v.m.comoEsta(v.mesa(casa), v.del(GRUPO)), null)
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), casa), false)
  assert.deepEqual([estado(v), v.anticipos()], ['confirmada', {}])
})

test('en una cuenta que ya trae otro anticipo, o que ya se está cobrando, el suyo no cabe', async () => {
  const { v, n } = await conOtros()
  v.m.ponerAnticipo(n, { monto: 5_000, folio: 'OTRO-1', cliente: 'Otra Gente' })
  assert.equal(v.m.comoEsta(v.mesa(n), v.del(GRUPO)), null)
  assert.equal(await v.m.sientaReserva(v.del(GRUPO), n), false)
  assert.deepEqual([estado(v), v.anticipos()], ['confirmada', { [n]: 5_000 }])
})

test('la casa pregunta antes de apartar: esa mesa ya la reservaron en línea a esa hora', async () => {
  const v = await ventana()
  const n = v.libre(4)
  const l = v.r('Lucía Ejemplo')
  await v.escribe((b) => ({ ...b, reservas: [...b.reservas, { ...l, id: 'a-las-22', llave: 'z'.repeat(43), folio: 'ZZZZZZZ', nombre: 'A Las 22', telefono: '5555500199', min: 22 * 60, hasta: 22 * 60 + 90, mesa: v.idDe(n) }] }))
  assert.equal(v.m.estorbosEnLinea(22 * 60, 2)(n), '22:00')
  assert.equal(v.m.estorbosEnLinea(21 * 60, 2)(n), '22:00', 'la de las 21:00 todavía seguiría ahí')
  assert.equal(v.m.estorbosEnLinea(23 * 60 + 30, 2)(n), null)
  assert.equal(v.m.estorbosEnLinea(22 * 60, 2, 'a-las-22')(n), null, 'no se estorba a sí misma')
})

test('apagada, ni estorba ni escribe nada', async () => {
  for (const publicada of [null, 'apagada']) {
    const v = await ventana({ publicada, cuida: false })
    assert.equal(v.m.estorbosEnLinea(22 * 60, 2)(v.libre()), null)
    v.m.abrirMesa(v.libre(), 2, 0)
    await espera()
    assert.deepEqual([...cajon.keys()].filter((k) => k.includes('reservas') && k !== 'morphiqpos-reservas'), [])
  }
})

test('la pagada de ejemplo sí se devuelve al cancelarla, y su mesa se libera', async () => {
  const v = await ventana()
  const n = await v.grupo()
  assert.equal(await v.m.cancelaReserva(v.r(GRUPO).id), true)
  await espera()
  assert.deepEqual([estado(v), pagoDe(v).estado, v.mesa(n).estado], ['cancelada', 'devuelto', 'libre'])
})

test('lo que no se pudo devolver se vuelve a intentar, y se dice si otra vez no salió', async () => {
  const v = await ventana()
  await v.grupo()
  const proveedor = cajon.get('morphiqpos-proveedor')
  cajon.delete('morphiqpos-proveedor')
  const id = v.r(GRUPO).id
  await v.m.cancelaReserva(id)
  await espera()
  assert.equal(pagoDe(v).estado, 'atorado')
  assert.deepEqual(v.del(GRUPO).revisa, { que: 'no-salio', monto: 60_000 })
  assert.equal(await v.m.arreglaDinero(id), false)
  assert.equal(pagoDe(v).estado, 'atorado')
  cajon.set('morphiqpos-proveedor', proveedor)
  assert.equal(await v.m.arreglaDinero(id), true)
  assert.deepEqual([pagoDe(v).estado, v.del(GRUPO).revisa], ['devuelto', null])
})

test('un «Deshacer» viejo no toca el anticipo de los que llegaron después', async () => {
  const v = await ventana()
  const n = await v.grupo()
  const vieja = { ...v.mesa(n) }
  v.m.abrirMesa(n, 6, 0)
  await espera()
  // Se mudan con su anticipo, y en esa mesa se sienta otra reserva ya pagada.
  const k = v.libre(1, [n])
  assert.ok(v.m.moverCuenta(n, k))
  v.m.limpiarMesa(n)
  v.m.abrirMesa(n, 2, 0)
  assert.ok(v.m.ponerAnticipo(n, { monto: 20_000, folio: 'OTRA-2', cliente: 'Otra Gente' }))
  assert.equal(v.m.restaurarMesa(vieja, 'sentada'), false)
  await espera()
  assert.deepEqual([estado(v), v.anticipos(), v.mesa(n).estado], ['sentada', { [n]: 20_000, [k]: 60_000 }, 'sentada'])
})

test('con dinero de por medio lo autoriza gerencia; sin dinero, se hace y ya', async () => {
  const v = await ventana()
  let hecho = 0
  const hacer = async () => void hecho++
  await v.m.conPermiso({ que: 'Cancelar', centavos: 0, hacer })
  assert.equal(hecho, 1)
  // Nadie ha entrado con su PIN: se queda esperando el de gerencia.
  void v.m.conPermiso({ que: 'Cancelar', centavos: 60_000, hacer })
  await espera()
  assert.equal(hecho, 1)
})

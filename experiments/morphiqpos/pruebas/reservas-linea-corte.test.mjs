// Lo que se queda de quien reservó, pagó y no llegó: sale una sola vez, en el primer corte que se cierre, y nunca como efectivo.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { espera, tira, ventana } from './reservas-linea-ventana.mjs'

after(tira)
const GRUPO = 'Grupo Ejemplo'
const SUYO = [{ quien: GRUPO, monto: 600, porque: 'no-llego' }]
const sale = (v) => v.m.anticiposDelTurno(v.m.sesion()).seQuedan

/** El punto de venta con el grupo de $600 que no llegó. */
async function noLlegaron(libro) {
  const v = await ventana({ libro })
  await v.grupo()
  await v.cambia(GRUPO, { min: v.ahora() - 60, hasta: v.ahora() + 60 })
  assert.equal(await v.m.noLlegoReserva(v.r(GRUPO).id), true)
  await espera()
  return v
}
/** Cierra la caja de este aparato, sin nada por cobrar. */
async function cierra(v) {
  v.m.poner({ ...v.m.sesion(), previo: {}, comandas: {}, enTerminal: {}, cobros: {} })
  assert.equal(v.m.cerrarTurno(100, 100), true)
  await espera()
}

test('sale en el corte abierto, aparte del efectivo; si al final llegó, ya no', async () => {
  const v = await ventana()
  await v.grupo()
  const cifras = v.m.cifrasDelTurno(v.m.sesion())
  assert.equal(sale(v), undefined)
  await v.cambia(GRUPO, { min: v.ahora() - 60, hasta: v.ahora() + 60 })
  await v.m.noLlegoReserva(v.r(GRUPO).id)
  await espera()
  assert.deepEqual(sale(v), SUYO)
  assert.deepEqual(v.m.cifrasDelTurno(v.m.sesion()), cifras, 'no es efectivo ni venta')
  assert.equal(v.m.anticiposDelTurno(v.m.sesion()).usado, 0)
  assert.equal(await v.m.siLlegoReserva(v.r(GRUPO).id), true)
  await espera()
  assert.equal(sale(v), undefined)
})

test('una sola vez: en el corte que se cierra, y ya no en el siguiente', async () => {
  const v = await noLlegaron()
  const { folio } = v.m.sesion().turno
  await cierra(v)
  assert.deepEqual([sale(v), v.r(GRUPO).corte], [SUYO, folio], 'el corte recién cerrado lo dice, y el libro lo anota')
  v.m.abrirTurno(100, 'Ana Ejemplo')
  await espera()
  assert.equal(sale(v), undefined)
  await cierra(v)
  assert.deepEqual([sale(v), v.r(GRUPO).corte], [undefined, folio])
})

test('con dos cajas abiertas, lo lleva la que cierre primero', async () => {
  const v = await noLlegaron()
  const s = v.m.sesion()
  const otra = Object.keys(s.otras).find((id) => s.otras[id].turno) ?? Object.keys(s.otras)[0]
  await cierra(v)
  v.m.usarCaja(otra)
  if (!v.m.sesion().turno) v.m.abrirTurno(100, 'Ana Ejemplo')
  await espera()
  assert.equal(sale(v), undefined)
})

test('con la caja cerrada espera: no se le agrega al corte que ya se hizo, y sale en el que sigue', async () => {
  const v = await ventana()
  await v.grupo()
  await cierra(v)
  await v.cambia(GRUPO, { min: v.ahora() - 60, hasta: v.ahora() + 60 })
  await v.m.noLlegoReserva(v.r(GRUPO).id)
  await espera()
  assert.equal(sale(v), undefined)
  v.m.abrirTurno(100, 'Ana Ejemplo')
  await espera()
  assert.deepEqual(sale(v), SUYO)
})

test('otra ventana, u otro día, no lo vuelve a sacar; lo que nadie ha sacado, sí', async () => {
  const v = await noLlegaron()
  const sinSacar = v.base()
  await cierra(v)
  const yaSalio = v.base()
  assert.equal(sale(await ventana({ libro: yaSalio })), undefined)
  // Canceló tarde anoche, con la caja ya cerrada.
  const anoche = { ...sinSacar, reservas: sinSacar.reservas.map((r) => (r.nombre === GRUPO ? { ...r, estado: 'cancelada', cerrada: r.cerrada - 20 * 3_600_000 } : r)) }
  assert.deepEqual(sale(await ventana({ libro: anoche })), [{ ...SUYO[0], porque: 'cancelada' }])
})

test('ya salió en un corte: no se puede decir que siempre sí llegó, o ese dinero contaría dos veces', async () => {
  const v = await noLlegaron()
  assert.equal(v.del(GRUPO).enCorte, false)
  await cierra(v)
  assert.equal(v.del(GRUPO).enCorte, true)
  assert.equal(await v.m.siLlegoReserva(v.r(GRUPO).id), false)
  assert.equal(v.r(GRUPO).estado, 'no-llego')
})

test('en el papel del corte va aparte, sin sumarse a nada', async () => {
  const v = await ventana()
  const partes = v.m.partesDeCorte({ caja: 'Caja 1', cajera: 'Ana Ejemplo', entrega: 'Ana Ejemplo', fecha: 'hoy', desde: '13:00', hasta: '19:40', tickets: 1, contado: 100, diferencia: 0, deposito: 0, fondo: 100, venta: 500, folio: 'MP-C-1', anticipos: { usado: 0, sobran: [], seQuedan: [{ quien: GRUPO, monto: 600, porque: 'no-llego' }] } })
  const suyo = partes.find((p) => p.nombre?.includes(GRUPO))
  assert.deepEqual([suyo?.nombre, suyo?.valor], [`Anticipo que se queda · ${GRUPO}`, '600.00'])
  assert.equal(partes.find((p) => p.tipo === 'total').valor, '$500.00')
})

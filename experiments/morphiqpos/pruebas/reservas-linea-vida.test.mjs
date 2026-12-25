// La vida de una reserva en línea: apartar, contestar, pagar, cambiar, cancelar, llegar o no llegar. Y lo que ve el restaurante.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { negocio, tel, trae } from './reservas-linea-comun.mjs'

let m, tira
before(async () => ({ m, tira } = await trae(['reservar/datos/fechas', 'reservar/datos/reglas', 'reservar/datos/ajustes', 'reservar/datos/servidor'])))
after(() => tira())

const HORA = 3_600_000
const anticipo = { siempre: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 10_000 } } }
const ver = (n, llave) => n.lee('mia', { llave })
const enLibro = (n, dia = '2026-12-26') => n.lee('libro', { dia, completo: true })
function paga(n, llave, evento = 'e-1') {
  const p = n.haz('preparaPago', n.quien(), { llave, con: 'tarjeta', intento: `p-${evento}` })
  n.haz('anotaSuyo', null, { referencia: p.referencia, suyo: `s-${evento}` })
  return n.haz('avisaPago', null, { evento, referencia: p.referencia, suyo: `s-${evento}`, que: p.tipo === 'garantia' ? 'guardada' : 'pagado', monto: p.monto })
}
/** El proveedor contesta que sí a todo lo que se le pidió. */
const sale = (n, r) => (r.mueve ?? []).map((x) => (n.haz('anotaDinero', null, { referencia: x.referencia, salio: true }), [x.que, x.suyo, x.monto]))

test('la forma más simple: se aparta y queda, con su mesa puesta', () => {
  const n = negocio(m)
  const { mia } = n.aparta(n.comprobado(tel(1)), { personas: 3 })
  assert.deepEqual([mia.estado, mia.pide.cobro, mia.hasta, mia.lugar.zona], ['confirmada', 'nada', null, 'Salón'])
  // Si la mesa la pone el restaurante, no se le promete cuál.
  assert.equal(mia.lugar.mesa, undefined)
  const [r] = enLibro(n)
  assert.deepEqual([r.mesa.nombre, r.telefono, r.faltas, r.visitas, r.laEligio], ['2', tel(1), 0, 0, false])
})
test('«yo las confirmo»: espera respuesta con límite, y aceptar la deja lista', () => {
  const n = negocio(m, { siempre: { revisa: true, cobro: 'nada' } })
  const { mia } = n.aparta(n.comprobado(tel(1)))
  assert.deepEqual([mia.estado, mia.hasta], ['por-contestar', n.ahora + 4 * HORA])
  assert.equal(n.haz('acepta', null, { id: enLibro(n)[0].id }).ok, true)
  assert.equal(ver(n, mia.llave).estado, 'confirmada')
  // Una para dentro de dos horas se contesta a más tardar una hora antes.
  const hoy = n.aparta(n.comprobado(tel(2)), { dia: '2026-12-24', min: 14 * 60 }).mia
  assert.equal(hoy.hasta, n.ahora + HORA)
  n.ahora += HORA
  assert.equal(ver(n, hoy.llave).estado, 'vencida')
  assert.equal(n.haz('acepta', null, { id: enLibro(n, '2026-12-24')[0].id }).ok, false)
})
test('revisa y además anticipo: primero contesta el restaurante, luego se paga', () => {
  const n = negocio(m, { siempre: { ...anticipo.siempre, revisa: true } })
  const { mia } = n.aparta(n.comprobado(tel(1)))
  assert.equal(mia.estado, 'por-contestar')
  assert.equal(mia.puede.pagar, false)
  n.haz('acepta', null, { id: enLibro(n)[0].id })
  assert.deepEqual([ver(n, mia.llave).estado, ver(n, mia.llave).puede.pagar], ['por-pagar', true])
  paga(n, mia.llave)
  assert.deepEqual([ver(n, mia.llave).estado, enLibro(n)[0].pagado], ['confirmada', 20_000])
})
test('la garantía no cobra: guarda la tarjeta, y sólo se cobra si no llegó, una vez', () => {
  const n = negocio(m, { siempre: { revisa: false, cobro: 'garantia', monto: { por: 'persona', centavos: 25_000 } }, antes: { minimo: 0, maximoDias: 30 } })
  const { mia } = n.aparta(n.comprobado(tel(1)), { dia: '2026-12-24', min: 780 })
  paga(n, mia.llave)
  const v = ver(n, mia.llave)
  assert.deepEqual([v.estado, v.pagado, v.garantizada], ['confirmada', 0, true])
  const { id } = enLibro(n, '2026-12-24')[0]
  assert.equal(n.haz('cobraGarantia', null, { id }).ok, false)
  n.ahora += 2 * HORA
  n.haz('noLlego', null, { id })
  const c = n.haz('cobraGarantia', null, { id })
  // Hasta que el proveedor contesta, no se dice cobrado.
  assert.deepEqual([ver(n, mia.llave).pagado, ver(n, mia.llave).dinero], [0, 'en-camino'])
  assert.deepEqual(sale(n, c), [['cobrar', 's-e-1', 50_000]])
  assert.deepEqual([ver(n, mia.llave).pagado, ver(n, mia.llave).dinero], [50_000, 'bien'])
  assert.equal(n.haz('cobraGarantia', null, { id }).ok, false)
})
test('de fábrica cancelar no cuesta nada, ni un minuto antes', () => {
  assert.equal(m.ajustesDeFabrica('anticipo').cancela.cobra, false)
  const n = negocio(m, anticipo)
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana, { dia: '2026-12-24', min: 20 * 60 })
  paga(n, mia.llave)
  assert.equal(mia.cancelaHasta, null)
  n.ahora += 8 * HORA - 60_000
  assert.deepEqual(sale(n, n.haz('cancela', ana, { llave: mia.llave, intento: 'x' })), [['devolver', 's-e-1', 20_000]])
  assert.equal(ver(n, mia.llave).devuelto, 20_000)
})
test('si el negocio prende el cobro: a tiempo se devuelve todo; tarde no, y se sabe antes', () => {
  for (const tarde of [false, true]) {
    const n = negocio(m, { ...anticipo, cancela: { cobra: true, horas: 4 } })
    const ana = n.comprobado(tel(1))
    const { mia } = n.aparta(ana, { dia: '2026-12-24', min: 20 * 60 })
    paga(n, mia.llave)
    assert.equal(mia.cancelaHasta, n.ahora + 4 * HORA)
    if (tarde) n.ahora += 5 * HORA
    const r = n.haz('cancela', ana, { llave: mia.llave, intento: 'x' })
    assert.equal(r.mia.estado, 'cancelada')
    assert.deepEqual(sale(n, r), tarde ? [] : [['devolver', 's-e-1', 20_000]])
    assert.equal(ver(n, mia.llave).devuelto, tarde ? 0 : 20_000)
    // Otra vez no devuelve otra vez.
    assert.equal(n.haz('cancela', ana, { llave: mia.llave, intento: 'y' }).mueve, undefined)
  }
})
test('con garantía y el cobro prendido, cancelar tarde cobra lo dicho; apagado, nada', () => {
  for (const cobra of [false, true]) {
    const n = negocio(m, { siempre: { revisa: false, cobro: 'garantia', monto: { por: 'reserva', centavos: 30_000 } }, cancela: { cobra, horas: 4 } })
    const ana = n.comprobado(tel(1))
    const { mia } = n.aparta(ana, { dia: '2026-12-24', min: 20 * 60 })
    paga(n, mia.llave)
    n.ahora += 7 * HORA
    assert.deepEqual(sale(n, n.haz('cancela', ana, { llave: mia.llave, intento: 'x' })), cobra ? [['cobrar', 's-e-1', 30_000]] : [])
  }
})
test('si la cancela o la rechaza el restaurante, se devuelve completo a cualquier hora', () => {
  const n = negocio(m, anticipo)
  const { mia } = n.aparta(n.comprobado(tel(1)), { dia: '2026-12-24', min: 14 * 60 })
  paga(n, mia.llave)
  n.ahora += 1.5 * HORA
  const r = n.haz('cancelaCasa', null, { id: enLibro(n, '2026-12-24')[0].id })
  assert.deepEqual(sale(n, r), [['devolver', 's-e-1', 20_000]])
  assert.equal(ver(n, mia.llave).devuelto, 20_000)
})
test('cambiar de hora conserva folio y llave, y suelta la mesa de antes', () => {
  const n = negocio(m, { elige: 'mapa' })
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana, { lugar: { mesa: 'm2' }, personas: 4, min: 1200 })
  const r = n.haz('cambia', ana, { ...n.pedido({ lugar: { mesa: 'm2' }, personas: 4, min: 1230 }), llave: mia.llave })
  assert.deepEqual([r.ok, r.mia.folio, r.mia.min], [true, mia.folio, 1230])
  assert.equal(n.base.reservas.length, 1)
  assert.equal(n.lee('lugares', { personas: 4, dia: mia.dia, min: 1080 }).mesas.find((x) => x.id === 'm2').libre, true)
})
test('al cambiar, su propia mesa se ve libre para ella y para nadie más', () => {
  const n = negocio(m, { elige: 'mapa' })
  const { mia } = n.aparta(n.comprobado(tel(1)), { lugar: { mesa: 'm2' }, personas: 4, min: 1200 })
  const libre = (mueve) => n.lee('lugares', { personas: 4, dia: mia.dia, min: 1200, mueve }).mesas.find((x) => x.id === 'm2').libre
  assert.deepEqual([libre(undefined), libre(mia.llave), libre('otra')], [false, true, false])
})
test('cambiar a algo que pide más dinero, o ya cambiada cuatro veces, se arregla por teléfono', () => {
  const n = negocio(m, anticipo)
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana)
  paga(n, mia.llave)
  const cambia = (mas) => n.haz('cambia', ana, { ...n.pedido(mas), llave: mia.llave })
  assert.equal(cambia({ personas: 4 }).porque, 'llama')
  for (const min of [1170, 1200, 1230, 1260]) assert.equal(cambia({ min }).ok, true)
  assert.equal(cambia({ min: 1170 }).porque, 'ya-no-se-puede')
  assert.equal(ver(n, mia.llave).puede.cambiar, false)
})
test('llegar suma una visita; marcar por error que no llegó se deshace', () => {
  const n = negocio(m, { antes: { minimo: 0, maximoDias: 30 } })
  const ana = n.comprobado(tel(1))
  n.aparta(ana, { dia: '2026-12-24', min: 780 })
  const { id } = enLibro(n, '2026-12-24')[0]
  n.ahora += 2 * HORA
  n.haz('noLlego', null, { id })
  assert.equal(enLibro(n, '2026-12-24')[0].faltas, 1)
  n.haz('siLlego', null, { id })
  assert.equal(n.haz('sienta', null, { id }).ok, true)
  const r = enLibro(n, '2026-12-24')[0]
  assert.deepEqual([r.estado, r.faltas, r.visitas], ['sentada', 0, 1])
})
test('la mesa se cambia desde el libro sólo a una libre', () => {
  const n = negocio(m)
  n.aparta(n.comprobado(tel(1)), { personas: 4 })
  n.aparta(n.comprobado(tel(2)), { personas: 4 })
  const [uno, dos] = enLibro(n)
  assert.equal(n.haz('poneMesa', null, { id: uno.id, mesa: dos.mesa.id }).ok, false)
  assert.equal(n.haz('poneMesa', null, { id: uno.id, mesa: 'm4' }).ok, true)
  assert.equal(enLibro(n).find((r) => r.id === uno.id).mesa.id, 'm4')
})
test('cambiar los ajustes no le mueve nada a quien ya reservó', () => {
  const n = negocio(m, anticipo)
  const { mia } = n.aparta(n.comprobado(tel(1)))
  n.ajustes = { ...n.ajustes, siempre: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 90_000 } }, cerrados: ['2026-12-26'] }
  assert.equal(ver(n, mia.llave).pide.total, 20_000)
  assert.equal(enLibro(n).length, 1)
})
test('el libro va por hora y trae las de la madrugada con su noche', () => {
  const n = negocio(m, { semana: m.semanaIgual({ desde: 20 * 60, hasta: 26 * 60 }) })
  n.aparta(n.comprobado(tel(1)), { min: 1470 })
  n.aparta(n.comprobado(tel(2)), { min: 1230 })
  assert.deepEqual(enLibro(n).map((r) => r.min), [1230, 1470])
})

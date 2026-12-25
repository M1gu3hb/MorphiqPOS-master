// El dinero de una reserva, por el libro: que siempre tenga salida, que cuente lo que sigue aquí y que nadie se brinque los topes.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { JUEVES, negocio, tel, trae } from './reservas-linea-comun.mjs'

let m, tira
before(async () => {
  ;({ m, tira } = await trae(['reservar/datos/servidor', 'reservar/datos/base', 'reservar/datos/ajustes', 'reservar/datos/fechas', 'reservar/datos/reglas', 'reservar/textos']))
})
after(() => tira?.())

const H = 3_600_000
const POR_PERSONA = { siempre: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 10_000 } } }
const suya = (t, llave) => t.base.reservas.find((r) => r.llave === llave)
const dinero = (t, llave) => m.dineroDe(t.base, suya(t, llave))
const enLibro = (t, llave) => t.lee('libro', { dia: suya(t, llave).dia, completo: true }).find((r) => r.id === suya(t, llave).id)
let serie = 0
/** Abre el cobro y contesta cómo mandar su aviso. */
const cobra = (t, q, llave, con = 'tarjeta') => {
  const p = t.haz('preparaPago', q, { llave, con, intento: `p${serie}` })
  const suyo = `x${++serie}`
  t.haz('anotaSuyo', null, { referencia: p.referencia, suyo })
  return { ...p, avisa: (mas = {}) => t.haz('avisaPago', null, { evento: `e${suyo}`, referencia: p.referencia, suyo, que: p.tipo === 'garantia' ? 'guardada' : 'pagado', monto: p.monto, ...mas }) }
}
/** El proveedor contesta a lo que se le pidió. */
const contesta = (t, sale, salio = true) => sale.mueve?.forEach((x) => t.haz('anotaDinero', null, { referencia: x.referencia, salio }))
const pagada = (t, n, mas) => {
  const q = t.comprobado(tel(n))
  const { mia } = t.aparta(q, mas)
  cobra(t, q, mia.llave).avisa()
  return { q, llave: mia.llave }
}

test('pagó dos veces y se le devolvió una: el libro dice lo que sigue aquí, no todo lo que entró', () => {
  const t = negocio(m, POR_PERSONA)
  const q = t.comprobado(tel(1))
  const { mia } = t.aparta(q)
  const [uno, dos] = [cobra(t, q, mia.llave), cobra(t, q, mia.llave, 'transferencia')]
  uno.avisa()
  contesta(t, dos.avisa())
  assert.deepEqual([enLibro(t, mia.llave).pagado, dinero(t, mia.llave).neto, enLibro(t, mia.llave).devuelto], [20_000, 20_000, 20_000])
})

test('ya pagó: si el cambio lo tendría que contestar una persona, que llame; su reserva y su dinero no se mueven', () => {
  const t = negocio(m, { ...POR_PERSONA, reglas: [{ id: 'r', cuando: { tipo: 'personas', desde: 6 }, trato: { revisa: true, cobro: 'nada' } }] })
  const q = t.comprobado(tel(2))
  const { mia } = t.aparta(q, { personas: 6 })
  t.haz('acepta', null, { id: suya(t, mia.llave).id })
  cobra(t, q, mia.llave).avisa()
  const c = t.haz('cambia', q, { ...t.pedido({ personas: 6, min: 21 * 60 }), llave: mia.llave })
  assert.deepEqual([c.ok, c.porque], [false, 'llama'])
  t.ahora += 5 * H
  assert.deepEqual([t.lee('mia', { llave: mia.llave }).estado, suya(t, mia.llave).min, dinero(t, mia.llave).neto], ['confirmada', 20 * 60 + 30, 60_000])
  // A menos personas ya no toca revisarla: ése sí se hace.
  const menos = t.haz('cambia', q, { ...t.pedido({ personas: 4, min: 21 * 60 }), llave: mia.llave })
  assert.deepEqual([menos.ok, menos.mia?.estado], [true, 'confirmada'])
})

test('con su tarjeta en garantía pasa igual; sin dinero de por medio, el cambio sí se vuelve a contestar', () => {
  const revisa = { siempre: { revisa: true, cobro: 'nada' } }
  const t = negocio(m, { siempre: { revisa: false, cobro: 'garantia', monto: { por: 'reserva', centavos: 25_000 } } })
  const { q, llave } = pagada(t, 3)
  t.ajustes = { ...t.ajustes, ...revisa }
  assert.equal(t.haz('cambia', q, { ...t.pedido({ min: 21 * 60 }), llave }).porque, 'ya-no-se-puede')
  assert.equal(t.lee('mia', { llave }).puede.cambiar, false, 'ni se le ofrece: todo cambio acabaría en «llama»')
  const s = negocio(m, revisa)
  const otro = s.comprobado(tel(4))
  const { mia } = s.aparta(otro)
  s.haz('acepta', null, { id: suya(s, mia.llave).id })
  assert.equal(s.haz('cambia', otro, { ...s.pedido({ min: 21 * 60 }), llave: mia.llave }).mia.estado, 'por-contestar')
})

test('una vencida con dinero adentro sale en lo que hay que revisar, y se devuelve', () => {
  const t = negocio(m, POR_PERSONA)
  const { q, llave } = pagada(t, 5)
  // Así quedaban antes las que se cambiaron y nadie contestó.
  t.base = { ...t.base, reservas: t.base.reservas.map((r) => ({ ...r, estado: 'por-contestar', vence: t.ahora - 1 })) }
  const [r] = t.lee('porRevisar', { completo: true })
  assert.deepEqual([r.estado, r.dinero, r.pagado, r.revisa], ['vencida', 'por-revisar', 20_000, { que: 'nadie-contesto', monto: 20_000 }])
  assert.equal(enLibro(t, llave).dinero, 'por-revisar')
  assert.equal(t.lee('mia', { llave }).dinero, 'por-revisar')
  const sale = t.haz('reintentaDinero', null, { id: r.id })
  assert.deepEqual(sale.mueve.map((x) => [x.que, x.monto]), [['devolver', 20_000]])
  contesta(t, sale)
  assert.deepEqual([dinero(t, llave).neto, dinero(t, llave).devuelto, t.lee('porRevisar', {}).length], [0, 20_000, 0])
  assert.equal(t.haz('reintentaDinero', null, { id: r.id }).ok, false, 'una sola vez')
  assert.equal(t.haz('cancela', q, { llave, intento: 'z' }).ok, false)
})

test('lo que llegó por otro monto se devuelve por lo que llegó, y lo atorado se vuelve a pedir igual', () => {
  const t = negocio(m, POR_PERSONA)
  const q = t.comprobado(tel(6))
  const { mia } = t.aparta(q)
  cobra(t, q, mia.llave).avisa({ monto: 15_000 })
  const [raro] = t.lee('porRevisar', {})
  assert.deepEqual([raro.revisa, dinero(t, mia.llave).neto], [{ que: 'otro-monto', monto: 15_000 }, 0])
  const sale = t.haz('reintentaDinero', null, { id: raro.id })
  assert.deepEqual(sale.mueve.map((x) => [x.que, x.monto]), [['devolver', 15_000]])
  contesta(t, sale, false)
  const [atorado] = t.lee('porRevisar', {})
  assert.deepEqual(atorado.revisa, { que: 'no-salio', monto: 15_000 })
  const otra = t.haz('reintentaDinero', null, { id: raro.id })
  assert.equal(otra.mueve[0].referencia, sale.mueve[0].referencia, 'con la misma referencia no se mueve dos veces')
  contesta(t, otra)
  assert.deepEqual([dinero(t, mia.llave).devuelto, t.lee('porRevisar', {}).length], [15_000, 0])
})

test('al cancelar, también se devuelve lo que llegó por otro monto', () => {
  const t = negocio(m, POR_PERSONA)
  const { q, llave } = pagada(t, 7)
  const raro = { ...t.base.pagos[0], referencia: 'otra', suyo: 'otro', estado: 'raro', monto: 5_000 }
  t.base = { ...t.base, pagos: [...t.base.pagos, raro] }
  const sale = t.haz('cancela', q, { llave, intento: 'a' })
  assert.deepEqual(sale.mueve.map((x) => x.monto).sort(), [20_000, 5_000])
})

test('un pago que llega cuando su hora ya pasó no confirma nada: se devuelve', () => {
  const t = negocio(m, POR_PERSONA)
  const q = t.comprobado(tel(8))
  const { mia } = t.aparta(q, { dia: '2026-12-25', min: 13 * 60 })
  const p = cobra(t, q, mia.llave)
  t.ahora = m.instanteDe('2026-12-25', 13 * 60, 'America/Mexico_City') + 1
  const sale = p.avisa()
  assert.deepEqual([t.lee('mia', { llave: mia.llave }).estado, sale.mueve.map((x) => x.que)], ['vencida', ['devolver']])
  contesta(t, sale)
  assert.equal(dinero(t, mia.llave).neto, 0)
  // Un momento antes, y con su mesa libre, sí.
  const s = negocio(m, POR_PERSONA)
  const otro = s.comprobado(tel(8))
  const dos = s.aparta(otro, { dia: '2026-12-25', min: 13 * 60 }).mia
  const tarde = cobra(s, otro, dos.llave)
  s.ahora = m.instanteDe('2026-12-25', 13 * 60, 'America/Mexico_City') - 60_000
  tarde.avisa()
  assert.equal(s.lee('mia', { llave: dos.llave }).estado, 'confirmada')
})

test('cuatro al día por teléfono, aunque lo compruebe otra vez, cambie de aparato o de red', () => {
  const t = negocio(m)
  let hechas = 0
  for (let v = 0; v < 6; v++) {
    const q = t.comprobado(tel(9), `red-${v}`)
    if (!q.aparato) break
    for (let i = 0; i < 6; i++) {
      const r = t.aparta(q, { dia: '2026-12-27', min: 13 * 60 + 30 * i })
      if (!r.ok) {
        assert.equal(r.porque, 'llama')
        break
      }
      hechas++
      t.haz('cancela', q, { llave: r.mia.llave, intento: `k${hechas}` })
    }
    t.ahora += 21 * 60_000
  }
  assert.equal(hechas, 4)
  // Al día siguiente, otra vez.
  t.ahora += 24 * H
  assert.equal(t.aparta(t.comprobado(tel(9)), { dia: '2026-12-27' }).ok, true)
})

test('los códigos del negocio también tienen tope al día', () => {
  assert.deepEqual([m.TOPES.codigo.porNegocioHora, m.TOPES.codigo.porNegocioDia], [100, 300], 'los mismos del motor')
  const t = negocio(m)
  t.base = { ...t.base, golpes: Array.from({ length: m.TOPES.codigo.porNegocioDia }, (_, i) => ({ de: 'negocio:codigo', cuando: t.ahora - 2 * H - i * 60_000 })) }
  const r = t.haz('mandaCodigo', t.quien(), { telefono: tel(10), reto: 'bien', intento: 'c1' })
  assert.deepEqual([r.ok, r.porque, r.espera > 0], [false, 'espera', true])
})

test('no llegó y sí llegó: vuelve a esperarse; si su mesa ya es de otro, se queda sin mesa y no encima', () => {
  const t = negocio(m, { elige: 'mapa', antes: { ...m.ajustesDeFabrica('llegan').antes, minimo: 0 } }, { ahora: JUEVES + 2 * H })
  const { mia } = t.aparta(t.comprobado(tel(11)), { dia: '2026-12-24', min: 14 * 60 + 30, lugar: { mesa: 'm1' } })
  const id = suya(t, mia.llave).id
  t.ahora = JUEVES + 2 * H + 50 * 60_000
  t.haz('noLlego', null, { id })
  const otra = t.aparta(t.comprobado(tel(12)), { dia: '2026-12-24', min: 15 * 60, lugar: { mesa: 'm1' } })
  assert.equal(otra.ok, true)
  assert.equal(t.haz('siLlego', null, { id }).ok, true)
  assert.deepEqual([suya(t, mia.llave).estado, suya(t, mia.llave).mesa], ['confirmada', null])
  // Y se le puede sentar en otra.
  assert.equal(t.haz('sienta', null, { id, mesa: 'm1' }).porque, 'ocupada')
  assert.equal(t.haz('sienta', null, { id, mesa: 'm6' }).ok, true)
  assert.deepEqual([suya(t, mia.llave).estado, suya(t, mia.llave).mesa], ['sentada', 'm6'])
})

test('no se le quita la falta a quien ya se le está cobrando, ni cuando el cobro se atoró', () => {
  const t = negocio(m, { siempre: { revisa: false, cobro: 'garantia', monto: { por: 'reserva', centavos: 25_000 } } })
  const { llave } = pagada(t, 13, { dia: '2026-12-25' })
  const id = suya(t, llave).id
  t.ahora = JUEVES + 34 * H
  t.haz('noLlego', null, { id })
  contesta(t, t.haz('cobraGarantia', null, { id }), false)
  assert.equal(t.haz('siLlego', null, { id }).ok, false)
})

test('son ellos: se anotan en la mesa donde ya están, y si no eran, vuelven a esperarse en la suya', () => {
  const t = negocio(m, { ...POR_PERSONA, elige: 'mapa' })
  const { llave } = pagada(t, 14, { dia: '2026-12-25', lugar: { mesa: 'm1' } })
  const id = suya(t, llave).id
  // En la m2 hay gente ahora mismo: por eso no se le puede «dar», pero sí decir que son ellos.
  t.ahora = JUEVES + 32 * H
  t.piso = [{ mesa: 'm2', dia: '2026-12-25', desde: 19 * 60, hasta: 22 * 60, personas: 2, enLinea: false }]
  assert.equal(t.haz('sienta', null, { id, mesa: 'm2' }).porque, 'ocupada')
  assert.equal(t.haz('sienta', null, { id, mesa: 'm2', ya: true }).ok, true)
  assert.deepEqual([suya(t, llave).estado, suya(t, llave).mesa, dinero(t, llave).neto], ['sentada', 'm2', 20_000])
  assert.equal(t.haz('levanta', null, { id }).ok, true)
  assert.deepEqual([suya(t, llave).estado, suya(t, llave).mesa], ['confirmada', 'm1'])
})

test('sólo se sienta la confirmada, ese día, y en una mesa que exista', () => {
  const t = negocio(m, POR_PERSONA)
  const q = t.comprobado(tel(15))
  const { mia } = t.aparta(q, { dia: '2026-12-25' })
  const id = suya(t, mia.llave).id
  t.ahora = JUEVES + 24 * H
  t.base = { ...t.base, reservas: t.base.reservas.map((r) => ({ ...r, vence: t.ahora + H })) }
  assert.equal(t.haz('sienta', null, { id }).ok, false, 'falta que pague')
  cobra(t, q, mia.llave).avisa()
  assert.equal(t.haz('sienta', null, { id, mesa: 'no-hay' }).ok, false)
  assert.equal(t.haz('sienta', null, { id }).ok, true)
})

test('lo viejo se borra solo cuando entra otra, como dice el aviso', () => {
  const t = negocio(m, { guardaDias: 30 })
  t.aparta(t.comprobado(tel(16)), { nombre: 'Vieja Ejemplo', respuestas: { alergias: 'mariscos' } })
  t.ahora += 40 * 24 * H
  assert.equal(t.aparta(t.comprobado(tel(17)), { dia: '2027-02-05' }).ok, true)
  const [vieja, nueva] = t.base.reservas
  assert.deepEqual([vieja.nombre, vieja.telefono, vieja.respuestas, vieja.llave], ['', '', {}, ''])
  assert.equal(nueva.nombre, 'Ana Ejemplo')
})

test('si ya pasó la hora de cancelar gratis, se dice antes de confirmar', () => {
  const p = { revisa: false, cobro: 'anticipo', total: 20_000, porque: 'siempre' }
  assert.match(m.diceTrato(p, 4), /Cancelas gratis hasta 4 horas antes\./)
  const tarde = m.diceTrato(p, 4, true)
  assert.doesNotMatch(tarde, /gratis/)
  assert.match(tarde, /Si cancelas, no se devuelve\./)
  assert.match(m.diceTrato({ ...p, cobro: 'garantia' }, 4, true), /sólo si no llegas o cancelas, \$200\./)
  assert.equal(m.diceTrato({ ...p, cobro: 'nada', total: 0 }, 4, true), null)
})

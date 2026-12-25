// Que nunca haya dos reservas a la vez en la misma mesa: ni al azar, ni en un negocio que no cierra.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { negocio, tel, trae, ZONA } from './reservas-linea-comun.mjs'

let m, tira
before(async () => {
  ;({ m, tira } = await trae(['reservar/datos/servidor', 'reservar/datos/base', 'reservar/datos/ajustes', 'reservar/datos/fechas', 'reservar/datos/reglas', 'reservar/datos/plano']))
})
after(() => tira?.())
const deVerdad = (r) => [m.instanteDe(r.dia, r.min, ZONA), m.instanteDe(r.dia, r.hasta, ZONA)]
const TODO_EL_DIA = () => ({ semana: m.semanaIgual({ desde: 6 * 60, hasta: 30 * 60 }) })

test('abierto las 24 horas: la de las 5:00 y la de las 6:00 del día siguiente no caben en la misma mesa', () => {
  const t = negocio(m, { elige: 'mapa', ...TODO_EL_DIA() })
  const pide = (n, dia, min) => t.aparta(t.comprobado(tel(n)), { dia, min, lugar: { mesa: 'm1' } })
  assert.equal(pide(1, '2026-12-26', 29 * 60).ok, true)
  const libre = (dia, min) => t.lee('lugares', { personas: 2, dia, min }).mesas.find((x) => x.id === 'm1').libre
  assert.deepEqual([libre('2026-12-27', 6 * 60), libre('2026-12-27', 6 * 60 + 30), libre('2026-12-26', 27 * 60 + 30)], [false, true, true])
  assert.equal(pide(2, '2026-12-27', 6 * 60).porque, 'ganada')
  assert.equal(pide(7, '2026-12-27', 6 * 60 + 30).ok, true)
  // Y al revés: primero la del día siguiente.
  const s = negocio(m, { elige: 'mapa', ...TODO_EL_DIA() })
  assert.equal(s.aparta(s.comprobado(tel(3)), { dia: '2026-12-27', min: 6 * 60, lugar: { mesa: 'm1' } }).ok, true)
  assert.equal(s.aparta(s.comprobado(tel(4)), { dia: '2026-12-26', min: 29 * 60, lugar: { mesa: 'm1' } }).porque, 'ganada')
})

test('de un día al otro también cuentan los lugares en línea, el «ya tienes» y cambiarla de mesa', () => {
  const t = negocio(m, { ...TODO_EL_DIA(), enLinea: 4 })
  const q = t.comprobado(tel(5))
  assert.equal(t.aparta(q, { dia: '2026-12-26', min: 29 * 60, personas: 4 }).ok, true)
  assert.equal(t.aparta(q, { dia: '2026-12-27', min: 6 * 60 }).porque, 'ya-tienes')
  assert.equal(t.aparta(t.comprobado(tel(6)), { dia: '2026-12-27', min: 6 * 60 }).porque, 'lleno')
  t.ajustes = { ...t.ajustes, enLinea: 100 }
  const otra = t.aparta(t.comprobado(tel(8)), { dia: '2026-12-27', min: 6 * 60 })
  const [a, b] = t.base.reservas
  assert.equal(otra.ok, true)
  assert.notEqual(a.mesa, b.mesa)
  assert.equal(t.haz('poneMesa', null, { id: b.id, mesa: a.mesa }).porque, 'ocupada')
})

test('una mesa fuera de servicio hoy no bloquea todo mañana', () => {
  const mapa = m.mapaDe({ getItem: () => null })
  const [o] = m.ocupaDe([{ n: 1, estado: 'fuera', minutos: 0, comensales: 0 }], mapa, { dia: '2026-12-26', min: 18 * 60 })
  assert.equal(m.seEncima(o, { dia: '2026-12-26', desde: 27 * 60, hasta: 28 * 60 }), true)
  assert.equal(m.seEncima(o, { dia: '2026-12-27', desde: 9 * 60, hasta: 10 * 60 }), false)
})

test('al azar: nunca dos vivas encimadas en la misma mesa, ni más gente que el tope, ni dinero de más', () => {
  let semilla = 7
  const az = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  const cuenta = { apartadas: 0, movidas: 0 }
  for (let vuelta = 0; vuelta < 40; vuelta++) {
    const elige = ['mapa', 'zona', 'asignan'][az(3)]
    const [desde, hasta] = [[13, 23], [18, 27], [6, 30]][az(3)]
    const enLinea = [12, 20, 100][az(3)]
    const siempre = [{ revisa: false, cobro: 'nada' }, { revisa: true, cobro: 'nada' }, { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 5033 } }, { revisa: true, cobro: 'anticipo', monto: { por: 'persona', centavos: 5033 } }, { revisa: false, cobro: 'garantia', monto: { por: 'reserva', centavos: 25_000 } }][az(5)]
    const t = negocio(m, { elige, enLinea, semana: m.semanaIgual({ desde: desde * 60, hasta: hasta * 60 }), siempre })
    const llaves = []
    const cobros = []
    const lugar = () => (elige === 'mapa' ? { mesa: `m${1 + az(7)}` } : elige === 'zona' ? { zona: ['salon', 'terraza', 'barra'][az(3)] } : null)
    const pide = () => ({ dia: `2026-12-${25 + az(3)}`, min: desde * 60 + 30 * az((hasta - desde) * 2), personas: 1 + az(8), lugar: lugar() })
    const mueve = (r) => r?.mueve?.forEach((x) => t.haz('anotaDinero', null, { referencia: x.referencia, salio: az(5) > 0 }))
    for (let i = 0; i < 90; i++) {
      const que = az(16)
      if (que < 5) {
        const q = t.comprobado(tel(vuelta * 100 + i))
        const r = q.aparato ? t.aparta(q, pide()) : q
        if (r.ok) (cuenta.apartadas++, llaves.push([r.mia.llave, q]))
      } else if (que === 15 || !llaves.length) t.ahora += az(60) * 60_000
      else {
        const [llave, q] = llaves[az(llaves.length)]
        const id = t.base.reservas.find((r) => r.llave === llave).id
        if (que <= 6) cuenta.movidas += Number(t.haz('cambia', q, { ...t.pedido(pide()), llave }).ok)
        else if (que === 7) cuenta.movidas += Number(t.haz('poneMesa', null, { id, mesa: `m${1 + az(7)}` }).ok)
        else if (que <= 9) {
          const c = t.haz('preparaPago', q, { llave, con: az(2) ? 'tarjeta' : 'transferencia', intento: `p${i}` })
          const suyo = `s${vuelta}-${i}`
          if (c.ok) (t.haz('anotaSuyo', null, { referencia: c.referencia, suyo }), cobros.push({ ...c, suyo }))
        } else if (que === 10 && cobros.length) {
          const c = cobros[az(cobros.length)]
          mueve(t.haz('avisaPago', null, { evento: `e${c.suyo}`, referencia: c.referencia, suyo: c.suyo, que: az(6) === 0 ? 'no-paso' : c.tipo === 'garantia' ? 'guardada' : 'pagado', monto: az(9) === 0 ? c.monto - 1 : c.monto }))
        } else if (que === 11) mueve(t.haz(['cancelaCasa', 'acepta', 'rechaza'][az(3)], null, { id }))
        else if (que === 12) mueve(t.haz('cancela', q, { llave, intento: `k${i}` }))
        else if (que === 13) mueve(t.haz('reintentaDinero', null, { id }))
        else t.haz(['noLlego', 'siLlego', 'sienta', 'levanta'][az(4)], null, { id })
      }
      const vivas = t.base.reservas.filter((r) => m.viva(r, t.ahora))
      for (const r of vivas)
        for (const o of vivas) {
          if (r.id >= o.id || !r.mesa || r.mesa !== o.mesa) continue
          const [[a0, a1], [b0, b1]] = [deVerdad(r), deVerdad(o)]
          assert.ok(a1 <= b0 || b1 <= a0, `encimadas en ${r.mesa}, vuelta ${vuelta}, paso ${i}`)
        }
      const revisar = new Set(t.lee('porRevisar', {}).map((r) => r.id))
      for (const r of t.base.reservas) {
        const d = m.dineroDe(t.base, r)
        assert.ok(Number.isInteger(d.neto) && d.neto >= 0 && d.neto + d.devuelto <= d.pagado && d.neto <= r.pide.total, JSON.stringify(d))
        const e = m.estadoDe(r, t.ahora)
        if ((e === 'cancelada' || e === 'rechazada') && !r.cancela.cobra) assert.equal(d.neto, 0, `se quedó dinero de una ${e}`)
        if (e === 'vencida' && d.neto > 0) assert.ok(revisar.has(r.id), 'dinero en una vencida que nadie ve')
      }
    }
  }
  assert.ok(cuenta.apartadas > 300 && cuenta.movidas > 40, JSON.stringify(cuenta))
})

// Las reservaciones en línea por dentro (src/reservar/datos/): fechas con la zona del negocio, qué horas y qué mesas hay, y
// qué se le pide a cada quien. Puras cuentas.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { JUEVES, PLANO, trae, ZONA } from './reservas-linea-comun.mjs'

let m, tira
before(async () => ({ m, tira } = await trae(['reservar/datos/fechas', 'reservar/datos/reglas', 'reservar/datos/ajustes'])))
after(() => tira())

const tramo = { desde: 13 * 60, hasta: 23 * 60 }
const ajustes = (mas = {}) => ({ ...m.ajustesDeFabrica('llegan'), semana: m.semanaIgual(tramo), enLinea: 100, maxPersonas: 8, ...mas })
const pared = (ms = JUEVES) => m.paredDe(ms, ZONA)

// ─── Fechas ───
test('el día es el del negocio: a las 23:30 de México, en Londres ya es otro', () => {
  assert.deepEqual(m.paredDe(Date.UTC(2026, 11, 27, 5, 30), ZONA), { dia: '2026-12-26', min: 23 * 60 + 30 })
})
test('pasada la medianoche sigue siendo la misma noche hasta la hora en que cambia el día', () => {
  assert.deepEqual(m.paredDe(Date.UTC(2026, 11, 27, 6, 30), ZONA), { dia: '2026-12-26', min: 24 * 60 + 30 })
  assert.deepEqual(m.paredDe(Date.UTC(2026, 11, 27, 11, 0), ZONA), { dia: '2026-12-27', min: 5 * 60 })
})
test('de la hora de la pared al instante y de regreso, también en zonas con horario de verano', () => {
  for (const zona of [ZONA, 'America/Tijuana', 'America/New_York', 'UTC'])
    for (const [dia, min] of [['2026-12-26', 1230], ['2026-03-08', 780], ['2026-11-01', 1200], ['2026-12-31', 1470]]) assert.deepEqual(m.paredDe(m.instanteDe(dia, min, zona), zona), { dia, min }, `${zona} ${dia} ${min}`)
  assert.equal(m.instanteDe('2026-12-26', 1470, ZONA), Date.UTC(2026, 11, 27, 6, 30))
  // La madrugada en que el reloj se adelanta, las 2:30 no existen: caen en las 3:30, nunca antes.
  for (const zona of ['America/Tijuana', 'America/Ciudad_Juarez']) assert.deepEqual(m.paredDe(m.instanteDe('2027-03-13', 1440 + 150, zona), zona), { dia: '2027-03-13', min: 1440 + 210 }, zona)
})
test('sumar días cruza meses, años y bisiestos', () => {
  assert.equal(m.sumaDias('2026-12-31', 1), '2027-01-01')
  assert.equal(m.sumaDias('2028-02-28', 1), '2028-02-29')
  assert.equal(m.sumaDias('2026-03-01', -1), '2026-02-28')
  assert.equal(m.diaDeSemana('2026-12-26'), 6)
  assert.equal(m.entreDias('2026-12-24', '2027-01-02'), 9)
})
test('se dice como se habla: hoy, mañana, y si no, el día y la fecha', () => {
  assert.equal(m.diceDia('2026-12-24', '2026-12-24'), 'hoy')
  assert.equal(m.diceDia('2026-12-25', '2026-12-24'), 'mañana')
  assert.equal(m.diceDia('2026-12-26', '2026-12-24'), 'sábado 26')
  assert.equal(m.diceDia('2027-01-09', '2026-12-24'), 'sábado 9 de enero')
  assert.equal(m.enHora(1470), '00:30')
})

// ─── Qué se pide ───
const cobro = (centavos, por = 'persona') => ({ revisa: false, cobro: 'anticipo', monto: { por, centavos } })
test('«De 6 en adelante, con anticipo»: con 5 nada, con 6 el total de las seis', () => {
  const a = ajustes({ reglas: [{ id: 'a', cuando: { tipo: 'personas', desde: 6 }, trato: cobro(10_000) }] })
  assert.deepEqual(m.quePide(a, { personas: 5, dia: '2026-12-26', min: 1200, faltas: 0 }), { revisa: false, cobro: 'nada', total: 0, porque: 'siempre' })
  assert.deepEqual(m.quePide(a, { personas: 6, dia: '2026-12-26', min: 1200, faltas: 0 }), { revisa: false, cobro: 'anticipo', total: 60_000, porque: 'regla' })
})
test('dos reglas a la vez se suman: contesta el restaurante y se pide el monto mayor', () => {
  const a = ajustes({
    reglas: [
      { id: 'a', cuando: { tipo: 'personas', desde: 4 }, trato: cobro(10_000) },
      { id: 'b', cuando: { tipo: 'dias', dias: [6] }, trato: { revisa: true, cobro: 'nada' } },
      { id: 'c', cuando: { tipo: 'hora', desde: 1200 }, trato: cobro(50_000, 'reserva') },
    ],
  })
  assert.deepEqual(m.quePide(a, { personas: 4, dia: '2026-12-26', min: 1230, faltas: 0 }), { revisa: true, cobro: 'anticipo', total: 50_000, porque: 'regla' })
  assert.deepEqual(m.quePide(a, { personas: 4, dia: '2026-12-25', min: 1100, faltas: 0 }), { revisa: false, cobro: 'anticipo', total: 40_000, porque: 'regla' })
})
test('tal día del calendario lleva lo suyo, y a quien ya faltó se le pide anticipo o lo revisan', () => {
  const a = ajustes({ reglas: [{ id: 'a', cuando: { tipo: 'fecha', dia: '2026-12-31' }, trato: { revisa: false, cobro: 'garantia', monto: { por: 'persona', centavos: 30_000 } } }] })
  assert.equal(m.quePide(a, { personas: 2, dia: '2026-12-31', min: 1200, faltas: 0 }).cobro, 'garantia')
  assert.equal(m.quePide(a, { personas: 2, dia: '2026-12-30', min: 1200, faltas: 0 }).cobro, 'nada')
  const falto = { desde: 1, pide: 'anticipo', monto: { por: 'persona', centavos: 15_000 } }
  assert.deepEqual(m.quePide(ajustes({ siFalto: falto }), { personas: 2, dia: '2026-12-30', min: 1200, faltas: 1 }), { revisa: false, cobro: 'anticipo', total: 30_000, porque: 'falto' })
  assert.equal(m.quePide(ajustes({ siFalto: { ...falto, pide: 'reviso' } }), { personas: 2, dia: '2026-12-30', min: 1200, faltas: 2 }).revisa, true)
  assert.equal(m.quePide(ajustes({ siFalto: { ...falto, desde: 2 } }), { personas: 2, dia: '2026-12-30', min: 1200, faltas: 1 }).cobro, 'nada')
})
test('ningún monto pasa del tope ni queda con fracciones', () => {
  const a = ajustes({ siempre: cobro(900_000) })
  assert.equal(m.quePide(a, { personas: 8, dia: '2026-12-30', min: 1200, faltas: 0 }).total, m.TOPES.montoMaximo)
})

// ─── Qué horas hay ───
const dia = (a, mas = {}) => m.horasDe({ ajustes: a, plano: PLANO, ocupa: [], ahora: pared(), zona: ZONA, dia: '2026-12-26', personas: 2, faltas: 0, ...mas })
test('las horas salen del horario, cada media hora, y la última deja una hora para cenar', () => {
  const h = dia(ajustes())
  assert.equal(h[0].min, 780)
  assert.equal(h.at(-1).min, 22 * 60)
  assert.equal(h.length, 19)
  assert.ok(h.every((x) => x.hay === 'si'))
})
test('un negocio que cierra a las 2 de la mañana da mesa a las 00:30 de esa misma noche', () => {
  const h = dia(ajustes({ semana: m.semanaIgual({ desde: 20 * 60, hasta: 26 * 60 }) }))
  assert.ok(h.some((x) => x.min === 1470))
  assert.equal(h.at(-1).min, 25 * 60)
})
test('dos turnos el mismo día: entre la comida y la cena no hay nada', () => {
  const h = dia(ajustes({ semana: Array.from({ length: 7 }, () => [{ desde: 780, hasta: 960 }, { desde: 1140, hasta: 1380 }]) })).map((x) => x.min)
  assert.ok(h.includes(900) && h.includes(1140) && !h.includes(1020))
})
test('hoy no se ofrece lo que ya pasó ni lo que queda a menos de la anticipación', () => {
  const h = m.horasDe({ ajustes: ajustes({ antes: { minimo: 120, maximoDias: 30 } }), plano: PLANO, ocupa: [], ahora: pared(), zona: ZONA, dia: '2026-12-24', personas: 2, faltas: 0 })
  assert.equal(h[0].min, 14 * 60)
})
test('un día cerrado, uno de descanso y uno demasiado lejos no se dan', () => {
  const semana = m.semanaIgual(tramo).map((t, i) => (i === 1 ? [] : t))
  const d = m.diasDe({ ajustes: ajustes({ semana, cerrados: ['2026-12-25'], antes: { minimo: 60, maximoDias: 10 } }), plano: PLANO, ocupa: [], ahora: pared(), zona: ZONA, personas: 2 })
  const de = (x) => d.find((y) => y.dia === x)?.hay
  assert.equal(d[0].dia, '2026-12-24')
  assert.equal(d.at(-1).dia, '2027-01-03')
  assert.deepEqual([de('2026-12-25'), de('2026-12-28'), de('2026-12-26')], ['cerrado', 'cerrado', 'si'])
})

// ─── Qué mesa toca ───
const ocupada = (mesa, desde, personas = 4, mas = {}) => ({ mesa, dia: '2026-12-26', desde, hasta: desde + 90, personas, enLinea: true, ...mas })
test('una mesa apartada estorba mientras dura, ni antes ni después', () => {
  const lugares = (min) => m.lugaresDe({ ajustes: ajustes({ elige: 'mapa' }), plano: PLANO, ocupa: [ocupada('m2', 1200)], dia: '2026-12-26', min, personas: 4 }).mesas.find((x) => x.id === 'm2').libre
  assert.deepEqual([1110, 1140, 1200, 1260, 1290].map(lugares), [true, false, false, false, true])
})
test('el mapa sólo dice libre o no: ni quién, ni cuántos, ni hasta cuándo', () => {
  const l = m.lugaresDe({ ajustes: ajustes({ elige: 'mapa' }), plano: PLANO, ocupa: [ocupada('m2', 1200)], dia: '2026-12-26', min: 1200, personas: 2 })
  for (const x of [...l.mesas, ...l.zonas]) assert.deepEqual(Object.keys(x).sort(), ['id', 'libre'])
})
test('se asigna la mesa más justa; el banco de la barra sólo a quien viene solo y lo escoge', () => {
  const p = { ajustes: ajustes(), plano: PLANO, ocupa: [], dia: '2026-12-26', min: 1200 }
  assert.equal(m.mesaPara({ ...p, personas: 2 }).id, 'm1')
  assert.equal(m.mesaPara({ ...p, personas: 3 }).id, 'm2')
  assert.equal(m.mesaPara({ ...p, personas: 3, seccion: 'terraza' }).id, 'm5')
  assert.equal(m.mesaPara({ ...p, personas: 1 }).id, 'm1')
  assert.equal(m.mesaPara({ ...p, personas: 1, seccion: 'barra' }).id, 'm7')
  assert.equal(m.mesaPara({ ...p, personas: 9 }), null)
})
test('lo que no se da en línea no sale: ni la mesa, ni la sección', () => {
  const a = ajustes({ elige: 'mapa', mesasFuera: ['m2'], zonasFuera: ['terraza'] })
  assert.deepEqual(m.planoEnLinea(a, PLANO).mesas.map((x) => x.id), ['m1', 'm3', 'm4', 'm7'])
  assert.deepEqual(m.planoEnLinea(a, PLANO).zonas.map((x) => x.id), ['salon', 'barra'])
  assert.equal(m.mesaPara({ ajustes: a, plano: PLANO, ocupa: [], dia: '2026-12-26', min: 1200, personas: 4 }).id, 'm3')
})
test('en línea no se pasa de sus lugares, aunque sobren mesas; lo que reserva la casa no gasta de ahí', () => {
  const a = ajustes({ enLinea: 6 })
  const hay = (ocupa, personas) => m.horasDe({ ajustes: a, plano: PLANO, ocupa, ahora: pared(), zona: ZONA, dia: '2026-12-26', personas, faltas: 0 }).find((x) => x.min === 1200).hay
  assert.notEqual(hay([ocupada('m2', 1200, 4)], 2), 'no')
  assert.equal(hay([ocupada('m2', 1200, 4)], 3), 'no')
  assert.notEqual(hay([ocupada('m2', 1200, 4, { enLinea: false })], 3), 'no')
  // Dos que no se encuentran entre sí no se suman.
  assert.notEqual(hay([ocupada('m2', 1110, 4), ocupada('m3', 1290, 4)], 2), 'no')
})
test('un grupo grande ocupa la mesa más tiempo', () => {
  const a = ajustes({ dura: { chica: 90, grande: 150, grandeDesde: 5 } })
  assert.equal(m.duraPara(a, 4), 90)
  assert.equal(m.duraPara(a, 5), 150)
})
test('si su zona ya se llenó, se propone una mesa de otra a la misma hora', () => {
  const llena = ['m1', 'm2', 'm3', 'm4'].map((id) => ocupada(id, 1200))
  const [una] = m.parecidasA({ ajustes: ajustes({ elige: 'mapa' }), plano: PLANO, ocupa: llena, ahora: pared(), zona: ZONA, dia: '2026-12-26', min: 1200, personas: 4, faltas: 0, lugar: { mesa: 'm2' } })
  assert.deepEqual(una, { dia: '2026-12-26', min: 1200, lugar: { mesa: 'm5' }, nombre: 'Mesa 5, Terraza' })
})
test('si esa hora ya no se puede, se proponen las más parecidas, primero la misma hora', () => {
  const llena = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].map((x) => ocupada(x, 1200))
  const p = m.parecidasA({ ajustes: ajustes(), plano: PLANO, ocupa: llena, ahora: pared(), zona: ZONA, dia: '2026-12-26', min: 1200, personas: 2, faltas: 0, lugar: null })
  assert.equal(p.length, 3)
  assert.deepEqual(p.map((x) => x.min).slice(0, 2).sort(), [1110, 1290])
  const una = m.parecidasA({ ajustes: ajustes({ elige: 'mapa' }), plano: PLANO, ocupa: [ocupada('m2', 1200)], ahora: pared(), zona: ZONA, dia: '2026-12-26', min: 1200, personas: 4, faltas: 0, lugar: { mesa: 'm2' } })
  assert.deepEqual(una[0], { dia: '2026-12-26', min: 1200, lugar: { mesa: 'm3' }, nombre: 'Mesa 3, Salón' })
})

// ─── Lo que se guarda ───
test('lo guardado se revisa: lo que no se entiende vuelve a lo de fábrica y nada queda fuera de sus límites', () => {
  const f = m.ajustesDeFabrica('llegan')
  assert.deepEqual(m.leerAjustes(null), f)
  assert.deepEqual(m.leerAjustes('hola'), f)
  const a = m.leerAjustes({ ...f, enLinea: -4, maxPersonas: 900, cada: 7, semana: [[{ desde: 900, hasta: 100 }]], cerrados: ['mañana', '2026-12-25', '2026-12-25'], textos: { titulo: 'x'.repeat(500), bienvenida: 4 }, reglas: [{ id: 'a', cuando: { tipo: 'personas', desde: 6 }, trato: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 1.5 } } }, 'x'], guardaDias: 99999, cancela: { horas: -1 } })
  assert.equal(a.enLinea, 0)
  assert.equal(a.maxPersonas, m.TOPES.personas)
  assert.equal(a.cada, f.cada)
  assert.deepEqual(a.semana, f.semana)
  assert.deepEqual(a.cerrados, ['2026-12-25'])
  assert.ok(a.textos.titulo.length <= 60)
  assert.deepEqual(a.reglas, [])
  assert.ok(a.guardaDias <= 365)
  assert.equal(a.cancela.horas, 0)
  assert.deepEqual(m.leerAjustes(JSON.parse(JSON.stringify(f))), f)
})
test('las cuatro formas de trabajar son distintas y se reconoce cuál es, o que ya la movieron', () => {
  const formas = ['llegan', 'confirmo', 'anticipo', 'eligen']
  for (const x of formas) assert.equal(m.formaDe(m.ajustesDeFabrica(x)), x)
  assert.equal(m.formaDe({ ...m.ajustesDeFabrica('llegan'), elige: 'mapa', siempre: { revisa: true, cobro: 'nada' } }), null)
  // Cambiar de forma no toca lo que es del negocio: horario, cierres, cara y textos.
  const mio = { ...m.ajustesDeFabrica('llegan'), cerrados: ['2026-12-25'], textos: { titulo: 'Hola', bienvenida: '', gracias: '' } }
  const otra = m.conForma(mio, 'anticipo')
  assert.deepEqual([otra.cerrados, otra.textos, otra.siempre.cobro], [mio.cerrados, mio.textos, 'anticipo'])
})

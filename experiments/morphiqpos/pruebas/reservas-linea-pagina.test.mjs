// Lo que la página decide sola: a qué paso va, qué dice, y la cita para el calendario. Sin navegador.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'

import { trae } from './reservas-linea-comun.mjs'

let m, tira
before(async () => ({ m, tira } = await trae(['reservar/pasos', 'reservar/textos', 'reservar/calendario', 'reservar/semanas', 'reservar/escena', 'reservar/datos/plano'])))
after(() => tira())

const nada = { personas: 2, dia: null, min: null, lugar: null, cualquiera: false, nombre: '', respuestas: {} }

test('los pasos son los que hacen falta: sin escoger lugar si lo pone el restaurante', () => {
  assert.deepEqual(m.pasosDe('asignan'), ['personas', 'dia', 'hora', 'quien'])
  assert.deepEqual(m.pasosDe('mapa'), ['personas', 'dia', 'hora', 'lugar', 'quien'])
})
test('siempre se va al primero que falta, y al corregir uno se regresa a donde iba', () => {
  assert.equal(m.queFalta('mapa', nada), 'dia')
  assert.equal(m.queFalta('mapa', { ...nada, dia: '2026-12-26' }), 'hora')
  assert.equal(m.queFalta('mapa', { ...nada, dia: '2026-12-26', min: 1230 }), 'lugar')
  assert.equal(m.queFalta('mapa', { ...nada, dia: '2026-12-26', min: 1230, cualquiera: true }), 'quien')
  assert.equal(m.queFalta('asignan', { ...nada, dia: '2026-12-26', min: 1230 }), 'quien')
})
test('la hora se dice como la dice la gente, también pasada la medianoche', () => {
  assert.equal(m.diceHora(1230), '20:30')
  assert.equal(m.diceHora(1470), '00:30')
  assert.equal(m.dicePersonas(1), '1 persona')
  assert.equal(m.dicePersonas(4), '4 personas')
})
test('el dinero se dice en pesos, sin centavos si no los hay', () => {
  assert.equal(m.pesos(40_000), '$400')
  assert.equal(m.pesos(123_450), '$1,234.50')
})
test('lo que se va a pedir se dice antes de confirmar', () => {
  const pide = (x) => ({ revisa: false, cobro: 'nada', total: 0, porque: 'siempre', ...x })
  assert.equal(m.diceTrato(pide({}), null), null)
  assert.match(m.diceTrato(pide({ cobro: 'anticipo', total: 40_000 }), null), /^Se aparta con \$400\. Se descuentan de tu cuenta\.$/)
  assert.match(m.diceTrato(pide({ cobro: 'anticipo', total: 40_000 }), 4), /Cancelas gratis hasta 4 horas antes\.$/)
  assert.match(m.diceTrato(pide({ cobro: 'garantia', total: 50_000 }), null), /No se cobra nada hoy: sólo si no llegas, \$500\./)
  assert.match(m.diceTrato(pide({ revisa: true }), null), /te contesta/)
})
test('todos los «no» tienen su frase, y ninguna dice que el teléfono está bloqueado', () => {
  for (const p of ['cerrada', 'datos', 'dia-cerrado', 'muy-pronto', 'muy-lejos', 'lleno', 'ganada', 'ocupada', 'no-cabe', 'telefono', 'codigo-malo', 'codigo-vencido', 'sin-comprobar', 'espera', 'robot', 'llama', 'ya-tienes', 'no-encontrada', 'ya-no-se-puede', 'pago', 'sin-red', 'fallo']) assert.ok(m.diceNo({ ok: false, porque: p }).length > 8, p)
  assert.doesNotMatch(m.diceNo({ ok: false, porque: 'llama' }), /bloque/i)
})
test('el calendario empieza en lunes, trae semanas completas y apaga lo que no se puede', () => {
  const libres = Array.from({ length: 31 }, (_, i) => ({ dia: m.mas('2026-12-24', i), hay: i === 1 ? 'lleno' : 'si' }))
  const s = m.semanasDe(libres)
  assert.equal(s.length, 5)
  assert.ok(s.every((x) => x.length === 7))
  assert.equal(s[0][0].dia, '2026-12-21')
  assert.deepEqual(s[0].map((d) => d.hay), ['pasado', 'pasado', 'pasado', 'si', 'lleno', 'si', 'si'])
  assert.equal(s[0][3].hoy, true)
  // El primero de enero dice su mes.
  assert.equal(s.flat().find((d) => d.dia === '2027-01-01').mes, 'ene')
})
test('la cita para el calendario lleva la hora del negocio, el folio y nada que se rompa', () => {
  const c = m.cita({ folio: 'ABC2345', dia: '2026-12-26', min: 1470, dura: 90, personas: 4 }, { nombre: 'Café; «Uno», dos', domicilio: 'Orizaba 118\nRoma', zona: 'America/Mexico_City', enlace: 'https://ejemplo.test/r/tizne#x', ahora: Date.UTC(2026, 11, 24) })
  // 00:30 de la noche del 26 es el 27, 06:30 en Londres.
  assert.match(c, /DTSTART:20261227T063000Z\r\nDTEND:20261227T080000Z/)
  assert.match(c, /SUMMARY:Mesa para 4 en Café\\; «Uno»\\, dos/)
  assert.match(c, /LOCATION:Orizaba 118\\nRoma/)
  assert.ok(c.split('\r\n').every((r) => new TextEncoder().encode(r).length <= 75))
  assert.ok(c.startsWith('BEGIN:VCALENDAR\r\n') && c.endsWith('END:VCALENDAR\r\n'))
})

test('la hoja mide lo que lleva y nunca más de lo que cabe, en el teléfono y al lado', () => {
  assert.equal(m.altoDeHoja({ w: 1440, h: 900, alto: 170, cima: 80 }), 170)
  assert.equal(m.altoDeHoja({ w: 1440, h: 640, alto: 900, cima: 80 }), 600)
  assert.equal(m.altoDeHoja({ w: 390, h: 800, alto: 900, cima: 100 }), 700)
  assert.equal(m.altoDeHoja({ w: 390, h: 40, alto: 300, cima: 100 }), 0)
})
test('la escena es lo que deja libre la hoja, y la mesa siempre cabe', () => {
  const tel = m.escenaDe({ w: 390, h: 800, hoja: 420, cima: 100 })
  assert.deepEqual(tel, { x: 0, y: 100, w: 390, h: 280 })
  const { y, escala } = m.enEscena(tel)
  assert.equal(y, 240)
  assert.ok(300 * escala <= 280)
  // En una pantalla ancha la hoja va al lado y no le quita alto.
  assert.deepEqual(m.escenaDe({ w: 1440, h: 900, hoja: 420, cima: 80 }), { x: 0, y: 80, w: 980, h: 796 })
})
/** Si se ve entera adentro de esa caja, ya recorrida. */
const seVe = (plano, x, c, e) => {
  const q = m.dondeQuedo(plano, x.id, c)
  const [w, h] = [(x.w * 10 * c.k) / 2, (x.h * 10 * c.k) / 2]
  return q.x - w >= e.x - 0.5 && q.x + w <= e.x + e.w + 0.5 && q.y - h >= e.y - 0.5 && q.y + h <= e.y + e.h + 0.5
}
test('en el teléfono más chico el salón cabe entero: ninguna mesa debajo de las pestañas ni de la hoja', () => {
  const plano = m.planoDe(m.mapaDe({ getItem: () => null }))
  for (const [w, h] of [[320, 640], [375, 667], [390, 844]]) {
    const e = m.escenaDe({ w, h, hoja: 218, cima: m.cimaDe({ w, h }, 'lugar') })
    for (const z of plano.zonas) {
      const c = m.encuadra(plano, z.id, m.libreDe(e, plano.zonas.length), false)
      for (const x of plano.mesas.filter((y) => y.zona === z.id)) assert.ok(seVe(plano, x, c, m.libreDe(e, plano.zonas.length)), `${w}×${h} ${z.nombre} ${x.nombre}`)
    }
  }
})
test('lo que se recorre se pierde antes del encabezado y de la hoja; lo que cabe no se corta', () => {
  const e = { x: 0, y: 116, w: 390, h: 420 }
  const zona = (alto) => ({ pisos: [{ id: 'p', nombre: '', alto }], zonas: [{ id: 'z', nombre: 'Salón', piso: 'p', barra: false, x0: 0, y0: 0, x1: 60, y1: alto }], mesas: [{ id: 'a', nombre: '1', zona: 'z', forma: 'redonda', sillas: 4, x: 9, y: 9, w: 9, h: 9 }] })
  const corta = (alto) => m.ventanaDe(e, m.encuadra(zona(alto), 'z', e, false))
  assert.equal(corta(40), null)
  assert.deepEqual(corta(300), { desde: 116, hasta: 536 })
})
test('con una sola zona no hay pestañas: el mapa empieza donde acaba el encabezado', () => {
  const e = { x: 0, y: 116, w: 390, h: 420 }
  assert.deepEqual(m.libreDe(e, 1), e)
  assert.ok(m.libreDe(e, 2).y > e.y)
})
test('la zona que no cabe se recorre con el dedo hasta su última mesa, y ni un paso más', () => {
  const zona = { id: 'z', nombre: 'Salón', piso: 'a', x0: 1, y0: 1, x1: 140, y1: 120 }
  const mesa = (id, x, y) => ({ id, nombre: id, zona: 'z', forma: 'redonda', sillas: 2, x, y, w: 7, h: 7 })
  const plano = { pisos: [{ id: 'a', nombre: '', alto: 120 }], zonas: [zona], mesas: [mesa('1', 5, 5), mesa('2', 136, 5), mesa('3', 5, 116), mesa('4', 136, 116)] }
  const e = { x: 0, y: 66, w: 320, h: 350 }
  const c = m.encuadra(plano, 'z', e, false)
  assert.ok(c.corre.x > 0 && c.corre.y > 0)
  for (const x of plano.mesas) {
    assert.equal(seVe(plano, x, c, e), false)
    assert.ok(seVe(plano, x, m.recorre(c, m.hacia(plano, x.id, c)), e), x.id)
  }
  assert.deepEqual(m.recorre(c, { x: 9999, y: -9999 }), m.recorre(c, { x: c.corre.x, y: -c.corre.y }))
})
test('cada mesa se toca como de 44, aunque se dibuje más chica, y la zona queda al centro', () => {
  const plano = { pisos: [{ id: 'a', nombre: '', alto: 62 }, { id: 'b', nombre: '', alto: 62 }], zonas: [], mesas: [] }
  for (const w of [320, 390, 768, 1200])
    for (const z of [{ piso: 'a', x0: 1, y0: 1, x1: 60, y1: 62 }, { piso: 'b', x0: 64, y0: 50, x1: 100, y1: 59 }]) {
      const c = m.camaraDe(plano, z, { x: 0, y: 100, w, h: 300 }, 7)
      assert.ok(7 * 10 * c.k >= 29.9, `${w}`)
      assert.ok((7 * 10 + 2 * m.faltaAlDedo({ w: 7, h: 9 }, c)) * c.k >= 43.9, `${w}`)
      const centro = m.enPantalla(c, (z.x0 + z.x1) / 2, m.alturaDelPiso(plano, z.piso) + (z.y0 + z.y1) / 2)
      assert.ok(Math.abs(centro.x - w / 2) < 0.01 && Math.abs(centro.y - 250) < 0.01)
    }
  assert.equal(m.alturaDelPiso(plano, 'b'), 78)
})
// El teléfono de la configuración vive dentro de otra página que sí se desplaza.
test('nada de la página de reservas se queda con el dedo al llegar a su tope', async () => {
  const src = new URL('../src/', import.meta.url)
  const hojas = [...(await readdir(new URL('reservar/hojas/', src))).map((x) => `reservar/hojas/${x}`), 'styles/partes/rl.css']
  for (const h of hojas) assert.doesNotMatch(await readFile(new URL(h, src), 'utf8'), /overscroll-behavior(-y)?:\s*(contain|none)/, h)
})

test('si al cambiar cuántos son su hora ya no se da, se vuelve a preguntar', () => {
  const horas = [{ min: 1200, hay: 'no' }, { min: 1230, hay: 'pocas' }]
  assert.equal(m.yaNoSeDa(1200, horas), true)
  assert.equal(m.yaNoSeDa(1230, horas), false)
  assert.equal(m.yaNoSeDa(1260, horas), true)
  assert.equal(m.yaNoSeDa(null, horas), false)
})

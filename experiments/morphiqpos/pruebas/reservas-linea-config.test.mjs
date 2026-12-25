import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { trae } from './reservas-linea-comun.mjs'

const { m, tira } = await trae(['reservar/config-dice', 'reservar/datos/ajustes'])
after(tira)
const { ajustesDeFabrica, conForma, caminoDe, diceCuando, diceTratoCasa, conRegla, sinRegla, reglaNueva, ponTramo, abreDia, igualATodos, repartoDe, diceMinutos, diceAntes } = m
const pesos100 = { por: 'persona', centavos: 10_000 }

test('el camino del cliente cambia con la forma de trabajar', () => {
  const pasos = (f) => caminoDe(conForma(ajustesDeFabrica(), f), { personas: 4 }).filter((p) => p.esta).map((p) => p.id)
  assert.deepEqual(pasos('llegan'), ['personas', 'dia', 'hora', 'quien', 'listo'])
  assert.deepEqual(pasos('confirmo'), ['personas', 'dia', 'hora', 'quien', 'contesta', 'listo'])
  assert.deepEqual(pasos('anticipo'), ['personas', 'dia', 'hora', 'quien', 'cobro', 'listo'])
  assert.deepEqual(pasos('eligen'), ['personas', 'dia', 'hora', 'lugar', 'quien', 'listo'])
})
test('el camino dice cuánto se paga, con las personas de la muestra', () => {
  const paso = caminoDe(conForma(ajustesDeFabrica(), 'anticipo'), { personas: 4 }).find((p) => p.id === 'cobro')
  assert.equal(paso.dice, 'Paga $400')
})
test('una regla se lee como se diría', () => {
  assert.equal(diceCuando({ tipo: 'personas', desde: 6 }), 'De 6 personas en adelante')
  assert.equal(diceCuando({ tipo: 'dias', dias: [5, 6] }), 'Viernes y sábado')
  assert.equal(diceCuando({ tipo: 'dias', dias: [0, 5, 6] }), 'Viernes, sábado y domingo')
  assert.equal(diceCuando({ tipo: 'hora', desde: 1260 }), 'De las 21:00 en adelante')
  assert.equal(diceCuando({ tipo: 'fecha', dia: '2026-12-31' }), 'El 31 de diciembre')
  assert.equal(diceTratoCasa({ revisa: false, cobro: 'nada' }), 'queda al momento')
  assert.equal(diceTratoCasa({ revisa: true, cobro: 'nada' }), 'tú la contestas')
  assert.equal(diceTratoCasa({ revisa: false, cobro: 'anticipo', monto: pesos100 }), 'deja $100 por persona')
  assert.equal(diceTratoCasa({ revisa: true, cobro: 'garantia', monto: { por: 'reserva', centavos: 50_000 } }), 'tú la contestas y deja su tarjeta por $500')
})
test('poner, cambiar y quitar una regla no toca las demás', () => {
  const a = ajustesDeFabrica()
  const una = reglaNueva(a)
  assert.deepEqual(una.cuando, { tipo: 'personas', desde: 6 })
  const dos = conRegla(conRegla(a, una), { ...reglaNueva(conRegla(a, una)), cuando: { tipo: 'dias', dias: [5, 6] } })
  assert.equal(dos.reglas.length, 2)
  const cambiada = conRegla(dos, { ...una, cuando: { tipo: 'personas', desde: 8 } })
  assert.equal(cambiada.reglas.length, 2)
  assert.equal(cambiada.reglas[0].cuando.desde, 8)
  assert.deepEqual(sinRegla(cambiada, una.id).reglas.map((r) => r.id), [dos.reglas[1].id])
})
test('el horario: un día a la vez, y sin que los turnos se encimen', () => {
  const a = ajustesDeFabrica('llegan', { desde: 780, hasta: 1380 })
  const lunesCerrado = abreDia(a, 1, false)
  assert.deepEqual(lunesCerrado.semana[1], [])
  assert.deepEqual(lunesCerrado.semana[2], [{ desde: 780, hasta: 1380 }])
  assert.deepEqual(abreDia(lunesCerrado, 1, true).semana[1], [{ desde: 780, hasta: 1380 }], 'vuelve con el horario de los demás')
  // Cierra pasada la medianoche: 01:00 es la noche del mismo día.
  assert.deepEqual(ponTramo(a, 5, { hasta: 60 }).semana[5], [{ desde: 780, hasta: 1500 }])
  assert.deepEqual(ponTramo(a, 5, { desde: 1080 }).semana[5], [{ desde: 1080, hasta: 1380 }])
  const todos = igualATodos(ponTramo(lunesCerrado, 5, { hasta: 60 }), 5)
  assert.deepEqual(todos.semana[2], [{ desde: 780, hasta: 1500 }])
  assert.deepEqual(todos.semana[1], [], 'el día que no abre sigue cerrado')
})
test('los lugares que se dan en línea salen de las mesas que sí se dan', () => {
  const plano = { pisos: [], zonas: [{ id: 'z' }, { id: 't' }], mesas: [{ id: 'a', zona: 'z', sillas: 4, forma: 'redonda' }, { id: 'b', zona: 'z', sillas: 6, forma: 'larga' }, { id: 'c', zona: 't', sillas: 2, forma: 'redonda' }] }
  const a = { ...ajustesDeFabrica(), enLinea: 100 }
  assert.deepEqual(repartoDe(a, plano), { todos: 12, caben: 12, enLinea: 12, guardados: 0 })
  assert.deepEqual(repartoDe({ ...a, mesasFuera: ['b'], enLinea: 4 }, plano), { todos: 12, caben: 6, enLinea: 4, guardados: 8 })
})
test('el tiempo se dice en horas cuando se puede', () => {
  assert.equal(diceMinutos(90), '1 h 30 min')
  assert.equal(diceMinutos(120), '2 horas')
  assert.equal(diceMinutos(60), '1 hora')
  assert.equal(diceMinutos(15), '15 min')
  assert.equal(diceAntes(1440), '1 día')
  assert.equal(diceAntes(0), 'el mismo momento')
})

// La página del cliente: lo que promete antes de darse de alta y lo que dice en el momento en que algo pasa.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { trae } from './fidelidad-ayuda.mjs'

let m, dicePaso, promesa, hace, loQueSeVence, diceEnRepisa, avanceDe
before(async () => {
  m = await trae({ U: '~/fidelidad/cliente/usa-mia', E: '~/fidelidad/cliente/entrar', L: '~/fidelidad/cliente/lo-mio', V: '~/fidelidad/datos/vista', M: '~/fidelidad/textos', P: '~/fidelidad/cara/posar', C: '~/fidelidad/cliente/camino', S: '~/fidelidad/cliente/repisa', G: '~/fidelidad/cara/pases', T: '~/fidelidad/cara/cuarto', D: '~/fidelidad/cara/estilos', K: '~/fidelidad/cara/colores', O: '~/portal/colores', R: '~/fidelidad/premios' })
  ;({ U: { dicePaso }, E: { promesa }, M: { hace }, L: { loQueSeVence }, S: { diceEnRepisa }, V: { avanceDe } } = m)
})
after(() => m.fin())

const r = (que, mas = {}) => ({ id: `${que}1`, cuando: 1, que, cuanto: 1, de: 'visitas', ...mas })
const casa = (programa) => ({ abierta: true, negocio: { nombre: 'Uno', domicilio: '', contacto: '' }, cara: {}, programa })
const cafe = { id: 'cafe', nombre: 'Café de olla', en: 4 }
const postre = { id: 'postre', nombre: 'Postre de la casa', en: 8 }

test('dice lo que acaba de pasar, y lo más importante primero', () => {
  assert.equal(dicePaso([r('sumo')]), 'Sumaste 1 visita')
  assert.equal(dicePaso([r('sumo'), r('gano', { premio: 'Café de olla', cuanto: 0 })]), 'Te ganaste un café de olla')
  assert.equal(dicePaso([r('canjeo', { premio: 'Orden de tacos', cuanto: 0 })]), 'Canjeaste una orden de tacos')
  assert.equal(dicePaso([r('sumo', { de: 'puntos', cuanto: 45 })]), 'Sumaste 45 puntos')
  assert.equal(dicePaso([]), null)
})
test('antes de darse de alta se sabe qué se gana', () => {
  const visitas = promesa(casa({ como: 'visitas', visitas: { cuantas: 8, minimo: 0 }, puntos: { porCada: 1000, da: 1 }, premios: [cafe, postre] }))
  assert.equal(visitas.grande, 'Ven 8 veces y llévate un postre de la casa')
  assert.equal(visitas.chico, 'Con 4 visitas, un café de olla.')
  const puntos = promesa(casa({ como: 'puntos', visitas: { cuantas: 8 }, puntos: { porCada: 1000, da: 1 }, premios: [{ ...cafe, en: 80 }] }))
  assert.equal(puntos.grande, 'Con 80 puntos te llevas un café de olla')
  assert.equal(puntos.chico, 'Por cada $10 juntas 1 punto.')
})
test('sin premios todavía, no promete nada', () => {
  assert.equal(promesa(casa({ como: 'visitas', visitas: { cuantas: 8 }, puntos: { porCada: 1000, da: 1 }, premios: [] })).grande, 'Tu tarjeta de cliente frecuente')
})
test('cuánto hace que se pagó una cuenta', () => {
  const T = 1_800_000_000_000
  assert.deepEqual([hace(T, T), hace(T - 6 * 60_000, T), hace(T - 3 * 3_600_000, T), hace(T - 48 * 3_600_000, T)], ['ahora', 'hace 6 min', 'hace 3 h', 'hace 2 días'])
})
test('la fecha en que se vence sale cuando falta poco; un año antes se dice la regla', () => {
  const hoy = new Date(2026, 11, 24).getTime()
  assert.equal(loQueSeVence(new Date(2027, 0, 20).getTime(), 12, 'visitas', hoy), 'Ven antes del 20 de enero y no pierdes tus visitas.')
  assert.equal(loQueSeVence(new Date(2027, 11, 16).getTime(), 12, 'puntos', hoy), 'Se vence si pasas 12 meses sin venir.')
  assert.equal(loQueSeVence(null, null, 'visitas', hoy), '')
})

test('cada premio dice lo suyo: ya ganado, ya canjeado o cuándo llega; uno que se agregó después no se da por canjeado', () => {
  const premio = (id, en) => ({ id, nombre: id, en, costo: 0 })
  const p = { como: 'visitas', visitas: { cuantas: 8, minimo: 0, premios: [premio('nuevo', 2), premio('cafe', 4), premio('postre', 8)] }, puntos: { porCada: 1000, da: 1, premios: [] } }
  const dice = (ganados) => {
    const a = avanceDe(p, { saldo: 7, deEstaVuelta: ['cafe'], ganados })
    return m.C.caminoDe(a).premios.map((x) => diceEnRepisa(x, 'visitas'))
  }
  assert.deepEqual(dice([]), ['2 visitas', 'Ya canjeado', '8 visitas'])
  assert.deepEqual(dice([{ id: 'g1', premio: premio('cafe', 4) }]), ['2 visitas', 'Ya ganado', '8 visitas'])
})

test('para enseñar el código se pone de pie: su largo es el alto del hueco y queda centrada en él', () => {
  const tarjeta = { x: 195, y: 150, w: 346, h: 218 }
  assert.deepEqual(m.P.comoSePosa(tarjeta, { x: 195, y: 330, w: 342, h: 542 }), { '--tx': '0.0px', '--ty': '180.0px', '--k': (542 / 346).toFixed(4), '--parada': '90deg' })
  assert.deepEqual(m.P.comoSePosa(tarjeta, { x: 195, y: 500, w: 173, h: 109 }), { '--tx': '0.0px', '--ty': '350.0px', '--k': '0.5000', '--parada': '0deg' })
})

// ─── De un vistazo: qué tengo, qué me falta, qué gano ───────────────────────
const deVisitas = (saldo, mas = {}) => ({ como: 'visitas', saldo, cuantas: 8, premios: [cafe, postre], ganados: [], entregados: [], sigue: saldo < 4 ? { premio: cafe, falta: 4 - saldo } : saldo < 8 ? { premio: postre, falta: 8 - saldo } : null, ...mas })
const dePuntos = (saldo) => ({ como: 'puntos', saldo, cuantas: 8, premios: [{ ...cafe, en: 80 }, { ...postre, en: 300 }], ganados: [], sigue: saldo < 80 ? { premio: { ...cafe, en: 80 }, falta: 80 - saldo } : saldo < 300 ? { premio: { ...postre, en: 300 }, falta: 300 - saldo } : null })
test('lo primero que se lee es cuánto falta y para qué; ya ganado, qué es, sea uno o sean varios', () => {
  const { enGrande } = m.C
  assert.deepEqual(enGrande(deVisitas(3)), { titulo: 'Te falta 1', debajo: 'visita para un café de olla' })
  assert.deepEqual(enGrande(deVisitas(5, { entregados: ['cafe'] })), { titulo: 'Te faltan 3', debajo: 'visitas para un postre de la casa' })
  assert.deepEqual(enGrande(dePuntos(45)), { titulo: 'Te faltan 35', debajo: 'puntos para un café de olla' })
  assert.deepEqual(enGrande(deVisitas(4, { ganados: [{ id: 'g', premio: cafe }] })), { titulo: 'Ya ganaste', debajo: 'Un café de olla. Pide tu premio al pagar.' })
  const churros = { id: 'churros', nombre: 'Churros con chocolate', en: 4 }
  assert.deepEqual(enGrande(deVisitas(4, { ganados: [{ id: 'g', premio: churros }] })), { titulo: 'Ya ganaste', debajo: 'Churros con chocolate. Pide tu premio al pagar.' })
  assert.deepEqual(enGrande(deVisitas(8, { ganados: [{ id: 'g', premio: cafe }, { id: 'h', premio: postre }] })), { titulo: 'Ya son tuyos', debajo: 'Un café de olla y un postre de la casa. Pídelos al pagar.' })
  assert.deepEqual(enGrande(dePuntos(120)), { titulo: 'Ya te alcanza', debajo: 'Un café de olla. Pide tu premio al pagar.' })
  assert.equal(enGrande({ ...deVisitas(3), premios: [], sigue: null }).titulo, 'Llevas 3')
})
test('el camino: los premios repartidos, y lo andado llega justo al suyo', () => {
  const { caminoDe } = m.C
  const c = caminoDe(deVisitas(4, { ganados: [{ id: 'g', premio: cafe }] }))
  assert.equal(c.va, c.premios[0].x)
  assert.deepEqual(c.premios.map((p) => [p.estado, p.grande]), [['ya', true], ['sigue', false]])
  assert.equal(c.pasos.length, 8)
  assert.deepEqual(c.pasos.map((p) => p.lleno), [true, true, true, true, false, false, false, false])
  assert.equal(c.pasos[7].x, c.premios[1].x)
  const p = caminoDe(dePuntos(190))
  assert.equal(p.pasos.length, 0)
  assert.ok(Math.abs(p.va - (p.premios[0].x + p.premios[1].x) / 2) < 0.1, 'a medio camino entre 80 y 300')
  const cinco = caminoDe({ ...dePuntos(10), premios: [80, 90, 100, 110, 5000].map((en) => ({ id: String(en), nombre: 'Agua', en })) })
  for (const [i, q] of cinco.premios.entries()) if (i) assert.ok(q.x - cinco.premios[i - 1].x >= 15, 'dos premios nunca se enciman')
  assert.equal(caminoDe(deVisitas(0)).va, 0)
})
test('la página toma los colores de cualquier tarjeta, y todo se lee de día y de noche', () => {
  const { contraste } = m.O
  for (const id of m.D.DISENO_IDS)
    for (const noche of [false, true]) {
      const e = m.D.DISENOS[id].estilo
      const x = m.T.cuartoDe(m.T.paredDe(e).pared, m.K.coloresDeCara(e.material, e.color, e.sello2), noche)
      const lee = (a, b, k, que) => assert.ok(contraste(a, b) >= k, `${id} ${noche ? 'noche' : 'día'}: ${que} ${contraste(a, b).toFixed(2)}`)
      lee(x.tinta, x.en, 4.5, 'el título')
      lee(x.suave, x.en, 4.5, 'lo chico')
      lee(x.sobreBoton, x.boton, 4.5, 'el botón')
      lee(x.boton, x.en, 3, 'el botón contra la pared')
      lee(x.vivo, x.en, 3, 'lo que ya se juntó')
    }
})
test('el dibujo del premio sale de su nombre; lo que no se conoce es un regalo', () => {
  const { dibujoDe } = m.R
  assert.deepEqual(['Café de olla', 'Postre de la casa', 'Orden de tacos', '10% de descuento', 'Margarita', 'Cerveza de barril', 'Sorpresa del chef', 'Pan dulce', 'Agua de jamaica', 'Té helado', 'Costillas en tamarindo', 'Cena para dos'].map(dibujoDe), ['cafe', 'postre', 'taco', 'rebaja', 'copa', 'cerveza', 'regalo', 'pan', 'agua', 'cafe', 'campana', 'campana'])
  assert.deepEqual(['Flan de cajeta', 'Churros con chocolate', 'Pastel de tres leches', 'Pay de limón', 'Arroz con leche'].map(dibujoDe), ['postre', 'campana', 'campana', 'campana', 'campana'], 'lo dulce que no es un flan va servido y tapado')
})
test('la cartera es la del teléfono: Apple en iPhone (con el cartel desde iOS 27) y Google en lo demás', () => {
  const { carteraDe } = m.G
  const iphone = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`
  assert.deepEqual([iphone('27.1'), iphone('26.2'), 'Mozilla/5.0 (Linux; Android 16) Chrome/143 Mobile', 'Mozilla/5.0 (Windows NT 10.0) Chrome/143'].map(carteraDe), ['cartel', 'apple', 'google', 'google'])
})

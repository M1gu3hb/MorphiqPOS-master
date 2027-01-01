// La tarjeta que se abre con el enlace del negocio: qué enseña, cuándo se vuelve a pedir y qué hace si no llega o ya no sirve.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'

import { trae } from './fidelidad-ayuda.mjs'

let m
before(async () => {
  m = await trae({ E: '~/fidelidad/cliente/por-enlace', A: '~/publico/aviso' })
})
after(() => m.fin())

const ENLACE = 'a'.repeat(43)
const premio = (id, nombre, en) => ({ id, nombre, en })
const premios = [premio('cafe', 'Café de olla', 4), premio('postre', 'Postre de la casa', 8)]
const datos = (saldo) => ({
  casa: {
    negocio: { nombre: 'La Milpa', domicilio: 'Calle Uno 1', contacto: '55 1000 0001' }, cara: { diseno: 'talavera', cambios: { color: '#0a4d8c' } }, noCuenta: [],
    programa: { como: 'visitas', conDescuento: true, paraLlevar: true, caduca: 12, guardaDias: 365, visitas: { cuantas: 8, minimo: 0, premios }, puntos: { porCada: 10_000, da: 10, premios: [] } },
  },
  mia: {
    nombre: 'Lola', alta: '2026-12-01T18:00:00.000Z', vence: null, codigo: 'MF1.abc.A',
    avance: { como: 'visitas', saldo, cuantas: 8, premios, ganados: [], entregados: [], sigue: { premio: premios[0], falta: 4 - saldo } },
    historia: Array.from({ length: saldo }, (_, i) => ({ id: `v${saldo - i}`, cuando: '2026-12-02T18:00:00.000Z', que: 'sumo', cuanto: 1, de: 'visitas', premio: null })),
  },
})
/** Un teléfono de mentira: contesta lo que se le deja y dice cuántas veces preguntó. */
function telefono(...respuestas) {
  const t = {
    pedidas: [], vuelve: () => {}, escucha: false,
    async pide(enlace) {
      t.pedidas.push(enlace)
      const r = respuestas.length > 1 ? respuestas.shift() : respuestas[0]
      return typeof r === 'string' ? { ok: false, porque: r } : { ok: true, datos: r }
    },
    alVolver(f) {
      Object.assign(t, { vuelve: f, escucha: true })
      return () => (t.escucha = false)
    },
  }
  return t
}
const llega = () => new Promise((si) => setTimeout(si, 0))

test('el enlace sale de lo que va después de #, y sólo si tiene su forma', () => {
  assert.equal(m.E.enlaceEn(`#${ENLACE}`), ENLACE)
  for (const mal of ['', '#', '#corto', `#${ENLACE}x`, `#t=${ENLACE}`, ENLACE]) assert.equal(m.E.enlaceEn(mal), null, mal)
})

test('enseña su tarjeta con la cara del negocio y su código que no cambia, sin nada más de la persona', async () => {
  const p = m.E.puertaPorEnlace(ENLACE, telefono(datos(3)))
  assert.deepEqual(p.casa(), { abierta: false, falta: 'espera' })
  p.oye(() => {})
  await llega()
  const [casa, mia] = [p.casa(), p.mia()]
  assert.equal(casa.negocio.nombre, 'La Milpa')
  assert.equal(casa.cara.diseno, 'talavera')
  assert.deepEqual(casa.programa.premios, premios)
  assert.deepEqual([mia.nombre, mia.avance.saldo, mia.fijo, mia.llave, mia.secreto], ['Lola', 3, 'MF1.abc.A', '', ''])
  assert.deepEqual(mia.historia[0], { id: 'v3', cuando: Date.parse('2026-12-02T18:00:00.000Z'), que: 'sumo', cuanto: 1, de: 'visitas' })
})

test('se pide al abrirla, al volver y cuando la página lo pide: nunca con reloj, ni dos veces a la vez', async () => {
  const t = telefono(datos(1), datos(2), datos(3))
  const p = m.E.puertaPorEnlace(ENLACE, t)
  let avisos = 0
  const deja = p.oye(() => avisos++)
  p.oye(() => {})
  p.mira()
  await llega()
  assert.deepEqual([t.pedidas.length, p.mia().avance.saldo, avisos], [1, 1, 1])
  t.vuelve()
  await llega()
  p.mira()
  await llega()
  assert.deepEqual([t.pedidas.length, p.mia().avance.saldo, avisos], [3, 3, 3])
  deja()
  assert.equal(t.escucha, true)
  assert.doesNotMatch(readFileSync(new URL('../src/fidelidad/cliente/por-enlace.ts', import.meta.url), 'utf8'), /setInterval/)
})

test('sin conexión se queda lo que ya se veía; si nunca llegó, lo dice y se puede volver a intentar', async () => {
  const t = telefono('no-llega', datos(2), 'no-llega')
  const p = m.E.puertaPorEnlace(ENLACE, t)
  p.oye(() => {})
  await llega()
  assert.deepEqual(p.casa(), { abierta: false, falta: 'no-llega' })
  p.mira()
  await llega()
  assert.equal(p.mia().avance.saldo, 2)
  t.vuelve()
  await llega()
  assert.equal(p.mia().avance.saldo, 2)
})

test('un enlace que ya no sirve no deja nada a la vista, aunque antes sí', async () => {
  const t = telefono(datos(2), 'ya-no')
  const p = m.E.puertaPorEnlace(ENLACE, t)
  p.oye(() => {})
  await llega()
  t.vuelve()
  await llega()
  assert.deepEqual([p.casa(), p.mia()], [{ abierta: false }, null])
  const sin = m.E.puertaPorEnlace(null, t)
  sin.oye(() => {})
  assert.deepEqual([sin.casa(), t.pedidas.length], [{ abierta: false }, 2])
})

test('su aviso no promete lo que con el enlace no pasa: ni comprobar el teléfono, ni borrarla ahí, ni que se borre sola', () => {
  const texto = m.A.avisoDe({ negocio: 'La Milpa', contacto: '55 1000 0001', para: 'enlace', dias: 365 }).map((x) => x.texto).join(' ')
  assert.doesNotMatch(texto, /se comprueba|desde esta misma página|se borran solos|365|avisarte/)
  assert.match(texto, /Pídelo a La Milpa: 55 1000 0001/)
})

test('la dirección del enlace la atiende su página, sólo con el portal abierto', async () => {
  const { config, default: portero } = await import('../../../middleware.js')
  const { rewrites } = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'))
  assert.equal(rewrites.find((r) => r.source === '/t')?.destination, '/morphiqpos/tarjeta')
  assert.ok(config.matcher.includes('/t'))
  const pasa = () => portero(new Request('https://ejemplo.test/t')).headers.get('x-middleware-next') === '1'
  const antes = process.env.PORTAL_ABIERTO
  try {
    delete process.env.PORTAL_ABIERTO
    assert.equal(pasa(), false)
    process.env.PORTAL_ABIERTO = '1'
    assert.equal(pasa(), true)
  } finally {
    if (antes === undefined) delete process.env.PORTAL_ABIERTO
    else process.env.PORTAL_ABIERTO = antes
  }
})

test('la tarjeta y las reservas viven en la misma dirección, y cada permiso abre sólo lo suyo', async () => {
  const { default: portero } = await import('../../../middleware.js')
  const { empaquetarMotor } = await import('../../../scripts/motor-empaquetar.mjs')
  await empaquetarMotor()
  const { default: motor } = await import('../../../api/motor/[accion].js')
  const { default: publico } = await import('../../../api/publico/[accion].js')
  const pasa = (ruta) => portero(new Request(`https://ejemplo.test${ruta}`)).headers.get('x-middleware-next') === '1'
  // Con otro método contesta la puerta antes de tocar la base: 403 y 404 son de la entrada; lo demás, que la dejó pasar.
  const llama = async (puerta, accion) => {
    const r = { statusCode: 200, setHeader() {}, end() {} }
    await puerta({ method: 'PUT', query: { accion, r: 'fonda' }, headers: {}, body: {} }, r)
    return r.statusCode
  }
  const abre = async () => ({
    tarjeta: [pasa('/t'), (await llama(motor, 'tarjeta-por-enlace')) !== 403],
    reservas: [pasa('/r/fonda'), (await llama(publico, 'rl-casa')) !== 404],
  })
  const antes = [process.env.PORTAL_ABIERTO, process.env.RESERVAS_ABIERTAS]
  const pon = (portal, reservas) => Object.entries({ PORTAL_ABIERTO: portal, RESERVAS_ABIERTAS: reservas }).forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)))
  const [SI, NO] = [[true, true], [false, false]]
  try {
    pon()
    assert.deepEqual(await abre(), { tarjeta: NO, reservas: NO })
    pon('1')
    assert.deepEqual(await abre(), { tarjeta: SI, reservas: NO })
    pon(undefined, '1')
    assert.deepEqual(await abre(), { tarjeta: NO, reservas: SI })
    pon('1', '1')
    assert.deepEqual(await abre(), { tarjeta: SI, reservas: SI })
    // Con las dos abiertas, ninguna entrada contesta lo de la otra ni se abre nada más.
    assert.deepEqual([await llama(publico, 'tarjeta-por-enlace'), await llama(publico, 'tc-mia'), await llama(motor, 'rl-casa'), await llama(motor, 'enlace-de-tarjeta')], [404, 404, 403, 403])
    for (const otra of ['/t/', '/t/algo', '/tarjeta', '/morphiqpos/tarjeta', '/morphiqpos']) assert.equal(pasa(otra), false, otra)
  } finally {
    pon(...antes)
  }
})

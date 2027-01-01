// La puerta del sitio: con el código correcto entrega una cookie que el portero (middleware.js) acepta; con otro, no.
// Los valores son inventados: los de verdad viven sólo en Vercel.
import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.LAB_KEY = 'raiz-de-prueba'
process.env.GATE_PIN = 'codigo-de-prueba'
const { default: puerta } = await import('../../../api/gate.js')
const { default: portero } = await import('../../../middleware.js')
const { empaquetarMotor } = await import('../../../scripts/motor-empaquetar.mjs')

let ip = 0
async function pide(pin, { origen = 'https://sitio.test', metodo = 'POST', desde = `10.0.0.${++ip}` } = {}) {
  const r = { statusCode: 200, cabeceras: {}, setHeader: (k, v) => (r.cabeceras[k] = v), end: (t) => (r.cuerpo = JSON.parse(t)) }
  await puerta({ method: metodo, headers: { origin: origen, host: 'sitio.test', 'x-forwarded-for': desde }, body: { pin } }, r)
  return r
}
const pasa = async (cookie) => {
  const r = await portero(new Request('https://sitio.test/morphiqpos', { headers: cookie ? { cookie } : {} }))
  return !r || r.headers.get('x-middleware-next') === '1'
}

test('el código correcto abre, y la cookie sirve en el portero', async () => {
  const r = await pide(' codigo-de-prueba ')
  assert.equal(r.statusCode, 200)
  const cookie = r.cabeceras['set-cookie']
  assert.match(cookie, /^__Host-morphiq-gate=.*HttpOnly; Secure; SameSite=Lax$/)
  assert.ok(await pasa(cookie.split(';')[0]))
})

test('sin cookie, o con una alterada, no se pasa', async () => {
  const cookie = (await pide('codigo-de-prueba')).cabeceras['set-cookie'].split(';')[0]
  assert.ok(!(await pasa()))
  assert.ok(!(await pasa(cookie.replace(/=(\d+)/, (_, n) => `=${Number(n) + 1}`))))
})

test('otro código, otro sitio u otro método no abren', async () => {
  for (const pin of ['otro-codigo', '', null, 'x'.repeat(65)]) assert.equal((await pide(pin)).statusCode, 401)
  assert.equal((await pide('codigo-de-prueba', { origen: 'https://malo.test' })).statusCode, 403)
  assert.equal((await pide('codigo-de-prueba', { metodo: 'GET' })).statusCode, 405)
})

test('sin GATE_PIN no abre con nada', async () => {
  delete process.env.GATE_PIN
  assert.equal((await pide('codigo-de-prueba')).statusCode, 401)
  process.env.GATE_PIN = 'codigo-de-prueba'
})

test('ocho fallos seguidos frenan ese aparato', { timeout: 15_000 }, async () => {
  await Promise.all(Array.from({ length: 8 }, () => pide('malo', { desde: '10.9.9.9' })))
  assert.equal((await pide('codigo-de-prueba', { desde: '10.9.9.9' })).statusCode, 429)
})

test('el motor tampoco contesta sin el código del sitio', async () => {
  await empaquetarMotor()
  const { default: motor } = await import('../../../api/motor/[accion].js')
  const llama = async (cookie) => {
    const r = { statusCode: 200, setHeader: () => {}, end: (t) => (r.cuerpo = JSON.parse(t)) }
    await motor({ method: 'POST', query: { accion: 'no-existe' }, headers: cookie ? { cookie } : {}, body: {} }, r)
    return r.statusCode
  }
  const cookie = (await pide('codigo-de-prueba')).cabeceras['set-cookie'].split(';')[0]
  assert.equal(await llama(), 403)
  assert.equal(await llama(cookie.replace(/=(\d+)/, (_, n) => `=${Number(n) + 1}`)), 403)
  assert.equal(await llama(cookie), 404) // ya adentro, contesta el motor: esa acción no existe
})

test('el teléfono del comensal entra sin el código del sitio sólo con PORTAL_ABIERTO=1, y sólo a lo suyo', async () => {
  await empaquetarMotor()
  const { default: motor } = await import('../../../api/motor/[accion].js')
  const llama = async (accion) => {
    const r = { statusCode: 200, setHeader: () => {}, end: () => {} }
    // Con GET contesta el motor antes de tocar la base: 405 quiere decir que la puerta lo dejó pasar.
    await motor({ method: 'GET', query: { accion }, headers: {}, body: {} }, r)
    return r.statusCode
  }
  const SUYAS = ['sentarse', 'mesa-del-comensal', 'carta-del-comensal', 'gesto-del-comensal', 'tarjeta-por-enlace']
  for (const accion of SUYAS) assert.equal(await llama(accion), 403, accion)
  process.env.PORTAL_ABIERTO = '1'
  try {
    for (const accion of SUYAS) assert.notEqual(await llama(accion), 403, accion)
    for (const accion of ['entrar', 'mesas', 'codigos', 'portal-del-negocio', 'mandar-lo-que-pidieron', 'cobrar', 'tarjeta', 'enlace-de-tarjeta', 'cambiar-enlace-de-tarjeta', 'buscar-tarjeta', undefined, ['sentarse', 'mesas']]) assert.equal(await llama(accion), 403, String(accion))
  } finally {
    delete process.env.PORTAL_ABIERTO
  }
})

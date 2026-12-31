// La página donde los clientes reservan, contra el servidor: por dónde entra, qué manda, qué guarda en el teléfono y qué dice cuando algo
// no llega. El servidor es de mentira; contra el de verdad la recorre packages/app/src/reservas/*.integracion.ts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, beforeEach, test } from 'node:test'

import { trae } from './reservas-linea-comun.mjs'

let m, tira
before(async () => void ({ m, tira } = await trae(['reservar/datos/del-motor', 'reservar/datos/mapa-del-servidor', 'reservar/datos/ajustes'])))
after(() => tira())

const ESTILO = { diseno: 'color', cambios: {} }
const CASA = {
  estado: 'abierta', negocio: { nombre: 'Fonda de prueba', domicilio: 'Calle 1', contacto: '5500000000' }, zona: 'America/Mexico_City', cara: ESTILO,
  textos: { titulo: 'Reserva', bienvenida: '', gracias: '' }, preguntas: [], elige: 'zona', maxPersonas: 8, desde: '2027-01-01', hasta: '2027-02-01', tolerancia: 15,
  cancelaHoras: null, guardaDias: 90, plano: null, mapa: null, comprueba: false, semana: [], zonas: [{ id: 'z1', nombre: '' }],
}
const { negocio, zona, cara, textos, maxPersonas, tolerancia, comprueba } = CASA
const EN_PAUSA = { estado: 'pausada', negocio, zona, cara, textos, maxPersonas, tolerancia, comprueba }
const mia = (llave, mas = {}) => ({ llave, folio: 'AB2C', dia: '2027-01-08', min: 1200, dura: 90, personas: 2, nombre: 'Ana', estado: 'confirmada', puede: { cancelar: true, cambiar: true }, ...mas })
const PEDIDO = { intento: 'i-1', personas: 2, dia: '2027-01-08', min: 1200, lugar: null, respuestas: {}, nombre: 'Ana' }

let guardado, pidio, contesta, red, ve, reloj, vuelve, esperan
const pasan = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
/** Un teléfono: lo que guarda, su red y su reloj. `luego` se junta y corre con `corre()`. */
const aparato = () => ({
  async pide(accion, cuerpo) {
    pidio.push([accion, cuerpo && structuredClone(cuerpo)])
    await new Promise((r) => setImmediate(r))
    const r = contesta[accion]
    return structuredClone(typeof r === 'function' ? r(cuerpo) : (r ?? { ok: false, porque: 'fallo' }))
  },
  disco: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v), removeItem: (k) => void guardado.delete(k) },
  hayRed: () => red, seVe: () => ve, alVolver: (f) => ((vuelve = f), () => {}), ahora: () => reloj, luego: (f) => void esperan.push(f),
})
const corre = async () => {
  esperan.splice(0).forEach((f) => f())
  await pasan()
}
async function abre(enlace = 'fonda') {
  const p = m.creaPuertaDelMotor({ enlace, aparato: aparato(), dibuja: async () => (c) => m.planoDelServidor(c) })
  await p.lista
  return p
}
const van = (accion) => pidio.filter(([a]) => a === accion).map(([, c]) => c)
beforeEach(() => {
  ;[guardado, pidio, red, ve, reloj, esperan] = [new Map(), [], true, true, 1_000_000, []]
  contesta = { 'rl-casa': { ok: true, ...CASA } }
})

test('la casa llega del servidor: sin mapa, y con su nombre la sección que no tiene', async () => {
  const p = await abre()
  const c = p.casa()
  assert.deepEqual([c.estado, c.negocio.nombre, c.negocio.telefono, c.plano, c.comprueba, c.zonas], ['abierta', 'Fonda de prueba', '5500000000', null, false, [{ id: 'z1', nombre: 'Salón' }]])
})

test('una página que no existe y una en pausa no enseñan nada más', async () => {
  contesta['rl-casa'] = { ok: false, porque: 'cerrada' }
  assert.equal((await abre()).casa().estado, 'no-existe')
  contesta['rl-casa'] = { ok: true, ...EN_PAUSA }
  const { estado, negocio, plano, zonas, tolerancia, textos } = (await abre()).casa()
  assert.deepEqual([estado, negocio.telefono, plano, zonas], ['cerrada', '5500000000', null, []])
  assert.deepEqual([negocio.domicilio, tolerancia, textos.titulo], ['Calle 1', 15, 'Reserva'], 'con qué dibujar la que alguien ya tenía')
})

test('sin internet al abrir lo dice, y al volver se abre sola', async () => {
  contesta['rl-casa'] = { ok: false, porque: 'sin-red' }
  const p = await abre()
  assert.equal(p.casa().estado, 'sin-red')
  contesta['rl-casa'] = { ok: true, ...CASA }
  await corre()
  assert.equal(p.casa().estado, 'abierta')
})

test('las horas se vuelven a pedir solas; mientras, se sabe que no llegan', async () => {
  const p = await abre()
  contesta['rl-horas'] = { ok: false, porque: 'fallo' }
  const horas = p.horas({ personas: 2, dia: '2027-01-08' })
  await pasan()
  assert.equal(p.caida(), true)
  contesta['rl-horas'] = { ok: true, horas: [{ min: 1200, hay: 'si' }] }
  await corre()
  assert.deepEqual(await horas, [{ min: 1200, hay: 'si' }])
  assert.equal(p.caida(), false)
})

test('apartar manda lo escrito y nada de a quién le toca; se guarda en este teléfono, y sólo de esta página', async () => {
  const p = await abre()
  p.escrito('55 1111 2222')
  contesta['rl-apartar'] = { ok: true, mia: mia('llave-1') }
  const r = await p.apartar(PEDIDO)
  assert.deepEqual([r.ok, r.mia.folio], [true, 'AB2C'])
  const [cuerpo] = van('rl-apartar')
  assert.deepEqual(Object.keys(cuerpo).sort(), ['aviso', 'dia', 'intento', 'lugar', 'min', 'nombre', 'personas', 'respuestas', 'telefono'])
  assert.equal(cuerpo.telefono, '5511112222')
  assert.deepEqual([...guardado.keys()], ['morphiqpos-reservar-fonda'])
  assert.deepEqual(JSON.parse(guardado.get('morphiqpos-reservar-fonda')), { telefono: '5511112222', nombre: 'Ana', llaves: ['llave-1'] })
  assert.deepEqual(p.conocido(), { a: '22', nombre: 'Ana' }, 'a la vista, sólo dos números')
  assert.equal((await abre('otra-fonda')).conocido(), null)
})

test('si se pierde la respuesta, repetir va con el mismo intento', async () => {
  const p = await abre()
  p.escrito('5511112222')
  contesta['rl-apartar'] = { ok: false, porque: 'fallo' }
  assert.equal((await p.apartar(PEDIDO)).porque, 'fallo')
  contesta['rl-apartar'] = { ok: true, mia: mia('llave-1') }
  assert.equal((await p.apartar(PEDIDO)).ok, true)
  assert.deepEqual(van('rl-apartar').map((c) => c.intento), ['i-1', 'i-1'])
})

test('sin internet ni sale; si se la ganaron, se dice y se vuelve a ver qué hay', async () => {
  const p = await abre()
  p.escrito('5511112222')
  red = false
  assert.equal((await p.apartar(PEDIDO)).porque, 'sin-red')
  assert.equal(van('rl-apartar').length, 0)
  red = true
  let cambio = 0
  p.alCambiar(() => cambio++)
  contesta['rl-apartar'] = { ok: false, porque: 'ganada', parecidas: [{ dia: '2027-01-08', min: 1230, lugar: null, nombre: '' }] }
  const r = await p.apartar(PEDIDO)
  assert.deepEqual([r.porque, r.parecidas.length, cambio], ['ganada', 1, 1])
})

test('la que ya tiene a esa hora en este teléfono no se aparta dos veces', async () => {
  const p = await abre()
  p.escrito('5511112222')
  contesta['rl-apartar'] = { ok: true, mia: mia('llave-1') }
  await p.apartar(PEDIDO)
  assert.equal((await p.apartar({ ...PEDIDO, intento: 'i-2', min: 1230 })).porque, 'ya-tienes')
  assert.equal(van('rl-apartar').length, 1)
})

test('al volver a abrir se consulta con su llave; cancelarla la quita de las suyas', async () => {
  guardado.set('morphiqpos-reservar-fonda', JSON.stringify({ telefono: '5511112222', nombre: 'Ana', llaves: ['llave-1', 'vieja'] }))
  contesta['rl-mia'] = ({ llave }) => (llave === 'llave-1' ? { ok: true, mia: mia(llave) } : { ok: false, porque: 'no-encontrada' })
  const p = await abre()
  assert.deepEqual((await p.mias()).map((x) => x.llave), ['llave-1'])
  assert.deepEqual(JSON.parse(guardado.get('morphiqpos-reservar-fonda')).llaves, ['llave-1'], 'la que ya no existe se olvida')
  contesta['rl-cancelar'] = { ok: true, mia: mia('llave-1', { estado: 'cancelada', puede: { cancelar: false, cambiar: false } }) }
  assert.equal((await p.cancelar({ llave: 'llave-1' })).ok, true)
  assert.deepEqual(van('rl-cancelar'), [{ llave: 'llave-1' }])
  assert.deepEqual(await p.mias(), [])
})

// ─── Cuándo se vuelve a preguntar ───────────────────────────────────────────

const SEGUNDO = 1000
/** Ese rato con la página abierta: cada cinco segundos la página pregunta por la suya. */
const mira = async (p, segundos, llave = 'llave-1') => {
  for (let i = 0; i < segundos; i += 5) {
    reloj += 5 * SEGUNDO
    await p.mia(llave)
    await pasan(6)
  }
}
/** Regresa a la pestaña. */
const regresa = async (p, llave = 'llave-1') => {
  ve = true
  vuelve()
  await pasan()
  await p.mia(llave)
  await pasan()
}
const con = async (estado) => {
  contesta['rl-mia'] = { ok: true, mia: mia('llave-1', { estado }) }
  const p = await abre()
  await p.mia('llave-1')
  p.enLaSuya(true)
  pidio.length = 0
  return p
}

test('la que espera respuesta se consulta cada veinte segundos, y al contestarla se deja de preguntar', async () => {
  const p = await con('por-contestar')
  let cambio = 0
  p.alCambiar(() => cambio++)
  await mira(p, 60)
  assert.deepEqual([van('rl-mia').length, pidio.length, cambio], [3, 3, 0])
  contesta['rl-mia'] = { ok: true, mia: mia('llave-1') }
  await mira(p, 20)
  assert.deepEqual([(await p.mia('llave-1')).estado, cambio], ['confirmada', 1], 'se entera en ese momento')
  pidio.length = 0
  await mira(p, 600)
  assert.equal(pidio.length, 0)
})

test('ya confirmada sólo se consulta al volver a la pestaña, y nada más ella', async () => {
  const p = await con('confirmada')
  await mira(p, 600)
  assert.equal(pidio.length, 0)
  ve = false
  vuelve()
  await mira(p, 60)
  await regresa(p)
  assert.deepEqual(pidio, [['rl-mia', { llave: 'llave-1' }]])
  // El navegador avisa dos veces de lo mismo, y mirar otra pestaña un segundo no es irse.
  await regresa(p)
  await mira(p, 5)
  await regresa(p)
  await mira(p, 600)
  assert.equal(pidio.length, 1)
})

test('escondida o sin internet no pregunta nunca, ni la que espera; al regresar, sí', async () => {
  const p = await con('por-contestar')
  ve = false
  await mira(p, 600)
  assert.equal(pidio.length, 0)
  ve = true
  red = false
  await mira(p, 600)
  vuelve()
  await mira(p, 60)
  assert.equal(pidio.length, 0)
  red = true
  await regresa(p)
  assert.equal(van('rl-mia').length, 1)
})

test('lo que no contesta tampoco se insiste escondida o sin internet', async () => {
  const p = await abre()
  contesta['rl-horas'] = { ok: false, porque: 'fallo' }
  const horas = p.horas({ personas: 2, dia: '2027-01-08' })
  await pasan()
  ve = false
  for (let i = 0; i < 5; i++) await corre()
  assert.equal(van('rl-horas').length, 1)
  contesta['rl-horas'] = { ok: true, horas: [] }
  ve = true
  vuelve()
  await pasan()
  assert.deepEqual([await horas, van('rl-horas').length], [[], 2])
})

test('al salir de su reserva se vuelve a leer la casa, si ya pasó un rato', async () => {
  const p = await con('confirmada')
  p.enLaSuya(false)
  assert.equal(van('rl-casa').length, 0)
  p.enLaSuya(true)
  reloj += 31 * SEGUNDO
  p.enLaSuya(false)
  await pasan()
  assert.equal(van('rl-casa').length, 1)
})

test('en pausa la suya se sigue viendo; si se apagó del todo, no', async () => {
  guardado.set('morphiqpos-reservar-fonda', JSON.stringify({ telefono: '5511112222', nombre: 'Ana', llaves: ['llave-1'] }))
  contesta['rl-casa'] = { ok: true, ...EN_PAUSA }
  contesta['rl-mia'] = { ok: true, mia: mia('llave-1', { puede: { cancelar: true, cambiar: false } }) }
  const p = await abre()
  assert.deepEqual([p.casa().estado, (await p.mias()).map((x) => x.folio)], ['cerrada', ['AB2C']])
  contesta['rl-casa'] = contesta['rl-mia'] = { ok: false, porque: 'cerrada' }
  p.enLaSuya(true)
  reloj += 31 * SEGUNDO
  await regresa(p)
  assert.equal(p.casa().estado, 'no-existe')
})

test('la que ya pasó o se canceló no se vuelve a consultar cada vez que se abre la página', async () => {
  guardado.set('morphiqpos-reservar-fonda', JSON.stringify({ telefono: '5511112222', nombre: 'Ana', llaves: ['llave-1', 'pasada'] }))
  contesta['rl-mia'] = ({ llave }) => ({ ok: true, mia: mia(llave, llave === 'pasada' ? { estado: 'sentada', puede: { cancelar: false, cambiar: false } } : {}) })
  await (await abre()).mias()
  assert.equal(van('rl-mia').length, 2)
  pidio.length = 0
  const p = await abre()
  assert.deepEqual((await p.mias()).map((x) => x.llave), ['llave-1'])
  assert.deepEqual(van('rl-mia'), [{ llave: 'llave-1' }])
  // Con su enlace se sigue abriendo.
  assert.equal((await p.mia('pasada')).estado, 'sentada')
})

test('«usar otro» no deja nada en el teléfono', async () => {
  guardado.set('morphiqpos-reservar-fonda', JSON.stringify({ telefono: '5511112222', nombre: 'Ana', llaves: ['llave-1'] }))
  const p = await abre()
  p.olvidar()
  assert.deepEqual([guardado.size, p.conocido()], [0, null])
})

test('ni códigos ni pagos: no hay con quién, y no se pide nada', async () => {
  const p = await abre()
  const antes = pidio.length
  assert.deepEqual([(await p.codigo({})).ok, (await p.comprobar({})).ok, (await p.pagar({})).ok], [false, false, false])
  assert.equal(pidio.length, antes)
})

test('lo guardado a mano no rompe la página', async () => {
  for (const x of ['{', '3', '[]', '{"llaves":3}', '{"telefono":{},"llaves":[1,""]}']) {
    guardado.set('morphiqpos-reservar-fonda', x)
    const p = await abre()
    assert.deepEqual([p.conocido(), await p.mias()], [null, []])
  }
})

// ─── El mapa ────────────────────────────────────────────────────────────────

const mesaDe = (id, numero, x, mas = {}) => ({ id, numero, zonaId: 'z1', capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: 0, y: 0, acomodo: { x, y: 15, ancho: 11, alto: 11, giro: 0, sillas: [1, 1, 1, 1], banco: false }, ...mas })
test('el mapa del negocio se dibuja con las mesas que se dan en línea y sus nombres', () => {
  const mapa = { pisos: [{ id: 'p1', nombre: 'Piso 1', orden: 0 }], zonas: [{ id: 'z1', nombre: 'Sala', pisoId: 'p1' }, { id: 'z2', nombre: 'Patio', pisoId: 'p1' }], mesas: [mesaDe('a', 1, 15), mesaDe('b', 2, 35), mesaDe('c', 3, 20, { zonaId: 'z2' })] }
  const plano = { zonas: [], mesas: [{ id: 'a', nombre: 'La ventana', zona: 'z1', forma: 'cuadrada', sillas: 4 }] }
  const p = m.planoDelServidor({ mapa, plano })
  assert.deepEqual(p.mesas.map(({ id, nombre, sillas }) => [id, nombre, sillas]), [['a', 'La ventana', 4]])
  assert.equal(p.zonas.length, 1, 'una sección sin mesas en línea no se enseña')
  assert.equal(p.pisos.length, 1)
})

// ─── Por dónde se entra ─────────────────────────────────────────────────────

test('la dirección de la página pasa la puerta del sitio sólo si se abrió', async () => {
  process.env.LAB_KEY = 'raiz-de-prueba'
  const { default: portero, config } = await import('../../../middleware.js')
  const { rewrites } = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'))
  assert.equal(rewrites.find((r) => r.source === '/r/:enlace')?.destination, '/morphiqpos/reservas')
  assert.ok(config.matcher.includes('/r/:enlace'))
  const pasa = async (ruta) => {
    const r = await portero(new Request(`https://sitio.test${ruta}`))
    return !r || r.headers.get('x-middleware-next') === '1'
  }
  delete process.env.RESERVAS_ABIERTAS
  assert.equal(await pasa('/r/fonda'), false)
  process.env.RESERVAS_ABIERTAS = '1'
  try {
    assert.equal(await pasa('/r/fonda'), true)
    for (const otra of ['/morphiqpos', '/morphiqpos/reservas', '/r/fonda/otra', '/r/']) assert.equal(await pasa(otra), false, otra)
  } finally {
    delete process.env.RESERVAS_ABIERTAS
  }
})

test('la entrada pública viene cerrada, y abierta contesta sólo lo de reservar', async () => {
  const { empaquetarMotor } = await import('../../../scripts/motor-empaquetar.mjs')
  await empaquetarMotor()
  const { default: puerta } = await import('../../../api/publico/[accion].js')
  const llama = async (accion, mas = {}) => {
    const r = { statusCode: 200, setHeader: () => {}, end: (t) => (r.cuerpo = JSON.parse(t)) }
    // Con PUT contesta la puerta antes de tocar la base.
    await puerta({ method: 'PUT', query: { accion, r: 'fonda', ...mas }, headers: {}, body: {} }, r)
    return [r.statusCode, r.cuerpo.porque]
  }
  const SUYAS = ['rl-casa', 'rl-dias', 'rl-horas', 'rl-lugares', 'rl-apartar', 'rl-mia', 'rl-mias', 'rl-cambiar', 'rl-cancelar']
  delete process.env.RESERVAS_ABIERTAS
  for (const accion of SUYAS) assert.deepEqual(await llama(accion), [404, 'cerrada'], accion)
  process.env.RESERVAS_ABIERTAS = '1'
  try {
    for (const otra of ['rl-codigo', 'rl-comprobar', 'rl-pagar', 'tc-entrar', 'abrir-mesa', '', '__proto__']) assert.deepEqual(await llama(otra), [404, 'cerrada'], otra)
    // La página sólo dice de qué negocio es: con algo de más no se atiende.
    assert.deepEqual(await llama('rl-casa', { otra: '1' }), [404, 'cerrada'])
    assert.notEqual((await llama('rl-casa'))[0], 404)
  } finally {
    delete process.env.RESERVAS_ABIERTAS
  }
})

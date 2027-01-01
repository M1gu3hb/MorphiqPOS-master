// El pulso: lo que una pantalla abierta pregunta sola va en una llamada por vuelta, y a la misma hora del servidor en todos los
// aparatos. Aquí se cuenta qué sale, qué se contesta sin volver a preguntar y qué nunca: lo que uno pide con el dedo, lo que cambió
// mientras y lo que es de otra persona. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m, serie = 0, reloj, salen, contesta
const DE = 'e-1'
const de_verdad = performance.now.bind(performance)
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'pulso-'))
  const contents = `export * from '~/data/compas'; export * from '~/site/datos/descanso'; export * from '~/site/datos/espejo'; export * from '~/site/datos/pulso'; export { pedir, FalloMotor } from '~/site/datos/motor'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'empty', '.webp': 'empty' }, jsx: 'automatic', define: { __MOTOR__: 'true' }, logLevel: 'error' })
  globalThis.window = { setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout, addEventListener() {} }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } })
  performance.now = () => reloj
})
after(async () => {
  performance.now = de_verdad
  await rm(dir, { recursive: true, force: true })
})
beforeEach(async () => {
  reloj = 1000
  salen = []
  // El servidor: qué hay de cada cosa. Lo que no esté, no existe.
  contesta = { mesas: { mesas: [1] }, cocina: { comandas: ['a'], huella: 'h1', ahora: 'antes' }, caja: { cajas: 0 }, negocio: { nombre: 'Fonda' }, 'abrir-mesa': {} }
  globalThis.fetch = async (url, { body, headers }) => {
    const accion = url.replace('/api/motor/', '')
    const cuerpo = JSON.parse(body)
    salen.push({ accion, cuerpo, sola: headers['x-morphiqpos-automatica'] === '1' })
    const uno = (accion, version) => {
      const datos = contesta[accion]
      if (datos instanceof Error) return { error: { codigo: datos.message, mensaje: 'No.' } }
      if (!datos) return { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe.' } }
      const nueva = JSON.stringify({ ...datos, ahora: undefined })
      return nueva === version ? { igual: true } : { version: nueva, datos }
    }
    const pulso = accion === 'pulso' && !contesta.pulso
    const r = pulso ? { datos: { ahora: new Date(1_700_000_000_000 + reloj).toISOString(), de: contesta.de ?? DE, van: cuerpo.pide.map((x) => uno(x.accion, x.version)) } } : uno(accion)
    const estado = r.error ? (r.error.codigo === 'NO_AUTENTICADO' ? 401 : r.error.codigo === 'ERROR_INTERNO' ? 500 : 404) : 200
    return { status: estado, headers: new Map([['date', new Date(1_700_000_000_000).toUTCString()]]), text: async () => JSON.stringify(r.error ? { ok: false, error: r.error } : { ok: true, datos: r.datos }) }
  }
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
})

/** Una vuelta como la del vigía: el pulso, y luego cada quien pide lo suyo. */
async function vuelta(pide = ['mesas', 'cocina'], { sola = true, ms = 4500, de = DE, tarda = 0 } = {}) {
  reloj += ms
  const van = salen.length
  const junto = await m.pulsar(de, sola)
  reloj += tarda
  const llego = {}
  for (const x of pide) llego[x] = await m.pedir(x, {}, { sola: junto || sola }).then((r) => r.datos, (e) => e.codigo)
  return { junto, llego, salieron: salen.slice(van).map((x) => x.accion) }
}

test('la primera vuelta pide cada cosa sola; desde la segunda, una sola llamada', async () => {
  assert.deepEqual((await vuelta()).salieron, ['mesas', 'cocina'])
  for (let i = 0; i < 5; i++) {
    const { salieron, llego } = await vuelta()
    assert.deepEqual(salieron, ['pulso'])
    assert.deepEqual(llego.mesas, { mesas: [1] })
    assert.deepEqual(llego.cocina.comandas, ['a'])
  }
  // La que no cambió va con su versión.
  assert.deepEqual(salen.at(-1).cuerpo.pide.map((x) => [x.accion, typeof x.version]).sort(), [['cocina', 'string'], ['mesas', 'string']])
})

test('lo que cambió llega en esa misma vuelta, y cada quien recibe su copia', async () => {
  await vuelta()
  const { llego } = await vuelta()
  llego.mesas.mesas.push('mío')
  contesta.mesas = { mesas: [1, 2] }
  assert.deepEqual((await vuelta()).llego.mesas, { mesas: [1, 2] })
  assert.deepEqual((await vuelta()).llego.mesas, { mesas: [1, 2] })
})

test('quien manda su huella recibe «sigue igual» con la hora de ahora, como lo contesta el servidor; sin ella, completo', async () => {
  await vuelta()
  await vuelta()
  const igual = (await m.pedir('cocina', { huella: 'h1' }, { sola: true })).datos
  assert.equal(igual.igual, true)
  assert.ok(Number.isFinite(Date.parse(igual.ahora)))
  const entera = (await m.pedir('cocina', { huella: 'vieja' }, { sola: true })).datos
  assert.deepEqual(entera.comandas, ['a'])
  assert.ok(Number.isFinite(Date.parse(entera.ahora)), 'con la hora del pulso, no la de cuando cambió')
  assert.equal(salen.at(-1).accion, 'pulso')
})

test('lo que alguien pide con el dedo siempre va al servidor', async () => {
  await vuelta()
  await vuelta()
  const van = salen.length
  await m.pedir('mesas')
  assert.deepEqual(salen.slice(van).map((x) => x.accion), ['mesas'])
})

test('si algo cambió desde que salió el pulso, o va en camino, no se contesta con lo de antes', async () => {
  await vuelta()
  reloj += 4500
  assert.equal(await m.pulsar(DE, true), true)
  reloj += 10
  const abre = m.pedir('abrir-mesa', {}, { clave: 'c-1' })
  await m.pedir('mesas', {}, { sola: true })
  assert.equal(salen.at(-1).accion, 'mesas', 'mientras va')
  await abre
  await m.pedir('cocina', {}, { sola: true })
  assert.equal(salen.at(-1).accion, 'cocina', 'cuando ya terminó')
  // En la vuelta que sigue, otra vez junto.
  assert.deepEqual((await vuelta()).salieron, ['pulso'])
})

test('si alguien la pidió después de que salió el pulso, vale la de después', async () => {
  await vuelta()
  reloj += 4500
  await m.pulsar(DE, true)
  reloj += 10
  await m.pedir('mesas')
  const van = salen.length
  await m.pedir('mesas', {}, { sola: true })
  assert.equal(salen.length, van + 1)
})

test('lo que llegó en el pulso vale para esa vuelta', async () => {
  await vuelta()
  await vuelta()
  reloj += 4100
  await m.pedir('mesas', {}, { sola: true })
  assert.equal(salen.at(-1).accion, 'mesas')
})

test('el uso se cuenta una vez: el pulso dice si alguien tocó algo', async () => {
  await vuelta()
  await vuelta(undefined, { sola: false })
  assert.deepEqual([salen.at(-1).accion, salen.at(-1).sola], ['pulso', false])
  await vuelta()
  assert.equal(salen.at(-1).sola, true)
})

test('aunque unas respuestas tarden más que otras, o se pierda una vuelta, todo sigue yendo en una', async () => {
  for (let i = 0; i < 3; i++) await vuelta()
  let tardo = 0
  for (const tarda of [100, 1800, 60, 900, 40, 2500, 30]) {
    const { salieron } = await vuelta(undefined, { tarda, ms: 4500 - tardo })
    assert.deepEqual(salieron, ['pulso'], `después de ${tardo} ms`)
    tardo = tarda
  }
  await vuelta(undefined, { ms: 9000 })
  assert.deepEqual((await vuelta()).salieron, ['pulso'])
})

test('lo que se pide cada minuto va en el pulso cuando le toca, y no en cada vuelta', async () => {
  let vueltas = 0
  let solas = 0
  let fue = 0
  for (let i = 0; i < 80; i++) {
    const { salieron } = await vuelta(i % 13 === 0 ? ['mesas', 'negocio'] : ['mesas'])
    if (i < 1) continue
    vueltas++
    solas += salieron.filter((x) => x !== 'pulso').length
    fue += salen.at(-1).cuerpo.pide.filter((x) => x.accion === 'negocio').length
  }
  assert.equal(solas, 0, 'ninguna llamada aparte')
  assert.ok(fue < vueltas / 3, `fue en ${fue} de ${vueltas}`)
})

test('lo que toca al minuto va una vez por minuto, en la vuelta en que se pide y en ninguna llamada aparte', async () => {
  let ultima = -Infinity
  let pedidas = 0
  let solas = 0
  let fue = 0
  // Las vueltas de verdad se adelantan o se atrasan un poco.
  for (let i = 0; i < 160; i++) {
    const toca = reloj + 4500 - ultima >= 60_000
    if (toca) ultima = reloj + 4500
    const { salieron } = await vuelta(toca ? ['mesas', 'negocio'] : ['mesas'], { ms: 4500 + ((i % 5) - 2) * 60 })
    if (!pedidas++ && toca) continue
    solas += salieron.filter((x) => x !== 'pulso').length
    fue += salen.at(-1).cuerpo.pide?.filter((x) => x.accion === 'negocio').length ?? 0
  }
  assert.equal(solas, 0, 'ninguna llamada aparte')
  // Doce minutos: once veces, y dos de más al principio, cuando todavía no se sabe cada cuánto se pide.
  assert.ok(fue <= 14, `fue en ${fue}`)
})

test('si la primera vez el servidor tardó en contestar, al minuto va en el pulso y en ninguna llamada aparte', async () => {
  const alServidor = globalThis.fetch
  globalThis.fetch = async (...a) => {
    const r = await alServidor(...a)
    reloj += a[0].endsWith('/negocio') ? 6000 : 0
    return r
  }
  let ultima = -Infinity
  const solas = []
  for (let i = 0; i < 40; i++) {
    const toca = reloj + 4500 - ultima >= 60_000
    if (toca) ultima = reloj + 4500
    const { salieron } = await vuelta(toca ? ['negocio', 'mesas'] : ['mesas'])
    if (i) solas.push(...salieron.filter((x) => x !== 'pulso'))
  }
  assert.deepEqual(solas, [])
})

test('lo de una pantalla que ya se cerró deja de preguntarse', async () => {
  for (let i = 0; i < 3; i++) await vuelta(['mesas', 'caja'])
  for (let i = 0; i < 6; i++) await vuelta(['mesas'])
  assert.deepEqual(salen.at(-1).cuerpo.pide.map((x) => x.accion), ['mesas'])
})

test('un «no» le llega a quien la pide, igual que si la pidiera sola, también junto con lo demás', async () => {
  contesta.caja = new Error('SIN_PERMISO')
  assert.equal((await vuelta(['mesas', 'caja'])).llego.caja, 'SIN_PERMISO')
  const { salieron, llego } = await vuelta(['mesas', 'caja'])
  assert.deepEqual([salieron, llego.caja, llego.mesas], [['pulso'], 'SIN_PERMISO', { mesas: [1] }])
  // Le cambiaron el puesto: ya puede, y luego ya no. Lo que alcanzó a ver no se le vuelve a dar.
  contesta.caja = { cajas: 1 }
  assert.deepEqual((await vuelta(['mesas', 'caja'])).llego.caja, { cajas: 1 })
  contesta.caja = new Error('SIN_PERMISO')
  assert.equal((await vuelta(['mesas', 'caja'])).llego.caja, 'SIN_PERMISO')
  assert.equal((await vuelta(['mesas', 'caja'])).llego.caja, 'SIN_PERMISO')
  assert.equal(salen.at(-1).cuerpo.pide.find((x) => x.accion === 'caja').version, undefined)
})

test('si el servidor no conoce el pulso, cada cosa se pide sola y al minuto se vuelve a intentar', async () => {
  await vuelta()
  contesta.pulso = new Error('NO_ENCONTRADO')
  assert.deepEqual((await vuelta()).salieron, ['pulso', 'mesas', 'cocina'])
  assert.deepEqual((await vuelta()).salieron, ['mesas', 'cocina'])
  contesta.pulso = undefined
  for (let i = 0; i < 14; i++) await vuelta()
  assert.deepEqual((await vuelta()).salieron, ['pulso'])
})

test('si el servidor falla no se le piden seis cosas en vez de una: el vigía espera más; si vuelve a fallar, cada cosa sola', async () => {
  await vuelta()
  contesta.pulso = new Error('ERROR_INTERNO')
  const van = salen.length
  await assert.rejects(vuelta(), (e) => e.codigo === 'SERVIDOR')
  assert.deepEqual(salen.slice(van).map((x) => x.accion), ['pulso'])
  assert.deepEqual((await vuelta()).salieron, ['pulso', 'mesas', 'cocina'])
  assert.deepEqual((await vuelta()).salieron, ['mesas', 'cocina'])
  // Al minuto se vuelve a intentar. Si sigue igual, no se pierde otra vuelta.
  for (let i = 0; i < 14; i++) await vuelta()
  assert.deepEqual((await vuelta()).salieron, ['mesas', 'cocina'])
  contesta.pulso = undefined
  for (let i = 0; i < 14; i++) await vuelta()
  assert.deepEqual((await vuelta()).salieron, ['pulso'])
  // Ya sirvió: un tropiezo suelto vuelve a ser sólo eso.
  contesta.pulso = new Error('ERROR_INTERNO')
  await assert.rejects(vuelta(), (e) => e.codigo === 'SERVIDOR')
})

test('si contestó que no, tampoco se pide cada cosa: lo sabe el vigía, que espera un minuto', async () => {
  await vuelta()
  contesta.pulso = new Error('SIN_PERMISO')
  const van = salen.length
  await assert.rejects(vuelta(), (e) => e.codigo === 'SIN_PERMISO')
  assert.deepEqual(salen.slice(van).map((x) => x.accion), ['pulso'])
})

test('si terminó la sesión o no hay quien conteste, lo sabe el vigía', async () => {
  await vuelta()
  contesta.pulso = new Error('NO_AUTENTICADO')
  reloj += 4500
  await assert.rejects(m.pulsar(DE, true), (e) => e.codigo === 'NO_AUTENTICADO')
  globalThis.fetch = async () => {
    throw new TypeError('sin red')
  }
  await assert.rejects(m.pulsar(DE, true), (e) => e.codigo === 'SIN_RESPUESTA')
})

test('lo de otra persona no se usa: ni lo que contestó el servidor por ella, ni lo que ya se tenía', async () => {
  await vuelta()
  contesta.de = 'e-2'
  assert.deepEqual((await vuelta()).salieron, ['pulso', 'mesas', 'cocina'])
  // Ya es de ella: se empieza de cero, sin las versiones de quien estaba.
  assert.deepEqual((await vuelta(undefined, { de: 'e-2' })).salieron, ['mesas', 'cocina'])
  assert.deepEqual((await vuelta(undefined, { de: 'e-2' })).salieron, ['pulso'])
  assert.ok(salen.at(-1).cuerpo.pide.every((x) => x.version === undefined))
})

test('al salir alguien no queda nada de lo suyo, tampoco del pulso que llega tarde', async () => {
  await vuelta()
  await vuelta()
  m.olvidarEspejo()
  const van = salen.length
  await m.pedir('mesas', {}, { sola: true })
  assert.deepEqual(salen.slice(van).map((x) => x.accion), ['mesas'])
  // Sale con el pulso en camino.
  await vuelta()
  await vuelta()
  reloj += 4500
  const tarde = m.pulsar(DE, true)
  m.olvidarEspejo()
  await tarde
  await m.pedir('cocina', {}, { sola: true })
  assert.equal(salen.at(-1).accion, 'cocina')
})

test('lo que no es una lectura de la lista nunca va en el pulso', async () => {
  contesta.personas = { personas: [] }
  await vuelta(['mesas', 'personas'])
  const { salieron } = await vuelta(['mesas', 'personas'])
  assert.deepEqual(salieron, ['pulso', 'personas'])
  assert.deepEqual(salen.at(-2).cuerpo.pide.map((x) => x.accion), ['mesas'])
})

// ─── El compás ──────────────────────────────────────────────────────────────

test('dos aparatos con el reloj distinto terminan preguntando en el mismo momento', () => {
  let hora = 0 // la del servidor
  const aparato = (adelanto) => {
    const yo = { c: m.creaCompas(() => hora + adelanto), sale: 0, salidas: [] }
    return yo
  }
  const dos = [aparato(37_123), aparato(-9_876.5)]
  dos[1].sale = 1700
  const viaje = [40, 90]
  while (hora < 60_000) {
    hora++
    dos.forEach((x, i) => {
      if (hora !== Math.ceil(x.sale)) return
      const llego = x.c.sale()
      x.salidas.push(hora + viaje[i])
      const aqui = hora
      // Llega allá un poco después y vuelve; el momento en que se programa la siguiente es cuando ya volvió.
      hora += viaje[i]
      llego(hora)
      x.sale = hora + x.c.falta()
      hora = aqui
    })
  }
  const [a, b] = dos.map((x) => x.salidas.slice(-5))
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= 3, `${a} contra ${b}`))
  assert.ok(a.slice(1).every((x, i) => Math.abs(x - a[i] - m.COMPAS) <= 3))
})

test('nunca pasan más de cinco segundos entre una y otra, tampoco si una salió a media vuelta', () => {
  for (let corrida = 0; corrida < m.COMPAS; corrida += 50) {
    let hora = 10 * m.COMPAS + corrida
    const c = m.creaCompas(() => hora)
    c.sale()(hora)
    hora += 60
    const pasa = 60 + c.falta()
    assert.ok(pasa >= 400 && pasa <= 4900, `${corrida}: ${pasa}`)
  }
})

test('si la respuesta tardó tanto que ya pasó la hora de la siguiente, no espera otra vuelta completa', () => {
  for (const tarda of [4600, 6000, 8900, 9100]) {
    let hora = 10 * m.COMPAS
    const c = m.creaCompas(() => hora)
    c.sale()(hora)
    hora += tarda
    assert.ok(c.falta() <= 1000, `tardó ${tarda} y espera ${c.falta()}`)
    // Y después, otra vez a la hora de todos.
    hora += c.falta()
    c.sale()(hora)
    hora += 100
    assert.equal((hora + c.falta()) % m.COMPAS, 0)
  }
})

test('con el pulso apagado, las vueltas siguen a su paso', async () => {
  for (let i = 0; i < 2; i++) await vuelta()
  const antes = m.faltaParaLaSiguiente()
  contesta.pulso = new Error('NO_ENCONTRADO')
  for (let i = 0; i < 5; i++) {
    await vuelta()
    assert.equal(m.faltaParaLaSiguiente(), antes, `vuelta ${i}`)
  }
})

test('sin saber la hora del servidor, el compás completo', () => {
  const c = m.creaCompas(() => 5)
  assert.equal(c.falta(), m.COMPAS)
  c.sale()(Number.NaN)
  assert.equal(c.falta(), m.COMPAS)
})

test('si dos se cruzan, cada una se mide con su propia salida', () => {
  let hora = 100
  const c = m.creaCompas(() => hora)
  const una = c.sale()
  hora = 2100
  const otra = c.sale()
  una(m.COMPAS + 100)
  otra(m.COMPAS + 2100)
  assert.equal(c.falta(), m.COMPAS - 2100)
})

test('después de una noche dormida, o de un rato escondida, también va todo en una', async () => {
  for (let i = 0; i < 3; i++) await vuelta()
  contesta.mesas = { mesas: [7] }
  const { salieron, llego } = await vuelta(undefined, { ms: 9 * 3_600_000 })
  assert.deepEqual([salieron, llego.mesas], [['pulso'], { mesas: [7] }])
})

// ─── Dormida ───────────────────────────────────────────────────────────────

const DE_1_A_11 = [{ desde: 13 * 60, hasta: 23 * 60 }]
/** Cierra a la 1 de la mañana los viernes y los sábados; los lunes no abre. El 25 de diciembre tampoco. */
const HORARIO = { semana: [DE_1_A_11, [], DE_1_A_11, DE_1_A_11, DE_1_A_11, [{ desde: 13 * 60, hasta: 25 * 60 }], [{ desde: 13 * 60, hasta: 25 * 60 }]], cerrados: ['2026-12-25'], version: 1 }
const NADA = { mesas: [{ estado: 'libre' }, { estado: 'limpiar' }, { estado: 'reservada' }], cocina: [{ servida: 1 }], espera: [] }
const duerme = (cuando, { horario = HORARIO, quieta = 10 * 60_000, ...vivo } = {}) => m.seDuerme({ horario, vivo: { ...NADA, ...vivo }, quieta, cuando: new Date(cuando) })

test('se duerme con el negocio cerrado, dejando una hora de cada lado', () => {
  // Miércoles 30 de diciembre de 2026.
  const horas = { '2026-12-30T00:30': true, '2026-12-30T05:00': true, '2026-12-30T11:59': true, '2026-12-30T12:00': false, '2026-12-30T17:00': false, '2026-12-30T23:30': false, '2026-12-31T00:00': true }
  assert.deepEqual(Object.fromEntries(Object.keys(horas).map((h) => [h, duerme(h)])), horas)
  // La noche del sábado se alarga al domingo.
  assert.deepEqual(['2026-12-27T00:59', '2026-12-27T01:59', '2026-12-27T02:00'].map((h) => duerme(h)), [false, false, true])
  // El lunes no abre, y Navidad cayó en viernes.
  assert.deepEqual(['2026-12-28T17:00', '2026-12-25T17:00'].map((h) => duerme(h)), [true, true])
})

test('no se duerme si hay algo vivo, si la acaban de tocar o si no se sabe el horario', () => {
  const NOCHE = '2026-12-30T04:00'
  assert.equal(duerme(NOCHE), true)
  assert.equal(duerme(NOCHE, { quieta: 60_000 }), false)
  assert.equal(duerme(NOCHE, { horario: null }), false)
  assert.equal(duerme(NOCHE, { horario: { semana: Array(7).fill([]), cerrados: [], version: 1 } }), false, 'nadie le ha puesto horas')
  assert.equal(duerme(NOCHE, { horario: { semana: Array(7).fill([{ desde: 13 * 60, hasta: 23 * 60 }]), cerrados: [], version: 1 } }), false, 'las de fábrica')
  assert.equal(duerme(NOCHE, { mesas: [{ estado: 'comiendo' }] }), false)
  assert.equal(duerme(NOCHE, { mesas: [{ estado: 'libre', llamada: { motivo: 'mesero', hace: 0 } }] }), false)
  assert.equal(duerme(NOCHE, { cocina: [{}] }), false)
  assert.equal(duerme(NOCHE, { espera: [{ id: 'g' }] }), false)
})

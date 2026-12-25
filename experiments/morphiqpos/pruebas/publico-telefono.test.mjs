// El teléfono comprobado (src/publico/): lo comparten la tarjeta de cliente frecuente y las reservaciones en línea. Que el
// código caduque, tenga tope, sirva una vez y conteste lo mismo exista o no el teléfono.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, t, c, e, p
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'publico-'))
  const outfile = path.join(dir, 'm.mjs')
  await build({ stdin: { contents: `export * as t from '~/publico/telefono'; export * as c from '~/publico/pasos'; export * as e from '~/publico/ejemplo'; export * as p from '~/publico/aviso'`, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC } })
  ;({ t, c, e, p } = await import(pathToFileURL(outfile).href))
})
after(() => rm(dir, { recursive: true, force: true }))

const TEL = '5527184406'
/** Una puerta con reloj propio y códigos en fila. */
const puerta = (mas = {}) => {
  const r = { ahora: 1_000_000, n: 0 }
  const q = e.puertaDeEjemplo({ ahora: () => r.ahora, azar: () => String(100001 + r.n++), espera: () => Promise.resolve(), ...mas })
  let i = 0
  return { ...q, r, pide: (telefono = TEL, otro = {}) => q.codigo({ telefono, reto: 'si', intento: `i${i++}`, ...otro }) }
}

test('el teléfono se limpia y se agrupa como se dice', () => {
  assert.equal(t.limpiaTelefono('55 2718-4406'), TEL)
  assert.equal(t.limpiaTelefono('+52 55 2718 4406'), TEL)
  assert.equal(t.limpiaTelefono('+52 1 55 2718 4406'), TEL)
  assert.equal(t.limpiaTelefono('044 55 2718 4406'), TEL)
  assert.equal(t.limpiaTelefono('55271844069999'), TEL)
  assert.equal(t.comoSeDice(TEL), '55 2718 4406')
  assert.equal(t.comoSeDice('2227184406'), '222 718 4406')
  assert.equal(t.comoSeDice('5527'), '55 27')
  assert.equal(t.comoSeDice(''), '')
})
test('sólo diez cifras de México, y nada inventado de un dedazo', () => {
  assert.ok(t.sirveTelefono(TEL))
  for (const mal of ['', '552718440', '55271844061', '0527184406', '1527184406', '5555555555', 'abc']) assert.equal(t.sirveTelefono(mal), false, mal)
})
test('del teléfono sólo se enseñan los dos últimos', () => assert.equal(t.tapado(TEL), '•• •••• ••06'))

test('pide, comprueba, y el código sirve una sola vez', async () => {
  const q = puerta()
  const a = await q.pide()
  assert.ok(a.ok)
  assert.equal(a.a, '06')
  assert.equal((await q.comprobar(a.envio, a.ejemplo)).ok, true)
  assert.equal((await q.comprobar(a.envio, a.ejemplo)).porque, 'codigo-vencido')
})
test('a los cinco intentos se acaba, aunque el sexto sea el bueno', async () => {
  const q = puerta()
  const a = await q.pide()
  for (const quedan of [4, 3, 2, 1]) assert.deepEqual(await q.comprobar(a.envio, '000000'), { ok: false, porque: 'codigo-malo', quedan })
  assert.equal((await q.comprobar(a.envio, '000000')).porque, 'codigo-vencido')
  assert.equal((await q.comprobar(a.envio, a.ejemplo)).porque, 'codigo-vencido')
})
test('vence a los diez minutos justos', async () => {
  const q = puerta()
  const a = await q.pide()
  q.r.ahora = a.vence
  assert.equal((await q.comprobar(a.envio, a.ejemplo)).porque, 'codigo-vencido')
})
test('pedir otro mata el anterior y hay que esperar treinta segundos', async () => {
  const q = puerta()
  const a = await q.pide()
  const pronto = await q.pide()
  assert.deepEqual(pronto, { ok: false, porque: 'espera', espera: 30 })
  q.r.ahora += 30_000
  const b = await q.pide()
  assert.ok(b.ok)
  assert.equal((await q.comprobar(a.envio, a.ejemplo)).porque, 'codigo-vencido')
  assert.ok((await q.comprobar(b.envio, b.ejemplo)).ok)
})
test('topes: tres por hora y seis al día por teléfono; seis al día por aparato', async () => {
  const q = puerta()
  const otro = () => (q.r.ahora += 31_000)
  for (let i = 0; i < 3; i++, otro()) assert.ok((await q.pide()).ok)
  const no = await q.pide()
  assert.equal(no.porque, 'espera')
  assert.ok(no.espera > 60)
  // Otro número en el mismo aparato: el tope del aparato también cuenta.
  for (let i = 0; i < 3; i++, otro()) assert.ok((await q.pide('5510000007')).ok)
  assert.equal((await q.pide('5510000008')).porque, 'espera')
  q.r.ahora += 86_400_000
  assert.ok((await q.pide('5510000008')).ok)
})
test('el mismo intento repetido no manda otro mensaje', async () => {
  const q = puerta()
  const a = await q.pide(TEL, { intento: 'x' })
  const b = await q.pide(TEL, { intento: 'x' })
  assert.deepEqual(a, b)
  assert.deepEqual(await q.pide(TEL, { intento: 'x', reto: '' }), a, 'el reto sirve una vez: el repetido se contesta antes')
  assert.equal(q.r.n, 1)
})
test('contesta lo mismo a un teléfono con tarjeta, sin tarjeta o bloqueado', async () => {
  const forma = async (tel) => {
    const { ejemplo, envio, a, ...resto } = await puerta().pide(tel)
    return JSON.stringify([Object.keys({ ejemplo, envio, a }).sort(), resto])
  }
  assert.equal(await forma('5510000001'), await forma('5510000002'))
})
test('sin el reto no sale ningún mensaje, y un número que no sirve tampoco', async () => {
  const q = puerta()
  assert.equal((await q.pide(TEL, { reto: '' })).porque, 'robot')
  assert.equal((await q.pide('123')).porque, 'telefono')
  assert.equal(q.r.n, 0)
})
test('lo que la puerta recuerda no trae el código ni el teléfono', async () => {
  const q = puerta()
  const a = await q.pide()
  assert.ok(!JSON.stringify(q.registro()).includes(a.ejemplo))
  assert.ok(!JSON.stringify(q.registro()).includes(TEL))
})
test('un envío ajeno o inventado contesta igual que uno vencido', async () => {
  assert.deepEqual(await puerta().comprobar('inventado', '123456'), { ok: false, porque: 'codigo-vencido' })
})

test('el paso a paso: escribir no pierde nada y un error se quita al corregir', () => {
  const S = c.siguiente
  let s = c.INICIO
  s = S(s, { que: 'telefono', texto: '55 2718 4406' })
  assert.equal(s.telefono, TEL)
  s = S(s, { que: 'pidiendo' })
  assert.equal(s.ocupado, true)
  assert.equal(S(s, { que: 'pidiendo' }), s, 'doble toque: no cambia nada')
  s = S(s, { que: 'enviado', envio: { envio: 'e', a: '06', vence: 9e5, otroEn: 3e4 } })
  assert.deepEqual([s.paso, s.ocupado, s.codigo], ['codigo', false, ''])
  s = S(s, { que: 'codigo', texto: 'Tu código es 482 913.' })
  assert.equal(s.codigo, '482913')
  s = S(s, { que: 'fallo', no: { ok: false, porque: 'codigo-malo', quedan: 4 } })
  assert.deepEqual([s.codigo, s.mal.porque], ['', 'codigo-malo'])
  s = S(s, { que: 'codigo', texto: '1' })
  assert.equal(s.mal, null)
  s = S(s, { que: 'cambiar' })
  assert.deepEqual([s.paso, s.telefono, s.envio], ['telefono', TEL, null])
})
test('cada error tiene su frase, y dice qué hacer', () => {
  for (const k of ['telefono', 'codigo-malo', 'codigo-vencido', 'espera', 'robot', 'sin-red', 'fallo']) assert.ok(c.dice({ ok: false, porque: k }).length > 10, k)
  assert.match(c.dice({ ok: false, porque: 'codigo-malo', quedan: 1 }), /Te queda 1 intento/)
  assert.match(c.dice({ ok: false, porque: 'espera', espera: 95 }), /2 minutos/)
  assert.match(c.dice({ ok: false, porque: 'espera', espera: 12 }), /12 segundos/)
  assert.match(c.dice({ ok: false, porque: 'espera', espera: 2400 }), /40 minutos.*negocio/, 'si es largo, dice a quién pedirle ayuda')
})

test('el aviso de privacidad dice quién, qué, para qué, cuánto tiempo y cómo borrarlo', () => {
  for (const para of ['tarjeta', 'reserva']) {
    const a = p.avisoDe({ negocio: 'La Milpa', domicilio: 'Calle Uno 1', contacto: '55 1000 0001', para, dias: 90 })
    const todo = a.map((x) => x.titulo + ' ' + x.texto).join(' ')
    for (const dato of ['La Milpa', 'Calle Uno 1', '55 1000 0001', '90 días']) assert.ok(todo.includes(dato), `${para}: falta ${dato}`)
    assert.equal(a.length, 5)
  }
  assert.ok(p.avisoDe({ negocio: 'X', contacto: 'y', para: 'reserva', dias: 1 }).some((x) => x.texto.includes('1 día ')))
})

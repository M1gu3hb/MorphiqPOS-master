// El código que cambia, quién lo lee y lo que el cliente alcanza a ver (src/fidelidad/datos/): que una captura no sirva, que no se
// lea dos veces y que nadie vea la tarjeta de otro.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { CAJA, COCINA, DIA, DUENA, HOY, MESERA, MINUTO, trae } from './fidelidad-ayuda.mjs'

let m, K, V, S, P, C, M
before(async () => {
  m = await trae({ K: '~/fidelidad/datos/codigo', V: '~/fidelidad/datos/vista', S: '~/fidelidad/datos/servidor', P: '~/fidelidad/datos/programa', C: '~/fidelidad/datos/tarjetas', M: '~/fidelidad/datos/muestra' })
  ;({ K, V, S, P, C, M } = m)
})
after(() => m.fin())
const porque = (r) => (r.ok ? 'sí' : r.porque)

test('el código es el de la norma (RFC 6238, con sus propios ejemplos)', async () => {
  const secreto = Buffer.from('12345678901234567890').toString('hex')
  for (const [segundos, codigo] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037']]) assert.equal(await K.codigoDe(secreto, K.pasoDe(segundos * 1000)), codigo)
})
test('las llaves son al azar y las lee cualquier lector: sólo mayúsculas y números', () => {
  const llaves = Array.from({ length: 500 }, K.llaveNueva)
  assert.equal(new Set(llaves).size, 500)
  for (const l of llaves) assert.match(l, /^[0-9A-Z]{26}$/)
  assert.match(K.secretoNuevo(), /^[0-9a-f]{40}$/)
})

async function conTarjetas() {
  let n = 0
  let estado = { ...S.VACIO, programa: { ...P.DE_FABRICA, encendido: true } }
  const c = (quien = CAJA, ahora = HOY) => ({ ahora, quien, id: () => `x${++n}` })
  for (const [nombre, telefono] of [['Ana Solís', '5510000001'], ['Beto Ríos', '5510000002']]) estado = C.alta(estado, { nombre, telefono }, c()).estado
  const [ana, beto] = estado.tarjetas
  const lee = async (texto, quien = CAJA, ahora = HOY) => {
    const r = await C.leer(estado, texto, c(quien, ahora))
    estado = r.estado
    return r.r
  }
  return { ana, beto, lee, c, ve: () => estado, pon: (e) => (estado = e), codigo: (t, ahora = HOY) => K.textoDe(t, ahora) }
}
test('lee el código de ahora y dice de quién es, por tres minutos', async () => {
  const q = await conTarjetas()
  const r = await q.lee(await q.codigo(q.ana))
  assert.ok(r.ok)
  assert.equal(r.tarjeta, q.ana.id)
  assert.equal(r.hasta, HOY + 3 * MINUTO)
})
test('una captura de hace un minuto ya no sirve; el reloj corrido medio minuto sí', async () => {
  const q = await conTarjetas()
  const captura = await q.codigo(q.ana, HOY - 61_000)
  assert.equal(porque(await q.lee(captura)), 'codigo-viejo')
  assert.ok((await q.lee(await q.codigo(q.ana, HOY - 30_000))).ok)
})
test('el mismo código no se lee dos veces, salvo en las mismas manos', async () => {
  const q = await conTarjetas()
  const texto = await q.codigo(q.ana)
  const a = await q.lee(texto, CAJA)
  assert.deepEqual(await q.lee(texto, CAJA), a, 'el lector que lee dos veces')
  assert.equal(porque(await q.lee(texto, MESERA)), 'codigo-leido')
  assert.equal(porque(await q.lee(await q.codigo(q.ana, HOY - 30_000), CAJA)), 'codigo-leido', 'ni uno anterior')
})
test('el código de una tarjeta no abre otra, y lo ajeno contesta igual que lo inventado', async () => {
  const q = await conTarjetas()
  const [, , cifras] = (await q.codigo(q.ana)).split('.')
  assert.equal(porque(await q.lee(`MF1.${q.beto.llave}.${cifras}`)), 'codigo-viejo')
  for (const mal of ['', 'hola', 'https://ejemplo.test/m/abc', `MF1.${'0'.repeat(26)}.12345678`, `MF1.${q.ana.llave}.`, `MF1.${q.ana.llave}.123`, 'MF1..12345678']) assert.equal(porque(await q.lee(mal)), 'codigo', mal)
})
test('el fijo de la cartera de Apple dice quién es, y no alcanza para canjear', async () => {
  const q = await conTarjetas()
  const r = await q.lee(K.textoFijo(q.ana))
  assert.ok(r.ok && r.fijo)
})
test('la cocina no lee tarjetas ni busca', async () => {
  const q = await conTarjetas()
  assert.equal(porque(await q.lee(await q.codigo(q.ana), COCINA)), 'sin-permiso')
  assert.deepEqual(C.buscar(q.ve(), 'ana', COCINA), [])
})
test('buscar pide cuatro cifras o tres letras, y no enseña el teléfono completo', async () => {
  const q = await conTarjetas()
  assert.deepEqual(C.buscar(q.ve(), '55', CAJA), [])
  assert.deepEqual(C.buscar(q.ve(), 'an', CAJA), [])
  const [x] = C.buscar(q.ve(), '0001', CAJA)
  assert.equal(x.nombre, 'Ana Solís')
  assert.ok(!JSON.stringify(x).includes('5510000001') && !JSON.stringify(x).includes(q.ana.llave) && !JSON.stringify(x).includes(q.ana.secreto))
  assert.equal(C.buscar(q.ve(), 'solis', CAJA).length, 1, 'sin acento')
})
test('con el buscador no se saca el teléfono de nadie, cifra por cifra', async () => {
  const q = await conTarjetas()
  const halla = (x) => C.buscar(q.ve(), x, CAJA).length
  assert.equal(halla('0001'), 1, 'las últimas cuatro')
  assert.equal(halla('55 1000 0001'), 1, 'las diez')
  for (const x of ['5510', '1000', '00001', '000001', '0000001', '10000001', '510000001', '55100000011']) assert.equal(halla(x), 0, x)
})
test('una lectura ya gastada no vuelve a salir al leer el mismo código', async () => {
  const q = await conTarjetas()
  const texto = await q.codigo(q.ana)
  const { lectura } = await q.lee(texto)
  q.pon({ ...q.ve(), lecturas: q.ve().lecturas.map((l) => (l.id === lectura ? { ...l, gastada: true } : l)) })
  assert.equal(porque(await q.lee(texto)), 'codigo-leido')
})
test('un teléfono, una tarjeta: darse de alta otra vez devuelve la suya', async () => {
  const q = await conTarjetas()
  const r = C.alta(q.ve(), { nombre: 'Otra', telefono: '5510000001' }, q.c())
  assert.equal(r.estado.tarjetas.length, 2)
  assert.equal(r.r.tarjeta, q.ana.id)
  assert.equal(porque(C.alta(q.ve(), { nombre: ' ', telefono: '5510000009' }, q.c()).r), 'datos')
  assert.equal(porque(C.alta(q.ve(), { nombre: 'X', telefono: '123' }, q.c()).r), 'datos')
  assert.equal(porque(C.alta({ ...q.ve(), programa: P.DE_FABRICA }, { nombre: 'Eva', telefono: '5510000009' }, q.c()).r), 'apagado')
})
test('lo que ve el cliente es sólo lo suyo: ni costos, ni quién lo atendió, ni a los demás', () => {
  const e = M.muestra(HOY)
  const encendido = { ...e, programa: { ...e.programa, encendido: true } }
  const t = encendido.tarjetas[0]
  const texto = JSON.stringify(V.loMio(encendido, t.id, HOY))
  assert.ok(texto.includes(t.nombre))
  for (const otra of encendido.tarjetas.slice(1)) for (const k of ['nombre', 'telefono', 'llave', 'secreto']) assert.ok(!texto.includes(otra[k]), k)
  for (const no of ['costo', 'maydana', 'miguel', 'itzel', t.telefono, 'motivo', 'pase']) assert.ok(!texto.includes(no), no)
})
test('la muestra se armó con los mismos comandos y sale igual cada vez', () => {
  const a = M.muestra(HOY)
  assert.deepEqual(a, M.muestra(HOY))
  assert.ok(a.tarjetas.length >= 12 && a.movimientos.length > 80)
  assert.equal(a.programa.encendido, false)
  assert.ok(a.movimientos.every((x) => x.cuando <= HOY))
  assert.ok(S.cuentasLibres(a, HOY).length >= 3, 'hay cuentas de hoy por sumar')
  assert.ok(JSON.stringify(a).length < 200_000)
})
test('cómo va: cuántos vuelven, cuánto se regaló y qué conviene revisar', () => {
  const e = M.muestra(HOY)
  const v = V.comoVa(e, HOY)
  assert.ok(v.tarjetas === e.tarjetas.length && v.volvieron <= v.tarjetas && v.volvieron > 0)
  assert.equal(v.regalado, e.movimientos.filter((x) => x.que === 'canje').reduce((s, x) => s + x.premio.costo, 0))
  assert.ok(Array.isArray(v.revisar))
  // Alguien que le suma a la misma tarjeta una y otra vez sale para revisar.
  let q = { ...e, programa: { ...e.programa, encendido: true } }
  let n = 0
  for (let i = 5; i >= 1; i--) {
    q = S.anotaCuenta(q, { folio: `Z${i}`, mesa: 'Mesa 1', cuando: HOY - i * DIA, consumo: 9_000, rebaja: 0, llevar: false, por: {}, pase: `z${i}` })
    q = S.sumar(q, { tarjeta: q.tarjetas[0].id, cuenta: `Z${i}`, como: 'telefono', intento: `z${i}` }, { ahora: HOY - i * DIA, quien: MESERA, id: () => `z-${++n}` }).estado
  }
  assert.ok(V.comoVa(q, HOY).revisar.some((r) => r.que === 'misma-tarjeta' && r.quien === MESERA.id))
  assert.ok(DUENA)
})

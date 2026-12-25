// Billetes y monedas (Corte y Cobrar): lo que se propone de cambio suma justo, lo que no se sabe no se inventa y el corte junta
// lo anotado sin contar lo cancelado. Corre con `npm test`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
let m, bulto, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  const contents = `export * from '~/data/billetes'; export * from '~/site/sesion'; export * from '~/site/cobro'; export { porQueNoCuadra } from '~/data/cierre'
    export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'`
  const { outputFiles } = await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  bulto = `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
  m = await ventana()
})
/** Una ventana nueva con la caja recién abierta: $2,000 de fondo y nada cobrado. */
async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${bulto}#${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'caja'))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  return v
}
/** Cobra una mesa en efectivo con un billete de más, y anota (o no) qué billetes fueron. */
function cobra(v, anota, propina = 0) {
  const s = v.sesion(), mesa = s.mesas.find((x) => x.estado === 'comiendo' && v.cuentaDe(s, x.n) > 0).n
  const c = v.cobroDe(s, mesa, { propina: { modo: 'monto', valor: propina }, partes: 1, modo: 'iguales', reparto: {} })
  const recibido = Math.ceil(c.aPagar / 1000) * 1000
  const billetes = anota ? { entra: v.loQueDieron(recibido), sale: anota(v.repartir(recibido - c.aPagar)) } : undefined
  return v.terminarCobro(v.tomarCobro(s, mesa, c, 'efectivo', undefined, billetes)).folio
}
const debe = (v) => v.cifrasDelTurno(v.sesion()).debeHaber
const anotado = (v) => v.loAnotado(v.pagosDelTurno(v.sesion()))
const igual = (x) => x

const c = (n) => Math.round(n * 100)
const cobro = (total, billetes, mas = {}) => ({ folio: 'MP-1', metodo: 'efectivo', total, propina: 0, billetes, ...mas })

test('el cambio propuesto suma justo, con las menos piezas', () => {
  for (let k = 0; k <= 2000; k++) assert.equal(c(m.valeEn(m.repartir(k / 2))), k * 50, `$${k / 2}`)
  assert.deepEqual(m.repartir(153.5), { 100: 1, 50: 1, 2: 1, 1: 1, 0.5: 1 })
  assert.equal(m.cuantasSon(m.repartir(1888.5)), 11, 'una de cada una')
})
test('los centavos que ninguna moneda da se quedan fuera, y no se dicen como error', () => {
  assert.equal(m.valeEn(m.repartir(152.7)), 152.5)
  assert.equal(m.deMasEnElCambio(m.repartir(152.7), 152.7), 0)
})
test('lo que dieron sólo se propone si sale en puros billetes', () => {
  assert.deepEqual(m.loQueDieron(1000), { 1000: 1 })
  assert.deepEqual(m.loQueDieron(340), { 200: 1, 100: 1, 20: 2 })
  for (const n of [347.5, 5, 0, 30.5]) assert.deepEqual(m.loQueDieron(n), {}, `$${n}`)
})
test('dar otro cambio dice cuánto de más o de menos', () => {
  assert.equal(m.deMasEnElCambio({ 100: 1, 50: 1 }, 153), -3)
  assert.equal(m.deMasEnElCambio({ 100: 1, 50: 1, 5: 1 }, 153), 2)
  assert.equal(m.deMasEnElCambio({ 100: 1, 20: 2, 10: 1, 1: 3 }, 153), 0, 'otras piezas, el mismo cambio')
})
test('poner y quitar no cambia lo que ya estaba, y nunca baja de cero', () => {
  const p = Object.freeze({ 500: 2 })
  assert.deepEqual(m.conPieza(p, 500, 3), { 500: 3 })
  assert.deepEqual(m.conPieza(p, 500, 0), {})
  assert.deepEqual(m.conPieza(p, 200, -1), { 500: 2 })
  assert.equal(m.conPieza(p, 20, 5000)[20], 999)
})
test('el corte junta lo que entró menos lo que salió de cada una', () => {
  const a = m.loAnotado([cobro(347, { entra: { 500: 1 }, sale: { 100: 1, 50: 1, 2: 1, 1: 1 } }), cobro(400, { entra: { 200: 2 }, sale: {} }, { folio: 'MP-2' })])
  assert.deepEqual(a.piezas, { 500: 1, 200: 2, 100: -1, 50: -1, 2: -1, 1: -1 })
  assert.deepEqual([a.vale, a.cobros, a.mal], [747, 2, []])
})
test('lo cancelado, lo de otra forma de pago y lo que nadie anotó no cuentan', () => {
  const b = { entra: { 500: 1 }, sale: {} }
  assert.equal(m.loAnotado([cobro(500, b, { cancelado: { motivo: 'x' } }), cobro(500, b, { metodo: 'tarjeta' }), cobro(500)]), null)
  assert.equal(m.loAnotado([]), null)
})
test('si se dio otro cambio, el corte sabe en cuál cobro y cuánto', () => {
  const a = m.loAnotado([cobro(300, { entra: { 500: 1 }, sale: { 200: 1 } }), cobro(340, { entra: { 500: 1 }, sale: { 100: 1, 50: 1 } }, { folio: 'MP-7', propina: 7 })])
  assert.deepEqual(a.mal, [{ folio: 'MP-7', monto: 3 }])
})
test('con todo anotado, lo único que falta saber del cajón es el fondo', async () => {
  const v = await ventana()
  cobra(v, igual)
  cobra(v, igual, 35)
  const a = anotado(v)
  assert.equal(a.cobros, 2)
  assert.deepEqual(a.mal, [])
  assert.ok(Math.abs(debe(v) - a.vale - 2000) < 0.5, `debe haber ${debe(v)}, anotado ${a.vale}`)
})
test('lo que no se anotó no se inventa, y anotar no cambia lo que debe haber', async () => {
  const con = await ventana(), sin = await ventana()
  cobra(con, igual)
  cobra(sin, null)
  assert.equal(debe(con), debe(sin))
  assert.equal(anotado(sin), null)
  assert.equal(sin.sesion().pagos.at(-1).billetes, undefined)
})
test('si el ticket se cancela, sus billetes ya no cuentan', async () => {
  const v = await ventana()
  const folio = cobra(v, igual)
  assert.ok(v.cancelarTicket(folio, { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' }) !== false)
  assert.equal(anotado(v), null)
})
test('dar cambio de más no impide cobrar, y el corte dice en cuál fue', async () => {
  const v = await ventana()
  const folio = cobra(v, (sale) => v.conPieza(sale, 5, (sale[5] ?? 0) + 1))
  const { mal } = anotado(v)
  assert.equal(mal.length, 1)
  const pistas = v.porQueNoCuadra(mal[0].monto, { ventas: [], propinas: [], cajon: [], fondo: 2000, dejado: 2000, cambios: mal })
  assert.ok(pistas.some((p) => p.id === 'cambio' && p.dice.includes(folio) && /de más de cambio/.test(p.dice)), JSON.stringify(pistas))
  assert.ok(!v.porQueNoCuadra(-80, { ventas: [], propinas: [], cajon: [], fondo: 2000, dejado: 2000, cambios: mal }).some((p) => p.id === 'cambio'))
})
test('se dice en palabras', () => {
  assert.equal(m.enPalabras({ 500: 1, 20: 2, 1: 1 }), '1 de $500, 2 de $20 y 1 de $1')
  assert.equal(m.enPalabras({}), '')
})

// El almacén: comprar sube, vender baja, contar corrige, y todo se deshace. La suma de los movimientos siempre es lo que hay.
// Las cuentas (cantidades, costos, recetas) se prueban en packages/domain/src/inventario. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
/** Un miércoles, a las 11:00: hoy pasan La Huerta y San Isidro. */
const HOY = new Date(2026, 11, 23, 11).getTime()
let dir, m, a
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'almacen-'))
  const salida = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: `export * from '~/data/almacen'; export * from '~/data/almacen-muestra'; export { CARTA_INICIAL } from '~/data/menu'`, resolveDir: SRC, loader: 'ts' },
    outfile: salida, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'false' }, logLevel: 'silent',
  })
  m = await import(pathToFileURL(salida))
  a = m.almacenDeMuestra(HOY)
})
after(() => rm(dir, { recursive: true, force: true }))

const hay = (x, id) => Number(x.insumos.find((i) => i.id === id).existencia)
const suma = (x, id) => x.operaciones.flatMap((o) => o.movimientos).filter((v) => v.insumo === id).reduce((s, v) => s + Math.round(Number(v.cantidad) * 1e4), 0) / 1e4
const cuadra = (x) => {
  for (const i of x.insumos) if (i.existencia !== null) assert.ok(Math.abs(suma(x, i.id) - Number(i.existencia)) < 0.001, `${i.id}: ${suma(x, i.id)} ≠ ${i.existencia}`)
}
const nota = (x) => ({ proveedor: 'roble', cuando: HOY, quien: 'Ana', renglones: [{ insumo: 'arrachera', trae: '2000', cuantas: '3', total: 160_000 }], pagos: [], ...x })

test('la muestra cuadra: recetas con insumos que existen, costos creíbles y movimientos que suman lo que hay', () => {
  const ids = new Set(a.insumos.map((i) => i.id))
  const preps = new Set(a.preparaciones.map((p) => p.id))
  for (const r of [...Object.values(a.recetas), ...a.preparaciones.map((p) => p.renglones)].flat()) assert.ok((r.de === 'insumo' ? ids : preps).has(r.id), r.id)
  for (const p of m.CARTA_INICIAL) {
    if (m.SIN_RECETA.includes(p.id)) { assert.equal(a.recetas[p.id], undefined); continue }
    const costo = m.costoDe(a, p.id)
    if (costo === null) { assert.deepEqual(m.sinCosto(a, p.id), ['hierbabuena']); continue }
    const parte = Number(costo) / 100 / p.precio
    assert.ok(parte > 0.05 && parte < 0.55, `${p.id}: ${Math.round(parte * 100)} %`)
  }
  for (const i of a.insumos) assert.ok(i.proveedor === null || a.proveedores.some((p) => p.id === i.proveedor), i.id)
  cuadra(a)
})

test('la muestra trae de todo: lo que está bien, lo que ya casi y lo que se acabó', () => {
  const niveles = a.insumos.map((i) => m.nivelEn(a, i, HOY))
  for (const n of ['bien', 'poco', 'nada', 'sin_cuenta']) assert.ok(niveles.includes(n), n)
  assert.ok(niveles.filter((n) => n === 'bien').length > a.insumos.length / 2)
  assert.deepEqual(m.alcanzaPara(a, 'arrachera'), { platillos: 14, primero: 'arrachera' })
})

test('«se acaba» es lo que no llega ni a que pase su proveedor; lo que se le va a pedir hoy va en su nota, sin alarma', () => {
  const acaban = (x, h) => x.insumos.filter((i) => ['poco', 'nada'].includes(m.nivelEn(x, i, h))).map((i) => i.id)
  const DIA = 864e5
  for (let n = 0; n < 7; n++) {
    const h = HOY + n * DIA, x = m.almacenDeMuestra(h), van = acaban(x, h)
    assert.ok(van.length >= 3 && van.length <= x.insumos.length / 4, `día ${n}: ${van.length} de ${x.insumos.length}`)
    const pedir = new Set(m.porComprar(x, h).flatMap((q) => q.renglones.map((r) => r.insumo)))
    for (const id of van) assert.ok(pedir.has(id), `${id} se acaba y no está en ninguna nota`)
  }
  // Pasa hoy y queda para mañana: no se acaba. Si ya vino y no lo trajo, sí.
  const hoyPasa = a.insumos.find((i) => m.pasaEn(m.proveedorDe(a, i.proveedor), HOY) === 0 && Number(i.existencia) > 0)
  const gasto = Number(m.ritmoDe(a, hoyPasa, HOY).gastoDiario)
  const justo = { ...a, insumos: a.insumos.map((i) => (i.id === hoyPasa.id ? { ...i, existencia: String(Math.ceil(gasto)) } : i)) }
  const nivel = (x) => m.nivelEn(x, x.insumos.find((i) => i.id === hoyPasa.id), HOY)
  assert.equal(nivel(justo), 'bien')
  const otro = justo.insumos.find((i) => i.proveedor === hoyPasa.proveedor && i.id !== hoyPasa.id)
  const vino = m.comprar(justo, { ...nota(), proveedor: hoyPasa.proveedor, renglones: [{ insumo: otro.id, trae: '1000', cuantas: '1', total: 10000 }] }).almacen
  assert.equal(nivel(vino), 'poco')
})

test('comprar sube lo que hay, promedia el costo y dice a qué platillos les pega', () => {
  const antes = a.insumos.find((i) => i.id === 'arrachera')
  const r = m.comprar(a, nota())
  assert.equal(hay(r.almacen, 'arrachera'), Number(antes.existencia) + 6000)
  assert.ok(r.almacen.insumos.find((i) => i.id === 'arrachera').costo > antes.costo)
  assert.deepEqual(r.subieron.map((s) => [s.insumo, s.platillos[0].id]), [['arrachera', 'arrachera']])
  assert.ok(r.subieron[0].platillos[0].margenAhora < r.subieron[0].platillos[0].margenAntes)
  cuadra(r.almacen)
})

test('lo que no se pagó queda por pagar, y vence según el crédito del proveedor', () => {
  const r = m.comprar(a, nota({ pagos: [{ forma: 'transferencia', centavos: 60_000 }] }))
  const d = r.almacen.porPagar.at(-1)
  assert.deepEqual([d.proveedor, d.total, d.debe], ['roble', 160_000, 100_000])
  assert.equal(Math.round((d.vence - HOY) / 864e5), 15)
  assert.equal(m.comprar(a, nota({ pagos: [{ forma: 'transferencia', centavos: 160_000 }] })).almacen.porPagar.length, a.porPagar.length)
})

test('deshacer una compra regresa cantidad, costo y deuda, y deja el rastro', () => {
  const r = m.comprar(a, nota())
  const d = m.deshacer(r.almacen, r.operacion, HOY + 60_000, 'Ana')
  const [i, j] = [a, d].map((x) => x.insumos.find((y) => y.id === 'arrachera'))
  assert.deepEqual([j.existencia, j.costo], [i.existencia, i.costo])
  assert.deepEqual(d.porPagar, a.porPagar)
  assert.equal(d.operaciones.find((o) => o.id === r.operacion).deshecha, HOY + 60_000)
  cuadra(d)
  assert.equal(m.deshacer(d, r.operacion, HOY, 'Ana'), d, 'dos veces no hace nada')
})

test('vender baja lo de la receta; vender de más queda en negativo, no se detiene', () => {
  const v = m.vender(a, [{ platillo: 'arrachera', veces: 20 }], { cuando: HOY, quien: 'Luis', dice: 'Mesa 5' })
  assert.ok(hay(v, 'arrachera') < 0)
  assert.equal(m.nivelEn(v, v.insumos.find((i) => i.id === 'arrachera'), HOY), 'nada')
  assert.equal(m.vender(a, [{ platillo: 'betabel', veces: 1 }], { cuando: HOY, quien: 'Luis', dice: 'Mesa 5' }), a, 'sin receta no mueve nada')
  cuadra(v)
})

test('contar corrige contra lo que había a esa hora: lo vendido después no parece faltante', () => {
  const antes = hay(a, 'camaron')
  const v = m.vender(a, [{ platillo: 'aguachile', veces: 2 }], { cuando: HOY + 60_000, quien: 'Luis', dice: 'Mesa 2' })
  const vendido = antes - hay(v, 'camaron')
  const r = m.contar(v, 'camaron', String(antes - 100), { cuando: HOY, quien: 'Ana', dice: 'Conteo' })
  assert.equal(r.diferencia, '-100')
  assert.ok(Math.abs(hay(r.almacen, 'camaron') - (antes - 100 - vendido)) < 0.001)
  cuadra(r.almacen)
})

test('la merma de un platillo gasta su receta y dice cuánto dinero fue', () => {
  const r = m.sacar(a, { platillo: 'arrachera' }, '1', 'merma', { cuando: HOY, quien: 'Ana', dice: 'Se quemó' })
  assert.equal(r.valor, Number(m.costoDe(a, 'arrachera')))
  assert.ok(hay(r.almacen, 'arrachera') < hay(a, 'arrachera'))
  cuadra(m.deshacer(r.almacen, r.operacion, HOY, 'Ana'))
})

test('pagar tacha lo que se paga, a medias o completo, y se deshace', () => {
  const [d] = m.debe(a)
  const r = m.pagar(a, [{ id: d.id, centavos: d.debe }], { forma: 'transferencia', centavos: d.debe }, { cuando: HOY, quien: 'Ana', dice: 'Pago' })
  assert.equal(m.debe(r.almacen).length, m.debe(a).length - 1)
  assert.equal(m.totalQueSeDebe(r.almacen), m.totalQueSeDebe(a) - d.debe)
  assert.equal(m.totalQueSeDebe(m.deshacer(r.almacen, r.operacion, HOY, 'Ana')), m.totalQueSeDebe(a))
  assert.throws(() => m.pagar(a, [{ id: d.id, centavos: d.debe + 1 }], { forma: 'transferencia', centavos: d.debe + 1 }, { cuando: HOY, quien: 'Ana', dice: 'Pago' }))
})

test('lo que falta comprar ya viene por proveedor, en presentaciones enteras, y quien pasa hoy va primero', () => {
  const notas = m.porComprar(a, HOY)
  assert.ok(notas.length > 1)
  assert.equal(notas[0].viene, 0)
  for (const n of notas) for (const r of n.renglones) assert.ok(Number.isInteger(r.cuantas) && r.cuantas > 0)
  const llena = notas.reduce((x, n) => m.comprar(x, { proveedor: n.proveedor, cuando: HOY, quien: 'Ana', pagos: [], renglones: n.renglones.map((r) => ({ insumo: r.insumo, trae: r.trae, cuantas: String(r.cuantas), total: r.total ?? 0 })) }).almacen, a)
  assert.deepEqual(m.porComprar(llena, HOY), [], 'comprado lo que propone, ya no falta nada')
})

test('mandar a cocina gasta, cancelar lo que no se cocinó lo regresa, y lo ya cocinado no', () => {
  const pieza = (x) => ({ id: 'r1-l1', platillo: 'arrachera', cantidad: 3, hecha: false, opciones: {}, ...x })
  const uno = m.gastoDeCocina(new Map(), [pieza()])
  assert.deepEqual(uno.van, [{ pieza: 'r1-l1', platillos: ['arrachera'], veces: 3 }])
  assert.deepEqual(m.gastoDeCocina(uno.vistas, [pieza()]).van, [], 'lo mismo no se gasta dos veces')
  assert.deepEqual(m.gastoDeCocina(uno.vistas, [pieza({ cantidad: 1 })]).vuelven, [{ pieza: 'r1-l1', platillos: ['arrachera'], veces: 2 }])
  const hecha = m.gastoDeCocina(uno.vistas, [pieza({ hecha: true })])
  assert.deepEqual(m.gastoDeCocina(hecha.vistas, [pieza({ cantidad: 0, hecha: true })]).vuelven, [])
  assert.deepEqual(m.gastoDeCocina(new Map(), [pieza({ platillo: 'ribeye', cantidad: 2, opciones: { extras: ['queso', 'macha'], sin: ['cebolla'] } })]).van, [
    { pieza: 'r1-l1', platillos: ['ribeye', 'extras/queso', 'extras/macha'], veces: 2 },
  ])
})

test('un extra también gasta lo suyo, y no cuenta como platillo', () => {
  const v = m.vender(a, [{ platillo: 'extras/queso', veces: 1 }], { cuando: HOY, quien: 'Luis', dice: 'Mesa 5' })
  assert.equal(hay(a, 'oaxaca') - hay(v, 'oaxaca'), 60)
  assert.ok(m.alcanzanLosDe(a, 'oaxaca').every((x) => m.CARTA_INICIAL.some((p) => p.id === x.id)))
})

test('el mismo insumo dos veces en la misma nota suma los dos', () => {
  const renglones = [{ insumo: 'arrachera', trae: '2000', cuantas: '1', total: 50_000 }, { insumo: 'arrachera', trae: '1000', cuantas: '3', total: 80_000 }]
  const r = m.comprar(a, nota({ renglones }))
  assert.equal(hay(r.almacen, 'arrachera') - hay(a, 'arrachera'), 5000)
  cuadra(r.almacen)
  assert.equal(hay(m.deshacer(r.almacen, r.operacion, HOY, 'Ana'), 'arrachera'), hay(a, 'arrachera'))
})

test('pagado un gasto de siempre, toca hasta la otra vuelta; al deshacerlo vuelve a tocar y a decir lo de antes', () => {
  const dia = (x, id) => new Date(m.tocaPagar(x, x.fijos.find((f) => f.id === id), HOY)).toDateString()
  assert.equal(dia(a, 'gas'), new Date(2026, 11, 23).toDateString(), 'el gas toca los miércoles')
  const r = m.gastar(a, { dice: 'Gas', total: 241_050, pagos: [{ forma: 'transferencia', centavos: 241_050 }], fijo: 'gas', cuando: HOY, quien: 'Ana' })
  assert.equal(dia(r.almacen, 'gas'), new Date(2026, 11, 30).toDateString())
  assert.equal(dia(r.almacen, 'luz'), dia(a, 'luz'), 'los demás no se mueven')
  assert.equal(r.almacen.fijos.find((f) => f.id === 'gas').ultimo, 241_050)
  const d = m.deshacer(r.almacen, r.operacion, HOY, 'Ana')
  assert.equal(dia(d, 'gas'), dia(a, 'gas'))
  assert.equal(d.fijos.find((f) => f.id === 'gas').ultimo, a.fijos.find((f) => f.id === 'gas').ultimo)
})

test('lo que toca el 31 toca el último día en los meses más cortos', () => {
  const x = { ...a, operaciones: [], fijos: [{ id: 'renta', dice: 'Renta', ultimo: null, cada: { mes: 31 } }] }
  const dia = (...hoy) => new Date(m.tocaPagar(x, x.fijos[0], new Date(...hoy).getTime())).toDateString()
  assert.equal(dia(2027, 1, 10), new Date(2027, 1, 28).toDateString())
  assert.equal(dia(2027, 1, 28), new Date(2027, 1, 28).toDateString())
  assert.equal(dia(2027, 2, 1), new Date(2027, 2, 31).toDateString())
})

test('lo que se tiró guarda qué platillo fue y el mismo dinero que se avisó', () => {
  const r = m.sacar(a, { platillo: 'arrachera' }, '3', 'merma', { cuando: HOY, quien: 'Ana', dice: 'Se cayó' })
  const o = r.almacen.operaciones.find((x) => x.id === r.operacion)
  assert.deepEqual([o.platillo, o.total], ['arrachera', r.valor])
  assert.ok(Number.isInteger(r.valor))
})

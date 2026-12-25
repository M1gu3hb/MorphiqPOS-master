// Lo que sale y lo que vuelve es lo mismo, y lo contado manda. Casos de la revisión de dinero del 24 de diciembre: cancelar
// después de cambiar la receta, deshacer algo que se movió antes de un conteo y deshacer compras en cualquier orden.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true })
globalThis.document = nada
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location ??= { pathname: '/', search: '', hash: '', href: 'http://localhost/' }
globalThis.window = new Proxy({ addEventListener() {}, localStorage: globalThis.localStorage, setTimeout, clearTimeout }, { get: (o, k) => (k in o ? o[k] : k in globalThis ? globalThis[k] : nada) })

let dir, url
let serie = 0
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'almacen-exacto-'))
  const contents = `export * from '~/site/sesion'; export * as alm from '~/site/almacen'; export * as reglas from '~/data/almacen'; export * as dicho from '~/ui/almacen/dicho'; export { opcionesDe, platillo } from '~/data/menu'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, define: { __MOTOR__: 'false' }, loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'silent' })
  url = pathToFileURL(path.join(dir, 'm.mjs')).href
})
after(() => rm(dir, { recursive: true, force: true }))

/** Un negocio recién abierto, con la mesa 4 sentada y cocina escuchando. */
async function abre() {
  const m = await import(`${url}?${++serie}`)
  if (!m.sesion().turno) m.abrirTurno(2000, 'Ana')
  m.alm.almacenVivo()
  m.alm.escucharCocina()
  m.abrirMesa(4, 2, 0)
  const insumo = (id) => m.alm.almacenVivo().insumos.find((i) => i.id === id)
  const hay = (id) => Number(insumo(id).existencia)
  return {
    m, hay, insumo,
    pide(platillo, cantidad, opciones = m.opcionesDe(m.platillo(platillo))) {
      m.agregar(4, platillo, opciones, cantidad)
      const r = m.enviarACocina(4)
      return { r, l: m.lineasDe(m.sesion(), 4).at(-1) }
    },
    cancela: (l, cuantos) => m.cancelarLinea(4, l.id, cuantos, { motivo: 'Se arrepintió', quien: 'Ana', autorizo: 'Maydana' }),
    receta: (id, cambia) => m.alm.ponerReceta(id, cambia(m.alm.almacenVivo().recetas[id] ?? [])),
    compra: (total, kilos = 10) => m.alm.registrarCompra({ proveedor: 'huerta', renglones: [{ insumo: 'aguacate', trae: '1000', cuantas: String(kilos), total }], pagos: [{ forma: 'transferencia', centavos: total }] }).operacion,
    /** Lo que movió todo lo escrito tiene que ser lo que hay. */
    cuadra(id) {
      const suma = m.alm.almacenVivo().operaciones.flatMap((o) => o.movimientos).filter((x) => x.insumo === id).reduce((s, x) => s + Math.round(Number(x.cantidad) * 1e4), 0) / 1e4
      assert.ok(Math.abs(suma - hay(id)) < 0.001, `${id}: los movimientos suman ${suma} y dice que hay ${hay(id)}`)
    },
  }
}

// ─── Cancelar regresa lo que salió ──────────────────────────────────────────

test('si la receta cambia entre mandar y cancelar, vuelve lo que salió', async () => {
  const n = await abre()
  const antes = n.hay('arrachera')
  const { l } = n.pide('arrachera', 2)
  assert.equal(antes - n.hay('arrachera'), 400)
  n.receta('arrachera', (r) => r.map((x) => (x.id === 'arrachera' ? { ...x, cantidad: '300' } : x)))
  n.cancela(l, 2)
  assert.equal(n.hay('arrachera'), antes)
  n.cuadra('arrachera')
})

test('de uno en uno también: cada cancelación regresa lo de una pieza', async () => {
  const n = await abre()
  const antes = n.hay('arrachera')
  const { l } = n.pide('arrachera', 3)
  n.receta('arrachera', (r) => r.map((x) => (x.id === 'arrachera' ? { ...x, cantidad: '50' } : x)))
  n.cancela(l, 1)
  assert.equal(antes - n.hay('arrachera'), 400)
  n.cancela(l, 2)
  assert.equal(n.hay('arrachera'), antes)
})

test('lo que se mandó sin receta no aparece de la nada al cancelarlo', async () => {
  const n = await abre()
  const antes = n.hay('aguacate')
  const { l } = n.pide('betabel', 3)
  n.receta('betabel', () => [{ de: 'insumo', id: 'aguacate', cantidad: '100', mermaPb: 0, cuando: 'siempre' }])
  n.cancela(l, 3)
  assert.equal(n.hay('aguacate'), antes)
})

test('si se quitó la receta, lo que salió vuelve igual', async () => {
  const n = await abre()
  const antes = n.hay('arrachera')
  const { l } = n.pide('arrachera', 2)
  n.receta('arrachera', () => [])
  n.cancela(l, 2)
  assert.equal(n.hay('arrachera'), antes)
})

test('recuperar la cuenta de algo ya cocinado no lo gasta otra vez', async () => {
  const n = await abre()
  const antes = n.hay('arrachera')
  const { r, l } = n.pide('arrachera', 2)
  n.m.llegoComanda(r.id)
  n.m.alternarPieza(r.id, `${r.id}-${l.id}`)
  const s = n.m.sesion()
  n.cancela(l, 1)
  assert.equal(antes - n.hay('arrachera'), 400, 'lo cocinado se perdió: no vuelve')
  assert.ok(n.m.regresarCuenta(4, s, n.m.sesion()))
  assert.equal(antes - n.hay('arrachera'), 400)
})

test('recuperar la cuenta de algo que no se cocinó vuelve a sacar lo mismo, aunque la receta ya sea otra', async () => {
  const n = await abre()
  const antes = n.hay('arrachera')
  const { l } = n.pide('arrachera', 2)
  const s = n.m.sesion()
  n.cancela(l, 1)
  assert.equal(antes - n.hay('arrachera'), 200)
  n.receta('arrachera', (r) => r.map((x) => (x.id === 'arrachera' ? { ...x, cantidad: '300' } : x)))
  assert.ok(n.m.regresarCuenta(4, s, n.m.sesion()))
  assert.equal(antes - n.hay('arrachera'), 400)
  n.cuadra('arrachera')
})

// ─── Lo contado manda ───────────────────────────────────────────────────────

test('deshacer una compra de antes del conteo deja lo contado', async () => {
  const n = await abre()
  const compra = n.compra(72_000)
  n.m.alm.anotarConteo('aguacate', '2000')
  assert.equal(n.m.alm.deshacerOperacion(compra), null)
  assert.equal(n.hay('aguacate'), 2000)
  n.cuadra('aguacate')
})

test('lo de después del conteo sí se deshace completo', async () => {
  const n = await abre()
  n.m.alm.anotarConteo('aguacate', '2000')
  const compra = n.compra(72_000)
  assert.equal(n.hay('aguacate'), 12_000)
  n.m.alm.deshacerOperacion(compra)
  assert.equal(n.hay('aguacate'), 2000)
})

test('si también se deshace el conteo, queda lo que habría sin los dos', async () => {
  const n = await abre()
  const antes = n.hay('aguacate')
  const compra = n.compra(72_000)
  const conteo = n.m.alm.anotarConteo('aguacate', '2000')
  n.m.alm.deshacerOperacion(compra)
  n.m.alm.deshacerOperacion(conteo.operacion)
  assert.equal(n.hay('aguacate'), antes)
  n.cuadra('aguacate')
})

test('de dos conteos manda el último, se deshaga lo que se deshaga', async () => {
  const n = await abre()
  const uno = n.m.alm.anotarConteo('aguacate', '5000')
  n.m.alm.anotarConteo('aguacate', '2000')
  n.m.alm.deshacerOperacion(uno.operacion)
  assert.equal(n.hay('aguacate'), 2000)
  n.cuadra('aguacate')
})

test('cancelar lo que se mandó antes de contar tampoco cambia lo contado', async () => {
  const n = await abre()
  const { l } = n.pide('arrachera', 2)
  n.m.alm.anotarConteo('arrachera', '2800')
  n.cancela(l, 2)
  assert.equal(n.hay('arrachera'), 2800)
  n.cuadra('arrachera')
})

test('la historia dice lo que quedó después de cada cosa, y lo que ya se deshizo no se deshace otra vez', async () => {
  const n = await abre()
  const antes = n.hay('aguacate')
  const compra = n.compra(72_000)
  const conteo = n.m.alm.anotarConteo('aguacate', '2000')
  n.m.alm.deshacerOperacion(compra)
  const a = n.m.alm.almacenVivo()
  const historia = n.m.reglas.historiaDe(a, 'aguacate')
  const de = (id) => historia.find((h) => h.operacion.id === id)
  assert.equal(Number(de(conteo.operacion).quedo), 2000)
  assert.equal(Number(de(compra).quedo), antes + 10_000)
  assert.equal(Number(de(conteo.operacion).cantidad), 2000 - antes, 'lo que de verdad faltaba')
  assert.match(n.m.alm.deshacerOperacion(a.operaciones.at(-1).id), /ya es lo que se deshizo/)
})

// ─── El costo ───────────────────────────────────────────────────────────────

test('una nota mal anotada, la buena y deshacer la mala: el costo queda como si la mala no hubiera entrado', async () => {
  const [n, otro] = [await abre(), await abre()]
  otro.compra(36_000)
  const bien = otro.insumo('aguacate').costo
  const mala = n.compra(360_000)
  n.compra(36_000)
  n.m.alm.deshacerOperacion(mala)
  assert.equal(n.insumo('aguacate').costo, bien)
  assert.equal(n.hay('aguacate'), otro.hay('aguacate'))
})

test('deshacer las dos, en el orden que sea, regresa el costo de antes', async () => {
  for (const alReves of [false, true]) {
    const n = await abre()
    const antes = n.insumo('aguacate').costo
    const dos = [n.compra(360_000), n.compra(36_000)]
    for (const id of alReves ? dos.reverse() : dos) n.m.alm.deshacerOperacion(id)
    assert.equal(n.insumo('aguacate').costo, antes)
  }
})

test('un costo escrito a mano después de la compra no se borra al deshacerla', async () => {
  const n = await abre()
  const compra = n.compra(9_000, 1)
  n.m.alm.guardarInsumo({ ...n.insumo('aguacate'), costo: 999_999 })
  n.m.alm.deshacerOperacion(compra)
  assert.equal(n.insumo('aguacate').costo, 999_999)
})

test('el primer conteo de un insumo dice lo que había: ni falta ni sobra; desde el segundo, sí', async () => {
  const { m, insumo } = await abre()
  const elote = m.alm.insumoNuevo('elote', 'g')
  m.alm.guardarInsumo(elote)
  m.alm.registrarCompra({ proveedor: null, renglones: [{ insumo: elote.id, trae: '1000', cuantas: '3', total: 9000 }], pagos: [{ forma: 'tarjeta', centavos: 9000 }] })
  const uno = m.alm.anotarConteo(elote.id, '2500')
  assert.deepEqual([uno.primero, uno.diferencia, uno.valor], [true, '0', 0])
  assert.equal(insumo(elote.id).existencia, '2500', 'lo contado manda igual')
  assert.deepEqual(m.dicho.comoCuadro(m.alm.almacenVivo(), insumo(elote.id), uno.operacion), { dice: 'Primera vez que se cuenta', falta: false, cuadra: false, valor: 0 })
  const dos = m.alm.anotarConteo(elote.id, '2300')
  assert.deepEqual([dos.primero, dos.diferencia, dos.valor], [false, '-200', -600])
  assert.equal(m.dicho.comoCuadro(m.alm.almacenVivo(), insumo(elote.id), dos.operacion).dice, 'Faltan 200 g')
  // Se deshace el primero: el que queda es el que dice lo que había.
  assert.equal(m.alm.deshacerOperacion(uno.operacion), null)
  assert.equal(m.dicho.comoCuadro(m.alm.almacenVivo(), insumo(elote.id), dos.operacion).dice, 'Primera vez que se cuenta')
  assert.equal(insumo(elote.id).existencia, '2300')
})

test('si después llega un conteo de antes, el primero es ése', async () => {
  const { m, insumo } = await abre()
  const elote = m.alm.insumoNuevo('elote', 'g')
  m.alm.guardarInsumo(elote)
  const hoy = m.alm.anotarConteo(elote.id, '800')
  const ayer = m.alm.anotarConteo(elote.id, '1000', Date.now() - 864e5)
  const dice = (r) => m.dicho.comoCuadro(m.alm.almacenVivo(), insumo(elote.id), r.operacion).dice
  assert.deepEqual([ayer.primero, dice(ayer), dice(hoy)], [true, 'Primera vez que se cuenta', 'Faltan 200 g'])
  assert.equal(insumo(elote.id).existencia, '800')
})

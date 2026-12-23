// Ventas y cobro (P03): lo que se le cambia al IVA, la propina, los topes, las formas de pago y quién cobra; a qué le pide PIN,
// cómo se guarda y cómo se deshace. Y que cada cuenta termine con el IVA con que empezó. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const CLAVE = 'morphiqpos-ventas'
let dir, m
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
const cajon = new Map()
let lleno = false
/** Lo que oye la ventana: así se prueba lo que hace la otra. */
const oyen = []
globalThis.document = nada
globalThis.localStorage = {
  getItem: (k) => cajon.get(k) ?? null,
  setItem(k, v) {
    if (lleno && k === CLAVE) throw new Error('lleno')
    cajon.set(k, String(v))
  },
  removeItem: (k) => void cajon.delete(k),
}
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location ??= { pathname: '/', search: '', hash: '', href: 'http://localhost/' }
globalThis.window = new Proxy({ addEventListener: (que, f) => que === 'storage' && oyen.push(f), localStorage: globalThis.localStorage, setTimeout, clearTimeout }, { get: (o, k) => (k in o ? o[k] : k in globalThis ? globalThis[k] : nada) })

let serie = 0
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'ventas-'))
  const contents = `export * from '~/site/ventas'; export * from '~/data/ventas'; export { ventaGuardada } from '~/site/venta-guardada'; export { conIva, desgloseDe, SIN_IVA } from '~/data/iva'
    export { gerenteDelPin, equipo } from '~/data/personal'; export * from '~/site/sesion'; export { cobroDe, cobrarParte } from '~/site/cobro'; export { puede } from '~/site/routes'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
})
after(() => rm(dir, { recursive: true, force: true }))
/** El aparato recién abierto, con lo que tenga guardado. */
const abre = async (guardado) => {
  if (guardado) cajon.set(CLAVE, JSON.stringify(guardado))
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  return m
}
beforeEach(async () => {
  lleno = false
  cajon.clear()
  oyen.length = 0
  await abre()
})

const vivas = () => m.ventasVivas()
const loGuardado = () => JSON.parse(cajon.get(CLAVE) ?? 'null')
const bien = (r) => (assert.equal(r.ok, true, r.porque), r)
const mal = (r, dice) => (assert.equal(r.ok, false), assert.match(r.porque, dice), r)
const pin = () => m.equipo().find((p) => p.rol === 'duena').pin
const pinDeCaja = () => m.equipo().find((p) => p.rol === 'caja').pin
const IVA = { puntosBase: 1600, incluido: true }

test('de fábrica cobra como hoy, sin IVA, y no se guarda nada', () => {
  const { cuentasAbiertas, ...v } = vivas()
  assert.deepEqual(v, { ...m.VENTA_DE_FABRICA, puedeDeshacer: false, deshacerPidePin: false, guardado: true })
  assert.deepEqual([v.iva.puntosBase, v.propina.puesta, v.propina.sugeridas, v.cobran, v.alDividir], [0, 10, [10, 15, 20], 'piso', 'iguales'])
  assert.ok(cuentasAbiertas > 5)
  assert.equal(cajon.has(CLAVE), false)
  assert.equal(vivas(), vivas(), 'sin cambios es la misma foto')
})

test('lo que ya estaba en el panel se respeta una vez, y después manda esto', async () => {
  cajon.set('morphiqpos-personal', JSON.stringify({ topeDescuento: 25, dividir: 'platillos' }))
  await abre()
  assert.deepEqual([vivas().alDividir, vivas().descuentos.topes.mesero.puntosBase, vivas().descuentos.topes.cajero.puntosBase, vivas().descuentos.topes.gerente.puntosBase], ['platillos', 2500, 2500, 10_000])
  bien(m.ponerTope('mesero', 500))
  cajon.set('morphiqpos-personal', JSON.stringify({ topeDescuento: 40 }))
  await abre()
  assert.deepEqual([vivas().descuentos.topes.mesero.puntosBase, vivas().descuentos.topes.cajero.puntosBase], [500, 2500])
})

test('la propina: cuál sale puesta, cuáles se ofrecen y quién la elige', () => {
  bien(m.ponerPropina(15))
  assert.equal(vivas().propina.puesta, 15)
  mal(m.ponerPropina(12), /no está entre las que se ofrecen/)
  bien(m.ponerSugerida(1, 25))
  assert.deepEqual([vivas().propina.sugeridas, vivas().propina.puesta], [[10, 20, 25], 25], 'se acomoda, y la que estaba puesta sigue puesta')
  bien(m.ponerSugerida(0, 12))
  assert.equal(vivas().propina.puesta, 25)
  mal(m.ponerSugerida(0, 20), /20 % ya se ofrece/)
  for (const x of [0, 101, 12.5, NaN]) mal(m.ponerSugerida(0, x), /de 1 a 100/)
  bien(m.ponerPropina(null))
  assert.deepEqual([vivas().propina.puesta, vivas().propina.activa], [null, true])
  bien(m.ponerQuienElige('caja'))
  assert.equal(vivas().propina.elige, 'caja')
})

test('el IVA y quién cobra piden el PIN de administración; con otro no cambia nada', async () => {
  const antes = m.ventaGuardada()
  mal(await m.ponerIva(IVA, pinDeCaja()), /no es de administración/)
  mal(await m.ponerQuienCobra('caja', '0000'), /no es de administración/)
  assert.equal(m.ventaGuardada(), antes)
  const r = bien(await m.ponerIva(IVA, pin()))
  assert.equal(r.autorizo, m.gerenteDelPin(pin()).corto)
  bien(await m.ponerQuienCobra('caja', pin()))
  assert.deepEqual([vivas().iva, vivas().cobran], [IVA, 'caja'])
  assert.ok(!cajon.get(CLAVE).includes(pin()), 'el PIN no se guarda')
  mal(await m.ponerIva({ puntosBase: 1500, incluido: true }, pin()), /16 %, de 8 % o ninguno/)
  bien(await m.ponerIva({ puntosBase: 0, incluido: false }, pin()))
  assert.deepEqual(vivas().iva, m.SIN_IVA, 'apagado no se suma aparte')
})

test('con «sólo caja» el mesero no llega a Cobrar; la caja y la dueña sí', async () => {
  const quienes = () => ['mesero', 'caja', 'duena', 'cocina'].filter((r) => m.puede(r, 'cobrar'))
  assert.deepEqual(quienes(), ['mesero', 'caja', 'duena'])
  bien(await m.ponerQuienCobra('caja', pin()))
  assert.deepEqual(quienes(), ['caja', 'duena'])
  assert.ok(m.puede('mesero', 'mesas') && m.puede('mesero', 'orden'))
})

test('formas de pago: siempre queda una, y en su orden', () => {
  bien(m.ponerForma('efectivo', false))
  bien(m.ponerForma('transferencia', false))
  mal(m.ponerForma('tarjeta', false), /Tarjeta es la única que queda/)
  bien(m.ponerForma('efectivo', true))
  assert.deepEqual(vivas().formasDePago, ['efectivo', 'tarjeta'])
})

test('el tope de cada puesto: el porcentaje, sin tocar el máximo en dinero', async () => {
  const conMaximo = { ...m.VENTA_DE_FABRICA, descuentos: { activos: false, topes: { ...m.VENTA_DE_FABRICA.descuentos.topes, mesero: { puntosBase: 1000, centavos: 50_000 } } } }
  await abre(conMaximo)
  bien(m.ponerTope('mesero', 0))
  assert.deepEqual(vivas().descuentos.topes.mesero, { puntosBase: 0, centavos: 50_000 })
  mal(m.ponerTope('cajero', 10_001), /de 0 a 100 %/)
  bien(m.encenderDescuentos())
  assert.equal(vivas().descuentos.activos, true)
})

test('pasa del tope por porcentaje o por dinero', () => {
  const tope = (puntosBase, centavos = null) => ({ puntosBase, centavos })
  assert.deepEqual([m.pasaDelTope(tope(1000), 10, 349.1), m.pasaDelTope(tope(1000), 10.01, 349.4), m.pasaDelTope(tope(0), 0.1, 1)], [false, true, true])
  assert.deepEqual([m.pasaDelTope(tope(1000, 20_000), 10, 200), m.pasaDelTope(tope(1000, 20_000), 5, 200.01)], [false, true])
  assert.deepEqual(['mesero', 'caja', 'duena', undefined].map((r) => m.topeDe(m.VENTA_DE_FABRICA, r).puntosBase), [1000, 1000, 10_000, 1000])
})

test('deshacer regresa el último cambio, uno solo; el gesto completo del deslizador cuenta como uno', async () => {
  mal(m.deshacerVentas(), /nada que deshacer/)
  bien(m.ponerAlDividir('platillos'))
  for (const x of [1100, 1200, 1500]) bien(m.ponerTope('mesero', x, { sigue: x > 1100 }))
  bien(m.deshacerVentas())
  assert.deepEqual([vivas().descuentos.topes.mesero.puntosBase, vivas().alDividir, vivas().puedeDeshacer], [1000, 'platillos', false])
  assert.deepEqual(loGuardado(), m.ventaGuardada())

  bien(await m.ponerIva(IVA, pin()))
  assert.equal(vivas().deshacerPidePin, true)
  mal(m.deshacerVentas(), /hace falta el PIN/)
  mal(await m.deshacerVentasConPin(pinDeCaja()), /no es de administración/)
  assert.deepEqual(vivas().iva, IVA)
  bien(await m.deshacerVentasConPin(pin()))
  assert.deepEqual(vivas().iva, m.SIN_IVA)
  bien(m.ponerPropina(10))
  assert.equal(vivas().puedeDeshacer, false, 'poner lo mismo no es un cambio')
})

test('si el aparato no lo deja guardar, se ve, se dice y se reintenta', () => {
  lleno = true
  bien(m.ponerPropina(20))
  assert.deepEqual([vivas().propina.puesta, vivas().guardado], [20, false])
  mal(m.reintentarGuardarVentas(), /no dejó guardarlo/)
  lleno = false
  bien(m.reintentarGuardarVentas())
  assert.deepEqual([vivas().guardado, loGuardado().propina.puesta], [true, 20])
})

test('una ventana que no se enteró no borra lo que se cambió en otra, ni al deshacer', () => {
  bien(m.ponerPropina(20))
  const afuera = { ...m.ventaGuardada(), alDividir: 'platillos', dividir: false }
  cajon.set(CLAVE, JSON.stringify(afuera))
  bien(m.ponerTope('mesero', 500))
  const g = JSON.parse(cajon.get(CLAVE))
  assert.deepEqual([g.descuentos.topes.mesero.puntosBase, g.alDividir, g.dividir, g.propina.puesta], [500, 'platillos', false, 20])
  cajon.set(CLAVE, JSON.stringify({ ...g, alDividir: 'iguales' }))
  mal(m.deshacerVentas(), /nada/)
  assert.equal(JSON.parse(cajon.get(CLAVE)).alDividir, 'iguales')
})

test('lo que cambió otra ventana se toma, y ya no se deshace lo de antes', () => {
  bien(m.ponerPropina(20))
  cajon.set(CLAVE, JSON.stringify({ ...m.ventaGuardada(), dividir: false }))
  oyen.forEach((f) => f({ key: CLAVE }))
  assert.deepEqual([vivas().dividir, vivas().propina.puesta, vivas().puedeDeshacer], [false, 20, false])
})

test('de lo guardado, lo que no se entiende se queda de fábrica y lo demás se respeta', () => {
  const F = m.VENTA_DE_FABRICA
  for (const x of [null, 7, 'hola', [], { iva: null, propina: 3 }]) assert.deepEqual(m.leerVentas(x), F)
  const raro = { iva: { puntosBase: 1234 }, formasDePago: ['bitcoin'], cobran: 'nadie', dividir: 'sí', alDividir: 'platillos', propina: { sugeridas: [20, 0, 15, 15, 400], puesta: 10, elige: 'todos' }, descuentos: { activos: false, topes: { mesero: { puntosBase: -5, centavos: 2.5 }, cajero: { puntosBase: 300 } } } }
  assert.deepEqual(m.leerVentas(raro), {
    ...F,
    alDividir: 'platillos',
    propina: { activa: true, sugeridas: [15, 20], puesta: null, elige: 'todos' },
    descuentos: { activos: false, topes: { ...F.descuentos.topes, cajero: { puntosBase: 300, centavos: null } } },
  })
  assert.deepEqual(m.leerVentas(JSON.parse(JSON.stringify(F))), F)
})

test('las cuentas abiertas terminan con el IVA con que empezaron; las nuevas, con el de ahora', async () => {
  const s = () => m.sesion()
  const conAlgo = s().mesas.filter((x) => m.consumoDe(s(), x.n) > 0).map((x) => x.n)
  assert.equal(vivas().cuentasAbiertas, conAlgo.length)
  const debian = conAlgo.map((n) => m.cuentaDe(s(), n))
  bien(await m.ponerIva({ puntosBase: 1600, incluido: false }, pin()))
  assert.deepEqual(conAlgo.map((n) => m.cuentaDe(s(), n)), debian, 'ni un centavo')

  const [libre, otra] = s().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
  m.abrirMesa(libre, 2, 0)
  m.agregar(libre, 'esquites', {})
  assert.equal(vivas().cuentasAbiertas, conAlgo.length + 1)
  const bruto = m.brutoDe(s(), libre)
  assert.equal(m.cuentaDe(s(), libre), Math.round(bruto * 116) / 100)
  m.ponerDescuento(libre, { tipo: 'pct', valor: 10, motivo: 'Cumpleaños' })
  assert.equal(m.cuentaDe(s(), libre), Math.round(bruto * 0.9 * 116) / 100, 'el IVA va sobre lo que queda después del descuento')
  // Quien se une a una mesa abierta sigue con el de esa mesa.
  const unida = conAlgo.find((n) => s().mesas.find((x) => x.n === n).estado === 'comiendo')
  m.unirMesas(unida, otra)
  assert.deepEqual(m.ivaDe(s(), otra), m.SIN_IVA)
})

test('con el IVA aparte, lo que se cobra es la cuenta con su IVA, entera o en partes', async () => {
  await abre({ ...m.VENTA_DE_FABRICA, iva: { puntosBase: 1600, incluido: false } })
  const s = () => m.sesion()
  const n = 5
  const cuenta = m.cuentaDe(s(), n)
  assert.equal(cuenta, Math.round(m.brutoDe(s(), n) * 116) / 100, 'la que ya estaba al abrir la página trae el del negocio')
  assert.equal(s().mesas.find((x) => x.n === n).consumo, cuenta, 'y el mapa dice lo mismo')
  const elegido = { propina: { modo: 'pct', valor: 10 }, partes: 3, modo: 'iguales', reparto: {} }
  for (let i = 0; i < 3; i++) m.cobrarParte(n, m.cobroDe(s(), n, elegido), 'tarjeta')
  const suyos = s().pagos.filter((p) => p.mesa === n && !p.ejemplo)
  const suma = (k) => Math.round(suyos.reduce((t, p) => t + p[k], 0) * 100) / 100
  assert.deepEqual([suma('total'), suma('propina')], [cuenta, Math.round(cuenta * 10) / 100], 'la propina va sobre lo consumido ya con IVA')
  const { subtotal, iva } = m.desgloseDe(cuenta, m.ivaDe(s(), n))
  assert.deepEqual([subtotal, Math.round((subtotal + iva) * 100) / 100], [m.brutoDe(s(), n), cuenta])
})

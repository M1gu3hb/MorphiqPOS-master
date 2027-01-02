// Cobrar: con varias formas de pago, el cambio que se queda de propina, y agregar a la cuenta sin salir. Lo que se cobra es
// siempre la cuenta, ni un centavo más ni menos. Con la sesión, la terminal y la pantalla de verdad, sin navegador.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, afterEach, before, beforeEach, mock, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
const CAMBIA = {
  '~/momentos': 'export const momento = () => {}',
  '~/ui/aviso': 'export const avisar = (a) => (globalThis.DICHO.push(a), 0); export const quitarAviso = () => {}',
  '~/site/prefs': "import { prefs as suyas } from 'de-verdad'; export const animacionActiva = () => globalThis.ANIMADA; export const prefs = () => ({ ...suyas(), simTerminal: globalThis.TERMINAL })",
  '~/site/idavuelta': 'export const enLinea = () => true',
  '~/site/terminal': "import { terminalSimulada as suya } from 'de-verdad'; export const terminalSimulada = (c, r, i) => suya(c, { ...r, listo: () => (globalThis.BANCO.set(c.id, c.monto), r.listo()) }, i)",
}
let dir, serie = 0
before(async () => {
  const guardado = {}
  Object.assign(globalThis, { document: nada, window: globalThis, screen: nada, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/cobrar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => void (guardado[k] = v), removeItem: (k) => delete guardado[k] }
  globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'varias-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export { ventasDe } from '~/site/tickets'; export { valeEn } from '~/data/billetes'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { CLAVE_DE_VENTAS, VENTA_DE_FABRICA } from '~/data/ventas'; export { agregaYManda } from '~/ui/cobro/agregar'; export { agotar } from '~/site/carta'; export { conQuePago } from '~/ui/cobro/con-varias'
    export { poner } from '~/site/datos/estado'; import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'
    export const abrir = () => vivir(Cobrar, ['ConMesa', 'Cuenta', 'Efectivo', 'ConVarias', 'ConTarjeta', 'EstadoVuelta', 'NoSeSabe'])`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  Object.assign(globalThis, { DICHO: [], ANIMADA: true, TERMINAL: 'aprueba', BANCO: new Map() })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
})
afterEach(() => mock.timers.reset())

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const leido = (x) => texto(x).replace(/\s+/g, ' ').trim()
async function ventana(rol = 'caja') {
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  return v
}
const mesa = (v, n = 5) => v.sesion().mesas.find((m) => m.n === n)
const pagos = (v) => v.sesion().pagos.filter((p) => !p.ejemplo && !p.cancelado)
const dado = (v) => pagos(v).map((p) => [p.metodo, centavos(p.total + p.propina)])
const dichos = () => globalThis.DICHO.map((a) => [a.titulo, a.detalle])
const UNA = { propina: { modo: 'pct', valor: 10 }, partes: 1, modo: 'iguales', reparto: {} }
const cobro = (v, ajuste = UNA, n = 5) => v.cobroDe(v.sesion(), n, ajuste)
/** Paga `monto` (o todo lo que toca) con esa forma. */
const paga = (v, metodo, monto = null, ajuste = UNA, n = 5) => v.terminarCobro(v.tomarCobro(v.sesion(), n, v.pagaSolo(cobro(v, ajuste, n), monto), metodo))

/** Cobrar, abierta en la mesa `n`, con lo que se hace en ella. */
function pantalla(v, n = 5) {
  v.elegirMesa(n)
  const p = v.abrir()
  const una = (f) => piezas(p.arbol()).find(f)
  const boton = () => una((e) => e.props.className === 'mt-4 w-full' && e.props.onClick)
  const varias = () => una((e) => e.props.accion === 'Usar este monto')
  return {
    ...p,
    una,
    con: (metodo) => una((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar(metodo),
    boton: () => leido(boton()),
    cobrar: () => boton().props.onClick(),
    recibe: (monto) => una((e) => e.props.className === 'a-cobro-teclado mt-4') && String(monto).split('').forEach((t) => una((e) => e.props.className === 'a-cobro-teclado mt-4').props.alPulsar(t)),
    partes: (k) => una((e) => e.props.etiqueta === 'Partes de la cuenta').props.alCambiar(k),
    varias,
    solo: (monto) => varias().props.alUsar('monto', monto),
    toca: (lado, valor, n) => una((e) => e.props.b?.sumar).props.b.sumar(lado, valor, n),
    deja: () => una((e) => e.props.className === 'a-deja-cambio'),
    dice: () => leido(p.arbol()),
    recibo: () => una((e) => e.props.recibo)?.props.recibo,
    pasan(ms) {
      for (let t = 0; t < ms; t += 25) (mock.timers.tick(25), p.arbol())
    },
  }
}

// ─── La cuenta ──────────────────────────────────────────────────────────────

test('dos formas: la cuenta sigue abierta hasta la segunda, y juntas suman la cuenta y su propina', async () => {
  const v = await ventana()
  const c = cobro(v)
  const una = paga(v, 'tarjeta', 1000)
  assert.deepEqual([una.abierta, una.falta, mesa(v).cobrado], [true, centavos(c.total - 1000), undefined])
  assert.deepEqual([cobro(v).aPagar, cobro(v).ultima], [centavos(c.total - 1000), true])
  const dos = paga(v, 'efectivo')
  assert.deepEqual([dos.abierta, dos.falta, dos.deMas, dos.folio === una.folio], [false, 0, 0, true])
  assert.deepEqual([suma(pagos(v).map((p) => p.total)), suma(pagos(v).map((p) => p.propina))], [c.cuenta, c.montoPropina])
  assert.equal(mesa(v).estado, 'limpiar')
})

test('con cualquier monto, en dos, tres o cuatro pagos y con centavos, nunca se cobra de más ni de menos', async () => {
  for (const montos of [[0.01], [1234.56, 0.01], [999.99, 333.33, 777.77], [100], [1, 2, 3]]) {
    for (const valor of [0, 10, 12.5]) {
      const v = await ventana()
      const ajuste = { ...UNA, propina: { modo: 'pct', valor } }
      const c = cobro(v, ajuste)
      montos.forEach((m, i) => assert.equal(paga(v, i % 2 ? 'efectivo' : 'tarjeta', m, ajuste).abierta, true))
      assert.deepEqual(dado(v).map(([, m]) => m), montos)
      assert.equal(paga(v, 'transferencia', null, ajuste).abierta, false)
      assert.deepEqual([suma(pagos(v).map((p) => p.total)), suma(pagos(v).map((p) => p.propina))], [c.cuenta, c.montoPropina], JSON.stringify([montos, valor]))
      assert.ok(pagos(v).every((p) => p.total >= 0 && p.propina >= 0))
    }
  }
})

test('un monto que no parte nada (cero, negativo, todo o de más) cobra todo, como siempre', async () => {
  const v = await ventana()
  const c = cobro(v)
  for (const m of [null, 0, -5, NaN, c.aPagar, c.aPagar + 1]) assert.equal(v.pagaSolo(c, m), c)
})

test('en una cuenta dividida, sólo el último que debe puede pagar con varias, y a los demás no les cambia', async () => {
  const v = await ventana()
  const tres = { ...UNA, partes: 3 }
  const c = cobro(v, tres)
  assert.equal(v.pagaSolo(c, 100), c)
  paga(v, 'efectivo', 100, tres)
  paga(v, 'efectivo', null, tres)
  assert.deepEqual(dado(v).map(([, m]) => m), c.montos.slice(0, 2))
  assert.equal(paga(v, 'tarjeta', 100, tres).abierta, true)
  assert.equal(cobro(v, tres).aPagar, centavos(c.montos[2] - 100))
  assert.equal(paga(v, 'efectivo', null, tres).abierta, false)
  assert.equal(suma(dado(v).map(([, m]) => m)), c.total)
})

test('cada quien lo suyo, y el último paga con dos formas: lo que falta es suyo aunque no le quede ningún platillo', async () => {
  const v = await ventana()
  const [l] = v.lineasDe(v.sesion(), 5)
  const suyo = { ...UNA, partes: 2, modo: 'platillos', reparto: { [`${l.id}#0`]: 0 } }
  const { total } = cobro(v, suyo)
  paga(v, 'efectivo', null, suyo)
  paga(v, 'tarjeta', 50, suyo)
  assert.equal(paga(v, 'efectivo', null, suyo).abierta, false)
  assert.equal(suma(dado(v).map(([, m]) => m)), total)
})

test('si piden algo después del primer pago, se suma a lo que falta; si se cancela el ticket, se debe todo otra vez en una sola cuenta', async () => {
  const v = await ventana()
  const { total } = cobro(v)
  const { folio } = paga(v, 'efectivo', 500)
  v.agregaYManda(5, [{ platillo: 'jamaica', opciones: {}, cantidad: 1, como: {} }])
  const ahora = cobro(v)
  assert.ok(ahora.total > total)
  assert.deepEqual([ahora.aPagar, ahora.ultima], [centavos(ahora.total - 500), true])
  assert.equal(v.cancelarTicket(folio, { motivo: 'Error', quien: 'Ana', autorizo: 'Ana' }), true)
  assert.deepEqual([cobro(v).aPagar, cobro(v).ajuste.partes, pagos(v).length], [ahora.total, 1, 0])
})

// ─── La pantalla ────────────────────────────────────────────────────────────

test('en la pantalla: tarjeta por una parte y lo demás en efectivo; a la terminal sólo se le pide esa parte', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('tarjeta')
  const total = p.varias().props.modos[0].tope
  assert.equal(p.varias().props.etiqueta, 'Con varias')
  p.solo(1000)
  assert.match(p.boton(), /^Cobrar · \$1,000\.00$/)
  assert.equal(p.varias().props.etiqueta, '$1,000.00 así')
  p.cobrar()
  p.pasan(8000)
  assert.deepEqual([[...globalThis.BANCO.values()], p.recibo()], [[1000], undefined])
  assert.deepEqual(dichos().at(-1), ['Tarjeta: $1,000.00', `Faltan ${total.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}`.replace(/[\d,.]+$/, centavos(total - 1000).toLocaleString('es-MX', { minimumFractionDigits: 2 }))])
  assert.match(p.dice(), /ya dieron \$1,000\.00/)
  p.con('efectivo')
  assert.equal(p.varias().props.etiqueta, 'Con varias')
  p.recibe(centavos(total - 1000))
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual(dado(v), [['tarjeta', 1000], ['efectivo', centavos(total - 1000)]])
  assert.match(p.recibo().conQue, /^Tarjeta \$1,000\.00 · Efectivo \$/)
  assert.deepEqual([p.recibo().abierta, p.recibo().total], [false, total])
  // Su ticket dice lo que le cambió el precio a cada platillo.
  assert.deepEqual(p.recibo().ticket.lineas.flatMap((l) => l.extras), [{ nombre: 'Con tortillas extra', precio: 20 }])
})

test('dos pagos con la misma forma no se cuentan como varias, y con una sola todo sigue igual', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('efectivo')
  p.solo(100)
  p.recibe(200)
  p.cobrar()
  p.pasan(6000)
  assert.match(dichos().at(-1)[1], / · cambio \$100\.00$/)
  p.recibe(90000)
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual([p.recibo().conQue, p.recibo().partes], [undefined, 2])
})

test('si la terminal no contesta, lo que se pregunta y lo que se reintenta es la parte, no la cuenta', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('tarjeta')
  p.solo(700)
  globalThis.TERMINAL = 'sinRespuesta'
  p.cobrar()
  p.pasan(20000)
  assert.match(p.boton(), /Reintentar cobro · \$700\.00/)
  globalThis.TERMINAL = 'aprueba'
  p.cobrar()
  p.pasan(8000)
  assert.deepEqual([dado(v), globalThis.BANCO.size], [[['tarjeta', 700]], 1])
})

test('con algo que la mesa pidió y nadie mandó: se decide una vez, y se cobra la parte que se dijo', async () => {
  for (const [toca, enCocina] of [['alMandar', true], ['alQuitar', false]]) {
    const v = await ventana()
    v.agregarAparte(5, 'jamaica', {}, 1, undefined, [])
    const p = pantalla(v)
    p.con('tarjeta')
    p.solo(1000)
    p.cobrar()
    const pregunta = p.una((e) => e.props.decide && e.props.alMandar)
    assert.deepEqual([pregunta.props.abierta, pregunta.props.decide.si, pregunta.props.decide.sin, pagos(v).length], [true, { monto: 1000, cobra: true }, { monto: 1000, cobra: true }, 0])
    pregunta.props[toca]()
    p.pasan(8000)
    assert.deepEqual([dado(v), v.lineasDe(v.sesion(), 5).some((l) => l.platillo === 'jamaica' && l.enviada && l.aparte)], [[['tarjeta', 1000]], enCocina])
    const falta = cobro(v, { ...UNA, propina: { modo: 'pct', valor: 0 } })
    assert.deepEqual([falta.ultima, p.una((e) => e.props.decide).props.abierta], [true, false])
  }
})

test('al dividir entre varios se quita la opción, y no se queda un monto escondido', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('efectivo')
  p.solo(100)
  p.partes(2)
  assert.equal(p.varias(), undefined)
  const { montos } = cobro(v, { ...UNA, partes: 2 })
  assert.doesNotMatch(p.boton(), /\$100\.00/)
  assert.ok(montos[0] > 100)
})

test('el cambio se queda de propina: se cobra lo que dieron, no hay cambio, y se puede deshacer', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('efectivo')
  const total = p.varias().props.modos[0].tope
  assert.equal(p.deja().props.disabled, true, 'sin cambio no se ofrece')
  p.recibe(centavos(total + 60))
  assert.equal(p.deja().props.disabled, false)
  p.deja().props.onClick()
  assert.match(p.boton(), /^Cobrar · /)
  assert.deepEqual([p.varias().props.modos[0].tope, p.deja().props.disabled], [centavos(total + 60), true])
  globalThis.DICHO.at(-1).accion.alHacer()
  assert.equal(p.varias().props.modos[0].tope, total)
  p.deja().props.onClick()
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual([dado(v), p.recibo().cambio], [[['efectivo', centavos(total + 60)]], 0])
  assert.equal(suma(pagos(v).map((x) => x.total)), centavos(total + 60 - p.recibo().propina))
})

test('el cambio no se ofrece de propina si es más que el consumo, si la cuenta va en partes o si pagan con varias', async () => {
  const v = await ventana()
  const p = pantalla(v)
  p.con('efectivo')
  p.recibe(90000)
  assert.equal(p.deja().props.disabled, true)
  const q = pantalla(v)
  q.con('efectivo')
  q.solo(100)
  q.recibe(120)
  assert.equal(q.deja().props.disabled, true)
  const r = pantalla(v)
  r.con('efectivo')
  r.partes(2)
  r.recibe(3000)
  assert.equal(r.deja().props.disabled, true)
})

test('si el negocio no maneja propina, no se habla de dejar el cambio', async () => {
  const v = await ventana()
  const antes = localStorage.getItem(v.CLAVE_DE_VENTAS)
  localStorage.setItem(v.CLAVE_DE_VENTAS, JSON.stringify({ ...v.VENTA_DE_FABRICA, propina: { ...v.VENTA_DE_FABRICA.propina, activa: false } }))
  const w = await ventana()
  const p = pantalla(w)
  p.con('efectivo')
  p.recibe(90000)
  assert.deepEqual([p.deja(), /propina/i.test(p.dice())], [undefined, false])
  antes === null ? localStorage.removeItem(v.CLAVE_DE_VENTAS) : localStorage.setItem(v.CLAVE_DE_VENTAS, antes)
})

// ─── Con Ventas y con «Anotar billetes al cobrar» ───────────────────────────

test('en Ventas es un solo ticket con sus dos formas, y mientras falta una sigue abierta con lo que ya dieron', async () => {
  const v = await ventana()
  const c = cobro(v)
  const { folio } = paga(v, 'tarjeta', 1000)
  const formas = (x) => x.pagos.map((p) => [p.metodo, centavos(p.total + p.propina)])
  assert.deepEqual(v.ventasDe(v.sesion()).filter((x) => x.mesa === 5 && (x.estado === 'abierta' || x.folio === folio)).map((x) => [x.estado, formas(x)]), [['abierta', [['tarjeta', 1000]]]])
  paga(v, 'efectivo')
  const suyas = v.ventasDe(v.sesion()).filter((x) => x.folio === folio)
  assert.deepEqual(suyas.map((x) => [x.estado, formas(x)]), [['cobrada', [['tarjeta', 1000], ['efectivo', centavos(c.total - 1000)]]]])
  assert.equal(suma(suyas[0].pagos.map((p) => p.total)), c.cuenta)
})

test('anotando billetes: con cambio que dar sólo se anota si los tocan; con una parte en efectivo, lo de esa parte; y si dejan el cambio no se anota que se dio', async () => {
  const antes = localStorage.getItem('morphiqpos-ventas')
  localStorage.setItem('morphiqpos-ventas', JSON.stringify({ anotarBilletes: true }))
  try {
    const paga300 = async (toca) => {
      const v = await ventana()
      const p = pantalla(v)
      p.con('efectivo')
      p.solo(300)
      p.recibe(500)
      toca(p)
      p.cobrar()
      p.pasan(6000)
      return [v, pagos(v)[0]]
    }
    assert.equal((await paga300(() => {}))[1].billetes, undefined)
    const [v, una] = await paga300((p) => p.toca('entra', 500, 1))
    assert.deepEqual([centavos(una.total + una.propina), v.valeEn(una.billetes.entra), v.valeEn(una.billetes.sale)], [300, 500, 200])
    const w = await ventana()
    const q = pantalla(w)
    q.con('efectivo')
    q.recibe(Math.ceil((q.varias().props.modos[0].tope + 1) / 500) * 500)
    const dieron = Math.ceil((q.varias().props.modos[0].tope + 1) / 500) * 500
    q.deja().props.onClick()
    q.cobrar()
    q.pasan(6000)
    const [otra] = pagos(w)
    assert.deepEqual([centavos(otra.total + otra.propina), w.valeEn(otra.billetes.entra), w.valeEn(otra.billetes.sale)], [dieron, dieron, 0])
  } finally {
    antes === null ? localStorage.removeItem('morphiqpos-ventas') : localStorage.setItem('morphiqpos-ventas', antes)
  }
})

// ─── Con el anticipo de su reserva ──────────────────────────────────────────

test('con anticipo: varias formas pagan sólo lo demás, y el anticipo se usa una vez', async () => {
  for (const montos of [[0.01], [1000, 333.33], [700]]) {
    const v = await ventana()
    v.ponerAnticipo(5, { monto: 50_000, folio: 'R-1', cliente: 'Rocío' })
    const c = cobro(v)
    assert.equal(c.aPagar, centavos(c.total - 500))
    montos.forEach((m, i) => assert.equal(paga(v, i % 2 ? 'efectivo' : 'tarjeta', m).abierta, true))
    assert.equal(cobro(v).anticipo, 500)
    assert.equal(paga(v, 'transferencia').abierta, false)
    assert.deepEqual([suma(pagos(v).map((x) => x.total)), suma(pagos(v).map((x) => x.propina))], [centavos(c.cuenta - 500), c.montoPropina])
    assert.deepEqual(v.sesion().anticiposCerrados.map((a) => [a.monto, a.usado]), [[50_000, 50_000]])
  }
})

test('en la pantalla con anticipo: el tope de «Con varias» es lo que falta, y el recibo dice las formas', async () => {
  const v = await ventana()
  v.ponerAnticipo(5, { monto: 50_000, folio: 'R-1' })
  const p = pantalla(v)
  p.con('tarjeta')
  const { aPagar, total } = cobro(v)
  assert.equal(p.varias().props.modos[0].tope, aPagar)
  p.solo(1000)
  p.cobrar()
  p.pasan(8000)
  assert.match(p.dice(), /anticipo −\$500\.00 · ya dieron \$1,000\.00/)
  p.con('efectivo')
  p.recibe(90000)
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual([suma(dado(v).map(([, m]) => m)), p.recibo().total, p.recibo().anticipo], [centavos(total - 500), total, 500])
  assert.match(p.recibo().conQue, /^Tarjeta \$1,000\.00 · Efectivo \$/)
})

test('si el anticipo pagó todo, no hay nada que partir ni cambio que dejar; si agregan algo, se cobra sólo eso', async () => {
  const v = await ventana()
  const ajuste = { ...UNA, propina: { modo: 'pct', valor: 0 } }
  v.ponerAnticipo(5, { monto: Math.round(v.cuentaDe(v.sesion(), 5) * 100), folio: 'R-1' })
  assert.equal(cobro(v, ajuste).aPagar, 0)
  assert.equal(v.pagaSolo(cobro(v, ajuste), 100).aPagar, 0)
  v.agregaYManda(5, [{ platillo: 'jamaica', opciones: {}, cantidad: 1, como: {} }])
  const c = cobro(v, ajuste)
  assert.ok(c.aPagar > 0 && c.ultima)
  assert.equal(paga(v, 'efectivo', null, ajuste).abierta, false)
  assert.equal(suma(dado(v).map(([, m]) => m)), c.aPagar)
})

// ─── Agregar ────────────────────────────────────────────────────────────────

test('agregar desde Cobrar: entra a la cuenta y sale a cocina; lo que el mesero tenía a medias se queda igual', async () => {
  const v = await ventana()
  v.agregar(5, 'guacamole', {}, 2, 'para compartir')
  const debia = v.consumoDe(v.sesion(), 5)
  v.agregaYManda(5, [{ platillo: 'jamaica', opciones: {}, cantidad: 2, como: {} }, { platillo: 'mezcal', opciones: {}, cantidad: 1, como: { medida: 'doble' } }])
  const [guacamole, jamaica, mezcal] = v.lineasDe(v.sesion(), 5).slice(-3)
  assert.deepEqual([guacamole.enviada, guacamole.cantidad, jamaica.enviada, jamaica.cantidad, mezcal.enviada, mezcal.medida], [false, 2, true, 2, true, 'doble'])
  assert.equal(v.consumoDe(v.sesion(), 5), centavos(debia + (v.unitarioDe?.(jamaica) ?? jamaica.unitario) * 2 / 100 + mezcal.unitario / 100))
  const suya = v.sesion().cocina.filter((c) => c.mesa === 5 && !c.servida).at(-1)
  assert.deepEqual(suya.piezas.map((x) => x.platillo), ['jamaica', 'mezcal'])
  // Y cocina lo termina aunque paguen enseguida.
  assert.equal(paga(v, 'efectivo').abierta, false)
  assert.equal(v.sesion().cocina.find((c) => c.id === suya.id).servida, undefined)
})

test('agregar algo igual a lo que el mesero tenía sin mandar, o para después: sólo sale lo agregado', async () => {
  for (const despues of [false, true]) {
    const v = await ventana()
    v.agregar(5, 'guacamole', {}, 2)
    v.marcarDespues(5, v.lineasDe(v.sesion(), 5).at(-1).id, despues)
    v.agregaYManda(5, [{ platillo: 'guacamole', opciones: {}, cantidad: 1, como: {} }])
    const [suyo, nuevo] = v.lineasDe(v.sesion(), 5).slice(-2)
    assert.deepEqual([suyo.cantidad, suyo.enviada, !!suyo.despues, nuevo.cantidad, nuevo.enviada], [2, false, despues, 1, true])
    assert.deepEqual(v.sesion().cocina.at(-1).piezas.map((x) => [x.platillo, x.cantidad]), [['guacamole', 1]])
  }
})

test('si se acaba con la hoja abierta no entra a la cuenta, se dice, y lo demás sí sale', async () => {
  for (const pagaron of [false, true]) {
    const v = await ventana()
    v.agregar(5, 'guacamole', {}, 2)
    if (pagaron) paga(v, 'tarjeta', 1000)
    const debia = v.cuentaDe(v.sesion(), 5)
    v.agotar('guacamole', true)
    v.agregaYManda(5, [{ platillo: 'guacamole', opciones: {}, cantidad: 1, como: {} }, { platillo: 'jamaica', opciones: {}, cantidad: 1, como: {} }])
    const [suyo, jamaica] = v.lineasDe(v.sesion(), 5).slice(-2)
    assert.deepEqual([suyo.platillo, suyo.cantidad, jamaica.enviada], ['guacamole', 2, true])
    assert.equal(v.cuentaDe(v.sesion(), 5), centavos(debia + jamaica.unitario / 100))
    assert.deepEqual(dichos().at(-1), ['Se acabó: Guacamole al molcajete', 'No se agregó a la cuenta.'])
  }
})

test('si rechazan la tarjeta de una parte y nadie lo veía, al volver sigue siendo esa parte y no la cuenta', async () => {
  globalThis.TERMINAL = 'rechaza'
  const v = await ventana()
  const p = pantalla(v)
  p.con('tarjeta')
  p.solo(1000)
  p.cobrar()
  p.salir()
  mock.timers.tick(9000)
  const otra = pantalla(v)
  assert.match(otra.boton(), /^Reintentar cobro · \$1,000\.00$/)
  otra.cobrar()
  otra.pasan(9000)
  otra.salir()
  assert.deepEqual([dado(v), [...globalThis.BANCO.values()]], [[['tarjeta', 1000]], [1000]])
})

test('con qué se pagó se dice junto por forma, en el orden en que pagaron', async () => {
  const v = await ventana()
  assert.equal(v.conQuePago([{ metodo: 'tarjeta', monto: 500.1 }, { metodo: 'efectivo', monto: 200 }, { metodo: 'tarjeta', monto: 0.2 }]), 'Tarjeta $500.30 · Efectivo $200.00')
})

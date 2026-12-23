// Se cobra lo que había al tocar «Cobrar», aunque la cuenta cambie mientras llega el pago: eso se anota, eso dice el recibo y
// eso va al Corte. Si al terminar falta algo, la mesa sigue abierta y dice cuánto. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, afterEach, before, beforeEach, mock, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
/** Lo que aquí no se prueba, y lo que la prueba decide: si hay animación, qué contesta la terminal y dónde caen los avisos. */
const CAMBIA = {
  '~/momentos': 'export const momento = () => {}',
  '~/ui/aviso': 'export const avisar = (a) => (globalThis.DICHO.push(a), 0)',
  '~/site/prefs': "import { prefs as suyas } from 'de-verdad'; export const animacionActiva = () => globalThis.ANIMADA; export const prefs = () => ({ ...suyas(), simTerminal: globalThis.TERMINAL })",
}
let dir, serie = 0, guardado = {}
const oyen = new Set()
/** Otra ventana de este aparato guardó eso. */
const otraVentana = (key, valor) => {
  guardado[key] = JSON.stringify(valor)
  oyen.forEach((f) => f({ key }))
}
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/cobrar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener: (t, f) => oyen.delete(f), addEventListener: (t, f) => t === 'storage' && oyen.add(f) })
  globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => void (guardado[k] = v), removeItem: (k) => delete guardado[k] }
  dir = await mkdtemp(path.join(os.tmpdir(), 'en-camino-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * as editor from '~/site/mapa'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { CLAVE_DE_VENTAS, VENTA_DE_FABRICA } from '~/data/ventas'
    export { mesaNueva } from '~/portal/datos/reglas'; export { claveDeCuenta } from '~/portal/datos/almacen'; export { CLAVE_CODIGOS } from '~/portal/datos/codigos'
    import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'; import { useAjena } from '~/site/ajena'; import { HojaDescuento } from '~/ui/cuenta/descuento'
    export const abrir = () => vivir(Cobrar, ['ConMesa', 'Cuenta'])
    export const ajena = (rol, k) => vivir(function Ajena() { return { type: 'p', props: { ajena: useAjena(rol, k) } } })
    export const hojaDescuento = (mesa) => vivir(function Suya() { return HojaDescuento({ abierta: true, alCerrar() {}, mesa }) })`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  guardado = {}
  oyen.clear()
  Object.assign(globalThis, { DICHO: [], ANIMADA: true, TERMINAL: 'aprueba' })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
})
afterEach(() => mock.timers.reset())

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const TOTAL = 3840.1 // La mesa 5: $3,491.00 y su 10 %.

/** La pantalla de Cobrar en la mesa 5, con lo que se hace en ella. */
async function pantalla(rol = 'caja') {
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  if (!v.sesion().turno) v.abrirTurno(2000, 'Ana Prueba')
  v.elegirMesa(5)
  const p = v.abrir()
  const todas = () => piezas(p.arbol())
  const una = (f) => todas().find(f) ?? assert.fail(`no está: ${f}`)
  const boton = () => una((e) => e.props.className === 'mt-4 w-full' && e.props.onClick)
  return {
    v,
    ...p,
    mesa: (n = 5) => v.sesion().mesas.find((m) => m.n === n),
    /** Lo que se cobró aquí: consumo y propina de cada pago. */
    pagos: () => v.sesion().pagos.filter((x) => !x.ejemplo).map((x) => [x.metodo, x.total, x.propina]),
    enElCorte: () => suma(['efectivo', 'tarjeta', 'transferencia'].map((m) => v.cobradoCon(v.sesion(), m)).concat(v.propinasCobradas(v.sesion()))),
    con: (metodo) => una((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar(metodo),
    recibe: (monto) => una((e) => e.props.setEscrito).props.setEscrito(() => String(monto)),
    partes: (n) => una((e) => e.props.etiqueta === 'Partes de la cuenta').props.alCambiar(n),
    boton: () => texto(boton()).replace(/\u00a0/g, ' ').trim(),
    cobrar: () => boton().props.onClick(),
    falta: () => una((e) => e.props.lectura).props.lectura,
    dice: () => texto(p.arbol()).replace(/\s+/g, ' '),
    recibo: () => todas().find((e) => e.props.recibo)?.props.recibo,
    pasan(ms) {
      for (let t = 0; t < ms; t += 25) (mock.timers.tick(25), p.arbol())
    },
  }
}
/** La mesa pide un guacamole desde su teléfono: entra a la comanda, por enviar. */
function pideMas(p, n = 5) {
  p.v.agregar(n, 'guacamole', {}, 1)
  const l = p.v.lineasDe(p.v.sesion(), n).at(-1)
  assert.deepEqual([l.platillo, l.enviada], ['guacamole', false])
  return centavos(p.v.cuentaDe(p.v.sesion(), n) - 3491)
}
/** La mesa quedó abierta: lo pagado cuenta, lo nuevo está por enviar y se dice cuánto falta. */
function sigueAbierta(p, nuevo, n = 5) {
  const falta = centavos(nuevo * 1.1)
  assert.ok(nuevo > 0)
  assert.notEqual(p.mesa(n).estado, 'limpiar', 'la mesa no se cierra')
  const l = p.v.lineasDe(p.v.sesion(), n).at(-1)
  assert.deepEqual([l?.platillo, l?.enviada], ['guacamole', false], 'lo nuevo sigue por enviar')
  assert.equal(p.v.consumoDe(p.v.sesion(), n), nuevo)
  const c = p.v.cobroDe(p.v.sesion(), n, { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} })
  assert.deepEqual([c.falta, c.aPagar, c.ultima], [falta, falta, true])
  assert.equal(p.recibo().falta, falta)
}
const DE_UNA = [['efectivo', 1500], ['transferencia', 1350]]

for (const [metodo, aMedias] of DE_UNA) {
  test(`${metodo}: entra un pedido a medio cobro`, async () => {
    const p = await pantalla()
    if (metodo === 'efectivo') p.recibe(4000)
    else p.con(metodo)
    assert.match(p.boton(), /\$3,840\.10/)
    p.cobrar()
    p.pasan(200)
    const nuevo = pideMas(p)
    assert.equal(p.falta(), '$3,840.10', 'mientras se cobra, la pantalla no cambia')
    p.pasan(aMedias + 1500)
    assert.deepEqual(p.pagos(), [[metodo, 3491, 349.1]])
    assert.equal(p.enElCorte(), TOTAL)
    const r = p.recibo()
    assert.deepEqual([r.total, r.propina, r.cambio, r.ticket.total, r.ticket.lineas.some((l) => /guacamole/i.test(l.nombre))], [TOTAL, 349.1, metodo === 'efectivo' ? 159.9 : 0, TOTAL, false])
    sigueAbierta(p, nuevo)
  })
}

test('tarjeta: se anota lo que cobró la terminal, no lo que entró después', async () => {
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(900)
  const { vuelta } = piezas(p.arbol()).find((e) => e.props.vuelta?.trabajo).props
  assert.equal(vuelta.trabajo.monto, TOTAL)
  const nuevo = pideMas(p)
  p.pasan(6000)
  assert.deepEqual(p.pagos(), [['tarjeta', 3491, 349.1]])
  assert.equal(p.enElCorte(), vuelta.trabajo.monto)
  assert.deepEqual([p.recibo().total, p.recibo().ticket.total], [TOTAL, TOTAL])
  sigueAbierta(p, nuevo)
})

test('tarjeta, al reintentar: si la terminal no contestó, va el mismo cobro por el mismo monto', async () => {
  globalThis.TERMINAL = 'sinRespuesta'
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  const trabajo = () => piezas(p.arbol()).find((e) => e.props.vuelta?.trabajo)?.props.vuelta.trabajo
  const primero = trabajo()
  p.pasan(20_000)
  const nuevo = pideMas(p)
  assert.match(p.boton(), /Reintentar cobro.*\$3,840\.10/, 'no se sabe si cobró: no se manda otro')
  const lado = () => piezas(p.arbol()).find((e) => /a-cobro-lado/.test(e.props.className ?? '')).props.inert
  assert.equal(lado(), true, 'ni la propina ni las partes se mueven')
  p.cobrar()
  p.pasan(500)
  assert.deepEqual(trabajo(), primero)
  p.pasan(6000)
  assert.deepEqual(p.pagos(), [['tarjeta', 3491, 349.1]])
  sigueAbierta(p, nuevo)
})

test('tarjeta, al reintentar: entra un pedido durante el segundo intento', async () => {
  globalThis.TERMINAL = 'rechaza'
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual([p.pagos(), p.boton()], [[], 'Reintentar cobro · $3,840.10'])
  p.cobrar()
  p.pasan(900)
  const nuevo = pideMas(p)
  p.pasan(6000)
  assert.deepEqual(p.pagos(), [['tarjeta', 3491, 349.1]])
  sigueAbierta(p, nuevo)
})

test('tarjeta rechazada: no se cobró nada, así que lo siguiente ya es la cuenta de ahora', async () => {
  globalThis.TERMINAL = 'rechaza'
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(900)
  const nuevo = pideMas(p)
  p.pasan(6000)
  const todo = centavos((3491 + nuevo) * 1.1)
  assert.match(p.boton(), new RegExp(`^Cobrar · \\$${todo.toLocaleString('es-MX', { minimumFractionDigits: 2 }).replace('.', '\\.')}`))
  globalThis.TERMINAL = 'aprueba'
  p.cobrar()
  p.pasan(6000)
  assert.deepEqual([p.enElCorte(), p.mesa().estado, p.recibo().falta], [todo, 'limpiar', 0])
})

test('la terminal no contestó y pagan en efectivo: se cobra la cuenta de ahora', async () => {
  globalThis.TERMINAL = 'sinRespuesta'
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(20_000)
  const nuevo = pideMas(p)
  p.con('efectivo')
  assert.equal(piezas(p.arbol()).find((e) => /a-cobro-lado/.test(e.props.className ?? '')).props.inert, false, 'ya se puede mover')
  p.recibe(5000)
  p.cobrar()
  p.pasan(3000)
  assert.deepEqual([p.enElCorte(), p.mesa().estado], [centavos((3491 + nuevo) * 1.1), 'limpiar'])
})

test('sin animación: se cobra lo que se ve, y la mesa queda por limpiar', async () => {
  globalThis.ANIMADA = false
  for (const metodo of ['efectivo', 'transferencia', 'tarjeta']) {
    const p = await pantalla()
    p.con(metodo)
    if (metodo === 'efectivo') p.recibe(TOTAL)
    p.cobrar()
    const nuevo = metodo === 'tarjeta' && (p.pasan(900), pideMas(p))
    p.pasan(6000)
    assert.deepEqual([p.pagos(), p.enElCorte(), p.recibo().total], [[[metodo, 3491, 349.1]], TOTAL, TOTAL])
    if (nuevo) sigueAbierta(p, nuevo)
    else assert.deepEqual([p.mesa().estado, p.recibo().falta], ['limpiar', 0])
  }
})

test('una parte de tres: esa parte se queda en lo que era, y lo nuevo es de los que faltan', async () => {
  const p = await pantalla()
  p.partes(3)
  p.recibe(1300)
  p.cobrar()
  p.pasan(200)
  const nuevo = pideMas(p)
  p.pasan(3000)
  assert.equal(p.recibo(), undefined)
  assert.equal(p.enElCorte(), 1280.03)
  assert.match(p.dice(), /van 1 de 3 partes/)
  const falta = centavos((3491 + nuevo) * 1.1 - 1280.03)
  assert.deepEqual([p.falta().replace(/[$,]/g, ''), p.v.consumoDe(p.v.sesion(), 5) > 0], [falta.toFixed(2), true])
  assert.match(globalThis.DICHO.at(-1).titulo, /Parte 1 de 3 cobrada/)
})

test('la última parte: también es lo que era, y la mesa sigue abierta por lo nuevo', async () => {
  const p = await pantalla()
  p.partes(2)
  p.con('tarjeta')
  p.cobrar()
  p.pasan(6000)
  p.con('efectivo')
  p.recibe(2000)
  p.cobrar()
  p.pasan(200)
  const nuevo = pideMas(p)
  p.pasan(3000)
  assert.equal(p.enElCorte(), TOTAL)
  assert.deepEqual([p.recibo().total, p.recibo().cambio], [TOTAL, 79.95])
  sigueAbierta(p, nuevo)
  // Lo que faltaba se paga después, como una parte más, y ahora sí se cierra.
  const { v } = p
  v.enviarACocina(5)
  const c = v.cobroDe(v.sesion(), 5, { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} })
  assert.deepEqual([c.ajuste.partes, c.pagadas, c.sigue], [3, 2, 2])
  assert.equal(v.terminarCobro(v.tomarCobro(v.sesion(), 5, c, 'efectivo')).abierta, false)
  assert.deepEqual([p.enElCorte(), p.mesa().estado], [centavos((3491 + nuevo) * 1.1), 'limpiar'])
})

test('con un descuento del 100 %, lo nuevo no cuesta pero no se pierde: la mesa sigue abierta', async () => {
  const p = await pantalla()
  p.v.ponerDescuento(5, { tipo: 'pct', valor: 100, motivo: 'Cortesía' }, 'Itzel')
  p.con('transferencia')
  p.cobrar()
  p.pasan(200)
  p.v.agregar(5, 'guacamole', {}, 1)
  p.pasan(4000)
  assert.notEqual(p.mesa().estado, 'limpiar')
  assert.deepEqual([p.v.lineasDe(p.v.sesion(), 5).at(-1).enviada, p.recibo().falta, p.recibo().abierta], [false, 0, true])
})

test('otra ventana baja la cuenta a medio cobro: se anota lo cobrado, se cierra y se dice lo que pagaron de más', async () => {
  for (const [baja, deMas] of [
    [(v) => v.ponerDescuento(5, { tipo: 'monto', valor: 100, motivo: 'Tardó' }, 'Itzel'), 110],
    [(v) => { const l = v.lineasDe(v.sesion(), 5)[0]; v.cancelarLinea(5, l.id, l.cantidad, { motivo: 'x', quien: 'Ana', autorizo: 'Itzel' }) }, null],
  ]) {
    const p = await pantalla()
    p.recibe(4000)
    p.cobrar()
    p.pasan(200)
    baja(p.v)
    const cuenta = p.v.cuentaDe(p.v.sesion(), 5)
    p.pasan(3000)
    assert.deepEqual([p.pagos(), p.enElCorte(), p.mesa().estado, p.recibo().total, p.recibo().cambio], [[['efectivo', 3491, 349.1]], TOTAL, 'limpiar', TOTAL, 159.9])
    const mas = centavos(TOTAL - cuenta * 1.1)
    assert.ok(mas > 0 && (deMas === null || mas === deMas))
    assert.ok(globalThis.DICHO.at(-1).titulo.includes(mas.toLocaleString('es-MX', { minimumFractionDigits: 2 })), globalThis.DICHO.at(-1).titulo)
  }
})

test('el teléfono cambia la propina a medio cobro: ya no cuenta', async () => {
  for (const metodo of ['efectivo', 'tarjeta']) {
    const p = await pantalla()
    p.con(metodo)
    if (metodo === 'efectivo') p.recibe(4000)
    p.cobrar()
    p.pasan(200)
    const e = { ...p.v.mesaNueva({ n: 5, ahora: 1, visita: 'v-1' }), estado: 'abierta', cuenta: { propina: { modo: 'pct', valor: 20 }, pidio: 1 } }
    guardado[p.v.CLAVE_CODIGOS] = JSON.stringify({ hay: null, con: {}, de: { 5: 'v-1' }, carta: {}, viejas: {} })
    otraVentana(p.v.claveDeCuenta('v-1'), e)
    assert.equal(p.falta(), '$3,840.10')
    p.pasan(6000)
    assert.deepEqual([p.pagos(), p.mesa().estado, p.recibo().falta], [[[metodo, 3491, 349.1]], 'limpiar', 0])
    guardado = {}
  }
})

test('mudan la mesa, le cambian el número o la unen a medio cobro: el cobro la sigue', async () => {
  const bien = (h) => assert.equal(h.ok, true, h.porque)
  for (const [mueve, n] of [
    [(v) => assert.equal(v.moverCuenta(5, 4), true), 4],
    [(v) => bien(v.editor.nombrarMesa(5, '55')), 55],
    [(v) => v.unirMesas(5, 4), 5],
  ]) {
    for (const metodo of ['efectivo', 'tarjeta']) {
      for (const pide of [true, false]) {
        guardado = {}
        const p = await pantalla()
        p.con(metodo)
        if (metodo === 'efectivo') p.recibe(4000)
        p.cobrar()
        p.pasan(200)
        mueve(p.v)
        const nuevo = pide && pideMas(p, n)
        p.pasan(6000)
        assert.deepEqual(p.pagos(), [[metodo, 3491, 349.1]], `${metodo} en la ${n}`)
        assert.equal(p.recibo().mesa, n)
        if (pide) sigueAbierta(p, nuevo, n)
        else assert.equal(p.mesa(n).estado, 'limpiar')
      }
    }
  }
})

test('se van de la pantalla con el efectivo ya recibido: el cobro se anota igual', async () => {
  const p = await pantalla()
  p.recibe(4000)
  p.cobrar()
  p.pasan(500)
  const nuevo = pideMas(p)
  p.salir()
  assert.deepEqual([p.pagos(), p.v.consumoDe(p.v.sesion(), 5)], [[['efectivo', 3491, 349.1]], nuevo])
  p.pasan(3000)
  assert.equal(p.pagos().length, 1, 'una sola vez')
  assert.equal(p.v.sesion().cobrando, undefined)
})

test('se van de la pantalla con la tarjeta ya aprobada: el cobro se anota igual', async () => {
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  const terminal = () => piezas(p.arbol()).find((e) => e.props.vuelta?.trabajo)?.props.vuelta.fase
  for (let t = 0; t < 8000 && terminal() !== 'listo'; t += 25) p.pasan(25)
  assert.equal(terminal(), 'listo', 'la terminal aprobó')
  assert.deepEqual(p.pagos(), [], 'la escena todavía no acaba')
  p.salir()
  assert.deepEqual(p.pagos(), [['tarjeta', 3491, 349.1]])
  p.pasan(6000)
  assert.equal(p.pagos().length, 1, 'una sola vez')
  assert.equal(p.v.sesion().cobrando, undefined)
})
test('se van de la pantalla antes de que la terminal conteste: no se anota nada', async () => {
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(300)
  p.salir()
  p.pasan(8000)
  assert.deepEqual(p.pagos(), [])
})

// ─── Lo que se cambia en Ventas y cobro con Cobrar ya abierta ───────────────

const esAjena = (g) => g.arbol().props.ajena
/** Otra ventana guarda Ventas y cobro. `avisa`: si a ésta le llega el aviso. */
function guardaVentas(v, cambia, avisa = true) {
  const todo = { ...v.VENTA_DE_FABRICA, ...cambia }
  if (avisa) otraVentana(v.CLAVE_DE_VENTAS, todo)
  else guardado[v.CLAVE_DE_VENTAS] = JSON.stringify(todo)
}

test('ponen «sólo caja»: el mesero que está en Cobrar, sin cobro en camino, sale y ya no cobra', async () => {
  for (const avisa of [true, false]) {
    guardado = {}
    const p = await pantalla('mesero')
    const g = p.v.ajena('mesero', 'cobrar')
    p.recibe(4000)
    assert.equal(esAjena(g), false)
    guardaVentas(p.v, { cobran: 'caja' }, avisa)
    // Sin aviso, se entera al tocar «Cobrar».
    assert.equal(esAjena(g), avisa)
    p.cobrar()
    p.pasan(4000)
    assert.deepEqual([p.pagos(), p.mesa().estado === 'limpiar', esAjena(g)], [[], false, true])
  }
})

test('quien decide si se queda se entera por su cuenta, sin otra pantalla que lo despierte', async () => {
  const p = await pantalla('mesero')
  p.salir()
  const g = p.v.ajena('mesero', 'cobrar')
  assert.equal(esAjena(g), false)
  guardaVentas(p.v, { cobran: 'caja' })
  assert.equal(esAjena(g), true)
})

test('si el mesero ya estaba cobrando, ése termina, y se queda hasta dejar el recibo', async () => {
  const p = await pantalla('mesero')
  const g = p.v.ajena('mesero', 'cobrar')
  p.recibe(4000)
  p.cobrar()
  p.pasan(200)
  guardaVentas(p.v, { cobran: 'caja' })
  assert.equal(esAjena(g), false)
  p.pasan(4000)
  assert.deepEqual([p.pagos(), p.recibo().cambio, esAjena(g)], [[['efectivo', 3491, 349.1]], 159.9, false])
  p.salir()
  assert.equal(esAjena(g), true)
})

test('la parte que iba en camino termina; la siguiente ya es de la caja', async () => {
  const p = await pantalla('mesero')
  const g = p.v.ajena('mesero', 'cobrar')
  p.partes(2)
  p.con('tarjeta')
  p.cobrar()
  p.pasan(900)
  guardaVentas(p.v, { cobran: 'caja' })
  assert.equal(esAjena(g), false)
  p.pasan(6000)
  assert.deepEqual([p.pagos(), esAjena(g)], [[['tarjeta', 1745.5, 174.55]], true])
})

test('a la caja y a la dueña no las saca nadie, y cada quien está sólo en lo suyo', async () => {
  const { v } = await pantalla()
  guardaVentas(v, { cobran: 'caja' })
  for (const [rol, k, es] of [['caja', 'cobrar', false], ['duena', 'cobrar', false], ['mesero', 'cobrar', true], ['mesero', 'mesas', false], ['mesero', 'corte', true], ['cocina', 'cobrar', true], [undefined, 'corte', false]]) assert.equal(esAjena(v.ajena(rol, k)), es, `${rol} en ${k}`)
  v.empezarCobro(5)
  assert.equal(esAjena(v.ajena('mesero', 'corte')), true, 'cobrar no abre las demás')
})

test('quitan la tarjeta a medio cobro con tarjeta: se anota con tarjeta', async () => {
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(900)
  guardaVentas(p.v, { formasDePago: ['efectivo'] })
  p.pasan(6000)
  assert.deepEqual([p.pagos(), p.recibo().metodo, p.recibo().cambio], [[['tarjeta', 3491, 349.1]], 'tarjeta', 0])
})

test('con el IVA aparte, «queda en» y «vuelve a» dicen lo que se va a cobrar', async () => {
  const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  for (const iva of [{ puntosBase: 1600, incluido: false }, { puntosBase: 800, incluido: false }, { puntosBase: 1600, incluido: true }, { puntosBase: 0, incluido: true }]) {
    guardado = {}
    guardaVentas((await pantalla('duena')).v, { iva }, false)
    const { v } = await pantalla('duena')
    // El IVA es el de esa cuenta: si el negocio lo cambia después, la abierta termina con el suyo.
    guardaVentas(v, { iva: { puntosBase: 1100, incluido: false } })
    const cuenta = () => dinero(v.cuentaDe(v.sesion(), 5))
    const [llena, h] = [cuenta(), v.hojaDescuento(5)]
    const una = (f) => piezas(h.arbol()).find(f) ?? assert.fail(`no está: ${f}`)
    for (const [tipo, valor] of [['pct', 15], ['monto', 77.77]]) {
      una((e) => e.props.etiqueta === 'Tipo de descuento').props.alCambiar(tipo)
      for (const t of String(valor)) una((e) => e.props.alPulsar).props.alPulsar(t)
      const dice = /queda en (\S+)/.exec(texto(h.arbol()).replace(/\s+/g, ' '))?.[1]
      v.ponerDescuento(5, { tipo, valor, motivo: 'Tardó', autorizo: 'Itzel' }, 'Itzel')
      assert.equal(dice, cuenta(), `${tipo}, IVA ${JSON.stringify(iva)}`)
      assert.notEqual(dice, llena)
      piezas(una((e) => e.props.pie).props.pie).find((e) => texto(e.props.children) === 'Quitar').props.onClick()
      assert.deepEqual([globalThis.DICHO.at(-1).detalle, cuenta()], [`La cuenta vuelve a ${llena}`, llena])
    }
  }
})

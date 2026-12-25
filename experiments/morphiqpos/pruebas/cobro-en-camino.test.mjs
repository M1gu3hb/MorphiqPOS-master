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
/** Lo que pregunta el navegador antes de cerrar o recargar la página. */
const alCerrar = new Set()
/** Otra ventana de este aparato guardó eso. */
const otraVentana = (key, valor) => {
  guardado[key] = JSON.stringify(valor)
  oyen.forEach((f) => f({ key }))
}
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/cobrar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener: (t, f) => (oyen.delete(f), alCerrar.delete(f)), addEventListener: (t, f) => (t === 'storage' ? oyen.add(f) : t === 'beforeunload' && alCerrar.add(f)) })
  globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => void (guardado[k] = v), removeItem: (k) => delete guardado[k] }
  dir = await mkdtemp(path.join(os.tmpdir(), 'en-camino-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * as editor from '~/site/mapa'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { CLAVE_DE_VENTAS, VENTA_DE_FABRICA } from '~/data/ventas'
    export { mesaNueva } from '~/portal/datos/reglas'; export { claveDeCuenta } from '~/portal/datos/almacen'; export { CLAVE_CODIGOS } from '~/portal/datos/codigos'
    export { preguntaAntes } from '~/site/antes-de-salir'; export { porQueSale } from '~/site/ajena'
    import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'; import { useAjena } from '~/site/ajena'; import { HojaDescuento } from '~/ui/cuenta/descuento'
    export const abrir = () => vivir(Cobrar, ['ConMesa', 'Cuenta', 'AntesDeSalir'])
    export const ajena = (rol, k) => vivir(function Ajena() { return { type: 'p', props: { ajena: useAjena(rol, k) } } })
    export const hojaDescuento = (mesa) => vivir(function Suya() { return HojaDescuento({ abierta: true, alCerrar() {}, mesa }) })`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  guardado = {}
  oyen.clear()
  alCerrar.clear()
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
  return tocar(v)
}
/** Cobrar, abierta con lo que ya hay en esa sesión. */
function tocar(v) {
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
    /** «No pasó», en la pregunta al querer cobrar de otra forma. */
    noPaso: () => una((e) => e.props.alNoPaso && e.props.abierta).props.alNoPaso(),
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

test('la terminal no contestó, vieron que no pasó y pagan en efectivo: se cobra la cuenta de ahora', async () => {
  globalThis.TERMINAL = 'sinRespuesta'
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(20_000)
  const nuevo = pideMas(p)
  p.con('efectivo')
  p.noPaso()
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

// ─── Se salen con la tarjeta en la terminal ─────────────────────────────────

const trabajo = (p) => piezas(p.arbol()).find((e) => e.props.vuelta?.trabajo)?.props.vuelta.trabajo
/** Lo que enseña la tarjeta de Cobrar: por qué no pasó, y si la terminal está con otra mesa. */
const laTerminal = (p) => piezas(p.arbol()).find((e) => e.props.vuelta).props
const enTerminal = (p, n = 5) => p.v.sesion().enTerminal?.[n]
/** Cobra con tarjeta en la mesa 5 y se sale cuando han pasado `ms`. */
async function seSale(ms, contesta = 'aprueba', antes = () => {}) {
  globalThis.TERMINAL = contesta
  const p = await pantalla()
  antes(p)
  p.con('tarjeta')
  p.cobrar()
  p.pasan(ms)
  const suyo = trabajo(p)
  p.salir()
  return { p, suyo }
}
const corre = (ms) => mock.timers.tick(ms)
const otraCaja = (v) => Object.keys(v.sesion().otras).find((id) => v.sesion().otras[id].turno && !v.sesion().otras[id].turno.dia)

test('se van mientras el banco contesta: el cobro sigue, se anota solo una vez y se avisa', async () => {
  for (const [ms, animada] of [[300, true], [900, false], [2500, true]]) {
    Object.assign(globalThis, { ANIMADA: animada, DICHO: [] })
    const { p } = await seSale(ms)
    assert.deepEqual([p.pagos(), p.v.sesion().cobrando], [[], undefined], 'todavía no contesta')
    assert.equal(enTerminal(p).toma.cobro.aPagar, TOTAL)
    corre(8000)
    assert.deepEqual([p.pagos(), p.enElCorte(), p.mesa().estado, enTerminal(p)], [[['tarjeta', 3491, 349.1]], TOTAL, 'limpiar', undefined])
    assert.deepEqual(globalThis.DICHO.map((a) => a.titulo), ['Se cobraron $3,840.10 en la mesa 5'])
    corre(60_000)
    assert.equal(p.pagos().length, 1)
  }
})

test('se van, y entra un pedido antes de que el banco conteste: la mesa sigue abierta y se dice cuánto falta', async () => {
  const { p } = await seSale(300)
  const nuevo = pideMas(p)
  corre(8000)
  assert.deepEqual([p.pagos(), p.v.consumoDe(p.v.sesion(), 5)], [[['tarjeta', 3491, 349.1]], nuevo])
  assert.notEqual(p.mesa().estado, 'limpiar')
  assert.match(globalThis.DICHO.at(-1).titulo, /^Faltan .* en la mesa 5$/)
})

test('se van y vuelven antes de que conteste: es el mismo cobro, y acaba en su recibo', async () => {
  for (const animada of [true, false]) {
    globalThis.ANIMADA = animada
    const { p, suyo } = await seSale(900)
    corre(500)
    const q = tocar(p.v)
    assert.deepEqual([trabajo(q), q.falta(), p.v.sesion().cobrando.mesa], [suyo, '$3,840.10', 5])
    q.cobrar()
    assert.deepEqual(enTerminal(p).vuelta.intento, 1, 'no se manda otro')
    q.pasan(8000)
    assert.deepEqual([q.pagos(), q.recibo().total, q.recibo().metodo, enTerminal(p)], [[['tarjeta', 3491, 349.1]], TOTAL, 'tarjeta', undefined])
    assert.deepEqual(globalThis.DICHO, [], 'lo dice el recibo')
    q.salir()
    assert.equal(q.pagos().length, 1)
  }
})

test('se van y la terminal no contesta: queda guardado con su mesa y al volver se reintenta ese mismo', async () => {
  const { p, suyo } = await seSale(300, 'sinRespuesta')
  corre(60_000)
  assert.deepEqual([p.pagos(), enTerminal(p).vuelta.fallo], [[], 'sinRespuesta'])
  assert.equal(globalThis.DICHO.at(-1).titulo, 'La terminal no contesta: la mesa 5')
  const nuevo = pideMas(p)
  const q = tocar(p.v)
  assert.equal(laTerminal(q).vuelta.fallo, 'sinRespuesta')
  assert.match(q.boton(), /Reintentar cobro.*\$3,840\.10/)
  // Irse otra vez no lo pierde.
  q.salir()
  const z = tocar(p.v)
  z.cobrar()
  z.pasan(300)
  assert.deepEqual([trabajo(z), enTerminal(p).vuelta.intento], [suyo, 2])
  z.pasan(6000)
  assert.deepEqual(z.pagos(), [['tarjeta', 3491, 349.1]])
  sigueAbierta(z, nuevo)
})

test('no contestó, se fueron, y al volver ven que no pasó y pagan en efectivo: se cobra una vez y ya no queda nada en la terminal', async () => {
  const { p } = await seSale(300, 'sinRespuesta')
  corre(60_000)
  const q = tocar(p.v)
  q.con('efectivo')
  assert.ok(enTerminal(p), 'mientras nadie diga que no pasó, sigue')
  q.noPaso()
  assert.equal(enTerminal(p), undefined)
  q.recibe(4000)
  q.cobrar()
  q.pasan(3000)
  assert.deepEqual([q.pagos(), q.mesa().estado], [[['efectivo', 3491, 349.1]], 'limpiar'])
})

test('se van y el banco la rechaza: no se cobró nada, se avisa, y al volver dice por qué y cobra la cuenta de ahora', async () => {
  const { p } = await seSale(300, 'rechaza')
  corre(60_000)
  assert.deepEqual([p.pagos(), globalThis.DICHO.at(-1).titulo, globalThis.DICHO.at(-1).detalle], [[], 'Rechazaron la tarjeta de la mesa 5', 'No se cobró nada.'])
  const nuevo = pideMas(p)
  const q = tocar(p.v)
  assert.equal(laTerminal(q).vuelta.fallo, 'rechazada')
  globalThis.TERMINAL = 'aprueba'
  q.cobrar()
  q.pasan(8000)
  assert.deepEqual([q.enElCorte(), q.mesa().estado], [centavos((3491 + nuevo) * 1.1), 'limpiar'])
})

test('la mudan o le cambian el número mientras nadie ve: el cobro cae en su cuenta, y en la vieja no queda nada', async () => {
  for (const [mueve, n] of [[(v) => v.moverCuenta(5, 4), 4], [(v) => v.editor.nombrarMesa(5, '55').ok, 55]]) {
    for (const contesta of ['aprueba', 'sinRespuesta']) {
      guardado = {}
      const { p, suyo } = await seSale(300, contesta)
      assert.equal(mueve(p.v), true)
      corre(8000)
      if (contesta === 'sinRespuesta') {
        assert.deepEqual([enTerminal(p, 5), enTerminal(p, n).vuelta.trabajo], [undefined, suyo])
        p.v.elegirMesa(n)
        const q = tocar(p.v)
        q.cobrar()
        q.pasan(8000)
        assert.equal(q.recibo().mesa, n)
      }
      assert.deepEqual([p.pagos(), p.v.sesion().pagos.at(-1).mesa, p.mesa(n).estado], [[['tarjeta', 3491, 349.1]], n, 'limpiar'])
    }
  }
})

test('una parte en camino: se anota ésa, y la mesa debe la otra', async () => {
  const { p } = await seSale(300, 'aprueba', (x) => x.partes(2))
  corre(8000)
  assert.deepEqual([p.pagos(), p.mesa().estado === 'limpiar'], [[['tarjeta', 1745.5, 174.55]], false])
  const q = tocar(p.v)
  assert.match(q.dice(), /van 1 de 2 partes/)
  q.recibe(2000)
  q.cobrar()
  q.pasan(4000)
  assert.deepEqual([q.enElCorte(), q.mesa().estado], [TOTAL, 'limpiar'])
})

test('mientras no se sabe si pasó, la mesa no se libera, y su caja no se cierra', async () => {
  const { p } = await seSale(300, 'sinRespuesta')
  corre(60_000)
  const { v } = p
  // Aunque le quiten todo: lo que pudo cobrarse tiene que caer en algún lado.
  for (const l of v.lineasDe(v.sesion(), 5)) v.cancelarLinea(5, l.id, l.cantidad, { motivo: 'x', quien: 'Ana', autorizo: 'Itzel' })
  assert.equal(v.liberarMesa(5), false)
  assert.ok(otraCaja(v), 'hay otra caja abierta: las mesas no la detienen')
  const { turno } = v.sesion()
  assert.deepEqual([v.mesasPorSaberse(v.sesion()), v.cerrarTurno(0, v.cifrasDelTurno(v.sesion()).debeHaber), v.sesion().turno], [[5], false, turno])
  const q = tocar(v)
  q.cobrar()
  q.pasan(8000)
  assert.equal(q.enElCorte(), TOTAL)
  assert.deepEqual([v.mesasPorSaberse(v.sesion()), v.cerrarTurno(0, v.cifrasDelTurno(v.sesion()).debeHaber)], [[], true])
})

test('este aparato se cambia de caja con el cobro en camino: entra en el corte de la caja que lo cobró', async () => {
  const { p } = await seSale(300)
  const { v } = p
  const [suya, folio, otra] = [v.sesion().aqui, v.sesion().turno.folio, otraCaja(v)]
  v.usarCaja(otra)
  assert.deepEqual(v.mesasPorSaberse(v.sesion()), [], 'a ésta no la detiene')
  const antes = p.enElCorte()
  corre(8000)
  assert.deepEqual([v.sesion().pagos.at(-1).turno, p.enElCorte()], [folio, antes])
  v.usarCaja(suya)
  assert.equal(p.enElCorte(), TOTAL)
})

test('la terminal es una: con un cobro en camino no recibe el de otra mesa, y en efectivo sí se cobra', async () => {
  const { p } = await seSale(300)
  const otra = p.v.sesion().mesas.find((m) => m.n !== 5 && m.estado === 'comiendo' && p.v.consumoDe(p.v.sesion(), m.n) > 0).n
  p.v.elegirMesa(otra)
  const q = tocar(p.v)
  q.con('tarjeta')
  assert.equal(laTerminal(q).conOtra, 5)
  assert.equal(piezas(q.arbol()).find((e) => e.props.className === 'mt-4 w-full' && e.props.onClick).props.disabled, true)
  q.cobrar()
  assert.equal(enTerminal(p, otra), undefined)
  q.con('efectivo')
  q.recibe(90_000)
  q.cobrar()
  q.pasan(4000)
  assert.deepEqual([q.recibo().mesa, q.recibo().metodo], [otra, 'efectivo'])
  corre(8000)
  assert.equal(p.v.sesion().pagos.filter((x) => x.mesa === 5 && !x.ejemplo).length, 1, 'y el de la 5 también cayó')
})

test('antes de salir con un cobro en la terminal se pregunta; ya cobrado, no', async () => {
  const p = await pantalla()
  const hoja = () => piezas(p.arbol()).find((e) => /El banco todavía|No se sabe si pasó/.test(e.props.titulo ?? ''))
  const tocarEn = (dice) => piezas(hoja().props.pie).find((e) => texto(e.props.children) === dice).props.onClick()
  let salio = 0
  const quiereSalir = () => p.v.preguntaAntes(() => salio++)
  assert.deepEqual([quiereSalir(), alCerrar.size], [false, 0], 'sin nada en la terminal, sale y ya')
  p.con('tarjeta')
  p.cobrar()
  p.pasan(300)
  assert.deepEqual([hoja().props.abierta, quiereSalir(), alCerrar.size], [false, true, 1])
  assert.deepEqual([hoja().props.abierta, hoja().props.titulo, hoja().props.nota.replace(/\u00a0/g, ' ')], [true, 'El banco todavía no contesta', '$3,840.10 con tarjeta en la mesa 5'])
  tocarEn('Quedarme')
  assert.deepEqual([hoja().props.abierta, salio], [false, 0])
  assert.equal(quiereSalir(), true, 'y se vuelve a preguntar')
  tocarEn('Salir')
  assert.equal(salio, 1)
  // Aprobado: ya no hay qué preguntar, ni al cerrar la página.
  p.pasan(8000)
  assert.deepEqual([quiereSalir(), alCerrar.size, p.pagos().length], [false, 0, 1])
})

test('si contesta con la pregunta abierta, la pregunta se quita sola', async () => {
  const p = await pantalla()
  p.con('tarjeta')
  p.cobrar()
  p.pasan(300)
  p.v.preguntaAntes(() => assert.fail('nadie dijo que salía'))
  const abierta = () => piezas(p.arbol()).some((e) => /El banco todavía|No se sabe si pasó/.test(e.props.titulo ?? '') && e.props.abierta)
  assert.equal(abierta(), true)
  p.pasan(8000)
  assert.deepEqual([abierta(), p.pagos().length], [false, 1])
})

test('al azar: salen, vuelven, mudan, cambian de caja y reintentan; cada cobro aprobado se anota una sola vez', async () => {
  let semilla = 7
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  for (let vez = 0; vez < 24; vez++) {
    guardado = {}
    const { p } = await seSale(azar(5000), ['aprueba', 'sinRespuesta', 'rechaza'][azar(3)], (x) => azar(2) && x.partes(2))
    const { v } = p
    const folio = v.sesion().turno.folio
    let [q, donde, sigue] = [null, 5, true]
    const suya = () => [5, 4, 3].find((n) => enTerminal(p, n)) ?? donde
    for (let paso = 0; paso < 12 && sigue; paso++) {
      const que = azar(5)
      if (que === 0) corre(azar(3000))
      else if (que === 1 && !q && v.sesion().aqui) (v.elegirMesa((donde = suya())), (q = tocar(v)))
      else if (que === 2 && q) q = (q.salir(), null)
      else if (que === 3 && !q && [4, 3].some((n) => v.moverCuenta(suya(), n) && (donde = n))) continue
      else if (que === 4 && q && trabajo(q) && enTerminal(p, donde)?.vuelta.fallo === 'sinRespuesta') q.cobrar()
      if (q) q.pasan(200)
    }
    q?.salir()
    corre(60_000)
    const suyos = v.sesion().pagos.filter((x) => !x.ejemplo)
    const [falta, pagado] = [v.sesion().mesas.some((m) => m.n === donde && m.estado === 'limpiar') ? 0 : 1, suma(suyos.map((x) => x.total))]
    assert.ok([0, 1745.5, 3491].includes(pagado), `se cobró de más: ${pagado}`)
    assert.ok(suyos.every((x) => x.turno === folio))
    assert.equal(pagado === 3491, falta === 0, 'pagada y cerrada, o las dos no')
    // Lo que no se sabe sigue guardado en una sola mesa.
    assert.ok(Object.values(v.sesion().enTerminal ?? {}).length <= 1)
  }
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

test('al que sacan de Cobrar se le dice por qué; a quien esa pantalla no le toca, no', async () => {
  const { v } = await pantalla('mesero')
  assert.equal(v.porQueSale('mesero', 'cobrar'), null)
  guardaVentas(v, { cobran: 'caja' })
  assert.equal(v.porQueSale('mesero', 'cobrar').titulo, 'Sólo la caja cobra')
  assert.deepEqual([v.porQueSale('mesero', 'corte'), v.porQueSale('cocina', 'cobrar')], [null, null])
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

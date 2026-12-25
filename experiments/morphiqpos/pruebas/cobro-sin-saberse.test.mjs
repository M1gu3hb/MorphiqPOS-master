// El dinero que ya salió a la terminal nunca se pierde callado: ni con mesas unidas, ni si la red se va al reintentar, ni si
// tocan otra forma de pago o la mesa cambia de número. `BANCO` es lo que de verdad cobró la terminal, y contra eso se
// compara lo anotado. Corre con `npm test`.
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
  '~/site/idavuelta': 'export const enLinea = () => globalThis.RED',
  '~/site/terminal': "import { terminalSimulada as suya } from 'de-verdad'; export const terminalSimulada = (c, r, i) => suya(c, { ...r, listo: () => (globalThis.RECHAZA ? r.fallo('rechazada') : (globalThis.BANCO.set(c.id, c.monto), r.listo())) }, i)",
}
let dir, serie = 0, guardado = {}
const oyen = new Set()
const otraVentana = (key, valor) => {
  guardado[key] = JSON.stringify(valor)
  oyen.forEach((f) => f({ key }))
}
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, screen: nada, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/cobrar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener: (t, f) => oyen.delete(f), addEventListener: (t, f) => t === 'storage' && oyen.add(f) })
  globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => void (guardado[k] = v), removeItem: (k) => delete guardado[k] }
  dir = await mkdtemp(path.join(os.tmpdir(), 'sin-saberse-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * as editor from '~/site/mapa'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { CLAVE_DE_VENTAS, VENTA_DE_FABRICA } from '~/data/ventas'
    export { poner } from '~/site/datos/estado'; export { porQueSale } from '~/site/ajena'; export { partesDeCorte } from '~/ui/papeles'
    import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'; import Corte from '~/routes/corte'; import Mesas from '~/routes/mesas'; import { useAjena } from '~/site/ajena'
    export const abrir = () => vivir(Cobrar, ['ConMesa', 'Cuenta', 'ConTarjeta', 'EstadoVuelta', 'NoSeSabe'])
    export const abrirCorte = () => vivir(Corte, ['CorteDe', 'PorAclararDeLaTerminal'])
    export const abrirMesas = () => vivir(Mesas, ['Resumen', 'Detalle', 'Servicio', 'SinSaberse'])
    export const ajena = (rol) => vivir(function Ajena() { return { type: 'p', props: { ajena: useAjena(rol, 'cobrar') } } })`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  guardado = {}
  oyen.clear()
  Object.assign(globalThis, { DICHO: [], ANIMADA: true, TERMINAL: 'aprueba', RECHAZA: false, RED: true, BANCO: new Map() })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
})
afterEach(() => mock.timers.reset())

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const corre = (ms) => mock.timers.tick(ms)
const leido = (x) => texto(x).replace(/\s+/g, ' ').trim()

async function ventana(rol = 'caja') {
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  return v
}
/** Las demás cajas del ejemplo, cerradas. */
const soloLaMia = (v) => v.poner({ ...v.sesion(), otras: Object.fromEntries(Object.entries(v.sesion().otras).map(([id, c]) => [id, { ...c, turno: null }])) })
/** Las mesas 1 y 2 del ejemplo van unidas y sólo la 1 trae cuenta: aquí la 2 también pide lo suyo. */
async function unidas() {
  const v = await ventana()
  // Es la única caja abierta: no se cierra con mesas sin cobrar.
  soloLaMia(v)
  v.agregar(2, 'guacamole', {}, 2)
  v.enviarACocina(2)
  return v
}
const mesa = (v, n) => v.sesion().mesas.find((m) => m.n === n)
const debe = (v, n) => v.consumoDe(v.sesion(), n)
const enTerminal = (v, n = 5) => v.sesion().enTerminal?.[n]
const pagos = (v) => v.sesion().pagos.filter((p) => !p.ejemplo)
const anotado = (v) => suma(pagos(v).map((p) => p.total + p.propina))
const conTarjeta = (v) => suma(pagos(v).filter((p) => p.metodo === 'tarjeta').map((p) => p.total + p.propina))
const delBanco = () => suma([...globalThis.BANCO.values()])
const dichos = () => globalThis.DICHO.map((a) => a.titulo)
const cierra = (v) => v.cerrarTurno(0, v.cifrasDelTurno(v.sesion()).debeHaber)

/** Cobrar, abierta en la mesa `n`, con lo que se hace en ella. */
function pantalla(v, n = 5) {
  v.elegirMesa(n)
  const p = v.abrir()
  const todas = () => piezas(p.arbol())
  const una = (f) => todas().find(f)
  const boton = () => una((e) => e.props.className === 'mt-4 w-full' && e.props.onClick)
  /** La pregunta que está abierta. */
  const hoja = () => una((e) => e.props.titulo && e.props.pie && e.props.abierta)
  return {
    ...p,
    una,
    forma: () => una((e) => e.props.etiqueta === 'Forma de pago').props.valor,
    con: (metodo) => una((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar(metodo),
    boton: () => boton() && leido(boton()),
    apagado: () => boton().props.disabled,
    cobrar: () => boton().props.onClick(),
    recibe: (monto) => una((e) => e.props.setEscrito).props.setEscrito(() => String(monto)),
    partes: (k) => una((e) => e.props.etiqueta === 'Partes de la cuenta').props.alCambiar(k),
    vuelta: () => (p.arbol(), enTerminal(v, n)?.vuelta),
    dice: () => leido(p.arbol()),
    recibo: () => una((e) => e.props.recibo)?.props.recibo,
    hoja,
    tocaEn: (dice) => piezas(hoja().props.pie).find((e) => leido(e.props.children) === dice).props.onClick(),
    pasan(ms) {
      for (let t = 0; t < ms; t += 25) (corre(25), p.arbol())
    },
  }
}
/** Cobra con tarjeta y se queda viendo. */
function mandaTarjeta(v, n, ms) {
  const p = pantalla(v, n)
  p.con('tarjeta')
  p.cobrar()
  p.pasan(ms)
  return p
}
function enEfectivo(v, n) {
  const p = pantalla(v, n)
  p.con('efectivo')
  p.recibe(90_000)
  p.cobrar()
  p.pasan(6000)
  p.salir()
}
/** No contestó, y sigue en la pantalla. */
async function noContesta(rol, n = 5) {
  globalThis.TERMINAL = 'sinRespuesta'
  const v = await ventana(rol)
  const p = mandaTarjeta(v, n, 20_000)
  assert.equal(enTerminal(v, n).vuelta.fallo, 'sinRespuesta')
  return { v, p, id: enTerminal(v, n).vuelta.trabajo.id }
}
/** Sigue por saberse: la mesa y su caja no se sueltan, y es el mismo cobro. */
function sigueSinSaberse(v, id, n = 5) {
  assert.deepEqual([v.cobroPorSaberse(v.sesion(), n)?.vuelta.trabajo.id, v.mesasPorSaberse(v.sesion()), v.liberarMesa(n), cierra(v)], [id, [n], false, false])
}

// ─── Mesas unidas, cada una con su cuenta ───────────────────────────────────

test('unidas y las dos con cuenta: cobrar una no toca lo que debe la otra', async () => {
  for (const [paga, falta] of [[2, 1], [1, 2]]) {
    const v = await unidas()
    const debian = { 1: debe(v, 1), 2: debe(v, 2) }
    assert.deepEqual(debian, { 1: 3480, 2: 284 })
    enEfectivo(v, paga)
    assert.deepEqual([pagos(v).map((p) => [p.mesa, p.total]), debe(v, paga), debe(v, falta)], [[[paga, debian[paga]]], 0, debian[falta]])
    assert.deepEqual([mesa(v, paga).unidaCon, mesa(v, falta).unidaCon, mesa(v, falta).estado], [falta, paga, 'unida'], 'siguen juntas')
    assert.ok(v.porCobrar(v.sesion()).includes(falta) && !v.porCobrar(v.sesion()).includes(paga), 'el corte espera a la que falta')
    assert.ok(v.sesion().cocina.some((c) => c.mesa === 2 && !c.servida) === (paga === 1), 'lo que la 2 tiene en cocina sigue ahí hasta que paga')
    enEfectivo(v, falta)
    assert.deepEqual(pagos(v).map((p) => p.total), [debian[paga], debian[falta]])
    for (const n of [1, 2]) assert.deepEqual([mesa(v, n).estado, mesa(v, n).unidaCon, mesa(v, n).cobrado, debe(v, n)], ['limpiar', undefined, debian[n], 0], 'pagadas las dos, se sueltan')
  }
})

test('unidas con una sola cuenta: al cobrarla, las dos quedan por limpiar', async () => {
  const v = await ventana()
  enEfectivo(v, 1)
  assert.deepEqual([mesa(v, 1).estado, mesa(v, 2).estado, mesa(v, 1).unidaCon], ['limpiar', 'limpiar', undefined])
})

test('unidas: el cobro en camino de una sigue aunque la otra pague antes, y se anota', async () => {
  for (const [enCamino, paga] of [[1, 2], [2, 1]]) {
    for (const contesta of ['aprueba', 'sinRespuesta']) {
      Object.assign(globalThis, { DICHO: [], BANCO: new Map(), TERMINAL: contesta })
      const v = await unidas()
      const debian = { 1: debe(v, 1), 2: debe(v, 2) }
      mandaTarjeta(v, enCamino, 300).salir()
      const { id } = enTerminal(v, enCamino).vuelta.trabajo
      enEfectivo(v, paga)
      corre(60_000)
      if (contesta === 'sinRespuesta') {
        assert.deepEqual([debe(v, enCamino), v.mesasPorSaberse(v.sesion())], [debian[enCamino], [enCamino]])
        const q = pantalla(v, enCamino)
        assert.equal(q.vuelta().trabajo.id, id)
        q.cobrar()
        q.pasan(9000)
        q.salir()
      }
      assert.deepEqual([globalThis.BANCO.size, conTarjeta(v), suma(pagos(v).map((p) => p.total))], [1, delBanco(), 3764])
      assert.deepEqual([mesa(v, 1).estado, mesa(v, 2).estado], ['limpiar', 'limpiar'])
    }
  }
})

test('unidas y una ya pagada: al separarlas, ésa queda por limpiar y la otra con su cuenta', async () => {
  for (const [paga, falta] of [[2, 1], [1, 2]]) {
    const v = await unidas()
    const debia = debe(v, falta)
    enEfectivo(v, paga)
    v.separarMesas(paga)
    assert.deepEqual([mesa(v, paga).estado, mesa(v, falta).estado, mesa(v, falta).unidaCon, debe(v, falta)], ['limpiar', 'comiendo', undefined, debia])
  }
  // Sin que nadie pague, tampoco se queda «libre» la que pidió.
  const v = await unidas()
  v.separarMesas(1)
  assert.deepEqual([mesa(v, 1).estado, mesa(v, 2).estado, debe(v, 2)], ['comiendo', 'comiendo', 284])
})

test('en Mesas, la que ya pagó de dos unidas dice que falta la otra', async () => {
  const v = await unidas()
  enEfectivo(v, 1)
  v.elegirMesa(1)
  const m = v.abrirMesas()
  piezas(m.arbol()).find((e) => e.props.alElegir && e.props.suelo).props.alElegir(mesa(v, 1))
  assert.match(leido(m.arbol()), /Su cuenta ya se pagó: \$3,480\.00\. Falta la de la mesa 2\./)
})

// ─── Un cobro aprobado nunca se calla ───────────────────────────────────────

test('aprobado y su cuenta ya no está: se avisa y queda en el corte, por aclarar', async () => {
  for (const [ms, viendo] of [[300, false], [0, true], [0, false]]) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map() })
    const v = await ventana()
    const p = mandaTarjeta(v, 5, ms)
    if (!ms) for (let t = 0; t < 9000 && enTerminal(v)?.vuelta.fase !== 'listo'; t += 25) p.pasan(25)
    if (!viendo && ms) p.salir()
    // Otra gente en la mesa: lo que llegue ya no es de ellos.
    v.abrirMesa(5, 2, 0)
    if (!viendo && !ms) p.salir()
    viendo ? p.pasan(9000) : corre(9000)
    assert.deepEqual([pagos(v), delBanco(), v.sesion().porAclarar.map((x) => [x.mesa, x.monto, x.turno])], [[], 3840.1, [[5, 3840.1, v.sesion().turno.folio]]])
    assert.deepEqual(dichos(), ['El banco aprobó $3,840.10 y no se anotó'])
    if (viendo) assert.match(p.dice(), /No hay nada que cobrar en la mesa 5/)
    corre(60_000)
    assert.equal(v.sesion().porAclarar.length, 1, 'una sola vez')
    const corte = v.abrirCorte()
    assert.match(leido(corte.arbol()), /Por aclarar.*\$3,840\.10.*mesa 5/)
  }
})

test('por aclarar sale en el papel del corte, sin mover lo que debe haber; el de otro turno, no', async () => {
  const v = await ventana()
  mandaTarjeta(v, 5, 300).salir()
  v.abrirMesa(5, 2, 0)
  const debia = v.cifrasDelTurno(v.sesion()).debeHaber
  corre(9000)
  assert.deepEqual([v.cifrasDelTurno(v.sesion()).debeHaber, v.porAclararDelTurno(v.sesion()).map((x) => x.monto)], [debia, [3840.1]])
  const papel = v.partesDeCorte({ caja: 'Barra', cajera: 'Ana', entrega: 'Ana', fecha: '', desde: '', hasta: '', tickets: 0, contado: 0, diferencia: 0, deposito: 0, fondo: 0, venta: 0, porAclarar: [{ concepto: 'Mesa 5', monto: 3840.1 }], folio: 'x' })
  assert.deepEqual(papel.filter((x) => /aclarar/i.test(x.nombre ?? '')).map((x) => [x.nombre, x.valor]), [['Tarjeta por aclarar · Mesa 5', '3,840.10']])
  v.usarCaja(Object.keys(v.sesion().otras)[0])
  if (!v.sesion().turno) v.abrirTurno(500, 'Beto')
  assert.deepEqual(v.porAclararDelTurno(v.sesion()), [])
})

// ─── No contesta, y luego no hay red ────────────────────────────────────────

test('no contestó y al reintentar no hay red: sigue sin saberse, con el mismo cobro, hasta que el banco conteste', async () => {
  for (const seVa of [false, true]) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map(), RED: true })
    let { v, p, id } = await noContesta()
    globalThis.RED = false
    for (let vez = 0; vez < 2; vez++) {
      p.cobrar()
      p.pasan(5000)
      assert.deepEqual([p.vuelta().fallo, p.vuelta().trabajo.id], ['sinConexion', id])
      assert.match(p.dice(), /Sin conexión: no se sabe si cobró/)
      assert.doesNotMatch(p.dice(), /no se cobró/)
      sigueSinSaberse(v, id)
    }
    if (seVa) {
      p.salir()
      corre(60_000)
      sigueSinSaberse(v, id)
      p = pantalla(v)
      assert.match(p.dice(), /no se sabe si cobró/)
    }
    assert.match(p.boton(), /^Reintentar cobro/)
    Object.assign(globalThis, { RED: true, TERMINAL: 'aprueba' })
    p.cobrar()
    p.pasan(9000)
    assert.deepEqual([[...globalThis.BANCO], anotado(v), mesa(v, 5).estado, v.mesasPorSaberse(v.sesion())], [[[id, 3840.1]], 3840.1, 'limpiar', []])
  }
})

test('si reintentan sin red y se van, el aviso no dice que no se cobró', async () => {
  const { v, p, id } = await noContesta()
  globalThis.RED = false
  p.cobrar()
  p.salir()
  corre(5000)
  sigueSinSaberse(v, id)
  const { titulo, detalle } = globalThis.DICHO.at(-1)
  assert.deepEqual([titulo, detalle], ['Sin conexión: no se sabe si pasó el cobro de la mesa 5', 'No se sabe si pasaron $3,840.10. Quedó guardado para reintentarlo.'])
})

test('sin red desde el principio sí se sabe: no se cobró, y nada se queda detenido', async () => {
  globalThis.RED = false
  const v = await ventana()
  const p = mandaTarjeta(v, 5, 5000)
  assert.match(p.dice(), /Sin conexión: no se cobró/)
  assert.deepEqual([v.mesasPorSaberse(v.sesion()), v.cobroPorSaberse(v.sesion(), 5)], [[], undefined])
  p.con('efectivo')
  assert.equal(p.hoja(), undefined, 'no hay nada que preguntar')
  assert.equal(p.forma(), 'efectivo')
})

test('no contestó y al reintentar la rechazan: eso sí es del banco, y ya se sabe', async () => {
  const { v, p } = await noContesta()
  globalThis.RECHAZA = true
  p.cobrar()
  p.pasan(9000)
  assert.equal(p.vuelta().fallo, 'rechazada')
  assert.deepEqual([v.cobroPorSaberse(v.sesion(), 5), v.mesasPorSaberse(v.sesion())], [undefined, []])
  p.con('efectivo')
  assert.equal(p.forma(), 'efectivo')
})

// ─── Otra forma de pago, con uno sin saberse ────────────────────────────────

test('sin saberse, otra forma de pago pregunta primero; dejarlo pendiente conserva el mismo cobro', async () => {
  const { v, p, id } = await noContesta()
  for (const forma of ['efectivo', 'transferencia']) {
    p.con(forma)
    assert.deepEqual([p.hoja().props.titulo, leido(p.hoja().props.nota), p.forma()], ['No se sabe si pasó el cobro', '$3,840.10 con tarjeta en la mesa 5', 'tarjeta'])
    sigueSinSaberse(v, id)
    p.tocaEn('Dejarlo pendiente')
    assert.deepEqual([p.hoja(), p.forma()], [undefined, 'tarjeta'])
  }
  p.con('tarjeta')
  assert.equal(p.hoja(), undefined)
  globalThis.TERMINAL = 'aprueba'
  p.cobrar()
  p.pasan(9000)
  assert.deepEqual([[...globalThis.BANCO.keys()], anotado(v)], [[id], delBanco()])
})

test('una persona dice que no pasó: se suelta, y lo siguiente ya es otro cobro', async () => {
  for (const forma of ['efectivo', 'tarjeta']) {
    globalThis.BANCO = new Map()
    const { v, p, id } = await noContesta()
    v.agregar(5, 'guacamole', {}, 1)
    p.con('efectivo')
    p.tocaEn('No pasó')
    assert.deepEqual([p.hoja(), p.forma(), v.cobroPorSaberse(v.sesion(), 5), v.mesasPorSaberse(v.sesion()), v.sesion().cobrando], [undefined, 'efectivo', undefined, [], undefined])
    const total = centavos(v.cuentaDe(v.sesion(), 5) * 1.1)
    assert.ok(total > 3840.1, 'es la cuenta de ahora')
    globalThis.TERMINAL = 'aprueba'
    p.con(forma)
    if (forma === 'efectivo') p.recibe(9000)
    p.cobrar()
    if (forma === 'tarjeta') assert.notEqual(enTerminal(v).vuelta.trabajo.id, id)
    p.pasan(9000)
    assert.deepEqual([pagos(v).map((x) => x.metodo), anotado(v)], [[forma], total])
  }
})

test('«No pasó» queda escrito con quién y a qué hora, y sale en Corte y en su papel', async () => {
  const { v, p } = await noContesta()
  p.con('efectivo')
  p.tocaEn('No pasó')
  const { turno } = v.sesion()
  const [dicho, ...mas] = v.noPasaronDelTurno(v.sesion())
  assert.deepEqual([mas, dicho.mesa, dicho.monto, dicho.quien, dicho.turno], [[], 5, 3840.1, v.equipo().find((x) => x.rol === 'caja').corto, turno.folio])
  assert.match(dicho.hora, /^\d\d:\d\d$/)
  p.salir()
  const corte = leido(v.abrirCorte().arbol())
  assert.ok(corte.includes(`${dicho.quien} dijo a las ${dicho.hora} que no pasó`) && /\$3,840\.10 con tarjeta en la mesa 5/.test(corte), corte)
  assert.doesNotMatch(corte, /Por aclarar/)
  const papel = v.partesDeCorte({ caja: 'Barra', cajera: 'Ana', entrega: 'Ana', fecha: '', desde: '', hasta: '', tickets: 0, contado: 0, diferencia: 0, deposito: 0, fondo: 0, venta: 0, noPasaron: [{ concepto: `Mesa 5, ${dicho.quien} ${dicho.hora}`, monto: 3840.1 }], folio: 'x' })
  assert.deepEqual(papel.filter((x) => /no pasó/i.test(x.nombre ?? '')).map((x) => [x.nombre, x.valor]), [[`Dijeron que no pasó · Mesa 5, ${dicho.quien} ${dicho.hora}`, '3,840.10']])
  // Rechazada sí la dijo el banco: ahí nadie dice nada.
  globalThis.TERMINAL = 'rechaza'
  const w = await ventana()
  const q = mandaTarjeta(w, 5, 9000)
  q.con('efectivo')
  q.pasan(100)
  assert.deepEqual([q.hoja(), w.noPasaronDelTurno(w.sesion())], [undefined, []])
})

// ─── El banco contesta tarde ────────────────────────────────────────────────

/** Cobra y la terminal se queda callada; el banco aprueba después. */
async function contestaTarde() {
  globalThis.TERMINAL = 'tarde'
  const v = await ventana()
  const p = mandaTarjeta(v, 5, 4000)
  assert.deepEqual([enTerminal(v).vuelta.fallo, delBanco()], ['sinRespuesta', 0])
  return { v, p, id: enTerminal(v).vuelta.trabajo.id }
}

test('contesta tarde y nadie había dicho nada: se anota solo, una vez, viéndolo o no', async () => {
  for (const viendo of [true, false]) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map() })
    const { v, p } = await contestaTarde()
    if (!viendo) p.salir()
    viendo ? p.pasan(60_000) : corre(60_000)
    assert.deepEqual([anotado(v), delBanco(), pagos(v).length, v.sesion().porAclarar ?? [], mesa(v, 5).estado], [3840.1, 3840.1, 1, [], 'limpiar'])
    if (viendo) assert.equal(p.recibo().total, 3840.1)
    else assert.deepEqual(dichos().slice(-1), ['Se cobraron $3,840.10 en la mesa 5'])
  }
})

test('el banco contesta con la pregunta en pantalla: se anota, y tocar «No pasó» ya no suelta nada', async () => {
  const { v, p } = await contestaTarde()
  p.con('efectivo')
  const noPaso = piezas(p.hoja().props.pie).find((e) => e.props.onClick && leido(e) === 'No pasó').props.onClick
  p.pasan(25_000)
  noPaso()
  p.pasan(100)
  assert.deepEqual([p.hoja(), p.recibo()?.total, anotado(v), v.noPasaronDelTurno(v.sesion()), v.sesion().porAclarar ?? []], [undefined, 3840.1, 3840.1, [], []])
})

test('dijeron que no pasó y el banco contesta tarde que sí: queda por aclarar, y no toca la cuenta, cobrada o no', async () => {
  for (const despues of ['efectivo', 'tarjeta', 'nada']) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map() })
    const { v, p, id } = await contestaTarde()
    p.con('efectivo')
    p.tocaEn('No pasó')
    const [dicho] = v.noPasaronDelTurno(v.sesion())
    globalThis.TERMINAL = 'aprueba'
    if (despues !== 'nada') {
      p.con(despues)
      if (despues === 'efectivo') p.recibe(9000)
      p.cobrar()
      p.pasan(9000)
    }
    p.salir()
    const antes = [anotado(v), mesa(v, 5).estado, debe(v, 5), v.cifrasDelTurno(v.sesion()).debeHaber]
    assert.equal(antes[0], despues === 'nada' ? 0 : 3840.1)
    corre(60_000)
    assert.deepEqual([anotado(v), mesa(v, 5).estado, debe(v, 5), v.cifrasDelTurno(v.sesion()).debeHaber], antes, despues)
    assert.ok(globalThis.BANCO.has(id))
    assert.deepEqual(v.porAclararDelTurno(v.sesion()).map((x) => [x.mesa, x.monto, x.dijo]), [[5, 3840.1, { quien: dicho.quien, hora: dicho.hora }]])
    assert.deepEqual(v.noPasaronDelTurno(v.sesion()), [], 'ya no es que no pasó: está por aclarar')
    assert.equal(centavos(conTarjeta(v) + suma(v.sesion().porAclarar.map((x) => x.monto))), delBanco(), 'todo lo que cobró el banco está escrito')
    assert.equal(dichos().at(-1), 'El banco sí cobró $3,840.10 en la mesa 5')
    assert.match(leido(v.abrirCorte().arbol()), new RegExp(`Por aclarar: \\$3,840\\.10 con tarjeta en la mesa 5.*${dicho.quien} dijo a las ${dicho.hora} que no pasó`))
  }
})

test('contesta tarde el primer intento cuando ya va otro: es el mismo cobro, y se anota una vez', async () => {
  // Antes del segundo, a medio segundo, y con el segundo sin red.
  for (const [red, ms] of [[true, 14_000], [true, 17_500], [false, 0]]) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map(), RED: true })
    const { v, p, id } = await contestaTarde()
    globalThis.TERMINAL = 'aprueba'
    globalThis.RED = red
    p.pasan(ms)
    p.cobrar()
    p.pasan(60_000)
    assert.deepEqual([[...globalThis.BANCO.keys()], anotado(v), pagos(v).length, v.sesion().porAclarar ?? []], [[id], 3840.1, 1, []])
  }
})

test('el segundo intento sale rechazado y luego el banco aprueba el primero: tampoco se pierde', async () => {
  const { v, p } = await contestaTarde()
  globalThis.RECHAZA = true
  p.cobrar()
  p.pasan(5000)
  assert.deepEqual([enTerminal(v).vuelta.fallo, v.cobroPorSaberse(v.sesion(), 5)], ['rechazada', undefined])
  p.salir()
  assert.equal(enTerminal(v), undefined)
  globalThis.RECHAZA = false
  corre(60_000)
  assert.deepEqual([anotado(v), v.porAclararDelTurno(v.sesion()).map((x) => x.monto), delBanco()], [0, [3840.1], 3840.1])
})

test('contesta tarde, ese turno ya cerró y la abierta es otra caja: sale en el de esa caja, y en ninguno más', async () => {
  const { v, p } = await contestaTarde()
  p.con('efectivo')
  p.tocaEn('No pasó')
  p.recibe(9000)
  p.cobrar()
  p.pasan(9000)
  p.salir()
  const [una, ...mas] = Object.keys(v.sesion().otras)
  soloLaMia(v)
  const suya = v.sesion().aqui
  v.usarCaja(una)
  v.abrirTurno(2000, 'Beto Prueba')
  const otra = v.sesion().turno.folio
  v.usarCaja(suya)
  assert.equal(cierra(v), true)
  corre(60_000)
  assert.deepEqual([v.sesion().porAclarar.map((x) => x.turno), v.porAclararDelTurno(v.sesion())], [[otra], []])
  v.usarCaja(mas[0])
  v.abrirTurno(2000, 'Carla Prueba')
  assert.deepEqual(v.porAclararDelTurno(v.sesion()), [])
})

test('contesta tarde y ese turno ya cerró: sale en el corte que esté abierto, o en el siguiente', async () => {
  for (const abre of [true, false]) {
    Object.assign(globalThis, { DICHO: [], BANCO: new Map() })
    const { v, p } = await contestaTarde()
    p.con('efectivo')
    p.tocaEn('No pasó')
    p.recibe(9000)
    p.cobrar()
    p.pasan(9000)
    p.salir()
    assert.equal(cierra(v), true)
    soloLaMia(v)
    if (abre) v.abrirTurno(2000, 'Beto Prueba')
    corre(60_000)
    if (!abre) v.abrirTurno(2000, 'Beto Prueba')
    assert.deepEqual(v.porAclararDelTurno(v.sesion()).map((x) => [x.monto, x.turno]), [[3840.1, v.sesion().turno.folio]], String(abre))
  }
})

test('«sólo caja» con uno sin saberse: el mesero no lo suelta, y la caja lo ve y lo termina', async () => {
  const { v, p, id } = await noContesta('mesero')
  const g = v.ajena('mesero')
  const esAjena = () => g.arbol().props.ajena
  otraVentana(v.CLAVE_DE_VENTAS, { ...v.VENTA_DE_FABRICA, cobran: 'caja' })
  assert.equal(esAjena(), false, 'lo suyo no ha terminado')
  p.con('efectivo')
  assert.deepEqual([p.hoja().props.titulo, piezas(p.hoja().props.pie).filter((e) => e.props.onClick).map(leido)], ['Sólo la caja cobra', ['Dejárselo a la caja']])
  assert.match(leido(p.hoja().props.children), /queda pendiente/)
  p.tocaEn('Dejárselo a la caja')
  p.arbol()
  assert.deepEqual([esAjena(), v.porQueSale('mesero', 'cobrar').titulo], [true, 'Sólo la caja cobra'])
  p.salir()
  sigueSinSaberse(v, id)
  // La caja: en «Qué sigue», en la mesa, en Corte y al abrir Cobrar.
  v.entrar(v.equipo().find((x) => x.rol === 'caja'))
  const m = v.abrirMesas()
  assert.match(leido(m.arbol()), /No se sabe si pasó su tarjeta/)
  assert.match(leido(v.abrirCorte().arbol()), /Todavía no se sabe si pasó la tarjeta de la mesa 5/)
  const q = pantalla(v)
  assert.deepEqual([q.vuelta().trabajo.id, /^Reintentar cobro/.test(q.boton())], [id, true])
  globalThis.TERMINAL = 'aprueba'
  q.cobrar()
  q.pasan(9000)
  assert.deepEqual([[...globalThis.BANCO.keys()], anotado(v), mesa(v, 5).estado], [[id], delBanco(), 'limpiar'])
})

// ─── La mesa cambia de número o de lugar ────────────────────────────────────

test('le cambian el número o la mudan justo al aprobarse, a la vista: se anota y da su recibo', async () => {
  for (const animada of [true, false]) {
    for (const [mueve, n] of [[(v) => v.editor.nombrarMesa(5, '55').ok, 55], [(v) => v.moverCuenta(5, 4), 4]]) {
      guardado = {}
      Object.assign(globalThis, { ANIMADA: animada, BANCO: new Map() })
      const v = await ventana()
      const p = mandaTarjeta(v, 5, 25)
      while (enTerminal(v)?.vuelta.fase === 'enviando' || enTerminal(v)?.vuelta.fase === 'recibido' || (animada && enTerminal(v)?.vuelta.fase !== 'listo')) p.pasan(25)
      assert.equal(mueve(v), true)
      p.pasan(9000)
      assert.deepEqual([pagos(v).map((x) => x.mesa), anotado(v), p.recibo()?.mesa, mesa(v, n).estado, enTerminal(v, n)], [[n], 3840.1, n, 'limpiar', undefined])
    }
  }
})

test('mudada con un cobro sin saberse: al volver dice la mesa de hoy', async () => {
  const { v, p } = await noContesta()
  p.salir()
  assert.equal(v.moverCuenta(5, 4), true)
  const q = pantalla(v, 4)
  assert.equal(leido(q.una((e) => e.type === 'h1')), 'Mesa 4')
  q.con('efectivo')
  assert.equal(leido(q.hoja().props.nota), '$3,840.10 con tarjeta en la mesa 4')
})

test('la terminal va con otra mesa: en el teléfono, la píldora de cobrar también se apaga', async () => {
  const v = await ventana()
  mandaTarjeta(v, 5, 300).salir()
  const otra = v.sesion().mesas.find((m) => m.n !== 5 && m.estado === 'comiendo' && debe(v, m.n) > 0).n
  const q = pantalla(v, otra)
  const pildora = () => piezas(q.una((e) => /a-cobro-mano/.test(e.props.className ?? ''))).find((e) => e.props.onClick).props.disabled
  assert.equal(!!pildora(), false, 'en efectivo sí cobra')
  q.con('tarjeta')
  assert.deepEqual([pildora(), q.apagado()], [true, true])
})

// ─── Todo junto ─────────────────────────────────────────────────────────────

/** Ocho en `npm test`. Para buscar más a fondo: SABERSE_SEMILLAS=desde:cuántas node --test … */
const [DESDE, CUANTAS] = (process.env.SABERSE_SEMILLAS ?? '0:8').split(':').map(Number)
test('al azar, con mesas unidas y la red yéndose: lo que cobró el banco es lo anotado con tarjeta, ni más ni menos', async () => {
  for (let k = DESDE; k < DESDE + CUANTAS; k++) {
    let semilla = 11 + k * 97
    const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
    guardado = {}
    Object.assign(globalThis, { DICHO: [], BANCO: new Map(), RED: true, ANIMADA: !!azar(2) })
    const v = await unidas()
    const donde = (paso) => `semilla ${k}, paso ${paso}`
    /** Lo que debían las dos al empezar, más lo que pidan. */
    let total = 3764, p = null
    const viva = (n) => mesa(v, n).estado !== 'limpiar' && (debe(v, n) > 0 || v.cobroPorSaberse(v.sesion(), n))
    for (let paso = 0; paso < 40; paso++) {
      globalThis.TERMINAL = ['aprueba', 'sinRespuesta', 'rechaza'][azar(3)]
      globalThis.RED = azar(4) > 0
      const que = azar(8)
      const n = 1 + azar(2)
      if (que < 2 && !p && viva(n)) p = pantalla(v, n)
      else if (que === 2 && p) p = (p.salir(), null)
      else if (que === 3 && p?.boton() && !p.apagado() && !p.hoja()) {
        p.con(['efectivo', 'tarjeta'][azar(2)])
        if (p.hoja()) p.tocaEn('Dejarlo pendiente')
        if (p.forma() === 'efectivo') p.recibe(90_000)
        p.cobrar()
      } else if (que === 4 && viva(n) && mesa(v, n).estado === 'unida') {
        v.agregar(n, 'guacamole', {}, 1)
        v.enviarACocina(n)
        total += 142
      } else if (que === 5) p ? p.pasan(azar(4000)) : corre(azar(4000))
      else if (que === 6 && p?.recibo()) p = (p.salir(), null)
      if (p) p.pasan(100)
      const [cobrado, faltan] = [suma(pagos(v).map((x) => x.total)), suma([debe(v, 1), debe(v, 2)])]
      assert.equal(centavos(cobrado + faltan), total, `${donde(paso)}: nada se pierde`)
      assert.ok(conTarjeta(v) <= delBanco(), donde(paso))
    }
    p?.salir()
    corre(60_000)
    assert.deepEqual([conTarjeta(v), v.sesion().porAclarar ?? []], [delBanco(), []], donde('final'))
    if (v.mesasPorSaberse(v.sesion()).length) assert.equal(cierra(v), false)
  }
})

// Una bolsa con su tarjeta en la terminal: mientras no se sepa si pasó, Para llevar no la cancela ni dice que la canceló, y su
// ficha cuenta cómo va el pago. Corre con `npm test`.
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
  '~/momentos': 'export const momento = (que) => void globalThis.GESTOS.push(que)',
  '~/ui/aviso': 'export const avisar = (a) => (globalThis.DICHO.push(a.titulo), 0); export const quitarAviso = () => {}',
  '~/site/prefs': "import { prefs as suyas } from 'de-verdad'; export const animacionActiva = () => true; export const prefs = () => ({ ...suyas(), simTerminal: globalThis.TERMINAL })",
  // Gerencia autoriza; `MIENTRAS` es lo que pasa en la caja en lo que teclea su PIN.
  '~/ui/autorizar': "import { quienFirma } from 'de-verdad'; export { quienFirma }; export const pedirAutorizacion = async () => (globalThis.MIENTRAS?.(), { corto: 'Gerencia' })",
}
let dir, serie = 0
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, screen: nada, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/para-llevar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'bolsa-tarjeta-'))
  const contents = `export * from '~/site/sesion'; export { poner } from '~/site/datos/estado'; export * as llevar from '~/site/llevar'; export { cuentaDe as numeroDe } from '~/data/llevar'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'
    import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'; import Llevar from '~/routes/llevar'
    export const abrirCobrar = () => vivir(Cobrar, ['ConMesa', 'Cuenta', 'ConTarjeta', 'EstadoVuelta'])
    export const abrirLlevar = () => vivir(Llevar, ['FichaDeBolsa', 'LoQueSigue', 'CancelarBolsa'])`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  Object.assign(globalThis, { DICHO: [], GESTOS: [], TERMINAL: 'aprueba', MIENTRAS: undefined })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
})
afterEach(() => mock.timers.reset())

const corre = (ms) => mock.timers.tick(ms)
const leido = (x) => texto(x).replace(/\s+/g, ' ').trim()
const unRato = async () => { for (let k = 0; k < 8; k++) await Promise.resolve() }

/** Una bolsa que debe, y `ms` después de tocar «Cobrar» con tarjeta. */
async function conTarjeta(terminal, ms, rol = 'caja') {
  globalThis.TERMINAL = terminal
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  const b = v.llevar.pedidosConSuCuenta(v.sesion()).find((x) => !x.pagado && x.lineas.length)
  v.llevar.atender(b)
  const manda = () => {
    const p = v.abrirCobrar()
    const una = (f) => piezas(p.arbol()).find(f)
    una((e) => e.props.etiqueta === 'Forma de pago').props.alCambiar('tarjeta')
    una((e) => e.props.className === 'mt-4 w-full' && e.props.onClick).props.onClick()
    for (let t = 0; t < ms; t += 25) (corre(25), p.arbol())
    p.salir()
  }
  return { v, b, n: v.numeroDe(b), manda, comoVa: () => v.llevar.pedidosConSuCuenta(v.sesion()).find((x) => x.id === b.id) }
}
/** Para llevar, abierta con esa bolsa al frente. */
function paraLlevar(v) {
  const p = v.abrirLlevar()
  const una = (f) => piezas(p.arbol()).find(f)
  return {
    dice: () => leido(p.arbol()),
    boton: (que) => una((e) => e.props.onClick && leido(e) === que),
    pideCancelar: () => una((e) => e.props.onSelect && /^Cancelar/.test(leido(e))).props.onSelect(),
    /** Con su motivo puesto: el botón que la cancela. */
    elige: () => una((e) => e.props.alElegir && e.props.titulo).props.alElegir('Ya no lo quiso'),
    async cancela(que = 'Cancelar el pedido') {
      this.boton(que).props.onClick({ currentTarget: {} })
      await unRato()
      p.arbol()
      corre(1000)
    },
  }
}

for (const [como, terminal, ms, ficha, porque] of [
  ['en camino', 'aprueba', 900, /Su tarjeta va en camino/, /Su tarjeta va en camino.*Espera a que conteste el banco/],
  ['sin saberse', 'sinRespuesta', 20_000, /No se sabe si pasó su tarjeta/, /No se sabe si pasó su tarjeta\. Acláralo primero en «Ver el cobro»/],
])
  test(`con la tarjeta ${como}: la ficha lo dice, y cancelar explica por qué no se puede`, async () => {
    const { v, b, n, manda, comoVa } = await conTarjeta(terminal, ms)
    manda()
    assert.ok(v.cobroPorSaberse(v.sesion(), n))
    globalThis.DICHO = []
    const p = paraLlevar(v)
    assert.match(p.dice(), ficha)
    assert.doesNotMatch(p.dice(), /Paga al recoger|Cobrar y entregar|Cobrar de una vez/)
    assert.ok(p.boton('Ver el cobro'))
    p.pideCancelar()
    p.elige()
    assert.match(p.dice(), porque)
    assert.equal(p.boton('Cancelar el pedido').props.disabled, true)
    assert.equal(v.llevar.cancelarPedido(b, { motivo: 'Ya no lo quiso', quien: 'Ana', autorizo: 'Eva' }), false)
    assert.ok(comoVa(), 'sigue en la repisa')
    assert.deepEqual(globalThis.DICHO, [])
  })

test('sin tarjeta de por medio, la ficha y cancelar son los de siempre', async () => {
  const { v, b, comoVa } = await conTarjeta('aprueba', 0)
  const p = paraLlevar(v)
  assert.match(p.dice(), /Paga al recoger/)
  p.pideCancelar()
  p.elige()
  await p.cancela()
  assert.deepEqual([comoVa(), globalThis.DICHO], [undefined, [`Bolsa ${b.numero} cancelada`]])
})

for (const [como, terminal, ms] of [['se manda a la terminal', 'aprueba', 900], ['la terminal la aprueba', 'aprueba', 20_000], ['la terminal no contesta', 'sinRespuesta', 20_000]])
  test(`si ${como} mientras gerencia autoriza, no dice que la canceló`, async () => {
    const { v, n, manda, comoVa } = await conTarjeta(terminal, ms)
    const p = paraLlevar(v)
    p.pideCancelar()
    p.elige()
    globalThis.MIENTRAS = () => (manda(), (globalThis.DICHO = []))
    await p.cancela()
    assert.ok(!globalThis.DICHO.some((x) => /cancelada|devolv/.test(x)), globalThis.DICHO.join())
    assert.equal(globalThis.GESTOS.at(-1), 'error')
    assert.ok(comoVa(), 'sigue en la repisa')
    // Lo que sí cobró el banco está anotado, o por saberse: nunca perdido.
    assert.ok(comoVa().pagado || v.cobroPorSaberse(v.sesion(), n) || v.sesion().pagos.some((x) => x.mesa === n && !x.cancelado))
  })

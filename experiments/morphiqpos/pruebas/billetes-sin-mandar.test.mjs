// Anotar billetes al cobrar, cuando además se pregunta por lo que nadie mandó a cocina: por «Cobrar exacto» nadie los contó y no
// se anota ninguno; con lo recibido escrito, se anotan contra lo que de verdad se cobró. Cobrar, de verdad y sin navegador.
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
  '~/ui/aviso': 'export const avisar = () => 0; export const quitarAviso = () => {}',
  '~/site/prefs': "export * from 'de-verdad'; export const animacionActiva = () => false",
}
let dir, serie = 0, guardado = {}
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, innerWidth: 390, innerHeight: 844, location: { pathname: '/morphiqpos/cobrar', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => void (guardado[k] = v), removeItem: (k) => delete guardado[k] }
  dir = await mkdtemp(path.join(os.tmpdir(), 'billetes-sin-mandar-'))
  const contents = `export * from '~/site/sesion'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { loQueDieron, valeEn } from '~/data/billetes'
    import { vivir } from 'react'; import Cobrar from '~/routes/cobrar'
    export const abrir = () => vivir(Cobrar, ['ConMesa', 'Cuenta'])`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(CAMBIA)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }))
afterEach(() => mock.timers.reset())

/** Cobrar abierto en una mesa con guacamoles ya en cocina y flanes que pidió ella y nadie mandó. Diez y diez: con y sin flanes, y
 *  también a medias, lo justo sale en puros billetes. Si no, no habría qué proponer y estas pruebas no dirían nada. */
async function conFlanSinMandar({ anotar = true } = {}) {
  // Como quedó en Ventas y cobro. Se lee al abrir; lo que no se dice, queda de fábrica.
  guardado = { 'morphiqpos-ventas': JSON.stringify({ anotarBilletes: anotar, propina: { activa: false } }) }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'caja'))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  const n = v.sesion().mesas.find((m) => m.estado === 'libre').n
  v.abrirMesa(n, 2, 0)
  v.agregar(n, 'guacamole', {}, 10)
  v.enviarACocina(n)
  const sinFlan = v.cuentaDe(v.sesion(), n)
  v.agregarAparte(n, 'flan', {}, 10, undefined, [])
  const conFlan = v.cuentaDe(v.sesion(), n)
  for (const justo of [sinFlan, conFlan, conFlan / 2]) assert.equal(v.valeEn(v.loQueDieron(justo)), justo)
  v.elegirMesa(n)
  const deAntes = v.sesion().pagos.length
  const p = v.abrir()
  const una = (f) => piezas(p.arbol()).find(f)
  const boton = (que) => una((e) => e.type?.name === 'BotonLiquido' && que.test(texto(e).replace(/\s+/g, ' ').trim()))
  const hoja = () => una((e) => e.type?.name === 'NadieLoMando').props
  return {
    v, hoja, conFlan, sinFlan,
    recibe: (monto) => una((e) => e.props.setEscrito).props.setEscrito(() => String(monto)),
    enDos: () => una((e) => e.props.etiqueta === 'Partes de la cuenta').props.alCambiar(2),
    exacto: () => boton(/^Cobrar exacto/).props.onClick(),
    cobrar: () => boton(/^(Cobrar|Faltan)(?! exacto)/).props.onClick(),
    decide: (que) => (hoja()[que](), p.arbol()),
    /** Los de ahora: la mesa ya pudo haber pagado otra cuenta hoy. */
    pagos: () => (p.arbol(), v.sesion().pagos.slice(deAntes)),
    salir: () => p.salir(),
  }
}
const vale = (v, b) => [v.valeEn(b.entra), v.valeEn(b.sale)]
const centavos = (x) => Math.round(x * 100) / 100

for (const [que, como, cuanto] of [['alMandar', 'Mandarlo y cobrar', 'conFlan'], ['alQuitar', 'Quitarlo y cobrar', 'sinFlan']]) {
  test(`«Cobrar exacto» y «${como}»: se cobra eso, sin anotar billetes que nadie contó`, async () => {
    const c = await conFlanSinMandar()
    c.exacto()
    assert.deepEqual([c.hoja().abierta, c.pagos().length], [true, 0], 'primero se pregunta')
    c.decide(que)
    const [pago, ...otros] = c.pagos()
    assert.deepEqual([otros.length, pago.metodo, pago.total, pago.billetes], [0, 'efectivo', c[cuanto], undefined])
    c.salir()
  })

  test(`con lo recibido escrito y «${como}»: los billetes son los que dieron, y el cambio, el de lo que se cobró`, async () => {
    const c = await conFlanSinMandar()
    c.recibe(3000)
    c.cobrar()
    assert.deepEqual([c.hoja().abierta, c.pagos().length], [true, 0], 'primero se pregunta')
    c.decide(que)
    const [pago, ...otros] = c.pagos()
    assert.deepEqual([otros.length, pago.total], [0, c[cuanto]])
    assert.deepEqual(vale(c.v, pago.billetes), [3000, centavos(3000 - c[cuanto])])
    c.salir()
  })
}

test('el «exacto» es de ese cobro: el de la otra parte sí anota sus billetes, y no se cobra solo al teclear', async () => {
  const c = await conFlanSinMandar()
  c.enDos()
  c.exacto()
  c.decide('alMandar')
  assert.deepEqual(c.pagos().map((x) => x.billetes), [undefined])
  c.recibe(3000)
  assert.equal(c.pagos().length, 1, 'escribir lo recibido no cobra')
  c.cobrar()
  const [, otra] = c.pagos()
  assert.deepEqual(vale(c.v, otra.billetes), [3000, centavos(3000 - otra.total)])
  c.salir()
})

test('con el ajuste apagado no se anota nada, tampoco al decidir lo que nadie mandó', async () => {
  const c = await conFlanSinMandar({ anotar: false })
  c.recibe(3000)
  c.cobrar()
  c.decide('alMandar')
  assert.deepEqual(c.pagos().map((x) => [x.total, x.billetes]), [[c.conFlan, undefined]])
  c.salir()
})

// El campo «Otro» del peso, tecla por tecla: lo que se escribe es lo que se cobra.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
let dir, v
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, screen: nada, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos/orden', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'peso-'))
  const contents = `import { vivir } from 'react'; import { Grupos, useEleccion } from '~/ui/comanda/eleccion'; import { platillo } from '~/data/menu'
    import { Salio } from '~/ui/almacen/salio'; import { almacenVivo } from '~/site/almacen'; import { insumoDe } from '~/data/almacen'
    export const tira = (props) => vivir(() => Salio(props)); export const hay = (id) => Number(insumoDe(almacenVivo(), id).existencia)
    export const caja = (id) => { let e; const Caja = () => { const p = platillo(id); e = useEleccion(p); return [{ type: Grupos, key: 'g', props: { p, e } }] }; const x = vivir(Caja, ['Grupos', 'MedidaOPeso']); return { ...x, e: () => (x.arbol(), e) } }`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos({ '~/momentos': 'export const momento = () => {}' })], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
  v = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const campo = (c) => piezas(c.arbol()).find((e) => e.props.name === 'peso')
/** Como lo hace un navegador: cada tecla se suma a lo que ya dice el campo. */
function teclea(t) {
  const c = v.caja('pescado')
  for (const x of t) {
    const i = campo(c)
    i.props.onChange({ target: { value: `${i.props.value}${x}`.slice(0, i.props.maxLength) } })
  }
  const sale = [campo(c).props.value, c.e().como.peso]
  c.salir()
  return sale
}

test('se puede teclear cualquier peso, también el que empieza como uno de los botones', () => {
  for (const t of ['333', '1005', '5000', '5005', '7500', '10000', '15000', '750']) assert.deepEqual(teclea(t), [t, Number(t)], t)
})

test('un punto no se pierde: 450.5 es medio kilo escaso, no cuatro y medio', () => {
  assert.deepEqual(teclea('450.5'), ['450.5', 451])
})

test('al tocar un botón, el campo se vacía', () => {
  const c = v.caja('pescado')
  campo(c).props.onChange({ target: { value: '735' } })
  const boton = piezas(c.arbol()).find((e) => e.type === 'button' && e.props.role === 'radio' && JSON.stringify(e.props.children).includes('1 kg'))
  boton.props.onClick()
  assert.deepEqual([campo(c).props.value, c.e().como.peso], ['', 1000])
  c.salir()
})

test('se quemó una pesca de 500 g: se descuenta lo que pesaba, no un kilo', () => {
  const c = v.tira({ que: { platillo: 'pescado' }, nombre: 'Pescado del día', unidad: 'g', alListo() {} })
  piezas(c.arbol()).find((e) => e.props.alCambiar).props.alCambiar(5)
  assert.match(JSON.stringify(c.arbol()), /500 g/)
  const antes = v.hay('pescado')
  piezas(c.arbol()).find((e) => e.props.alElegir).props.alElegir('Se quemó')
  // La receta es de 1,000 g por kilo con 8 % de merma: medio kilo son 543.48 g.
  assert.equal(Math.round((antes - v.hay('pescado')) * 100) / 100, 543.48)
  c.salir()
})

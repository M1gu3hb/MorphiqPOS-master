// La portada de la configuración con el motor: sólo ofrece lo que quien está puede abrir, y lo que falta configurar sale de lo que
// el aparato ya sabe. Lo que todavía no llega no se da por faltante. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'activeElement' ? null : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
let dir, m, serie = 0
before(async () => {
  Object.assign(globalThis, { SOLO_VE: false, FUE: [], document: nada, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'portada-'))
  const contents = `import { vivir } from 'react'; import Portada from '~/routes/configuracion'; export { SECCIONES, seOfrece, menuDe, REGRESO } from '~/site/configuracion'
    export { loQueFalta } from '~/site/datos/portada-viva'; export { llegoDelNegocio, ponerLugar } from '~/site/datos/lugar'; export { poner, VACIA } from '~/site/datos/estado'; export { ponerDelNegocio } from '~/site/estaciones'
    export { AJUSTES } from '~/site/buscar-ajustes'; export const abrir = () => vivir(Portada, ['Va', 'Prende'])`
  const cambia = {
    '~/site/datos/puestos': 'export const useSoloLaVe = () => globalThis.SOLO_VE; export const soloLaVe = () => globalThis.SOLO_VE',
    '~/site/router': "export const navegar = (a) => void globalThis.FUE.push(a); export const precargar = () => {}; export const rutaAnterior = () => null; export const useRumbo = () => null",
    '~/site/prefs': "import { usePrefs as suyas } from 'de-verdad'; export const usePrefs = () => ({ ...suyas(), version: 'ligera' })",
  }
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), define: { __MOTOR__: 'true' }, alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(cambia)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  Object.assign(globalThis, { SOLO_VE: false, FUE: [] })
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
})

const negocio = (mas = {}) => ({ nombre: 'Fonda de prueba', direccion: 'Calle Uno 10, Norte', telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario: null, metaDiaCentavos: null, portalPuesto: true, ...mas })
const conMesas = (cuantas) => m.poner({ ...m.VACIA, mapa: { zonas: [], mesas: [] }, mesas: Array.from({ length: cuantas }, (_, j) => ({ n: j + 1, estado: 'libre' })), comandasDelMotor: { llegaron: true } })
const estaciones = (...nombres) => m.ponerDelNegocio({ estaciones: nombres.map((nombre, j) => ({ id: `e${j}`, nombre, color: '#fff' })) })
const lista = (p) => piezas(p.arbol()).find((e) => e.props?.className === 'cf-lista')
const renglones = (p) => piezas(lista(p)).filter((e) => e.type === 'button').map((e) => texto(e.props.children))
const falta = (p) => piezas(p.arbol()).find((e) => e.props?.className === 'cf-falta')
const sinLuz = (p) => piezas(p.arbol()).find((e) => e.type?.name === 'Maqueta').props.sinLuz
const busca = (p, q) => {
  piezas(p.arbol()).find((e) => e.props?.type === 'search').props.onChange({ target: { value: q } })
  return piezas(p.arbol()).filter((e) => e.type === 'b').map((e) => texto(e.props.children)).filter((t) => !/^\d+$/.test(t))
}

test('con todo puesto no falta nada: ni la cuenta, ni un objeto sin luz', () => {
  m.llegoDelNegocio(negocio())
  conMesas(12)
  estaciones('Brasa', 'Barra')
  const p = m.abrir()
  assert.equal(falta(p), undefined)
  assert.deepEqual(sinLuz(p), [])
  assert.ok(renglones(p).includes('El negocioFonda de prueba'))
  assert.ok(renglones(p).includes('Mapa de mesas12 mesas'))
  assert.ok(renglones(p).includes('Estaciones y tiempos2 estaciones'))
})

test('un negocio que apenas abre: lo que falta se apaga, se cuenta y se ofrece seguir', () => {
  m.llegoDelNegocio(negocio({ direccion: null, portalPuesto: false }))
  conMesas(0)
  estaciones()
  const p = m.abrir()
  assert.deepEqual(sinLuz(p), ['negocio', 'salon', 'cocina', 'portal'])
  assert.match(texto(falta(p)), /4 sin configurar/)
  assert.match(texto(falta(p)), /Seguir con El negocio/)
  assert.ok(renglones(p).includes('Portal QRFalta'))
  piezas(falta(p)).find((e) => e.props?.onClick).props.onClick()
  assert.deepEqual(FUE, ['el-negocio'])
})

test('al volver de una sección, lo que cambió ya se ve', () => {
  m.llegoDelNegocio(negocio({ direccion: null }))
  const p = m.abrir()
  assert.deepEqual(sinLuz(p), ['negocio'])
  m.llegoDelNegocio(negocio({ nombre: 'Otro nombre' }))
  assert.deepEqual(sinLuz(p), [])
  assert.ok(renglones(p).includes('El negocioOtro nombre'))
})

test('mientras no contesta el servidor no se dice que falte algo', () => {
  assert.deepEqual(m.loQueFalta({}), [])
  assert.equal(falta(m.abrir()), undefined)
})

test('de otra sucursal, lo de la de antes ya no cuenta', () => {
  m.llegoDelNegocio(negocio({ direccion: null }))
  m.ponerLugar({ negocio: 'Fonda de prueba', sucursal: 'Sur' })
  assert.deepEqual(sinLuz(m.abrir()), [])
})

test('el gerente de turno ve qué falta, pero no se le manda a lo que no puede cambiar', () => {
  globalThis.SOLO_VE = true
  m.llegoDelNegocio(negocio({ direccion: null }))
  const p = m.abrir()
  assert.match(texto(falta(p)), /1 sin configurar/)
  assert.doesNotMatch(texto(falta(p)), /Seguir/)
  assert.ok(!renglones(p).some((r) => /Personas|Datos/.test(r)))
  assert.deepEqual(busca(p, 'respaldo'), [])
  assert.deepEqual(busca(p, 'contratar'), [])
})

test('la dueña sí las tiene, y las encuentra', () => {
  const p = m.abrir()
  assert.ok(renglones(p).some((r) => /Personas/.test(r)))
  assert.deepEqual(busca(p, 'contratar'), ['Añadir persona'])
})

test('lo que el motor decide solo no se ofrece: el folio, el corte y la hora en que cambia el día', () => {
  const ids = m.AJUSTES.map((a) => a.id)
  for (const id of ['folio', 'folio-corte', 'cambio-dia']) assert.ok(!ids.includes(id), id)
  assert.ok(!renglones(m.abrir()).some((r) => /Sigue el/.test(r)))
})

test('sin meta puesta el buscador lo dice; no inventa una', () => {
  const p = m.abrir()
  busca(p, 'meta')
  assert.ok(piezas(p.arbol()).some((e) => e.type === 'i' && texto(e.props.children) === 'Sin meta'))
})

test('cada objeto de la maqueta trae su silueta', async () => {
  for (const { id } of m.SECCIONES) {
    if (['frecuentes', 'reservas'].includes(id)) continue // No tienen objeto.
    const { size } = await stat(path.join(SRC, '../assets/maqueta/silueta', `${id}.webp`))
    assert.ok(size > 1_000 && size < 8_000, `${id}: ${size}`)
  }
})

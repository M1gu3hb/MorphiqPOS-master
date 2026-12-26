// Aparatos (P13): cómo se nombran y se ordenan, lo que se avisa antes de cerrar una sesión, hasta dónde llega la prueba, y cómo se
// agregan y se quitan.
// Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, d, s
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'aparatos-'))
  await build({ stdin: { contents: `export * from '~/data/aparatos'`, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'a.mjs'), alias: { '~': SRC }, logLevel: 'error' })
  d = await import(pathToFileURL(path.join(dir, 'a.mjs')).href)
  // Lo que se guarda, con un disco de mentiras. React no hace falta: sólo se usan las funciones sueltas.
  const disco = new Map()
  globalThis.localStorage = { getItem: (k) => disco.get(k) ?? null, setItem: (k, v) => void disco.set(k, String(v)), removeItem: (k) => void disco.delete(k) }
  globalThis.window ??= Object.assign(new EventTarget(), { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {} }) })
  await build({ stdin: { contents: `export * from '~/site/aparatos'; export { TERMINAL } from '~/site/terminal'`, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 's.mjs'), alias: { '~': SRC, '@': path.join(SRC, '..', '..', 'liquid', 'src') }, loader: { '.woff2': 'empty', '.css': 'empty', '.webp': 'empty' }, jsx: 'automatic', logLevel: 'error' })
  s = await import(pathToFileURL(path.join(dir, 's.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
const de = (id) => d.APARATOS_DE_MUESTRA.find((a) => a.id === id)

test('un aparato nuevo se apunta con un nombre que nadie tiene', () => {
  assert.equal(d.nombreNuevo('tableta', []), 'Tableta')
  assert.equal(d.nombreNuevo('tableta', ['tableta ', 'Tableta 2']), 'Tableta 3')
})

test('no se aceptan nombres vacíos ni repetidos', () => {
  assert.equal(d.malNombre('Barra', ['Cocina']), null)
  assert.match(d.malNombre('  ', []), /nombre/)
  assert.match(d.malNombre('COCINA', ['Cocina']), /Ya hay uno/)
})

test('primero éste, luego el que se quedó sin conexión con alguien dentro, luego los que están en uso y al final los de hace días', () => {
  const este = { ...de('itzel'), id: 'este', nombre: 'Éste', esEste: true, persona: null }
  const lejos = { ...de('itzel'), id: 'lejos', nombre: 'Lejos', persona: null, haceMin: 3000 }
  const orden = d.enOrden([lejos, de('ramiro'), de('barra'), este]).map((a) => a.id)
  assert.deepEqual(orden, ['este', 'ramiro', 'barra', 'lejos'])
})

test('antes de cerrar una sesión se dice lo que se pierde y lo que se queda', () => {
  assert.deepEqual(d.alCerrar(de('itzel'), null), [])
  assert.match(d.alCerrar({ ...de('barra'), cajaAbierta: true }, 'Caja 1').join(' '), /Caja 1 se queda abierta/)
  const lejos = d.alCerrar(de('ramiro'), null).join(' ')
  assert.match(lejos, /2 pedidos sin mandar: se pierden/)
  assert.match(lejos, /en cuanto vuelva/)
})

test('el que no está conectado se queda por cerrar; el que sí, se cierra', () => {
  assert.equal(d.conSesionCerrada(de('itzel')).persona, null)
  const r = d.conSesionCerrada(de('ramiro'))
  assert.equal(r.persona.nombre, 'Ramiro')
  assert.equal(r.porCerrar, true)
})

test('no se quita éste ni el que tiene la caja abierta', () => {
  assert.notEqual(d.porQueSeQueda({ ...de('itzel'), esEste: true }, null), null)
  assert.match(d.porQueSeQueda({ ...de('barra'), cajaAbierta: true }, 'Caja 1'), /primero cierra Caja 1/)
  assert.equal(d.porQueSeQueda(de('ramiro'), null), null)
})

test('cada falla dice en qué paso se quedó y qué hacer', () => {
  for (const [k, f] of Object.entries(d.FALLAS)) {
    assert.ok(d.PASOS.includes(f.paso), k)
    assert.ok(f.dice.length > 5 && f.haz.endsWith('.'), k)
  }
})

test('el líquido se queda entre el paso que salió bien y el que falló', () => {
  const llega = (falla) => d.hastaDonde({ salio: { que: 'impresora', paso: falla ? d.FALLAS[falla].paso : 'sale', falla } })
  assert.equal(d.hastaDonde(null), 0)
  assert.equal(llega(null), 1)
  for (const falla of Object.keys(d.FALLAS)) {
    const i = d.PASOS.indexOf(d.FALLAS[falla].paso)
    assert.ok(llega(falla) < d.EN_EL_TUBO[d.PASOS[i]], falla)
    if (i) assert.ok(llega(falla) > d.EN_EL_TUBO[d.PASOS[i - 1]], falla)
  }
})

test('el código de alta son seis cifras y va en el cuadro que se escanea', () => {
  for (const azar of [0, 0.0000014, 0.48215, 0.9999999, 1]) assert.match(d.codigoDeAlta(azar), /^\d{6}$/)
  assert.equal(d.diceCodigo('482159'), '482 159')
  assert.equal(d.direccionDeAlta('https://x.mx', '482159'), 'https://x.mx/morphiqpos/?alta=482159')
})

test('la impresora nueva va al que se está viendo si le falta; si no, a éste; si no, al que no tenga', () => {
  const este = { ...de('itzel'), id: 'este', esEste: true }
  const con = { ...este, impresora: de('barra').impresora }
  assert.equal(d.dondeVa([este, de('itzel'), de('barra')], 'itzel'), 'itzel')
  assert.equal(d.dondeVa([este, de('barra')], 'barra'), 'este')
  assert.equal(d.dondeVa([con, de('barra'), de('itzel')], 'barra'), 'itzel')
  // Si todos tienen, se le cambia al que se está viendo; a una terminal de tarjetas, nunca.
  assert.equal(d.dondeVa([con, de('barra')], 'barra'), 'barra')
  assert.equal(d.dondeVa([con, de('tarjeta')], 'tarjeta'), 'este')
})

test('al quitarlo se dice qué pasa y qué se pierde', () => {
  assert.equal(d.alQuitar(de('itzel')), 'Nadie podrá entrar desde ahí.')
  assert.match(d.alQuitar(de('ramiro')), /aunque vuelva a prenderse.*2 pedidos sin mandar/)
  assert.match(d.alQuitar(de('tarjeta')), /no recibe cobros/)
})

test('la terminal de tarjetas en línea va con los que están en uso, y se llama como en Cobrar', () => {
  assert.equal(de('tarjeta').nombre, s.TERMINAL)
  const lejos = { ...de('itzel'), id: 'lejos', persona: null, haceMin: 5 }
  assert.deepEqual(d.enOrden([lejos, de('tarjeta')]).map((a) => a.id), ['tarjeta', 'lejos'])
})

test('lo que se agrega y lo que se quita se guarda, y deshacer lo regresa', () => {
  const nuevo = d.aparatoNuevo('ap-1', 'tableta', 'Android', ['Tableta'])
  assert.equal(nuevo.nombre, 'Tableta 2')
  assert.equal(s.agrega(nuevo), true)
  s.ponImpresora('ap-1', { nombre: 'Epson', anchoMm: 80, por: 'red', cajon: true })
  const antes = s.cambiosDeAparatos()
  assert.deepEqual(antes.agregados.map((a) => a.nombre), ['Tableta 2'])
  s.quita('ap-1')
  assert.deepEqual(s.cambiosDeAparatos().quitados, ['ap-1'])
  s.regresaCambios(antes)
  assert.deepEqual(s.cambiosDeAparatos(), antes)
})

test('lo guardado que no se entiende no entra', () => {
  const l = s.leerCambios({ agregados: [{ id: 'x' }, { id: 'este', nombre: 'Falso', tipo: 'tableta', sistema: 'A' }, { id: 'y', nombre: 'Bien', tipo: 'tableta', sistema: 'A' }, 7], impresoras: { a: { nombre: 'Z', anchoMm: 70, por: 'red', cajon: false }, b: null } })
  assert.deepEqual(l.agregados.map((a) => a.id), ['y'])
  assert.deepEqual(l.impresoras, { b: null })
  assert.deepEqual(s.leerCambios('nada').agregados, [])
})

// De dónde saca «El día» sus tres reportes y cada cuánto: una llamada al entrar, y de ahí el de hoy dentro de lo que ya se pregunta. Es
// dinero con nombres: no se queda para la siguiente persona. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, SRC } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : nada), apply: () => nada, construct: () => nada, set: () => true })
let dir, m, serie = 0, reloj, salen, contesta, alVolver, leidos, revisadas
const de_verdad = performance.now.bind(performance)
before(async () => {
  Object.assign(globalThis, { QUIEN: null, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } })
  globalThis.document = new Proxy({ hidden: false, addEventListener: (que, f) => que === 'visibilitychange' && (alVolver = f), removeEventListener() {} }, { get: (o, k) => (k in o ? o[k] : nada) })
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  performance.now = () => reloj
  dir = await mkdtemp(path.join(os.tmpdir(), 'dia-vivo-'))
  const contents = `import { vivir } from 'react'; import { diaDelMotor, traerElDia } from '~/site/datos/dia-vivo'; export { traerElDia }; export { porPreguntar, llegoElPulso } from '~/site/datos/espejo'
    export let veces = 0; export const pintadas = () => veces; export const abrir = () => { let v; const p = vivir(function Pantalla() { veces++; v = diaDelMotor.useElDia(); return null }); return { ve: () => (p.arbol(), v), salir: p.salir } }`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), define: { __MOTOR__: 'true' }, alias: { '~': SRC }, loader: { '.png': 'empty', '.webp': 'empty' }, plugins: [conGanchos({ '~/site/persona': "import { useSyncExternalStore } from 'react'; const oyen = new Set(); export const personaActual = () => globalThis.QUIEN; export const usePersona = () => useSyncExternalStore((f) => (oyen.add(f), () => oyen.delete(f)), personaActual); globalThis.entra = (q) => { globalThis.QUIEN = q; oyen.forEach((f) => f()) }" })], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
})
after(async () => {
  performance.now = de_verdad
  await rm(dir, { recursive: true, force: true })
})

const mas = (dia, n) => new Date(Date.parse(dia) + n * 86_400_000).toISOString().slice(0, 10)
const horas = { zona: 'America/Mexico_City', cambiaALas: 5, antesAEstaHoraCentavos: 0, enMesa: { cuentas: 0, personas: 0 }, estanciaMinutos: null, comanda: null, tardeMinutos: 15, horas: [] }
const costumbre = { cuentas: Array.from({ length: 7 }, () => ({ cobradas: 0, antes: 0 })), unDiaComoHoy: null, salon: null }
/** Como lo contesta el servidor: él sabe qué día es. */
const reporte = ({ desde, hasta, con }) => ({
  desde: mas(contesta.dia, desde), hasta: mas(contesta.dia, hasta), noSeCobro: [], meseros: [], platillos: [], formas: [],
  dias: Array.from({ length: hasta - desde + 1 }, (_, j) => ({ dia: mas(contesta.dia, desde + j), ventaCentavos: contesta.venta, antesCentavos: 0 })),
  ahora: `${contesta.dia}T20:00:00.000Z`, ...(con === 'horas' ? { horas } : { costumbre }),
})
beforeEach(async () => {
  Object.assign(globalThis, { QUIEN: { id: 'e-1', rol: 'duena' } })
  reloj = 1000
  salen = []
  leidos = revisadas = 0
  contesta = { dia: '2027-03-04', venta: 100_050 }
  globalThis.fetch = async (url, { body }) => {
    const accion = url.replace('/api/motor/', '')
    const cuerpo = JSON.parse(body)
    salen.push({ accion, cuerpo })
    if (contesta.cae) throw new TypeError('sin red')
    const r = contesta.dice
      ? { ok: false, error: { codigo: contesta.dice, mensaje: 'Esto no te toca.' } }
      : { ok: true, datos: accion === 'pulso' ? { ahora: new Date(0).toISOString(), de: contesta.de ?? QUIEN.id, van: cuerpo.pide.map((p) => ({ version: 'v', datos: reporte(p.cuerpo) })) } : reporte(cuerpo) }
    return { status: r.ok ? 200 : 403, headers: new Map([['date', new Date(0).toUTCString()]]), text: async () => JSON.stringify(r) }
  }
  m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  // Ya iba preguntando desde otra pantalla.
  m.porPreguntar(QUIEN.id)
})
const asienta = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)) }
const cuantas = () => salen.length
/** Una vuelta del vigía. */
const vuelta = async (ms) => {
  reloj += ms
  await m.traerElDia({ sola: true }).catch(() => undefined)
}

/** Una vuelta en que la llamada de siempre sí contesta: lo que se pidió vuelve con su versión, o «igual». Adelante lleva una marca que
 *  cambia al vender y cada minuto: si sólo cambió la marca, el servidor dice «igual» y manda la que sigue. */
const conPulso = async (ms = 4500) => {
  reloj += ms
  const pide = m.porPreguntar(QUIEN.id)
  const ahora = contesta.ahora ?? `${contesta.dia}T20:00:00.000Z`
  const van = pide.map((p) => {
    if (contesta.no) return { error: { codigo: contesta.no, mensaje: 'Esto no te toca.' } }
    const dice = `${contesta.dia} ${contesta.venta}`
    const marca = `${Math.floor(reloj / 60_000)}-${dice}`
    const [suMarca, tenia] = p.version?.split('.') ?? []
    if (suMarca === marca) return { igual: true }
    revisadas++
    const version = `${marca}.${dice}`
    return tenia === dice ? { igual: true, version } : { version, datos: reporte(p.cuerpo) }
  })
  leidos += van.filter((x) => x.datos).length
  m.llegoElPulso(pide, van, { de: QUIEN.id, salio: reloj, hora: 0, ahora })
  await m.traerElDia({ sola: true }).catch(() => undefined)
  return pide.length
}

test('al entrar, los tres reportes van en una sola llamada', async () => {
  const p = m.abrir()
  assert.equal(p.ve().dia, null)
  await asienta()
  assert.deepEqual(salen.map((x) => [x.accion, x.cuerpo.pide.length]), [['pulso', 3]])
  assert.equal(p.ve().dia.hoy.venta, 1000.5)
  assert.equal(p.ve().porque, undefined)
})

test('abierta, sólo se vuelve a pedir el de hoy, y una vez por minuto', async () => {
  const p = m.abrir()
  await asienta()
  contesta.venta = 200_000
  for (let i = 0; i < 13; i++) await vuelta(4500)
  assert.equal(cuantas(), 1, 'antes del minuto, nada')
  await vuelta(4500)
  assert.deepEqual([salen.at(-1).accion, salen.at(-1).cuerpo], ['reporte', { desde: 0, hasta: 0, con: 'horas' }])
  assert.equal(p.ve().dia.hoy.venta, 2000)
  assert.equal(cuantas(), 2)
})

test('se cobra una cuenta: el número cambia en la vuelta que sigue, sin otra llamada', async () => {
  const p = m.abrir()
  await asienta()
  for (let i = 0; i < 3; i++) await conPulso()
  contesta.venta = 200_000
  await conPulso()
  assert.equal(p.ve().dia.hoy.venta, 2000)
  contesta.venta = 150_000
  await conPulso()
  assert.equal(p.ve().dia.hoy.venta, 1500, 'y si se cancela, baja')
  assert.equal(cuantas(), 1)
})

test('mientras no se cobra nada va en cada vuelta, pero no se vuelve a leer ni a pintar', async () => {
  const p = m.abrir()
  await asienta()
  await conPulso()
  const antes = [p.ve().dia, leidos, revisadas]
  for (let i = 0; i < 40; i++) assert.equal(await conPulso(), 1)
  assert.deepEqual([p.ve().dia === antes[0], leidos], [true, antes[1]])
  assert.equal(cuantas(), 1)
  // Tres minutos: si la pantalla no se quedara con la versión que sigue, el servidor la revisaría en las cuarenta.
  assert.equal(revisadas - antes[2], 3)
})

test('sin ventas nuevas, la hora sí avanza: cada minuto', async () => {
  const p = m.abrir()
  await asienta()
  await conPulso()
  const antes = p.ve().dia
  contesta.ahora = '2027-03-04T20:00:40.000Z'
  await conPulso()
  assert.equal(p.ve().dia, antes)
  contesta.ahora = '2027-03-04T20:01:02.000Z'
  await conPulso()
  assert.equal(p.ve().dia.hora, '14:01')
  assert.equal(p.ve().dia.hoy.venta, 1000.5)
})

test('si cambia el día en el pulso, también se piden los tres', async () => {
  const p = m.abrir()
  await asienta()
  await conPulso()
  contesta.dia = '2027-03-05'
  await conPulso()
  assert.deepEqual(salen.slice(1).map((x) => x.accion), ['pulso'])
  assert.equal(p.ve().dia.semana.at(-1).nombre, 'viernes')
})

test('si deja de poder verlo, se dice una vez y no se pinta en cada vuelta', async () => {
  const p = m.abrir()
  await asienta()
  await conPulso()
  contesta.no = 'SIN_PERMISO'
  await conPulso()
  assert.equal(p.ve().porque, 'Esto no te toca.')
  const pintadas = m.pintadas()
  for (let i = 0; i < 5; i++) {
    await conPulso()
    p.ve()
  }
  assert.equal(m.pintadas(), pintadas)
  contesta.no = undefined
  await conPulso()
  assert.equal(p.ve().porque, undefined)
})

test('al volver a la pestaña, ayer y la semana sólo si ya llevan rato', async () => {
  m.abrir()
  await asienta()
  reloj += 60_000
  alVolver()
  await asienta()
  assert.equal(cuantas(), 1)
  reloj += 10 * 60_000
  alVolver()
  await asienta()
  assert.deepEqual([cuantas(), salen.at(-1).accion], [2, 'pulso'])
})

test('si cambia el día mientras se ve, se piden los tres: nunca se mezclan dos días', async () => {
  const p = m.abrir()
  await asienta()
  contesta.dia = '2027-03-05'
  await vuelta(61_000)
  assert.deepEqual(salen.slice(1).map((x) => x.accion), ['reporte', 'pulso'])
  assert.equal(p.ve().dia.semana.length, 7)
})

test('lo de una persona no lo ve la siguiente, ni aunque llegue tarde', async () => {
  const p = m.abrir()
  await asienta()
  assert.ok(p.ve().dia)
  // Lo que se contestó para otra sesión no se enseña.
  contesta.de = 'e-1'
  entra({ id: 'e-2', rol: 'duena' })
  assert.equal(p.ve().dia, null)
  await asienta()
  assert.equal(p.ve().dia, null)
  contesta.de = undefined
  contesta.venta = 5_000
  p.ve().reintentar()
  await asienta()
  assert.equal(p.ve().dia.hoy.venta, 50)
})

test('sin conexión lo dice, conserva lo que ya se veía y reintenta', async () => {
  const p = m.abrir()
  await asienta()
  contesta.cae = true
  await vuelta(61_000)
  assert.equal(p.ve().porque, 'No hay conexión.')
  assert.equal(p.ve().dia.hoy.venta, 1000.5)
  contesta.cae = false
  await vuelta(4500)
  assert.equal(p.ve().porque, undefined)
})

test('si el servidor dice que no, lo cuenta y no le pregunta en cada vuelta', async () => {
  contesta.dice = 'SIN_PERMISO'
  const p = m.abrir()
  await asienta()
  assert.equal(p.ve().porque, 'Esto no te toca.')
  assert.equal(p.ve().dia, null)
  for (let i = 0; i < 10; i++) await vuelta(4500)
  assert.equal(cuantas(), 1)
  contesta.dice = null
  p.ve().reintentar()
  await asienta()
  assert.ok(p.ve().dia)
})

// El reloj de ruleta, sin pantalla: qué horas se pueden apartar hoy y dónde cae la rueda. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'ruleta-'))
  const contents = `export * from '~/data/horas'; export { masCerca } from '~/ui/ruleta-casillas'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC, '@': path.join(SRC, '..', '..', 'liquid', 'src') }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"test"' }, banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)});` }, logLevel: 'error', plugins: [{ name: 'crudo', setup(b) { b.onResolve({ filter: /^raw:|\?raw$/ }, (a) => ({ path: a.path, namespace: 'crudo' })); b.onLoad({ filter: /.*/, namespace: 'crudo' }, () => ({ contents: 'export default ""' })) } }] })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const a = (hora, minuto = 0) => ({ hora, minuto })
const horasDe = (v) => Array.from({ length: 24 }, (_, h) => h).filter((h) => m.quedaEnHora(v, h))

test('el horario se entiende como lo escriba la dueña; si no se entiende, vale el día entero', () => {
  assert.deepEqual(m.turnoDe('13:00 a 23:00'), { abre: 780, cierra: 1380 })
  assert.deepEqual(m.turnoDe('1 pm a 11 pm'), { abre: 780, cierra: 1380 })
  assert.deepEqual(m.turnoDe('1:30 p.m. - 11 p.m.'), { abre: 810, cierra: 1380 })
  assert.deepEqual(m.turnoDe('Lun a Dom 8 a 22 hrs'), { abre: 480, cierra: 1320 })
  assert.deepEqual(m.turnoDe('18:00 a 2:00'), { abre: 1080, cierra: 1560 }, 'el que cruza la medianoche')
  assert.deepEqual(m.turnoDe('8 a 12 y 14 a 22'), { abre: 480, cierra: 1320 }, 'dos tramos: del primero al último')
  for (const raro of ['', 'Abierto 24/7', 'Todos los días', 'de sol a sol', '99:00 a 98:00']) assert.deepEqual(m.turnoDe(raro), { abre: 0, cierra: 1440 }, raro)
})

test('sólo se aparta lo que falta del turno', () => {
  const v = m.ventanaDe('13:00 a 23:00', a(19, 40))
  assert.deepEqual(horasDe(v), [19, 20, 21, 22])
  assert.equal(m.sePuede(v, 19 * 60 + 40), false, 'ahora mismo ya no')
  assert.equal(m.sePuede(v, 19 * 60 + 45), true)
  assert.equal(m.sePuede(v, 22 * 60 + 55), true)
  assert.equal(m.sePuede(v, 23 * 60), false, 'al cerrar ya no')
  assert.deepEqual(horasDe(m.ventanaDe('13:00 a 23:00', a(9))), [13, 14, 15, 16, 17, 18, 19, 20, 21, 22], 'antes de abrir, el turno entero')
  assert.deepEqual(horasDe(m.ventanaDe('18:00 a 2:00', a(22, 10))), [0, 1, 22, 23], 'la madrugada es de esta noche')
  assert.deepEqual(horasDe(m.ventanaDe('18:00 a 2:00', a(0, 30))), [0, 1], 'y en la madrugada, lo que queda de ella')
  const cerrado = m.ventanaDe('13:00 a 23:00', a(23, 10))
  assert.equal(m.hayHora(cerrado), false)
  assert.deepEqual(horasDe(cerrado), [])
})

test('al abrir ya trae una hora que se puede guardar', () => {
  const trae = (horario, ahora) => m.horaSensata(m.ventanaDe(horario, ahora))
  assert.equal(trae('13:00 a 23:00', a(19, 40)), 20 * 60)
  assert.equal(trae('13:00 a 23:00', a(19, 50)), 20 * 60 + 30, 'no para dentro de diez minutos')
  assert.equal(trae('13:00 a 23:00', a(9)), 13 * 60, 'antes de abrir, la de abrir')
  assert.equal(trae('13:00 a 23:00', a(22, 40)), 22 * 60 + 55, 'al final, la última que queda')
  assert.equal(trae('13:00 a 23:00', a(23, 10)), null)
  assert.equal(trae('18:00 a 2:00', a(23, 50)), 30, 'pasada la medianoche se dice 00:30')
  for (let h = 0; h < 24; h++) for (let min = 0; min < 60; min += 7) {
    for (const horario of ['13:00 a 23:00', '18:00 a 2:00', '8 a 22', '']) {
      const v = m.ventanaDe(horario, a(h, min))
      const t = m.horaSensata(v)
      if (t === null) assert.equal(m.hayHora(v), false)
      else assert.ok(m.sePuede(v, t) && t % 5 === 0, `${horario} a las ${h}:${min} trae ${m.enHora(t)}`)
    }
  }
})

test('al cambiar de hora el minuto se queda, o pasa al más cercano que se pueda', () => {
  const v = m.ventanaDe('13:00 a 23:00', a(19, 40))
  assert.equal(m.mismaHora(v, 21, 15), 15)
  assert.equal(m.mismaHora(v, 19, 0), 45)
})

test('la rueda siempre cae en una casilla que se puede, la más cercana a donde iba', () => {
  const v = m.ventanaDe('13:00 a 23:00', a(19, 40))
  const puede = (h) => m.quedaEnHora(v, h)
  assert.equal(m.masCerca(21.3, 24, puede), 21)
  assert.equal(m.masCerca(24.2, 24, puede), 22, 'pasada del cierre, regresa')
  assert.equal(m.masCerca(41, 24, puede), 43, 'con vuelo de sobra, da la vuelta')
  assert.equal(m.masCerca(3, 24, () => false), null)
  for (let x = -60; x < 60; x += 0.37) assert.ok(puede(((m.masCerca(x, 24, puede) % 24) + 24) % 24))
})

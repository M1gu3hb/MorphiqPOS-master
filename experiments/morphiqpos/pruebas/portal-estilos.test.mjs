// Cómo se ve el portal del comensal (src/portal/estilos.ts y colores.ts): que ningún color lo deje ilegible, que lo
// guardado siempre se pueda dibujar y que un diseño que todavía no está hecho se vea como el de fábrica.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, c, e
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'portal-estilos-'))
  const outfile = path.join(dir, 'm.mjs')
  await build({ stdin: { contents: `export * as c from '~/portal/colores'; export * as e from '~/portal/estilos'`, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, logLevel: 'error' })
  ;({ c, e } = await import(pathToFileURL(outfile).href))
})
after(() => rm(dir, { recursive: true, force: true }))

const TEMAS = ['light', 'dark']

test('cualquier color queda legible, de día y de noche', () => {
  const peor = { letra: 99, sobre: 99, tinta: 99, aro: 99 }
  for (let r = 0; r <= 255; r += 15)
    for (let g = 0; g <= 255; g += 15)
      for (let b = 0; b <= 255; b += 15)
        for (const t of TEMAS) {
          const x = c.coloresDe(`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`, t)
          for (const f of [x.papel, c.PAPEL_CREMA[t], ...(t === 'dark' ? [c.PAPEL_NOCHE] : []), x.de, x.a]) {
            peor.aro = Math.min(peor.aro, c.contraste(x.filo, f))
            peor.letra = Math.min(peor.letra, c.contraste(x.letra, f))
            peor.tinta = Math.min(peor.tinta, c.contraste(c.TINTA[t], f))
          }
          peor.sobre = Math.min(peor.sobre, c.contraste(x.sobrePunto, x.punto))
        }
  assert.ok(peor.letra >= 4.5 && peor.sobre >= 4.5 && peor.tinta >= 4.5 && peor.aro >= 3, JSON.stringify(peor))
})

test('de fábrica es el aprobado y no trae cambios', () => {
  const x = e.estiloDe(e.GUARDADO_DE_FABRICA)
  assert.equal(x.diseno, 'color')
  assert.equal(x.letra, 'limpia')
  assert.equal(x.color.de, 'secciones')
  assert.equal(x.ve.fotos, false)
  assert.ok(!e.estaCambiado(e.GUARDADO_DE_FABRICA))
})

test('cambiar y regresar no deja rastro', () => {
  let g = e.cambiarEstilo(e.GUARDADO_DE_FABRICA, 'forma', 'recta')
  assert.equal(e.estiloDe(g).forma, 'recta')
  g = e.cambiarVe(g, 'precios', false)
  assert.equal(e.estiloDe(g).ve.precios, false)
  assert.equal(e.estiloDe(g).ve.marcas, true)
  g = e.cambiarVe(e.cambiarEstilo(g, 'forma', 'redonda'), 'precios', true)
  assert.deepEqual(g, e.GUARDADO_DE_FABRICA)
})

test('probar otro diseño conserva lo del negocio y suelta lo del diseño', () => {
  let g = e.cambiarEstilo(e.cambiarEstilo(e.GUARDADO_DE_FABRICA, 'saludo', 'Hola'), 'letra', 'cercana')
  g = e.cambiarDiseno(e.cambiarVe(g, 'precios', false), 'impresa')
  const x = e.estiloDe(g)
  assert.equal(x.saludo, 'Hola')
  assert.equal(x.letra, 'clasica')
  assert.equal(x.ve.precios, false)
})

test('lo que no se entiende se ignora', () => {
  for (const x of [null, 3, 'a', [], { diseno: 'toString' }, { diseno: '__proto__', cambios: [] }]) assert.deepEqual(e.leerEstilo(x), e.GUARDADO_DE_FABRICA)
  const g = e.leerEstilo({ diseno: 'barra', cambios: { color: { de: 'suyo', hex: 'red;}' }, letra: 'constructor', forma: 'recta', portada: 'javascript:alert(1)', saludo: 'x'.repeat(400), ve: { precios: 'no', fotos: true }, otra: 1 } })
  assert.deepEqual(Object.keys(g.cambios).sort(), ['forma', 'saludo', 've'])
  assert.equal(g.cambios.saludo.length, 120)
  assert.deepEqual(g.cambios.ve, { fotos: true })
  assert.equal(e.leerEstilo({ cambios: { portada: '//otro.sitio/x.webp' } }).cambios.portada, undefined)
})

test('la carta nunca queda vacía y una sección nueva siempre sale', () => {
  assert.deepEqual(e.seccionesDe({ orden: ['b', 'zz'], fuera: [] }, ['a', 'b', 'c']), ['b', 'a', 'c'])
  assert.deepEqual(e.seccionesDe({ orden: [], fuera: ['a', 'b'] }, ['a', 'b']), ['a', 'b'])
})

test('los cuatro diseños dan todas sus variables', () => {
  for (const d of e.ORDEN_DISENOS) {
    const v = e.varsDeEstilo(e.estiloDe({ diseno: d, cambios: {} }), 'light', '#2f5bff')
    assert.ok(Object.values(v).every(Boolean))
    assert.ok(e.LETRAS[e.DISENOS[d].estilo.letra].archivos.length <= 2)
  }
})

test('el color de una sección pasa por lo mismo', () => {
  for (const h of ['#ffff00', '#ffffff', '#000000', '#7f7f7f', '#c0ffc0'])
    for (const t of TEMAS) {
      const v = c.varsDeSeccion(h, t)
      assert.ok(c.contraste(v['--p-filo'], v['--a-cat-a']) >= 3)
      assert.ok(c.contraste(v['--p-sobre-punto'], v['--a-cat-punto']) >= 4.5)
      assert.ok(c.contraste(v['--p-letra'], v['--a-cat-a']) >= 4.5)
    }
})

test('un amarillo sigue amarillo', () => {
  const x = c.coloresDe('#ffc21a', 'light')
  assert.equal(x.punto, '#ffc21a')
  assert.equal(x.sobrePunto, '#15161c')
  assert.notEqual(x.filo, x.punto)
})

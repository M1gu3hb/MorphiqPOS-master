// LA IMAGEN FIJA DE CADA PIEZA EN 3D (ui/quieta.ts): que estén todas, que pesen poco y que caigan donde va a dibujar la viva.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const { outputFiles } = await build({
  stdin: { contents: `export * from '~/ui/quieta'; export { QUIETAS } from '~/maqueta/quietas-sitios'; export { TONOS_MAQUETA } from '~/tokens'; export { CAJAS_DE_FABRICA } from '~/data/cajas'; export { DE_FABRICA } from '~/data/estaciones'`, resolveDir: path.join(RAIZ, 'src'), loader: 'ts' },
  bundle: true, format: 'esm', write: false, platform: 'node', tsconfig: path.join(RAIZ, 'tsconfig.json'),
  banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)})` },
})
const q = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const lienzo = (w, h, css = {}, hueco = w) => ({ lienzo: null, w, h, suyo: Math.min(w, hueco) - (parseFloat(css['--sangra']) || 0), de: (cual) => css[cual] ?? '' })
const sinNada = () => ''
const casi = (a, b, holgura = 0.6) => assert.ok(Math.abs(a - b) <= holgura, `${a} y no ${b}`)

test('cada pieza tiene su foto de día y de noche, y ninguna pesa más de 60 KB', () => {
  const cuales = [...Object.keys(q.TONOS_MAQUETA).flatMap((p) => [`fachada-${p}`, `telefono-${p}`, `telefono-${p}-solo`]), ...[1, 2, 3, 4].flatMap((n) => [`cajas-${n}`, `pase-${n}`, `pase-${n}-cerca`]), 'pase-3-carta', 'pase-3-carta-cerca', ...['cuenta', 'bascula', 'campana', 'archivo'].flatMap((x) => ['larga', 'pie', 'cerca'].map((f) => `${x}-${f}`))]
  assert.deepEqual(Object.keys(q.QUIETAS).sort(), cuales.sort())
  for (const cual of cuales) for (const luz of ['dia', 'noche']) {
    const donde = path.join(RAIZ, 'assets/quietas', `${cual}-${luz}.webp`)
    assert.ok(existsSync(donde), donde)
    assert.ok(statSync(donde).size < 60 * 1024, `${cual}-${luz} pesa ${Math.round(statSync(donde).size / 1024)} KB`)
  }
})

test('en la mesa, la foto cae donde mira la cámara: lo que tapa el texto y lo que se corre, contados', () => {
  // Ventas a 1440 × 900: un lienzo de 1003 × 904 con 210 tapados y 30 corridos.
  const { x, y, u } = q.enLaMesa('cuenta').donde(lienzo(1003, 904, { '--ver': 'larga', '--sangra': '210px', '--corre': '30px' }))
  casi(x, 210 + 30 + 793 / 2)
  casi(y, 452)
  casi(u, 793 / 0.98)
})

test('un lienzo más ancho que su hueco no agranda la pieza', () => {
  const css = { '--sangra': '190px', '--corre': '34px' }
  assert.deepEqual(q.deCajas(4).donde(lienzo(1003, 904, css)), q.deCajas(4).donde(lienzo(1400, 904, css, 1003)))
})

test('en el teléfono, Estaciones lleva la foto de su primer carril, de cerca', () => {
  const pase = q.dePase(3, true)
  assert.equal(pase.foto(lienzo(816, 410).de), 'pase-3-carta')
  assert.equal(pase.foto(lienzo(390, 342, { '--de-cerca': '1' }).de), 'pase-3-carta-cerca')
  casi(pase.donde(lienzo(390, 342, { '--de-cerca': '1' })).u, 342 / 5.9)
})

test('de fábrica, Estaciones lleva sus platillos; con la carta del negocio, los carriles solos', () => {
  assert.equal(q.dePaseDe(q.DE_FABRICA).foto(sinNada), 'pase-3-carta')
  assert.equal(q.dePaseDe({ estaciones: q.DE_FABRICA.estaciones, partes: [] }).foto(sinNada), 'pase-3')
  assert.equal(q.dePaseDe({ estaciones: Array(6).fill(q.DE_FABRICA.estaciones[0]) }), null, 'con seis no hay foto: llega cuando se arma, como hoy')
})

test('con más cajas de las que hay en foto, la de más', () => {
  assert.equal(q.deCajas(9).foto(sinNada), 'cajas-4')
  assert.equal(q.deCajas(0).foto(sinNada), 'cajas-1')
})

test('la foto se ve desde que se pone: cada pantalla esconde su lienzo hasta que está listo, y ésta no puede quedar escondida', () => {
  const css = readFileSync(path.join(RAIZ, 'src/styles/partes/paso.css'), 'utf8')
  assert.match(css, /:root canvas\[data-quieta\]\[data-quieta\] \{\s*opacity: 1;/)
})

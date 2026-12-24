// Las letras chicas se leen sobre las tarjetas de cristal de las seis paletas. De día se pide 6:1 y no 4.5:1, porque hay
// letras fuera de las tarjetas, donde el fondo es más vivo. Y la entrada con PIN conserva las suyas.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const { outputFiles } = await build({ entryPoints: [path.join(SRC, 'tokens.ts')], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': SRC }, logLevel: 'silent' })
const { PALETAS, PALETA_IDS, TEMAS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const luz = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0)
const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** Lo que se ve de una mancha del fondo debajo del cristal de una tarjeta. */
const bajoCristal = (mancha, cristal) => {
  const [r, g, b, alfa] = cristal.match(/[\d.]+/g).map(Number)
  return rgb(mancha).map((v, i) => v * (1 - alfa) + [r, g, b][i] * alfa)
}

const MINIMO = { light: 6, dark: 4.5 }

for (const tema of ['light', 'dark'])
  test(`las letras chicas se leen en las seis paletas (${tema === 'light' ? 'día' : 'noche'})`, () => {
    assert.equal(PALETA_IDS.length, 6)
    for (const id of PALETA_IDS)
      for (const mancha of PALETAS[id][tema].malla)
        for (const tinta of ['tinta-suave', 'tinta-tenue']) {
          const c = contraste(rgb(TEMAS[tema][tinta]), bajoCristal(mancha, TEMAS[tema].cristal))
          assert.ok(c >= MINIMO[tema], `${id}, ${mancha}, ${tinta}: ${c.toFixed(2)}`)
        }
  })

test('la entrada con PIN conserva el gris de sus letras, también en su teclado', async () => {
  assert.deepEqual([TEMAS.light['puerta-suave'], TEMAS.light['puerta-tenue']], ['#4b4f5e', '#4e515c'])
  assert.deepEqual([TEMAS.dark['puerta-suave'], TEMAS.dark['puerta-tenue']], ['#c2b3a7', '#bfb5ac'])
  const puerta = (await readFile(path.join(SRC, 'styles/partes/entrada.css'), 'utf8')).match(/^\.a-puerta \{[^}]+\}/m)[0]
  for (const k of ['suave', 'tenue']) for (const v of [`--a-tinta-${k}`, `--a-mat-tinta-${k}-base`]) assert.ok(puerta.includes(`${v}: var(--a-puerta-${k});`), v)
})

test('sin tarjeta debajo, las pestañas claras se leen sobre la mancha más viva de cada paleta', () => {
  const tinta = rgb(TEMAS.light['tinta-suave'])
  let sinCarril = 99
  for (const id of PALETA_IDS)
    for (const mancha of PALETAS[id].light.malla) {
      const c = contraste(tinta, bajoCristal(mancha, TEMAS.light['riel-claro']))
      assert.ok(c >= 4.5, `${id}, ${mancha}: ${c.toFixed(2)}`)
      sinCarril = Math.min(sinCarril, contraste(tinta, bajoCristal(mancha, TEMAS.light['cristal-hundido'])))
    }
  // Si algún día el carril de color también se leyera, esta opción sobra.
  assert.ok(sinCarril < 4.5, sinCarril.toFixed(2))
})

test('las pestañas vienen claras de fábrica y las de color se pueden elegir', async () => {
  const lee = (f) => readFile(path.join(SRC, f), 'utf8')
  const [prefs, css, head] = await Promise.all([lee('site/prefs.ts'), lee('styles/app.css'), lee('../assets/head.js')])
  const fabrica = prefs.slice(prefs.indexOf('export const PERSONAL_DEF'))
  assert.match(fabrica.slice(0, fabrica.indexOf('\n})')), /\n {2}pestanas: 'claras',/)
  assert.ok(prefs.includes("['data-pestanas', e.pestanas]"))
  assert.ok(head.includes("d2.setAttribute('data-pestanas', uno(o.pestanas, ['claras', 'color'], 'claras'))"))
  const regla = css.match(/:root\[data-theme='light'\]:not\(\[data-pestanas='color'\]\) \.a-suelta \.a-segmentado \{[^}]+\}/)
  assert.ok(regla?.[0].includes('background: var(--a-riel-claro);'))
  // Sólo pinta el carril: la lente que se desliza es del kit y no se toca.
  assert.ok(!/transition|animation|transform/.test(regla[0]))
})

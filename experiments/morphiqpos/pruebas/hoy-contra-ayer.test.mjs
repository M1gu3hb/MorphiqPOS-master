// «Hoy» y «Ayer» van escritos junto a su línea. Ya tarde y con ventas parecidas caían en el mismo sitio, y en el teléfono no se
// leía ninguno. Y lo acumulado se dibuja como es: no baja. Corre con `npm test`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada),
  apply: () => nada,
  construct: () => nada,
  set: () => true,
})
let m
before(async () => {
  Object.assign(globalThis, { document: nada, window: globalThis, location: { pathname: '/', search: '', hash: '', href: 'https://negocio.test/' }, history: nada, matchMedia: () => nada, addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {} }
  const contents = `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import { LineaAyer } from '~/ui/graficas2'
    export const dibuja = (p) => renderToStaticMarkup(createElement(LineaAyer, p))`
  // Se arma en memoria: no deja archivos que limpiar.
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: SRC, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') },
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
    banner: { js: "import { createRequire as crear } from 'node:module'; const require = crear(process.cwd() + '/');" },
    logLevel: 'silent',
  })
  m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
})

/** La caja de cada nombre en una gráfica de este ancho: letra de 12 px, renglón de 18. */
function cajas(hoy, ayer, ancho) {
  const puntos = (ys) => ys.map((y, i) => ({ x: 9 + i, y }))
  const html = m.dibuja({ hoy: puntos(hoy), ayer: puntos(ayer), ticksX: [9], ticksY: [0], formato: (v) => `$${v.toLocaleString('es-MX')}`, etiqueta: 'Hoy contra ayer' })
  const alto = (ancho * 200) / 520
  const letreros = html.matchAll(/style="left:([\d.]+)%;top:([\d.]+)%;translate:calc\(-100% - (\d+)px\) calc\(-(\d)00% - (\d+)px\)"[^>]*>(.*?)<\/span>/g)
  return [...letreros].map(([, x, y, dx, renglones, dy, dice]) => {
    const texto = dice.replaceAll('<!-- -->', '')
    const [der, arriba] = [(x / 100) * ancho - dx, (y / 100) * alto - renglones * 18 - dy]
    return { texto, izq: der - texto.length * 6.8, der, arriba, abajo: arriba + 18 }
  })
}
const seEnciman = ([a, b]) => a.izq < b.der && a.der > b.izq && a.arriba < b.abajo && a.abajo > b.arriba

const AYER = [0, 0, 0, 0, 0, 0, 700, 700, 1_150, 1_150, 2_109, 2_109, 2_109, 2_109]
test('de noche y con ventas parecidas, «Hoy» y «Ayer» se leen los dos en el teléfono', () => {
  for (const va of [1_200, 1_600, 1_850, 2_000, 2_109, 2_161, 2_300, 2_900])
    for (const hora of [10, 11, 12, 13, 14]) {
      const hoy = Array.from({ length: hora }, (_, i) => Math.round((va * i) / (hora - 1)))
      const dos = cajas(hoy, AYER, 282)
      assert.deepEqual(dos.map((x) => x.texto.split(' ')[0]), ['Hoy', 'Ayer'])
      assert.ok(!seEnciman(dos), `con ${va} en el punto ${hora}: ${JSON.stringify(dos)}`)
    }
})

test('a medio día, «Hoy» sigue junto a su punto', () => {
  const [hoy] = cajas([0, 0, 0, 200, 600], AYER, 282)
  assert.ok(hoy.der < 282 * 0.35)
})

test('lo acumulado nunca baja ni regresa: la curva no se pasa de sus puntos', () => {
  const ayer = AYER.map((y, i) => ({ x: 9 + i, y }))
  // Nada hasta las 18, y a las 21:01 van tres ventas: el último punto cae casi encima del anterior.
  const hoy = [...[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1_040, 1_455, 1_455].map((y, i) => ({ x: 9 + i, y })), { x: 21.02, y: 2_161 }]
  const html = m.dibuja({ hoy, ayer, ticksX: [9], ticksY: [0], formato: String, etiqueta: 'Hoy contra ayer' })
  const lineas = [...html.matchAll(/<path\b[^>]*>/g)].map(([p]) => p).filter((p) => /g-trazo|g-fantasma/.test(p))
  assert.equal(lineas.length, 2)
  for (const linea of lineas) {
    const puntos = / d="([^"]+)"/.exec(linea)[1].match(/-?[\d.]+,-?[\d.]+/g).map((p) => p.split(',').map(Number))
    assert.ok(puntos.length > 30)
    // La línea como se dibuja, no sus puntos de control: cada tramo, en veinte pasos.
    let antes = puntos[0]
    for (let i = 1; i < puntos.length; i += 3) {
      const tramo = [puntos[i - 1], ...puntos.slice(i, i + 3)]
      for (let k = 1; k <= 20; k++) {
        const [x, y] = [0, 1].map((eje) => tramo.reduce((t, p, n) => t + [1, 3, 3, 1][n] * (1 - k / 20) ** (3 - n) * (k / 20) ** n * p[eje], 0))
        assert.ok(x >= antes[0] - 0.01, `regresa de ${antes} a ${x},${y}`)
        assert.ok(y <= antes[1] + 0.01, `baja de ${antes} a ${x},${y}`)
        antes = [x, y]
      }
    }
  }
})

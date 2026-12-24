// P28: las llaves de las mesas, que el código se lea con cualquier forma y color, y lo que cabe en una hoja y en la repisa. Sin
// navegador: el código se pinta en un lienzo de mentiras y lo lee el mismo lector de siempre. Corre con `npm test`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import lector from 'jsqr'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const jsQR = lector.default ?? lector
const contents = `export * from '~/data/codigos'; export * from '~/data/llaves'; export * from '~/data/color-codigo'; export { repisaPara } from '~/maqueta/acrilicos'`
const { outputFiles } = await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' } })
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

/** Sólo sabe lo que usa `pintaCodigo`: puntos, cuadros con esquinas y rellenos. */
function lienzo(lado) {
  const px = new Uint8ClampedArray(lado * lado * 4).fill(255)
  let formas = []
  const llena = (fs, color, par = false) => {
    const tinta = [1, 3, 5].map((i) => parseInt((color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join('')}` : color).slice(i, i + 2), 16))
    const desde = (k) => Math.max(0, Math.floor(Math.min(...fs.map((f) => f.caja[k]))))
    const hasta = (k) => Math.min(lado, Math.ceil(Math.max(...fs.map((f) => f.caja[k]))))
    for (let y = desde(1); y < hasta(3); y++)
      for (let x = desde(0); x < hasta(2); x++) {
        const n = fs.filter((f) => f.en(x + 0.5, y + 0.5)).length
        if (par ? n % 2 : n) px.set([...tinta, 255], (y * lado + x) * 4)
      }
  }
  const c = {
    fillStyle: '#000000',
    beginPath: () => void (formas = []),
    arc: (cx, cy, r) => void formas.push({ caja: [cx - r, cy - r, cx + r, cy + r], en: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r }),
    roundRect: (x0, y0, w, h, radios) => {
      const [tl, tr, br, bl] = typeof radios === 'number' ? [radios, radios, radios, radios] : radios
      formas.push({
        caja: [x0, y0, x0 + w, y0 + h],
        en: (x, y) => {
          if (x < x0 || x > x0 + w || y < y0 || y > y0 + h) return false
          const [izq, arr] = [x < x0 + w / 2, y < y0 + h / 2]
          const r = arr ? (izq ? tl : tr) : izq ? bl : br
          const [dx, dy] = [izq ? x0 + r - x : x - (x0 + w - r), arr ? y0 + r - y : y - (y0 + h - r)]
          return dx <= 0 || dy <= 0 || dx * dx + dy * dy <= r * r
        },
      })
    },
    fillRect: (x0, y0, w, h) => llena([{ caja: [x0, y0, x0 + w, y0 + h], en: (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h }], c.fillStyle),
    fill: (regla) => llena(formas, c.fillStyle, regla === 'evenodd'),
    fillText: () => {},
  }
  return { px, c }
}
const ORILLA = 20
const lee = (llave, d, lado) => {
  const total = lado + ORILLA * 2
  const { px, c } = lienzo(total)
  m.pintaCodigo(c, ORILLA, ORILLA, lado, llave, d, 'T')
  return jsQR(px, total, total)?.data
}

test('la llave no dice el número de la mesa y no se repite', () => {
  const llaves = new Set(Array.from({ length: 5000 }, m.llaveNueva))
  assert.equal(llaves.size, 5000)
  for (const k of llaves) assert.ok(m.esLlave(k) && /^[a-hjkmnp-z2-9]{14}$/.test(k), k)
})

test('cualquier color que se elija queda legible sobre papel blanco', () => {
  const canal = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  for (let r = 0; r < 256; r += 51)
    for (let g = 0; g < 256; g += 51)
      for (let b = 0; b < 256; b += 51) {
        const h = m.colorQueSeLee(`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`)
        const [x, y, z] = [1, 3, 5].map((i) => canal(parseInt(h.slice(i, i + 2), 16) / 255))
        assert.ok(1.05 / (0.2126 * x + 0.7152 * y + 0.0722 * z + 0.05) >= 5.4, h)
      }
  assert.equal(m.seOscurece('#15141d'), false)
  assert.equal(m.seOscurece('#ffc21a'), true)
})

test('las cuatro formas se leen y mandan a su mesa, con el color más claro que se permite', () => {
  for (const punto of ['cuadro', 'redondo'])
    for (const logo of [false, true]) {
      const llave = m.llaveNueva()
      assert.equal(lee(llave, { ...m.DISENO_CODIGO, punto, logo, color: '#ffc21a' }, 200), m.direccionDeLlave(llave), `${punto}, ${logo ? 'con' : 'sin'} inicial`)
    }
})

test('en cada medida cabe por lo menos uno por hoja carta, y las hojas alcanzan', () => {
  for (const mide of m.MEDIDAS) {
    assert.ok(m.porHoja(mide) >= 1)
    assert.ok(m.hojasPara(22, mide) * m.porHoja(mide) >= 22)
  }
})

test('en la repisa cabe cualquier cantidad de mesas y ninguna se encima', () => {
  for (const n of [1, 2, 7, 22, 48, 90]) {
    const r = m.repisaPara(n)
    const l = Array.from({ length: n }, (_, i) => r.lugar(i))
    for (const a of l) assert.ok(Math.abs(a.x) + 0.82 * a.talla <= 4.45, `${n}: ${a.x}`)
    for (let i = 1; i < n; i++) if (l[i].y === l[i - 1].y) assert.ok(l[i].x - l[i - 1].x >= 1.64 * r.talla)
  }
})

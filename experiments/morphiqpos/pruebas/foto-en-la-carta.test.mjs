// La foto en la carta (P32): se elige una vez para todo el negocio, la muestra abre con foto y un negocio nuevo, sin ella.
// Sin foto, la tarjeta no lleva nada de esto. Corre con `npm test`.
import assert from 'node:assert/strict'
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { setTimeout as espera } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const FOTOS = path.join(AQUI, '..', 'assets', 'platillos')
const CLAVE = 'morphiqpos-negocio'
/** Lo que tarda en guardarse solo, con aire. */
const GUARDA = 520
const disco = new Map()
let dir, m, motor

const arma = async (nombre, conMotor) => {
  const contents = `export { leerNegocio, negocio, ponerNegocio, NEGOCIO_DE_FABRICA } from '~/data/negocio'; export { cambiarNegocio, comoEsta, deshacerNegocio } from '~/site/negocio-vivo'; export { CARTA_INICIAL } from '~/data/menu'; export { fotoDe } from '~/portal/datos/fotos'; import { adelantaFotos, llevaSombra, modoFoto, PlatilloFoto } from '~/ui/platillo-foto'; export { adelantaFotos, llevaSombra, modoFoto }; import { renderToStaticMarkup } from 'react-dom/server'; import { createElement } from 'react'; export const pinta = (id, modo) => renderToStaticMarkup(createElement(PlatilloFoto, { id, modo, tallas: '17rem' }))`
  const outfile = path.join(dir, `${nombre}.mjs`)
  await build({ stdin: { contents, resolveDir: SRC, loader: 'tsx' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl' }, define: { __MOTOR__: String(conMotor) }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, logLevel: 'silent' })
  return import(pathToFileURL(outfile).href)
}
before(async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => disco.get(k) ?? null, removeItem: (k) => void disco.delete(k), setItem: (k, v) => void disco.set(k, v) } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'foto-'))
  m = await arma('muestra', false)
  motor = await arma('motor', true)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => m.ponerNegocio(m.NEGOCIO_DE_FABRICA))

test('la muestra abre con foto; un negocio de verdad empieza sin ella', () => {
  assert.equal(m.NEGOCIO_DE_FABRICA.fotos, 'foto')
  assert.equal(motor.NEGOCIO_DE_FABRICA.fotos, 'sin')
})
test('el negocio que ya era suyo antes de que hubiera fotos se queda sin foto', () => {
  assert.equal(m.leerNegocio({ nombre: 'Fonda Maíz', propio: true }).fotos, 'sin')
  assert.equal(m.leerNegocio({ nombre: 'Fonda Maíz', propio: true, fotos: 'mancha' }).fotos, 'mancha')
})
test('una elección que no existe vuelve a la de fábrica', () => {
  assert.equal(m.leerNegocio({ fotos: 'video' }).fotos, 'foto')
  assert.equal(m.leerNegocio({ fotos: 'video', propio: true }).fotos, 'sin')
})
test('se guarda con las demás preferencias del negocio, no lo hace suyo y se deshace', async () => {
  const antes = m.comoEsta()
  m.cambiarNegocio({ fotos: 'mancha' })
  assert.equal(m.negocio().fotos, 'mancha')
  assert.equal(m.negocio().propio, false)
  await espera(GUARDA)
  assert.equal(JSON.parse(disco.get(CLAVE)).fotos, 'mancha')
  m.deshacerNegocio(antes, ['fotos'])
  assert.equal(m.negocio().fotos, 'foto')
})
test('sin foto, o en un platillo que no tiene, la tarjeta es la de siempre', () => {
  assert.equal(m.modoFoto('queso', 'sin'), undefined)
  assert.equal(m.modoFoto('betabel', 'foto'), undefined)
  assert.equal(m.pinta('betabel', 'foto'), '')
  assert.equal(m.modoFoto('queso', 'foto'), 'foto')
  assert.equal(m.modoFoto('queso', 'mancha'), 'mancha')
})
test('con foto va la foto sobre su mancha; con desenfoque, sólo la mancha', () => {
  const foto = m.pinta('queso', 'foto')
  assert.match(foto, /<img [^>]*srcSet="[^"]*queso-480\.webp 480w, [^"]*queso-800\.webp 800w"/)
  assert.match(foto, /queso-dia\.webp/)
  assert.match(foto, /queso-noche\.webp/)
  const mancha = m.pinta('queso', 'mancha')
  assert.doesNotMatch(mancha, /<img/)
  assert.match(mancha, /queso-dia\.webp/)
})
test('las fotos se piden antes de abrir la pantalla: la tarjeta sale con la suya puesta, y sin fotos no se baja nada', async () => {
  const pedidas = []
  globalThis.document = { documentElement: { dataset: { theme: 'light' } } }
  globalThis.Image = class {
    set src(u) {
      pedidas.push(path.basename(u))
    }
    decode = () => Promise.resolve()
  }
  try {
    m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, fotos: 'sin' })
    m.adelantaFotos(['queso'], '17rem')
    assert.deepEqual(pedidas, [])
    m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, fotos: 'mancha' })
    m.adelantaFotos(['sopa'], '17rem')
    assert.deepEqual(pedidas.splice(0), ['sopa-dia.webp'], 'sólo sus colores: la foto no se baja')
    m.ponerNegocio(m.NEGOCIO_DE_FABRICA)
    assert.doesNotMatch(m.pinta('guacamole', 'foto'), /data-lista/)
    m.adelantaFotos(['guacamole', 'no-tiene'], '17rem')
    assert.deepEqual(pedidas, ['guacamole-dia.webp', 'guacamole-480.webp'])
    await espera(0)
    assert.match(m.pinta('guacamole', 'foto'), /data-lista/)
  } finally {
    delete globalThis.document
    delete globalThis.Image
  }
})
test('la sombra del que no tiene foto sólo existe con foto, y no se pone en el ::after de la tarjeta', async () => {
  assert.deepEqual(['foto', 'mancha', 'sin'].map(m.llevaSombra), [true, false, false])
  // Ahí vive el anillo del borde, con su máscara (partes/materiales.css): lo que se ponga no llega detrás del texto.
  const css = (await readFile(path.join(SRC, 'styles', 'partes', 'fotos.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(css, /\.a-platillo::?after/)
  assert.match(css, /\.a-platillo > \.a-foto-sombra/)
})
test('cada foto tiene sus cuatro archivos, su platillo en la carta y su crédito en docs/FOTOS.md', async () => {
  const doc = await readFile(path.join(AQUI, '..', '..', '..', 'docs', 'FOTOS.md'), 'utf8')
  const ids = [...new Set((await readdir(FOTOS)).map((f) => f.replace(/-(480|800|dia|noche)\.webp$/, '')))]
  assert.ok(ids.length > 0)
  for (const id of ids) {
    const f = m.fotoDe(id)
    assert.ok(f, `${id} tiene archivos y no crédito`)
    assert.ok(m.CARTA_INICIAL.some((p) => p.id === id), `${id} no está en la carta`)
    for (const cual of [f.chica, f.grande, f.dia, f.noche]) await access(path.join(FOTOS, path.basename(cual)))
    assert.ok(doc.includes(f.credito.autor) && doc.includes(f.credito.licencia) && doc.includes(f.credito.fuente), `falta el crédito de ${id}`)
  }
})

// La página pública no carga el punto de venta: trae su propia copia, corta, del salón de ejemplo. Aquí se cuida que no se separen, y
// que en lo que se manda al público no viaje quién atiende, cuánto llevan ni quién reservó.
import assert from 'node:assert/strict'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

import { trae } from './reservas-linea-comun.mjs'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
/** `m`: lo de Mesas. `p`: lo de la página. */
let m, p, tiran
before(async () => {
  const [a, b] = [await trae(['data/mapa', 'data/salon']), await trae(['reservar/datos/plano', 'reservar/datos/salon-de-muestra'])]
  ;[m, p, tiran] = [a.m, b.m, [a.tira, b.tira]]
})
after(() => Promise.all((tiran ?? []).map((f) => f())))

const disco = (x) => ({ getItem: (k) => x[k] ?? null })

test('el mapa y la gente de ejemplo son los de Mesas', () => {
  const mapa = ({ pestanas, secciones, mesas }) => ({ pestanas, secciones, mesas: mesas.map(({ id, n, zona, forma, sillas, x, y, w, h }) => ({ id, n, zona, forma, sillas, x, y, w, h })) })
  assert.deepEqual(mapa(p.MAPA_DE_MUESTRA), mapa(m.MAPA_DE_SIEMPRE))
  const piso = (mesas) => mesas.filter((x) => x.estado !== 'libre').map(({ n, estado, minutos, comensales, reserva }) => ({ n, estado, minutos, comensales, ...(reserva && { reserva: { hora: reserva.hora, personas: reserva.personas } }) }))
  assert.deepEqual(piso(p.PISO_DE_MUESTRA), piso(m.SALON_INICIAL))
})

test('cada sección queda en el mismo lugar que en Mesas, con uno o varios pisos', () => {
  const s = (id, mas) => ({ id, nombre: id, pestana: 'p1', ...mas })
  const varias = [[s('a')], [s('a'), s('b')], [s('a'), s('b'), s('c')], [s('a'), s('x', { barra: true })], [s('a'), s('b'), s('c'), s('x', { barra: true, fondo: 14 })], [s('x', { barra: true })], []]
  for (const secciones of varias) for (const alto of [62, 40, 88]) assert.deepEqual(p.regiones(secciones, alto), m.lugares(secciones, alto), JSON.stringify([secciones, alto]))
})

test('lee el mapa que guardó el punto de venta, y si no se entiende usa el de ejemplo', () => {
  const suyo = { ...m.MAPA_DE_SIEMPRE, mesas: m.MAPA_DE_SIEMPRE.mesas.slice(0, 3) }
  assert.deepEqual(p.planoDe(p.mapaDe(disco({ 'morphiqpos-mapa': JSON.stringify(suyo) }))), p.planoDe(suyo))
  for (const mal of ['{', '3', '{}', '{"mesas":[{}],"secciones":[],"pestanas":[]}']) assert.equal(p.mapaDe(disco({ 'morphiqpos-mapa': mal })), p.MAPA_DE_MUESTRA)
})

test('en lo que baja el público no va nada del punto de venta', async () => {
  const { metafile, outputFiles } = await build({
    entryPoints: [path.join(SRC, 'reservar/pagina.tsx')], bundle: true, format: 'esm', write: false, metafile: true, minify: true, treeShaking: true, outfile: 'r.js', jsx: 'automatic', logLevel: 'error',
    alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') }, define: { __MOTOR__: 'false', __LOGOS__: '[]', 'process.env.NODE_ENV': '"production"' }, loader: { '.png': 'empty', '.webp': 'empty', '.css': 'empty', '.glb': 'empty', '.woff2': 'empty' },
  })
  const js = Object.entries(metafile.outputs).find(([k]) => k.endsWith('.js'))[1]
  const suyas = Object.entries(js.inputs).filter(([, x]) => x.bytesInOutput > 0).map(([k]) => k.replaceAll('\\', '/'))
  assert.deepEqual(suyas.filter((k) => /src\/(data\/(salon|mapa|restaurante|personal)|site\/(sesion|datos\/(memoria|servidor|estado)|libro))/.test(k)), [])
  const texto = outputFiles.find((f) => f.path.endsWith('.js')).text
  for (const palabra of ['Itzel', 'Familia Robles', 'propina']) assert.ok(!texto.includes(palabra), palabra)
})

// LOS SONIDOS DE LANZAMIENTO, MEDIDOS (P11). Nadie los oye aquí: se rinden y se miden contra lo acordado
// (sonidos-acordados.json). Falla el que cambie de duración, de golpe, de fuerza o de brillo, y el que en un momento suene más
// fuerte o más bajo que en las otras familias. `npm test`; `ACORDAR=1` vuelve a escribir lo acordado, después de oírlos.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { ponerAudio } from './audio-sin-navegador.mjs'
import { medir } from './mide-sonido.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const ACORDADOS = path.join(AQUI, 'sonidos-acordados.json')
/** Lo que suena cien veces al día, y los hitos: lo único que puede llevar golpe grave o subida. */
const DE_CADA_RATO = ['toque', 'tecla', 'borrar', 'cantidad', 'paso', 'opcion', 'pin', 'abrir', 'cerrar']
const PESADOS = ['golpeGrave', 'golpeFinal', 'iman', 'subida', 'marea', 'despegue', 'cobrado', 'cierre', 'apertura', 'latigazoLargo']
const callar = { name: 'callar', setup(b) {
  b.onResolve({ filter: /^react$|^\.\/(fondo\/reaccion|sonido\/gestor|sonido\/tacto)$/ }, ({ path: p }) => ({ path: p, namespace: 'callar' }))
  b.onLoad({ filter: /.*/, namespace: 'callar' }, () => ({ contents: 'export const useCallback = 0, useEffect = 0, useRef = 0, reaccionar = () => {}, sonar = () => {}, vibrar = () => {}' }))
} }

let dir, m, de
const medidas = new Map()
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'lanzamiento-'))
  const contents = `export { MOMENTOS, MOMENTO_IDS } from '~/momentos'; export * from '~/sonido/biblioteca'; export { sonidoDe } from '~/sonido/mapa'; export { renderSound } from '~/sonido/sound-lab/react-bits-sound'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, plugins: [callar], logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  ponerAudio()
  de = JSON.parse(await readFile(ACORDADOS, 'utf8'))
})
after(() => rm(dir, { recursive: true, force: true }))

/** Como sale por la bocina: rendido, con su afinado y sin la variación de cada toque. */
async function mide(receta, { volume = 0, variation: _, ...afinado } = {}) {
  const clave = receta + JSON.stringify(afinado)
  if (!medidas.has(clave)) {
    const b = await m.renderSound(await m.receta(receta), afinado, {})
    medidas.set(clave, medir({ canales: [0, 1].map((c) => b.getChannelData(c)), rate: b.sampleRate }))
  }
  const x = medidas.get(clave)
  return { ...x, pico: x.pico + volume, sonoridad: x.sonoridad + volume, chica: x.chica + volume }
}
const redondo = ({ dura, sube, pico, sonoridad, chica, brillo }) => ({ dura, sube, pico: +pico.toFixed(1), sonoridad: +sonoridad.toFixed(1), chica: +chica.toFixed(1), brillo })

test('cada sonido mide lo acordado: duración, golpe, pico, fuerza y brillo', async () => {
  const hoy = {}
  for (const r of m.ESTANTES.lanzamiento) hoy[r] = redondo(await mide(r))
  if (process.env.ACORDAR) await writeFile(ACORDADOS, `${JSON.stringify((de = { ...de, sonidos: hoy }), null, 1).replace(/\n {3}| *\n {2}(?=\})/g, ' ')}\n`)
  assert.deepEqual(Object.keys(hoy).sort(), Object.keys(de.sonidos).sort())
  for (const [r, x] of Object.entries(hoy)) {
    const va = de.sonidos[r]
    const cerca = (que, margen) => assert.ok(Math.abs(x[que] - va[que]) <= margen, `${r}: ${que} ${x[que]}, y se acordó ${va[que]}`)
    cerca('dura', Math.max(12, va.dura * 0.08))
    cerca('sube', Math.max(8, va.sube * 0.15))
    cerca('sonoridad', 0.8)
    cerca('chica', 1.2)
    cerca('brillo', va.brillo * 0.12)
    assert.ok(x.pico <= -6, `${r}: el pico llega a ${x.pico} dB`)
  }
})
test('en cada momento suena tan fuerte como en las otras familias', async () => {
  for (const id of m.MOMENTO_IDS) {
    const { receta, afinado } = m.sonidoDe(id, 'lanzamiento', 'nib', {})
    const { sonoridad } = await mide(receta, afinado)
    assert.ok(Math.abs(sonoridad - de.otras[id]) <= 2.5, `${id}: ${sonoridad.toFixed(1)} dB, y las otras ${de.otras[id]}`)
  }
})
test('lo de cada rato es corto y seco, y los golpes y las subidas son de los hitos', async () => {
  for (const id of m.MOMENTO_IDS) {
    const { receta, afinado } = m.sonidoDe(id, 'lanzamiento', 'nib', {})
    const x = await mide(receta, afinado)
    if (DE_CADA_RATO.includes(id)) assert.ok(x.dura <= 160 && x.sube <= 12, `${id}: ${x.dura} ms, sube en ${x.sube}`)
    if (m.MOMENTOS[id].peso < 3) assert.ok(!PESADOS.includes(receta) && x.dura <= 900, `${id}: ${receta}, ${x.dura} ms`)
    // En la bocina de un teléfono se sigue oyendo.
    assert.ok(x.chica >= x.sonoridad - 6, `${id}: en un teléfono baja a ${x.chica.toFixed(1)} dB`)
  }
})
test('no pesa: son recetas, sin un solo archivo', async () => {
  for (const r of m.ESTANTES.lanzamiento) assert.ok((await m.receta(r)).layers.every((capa) => capa.type !== 'sample'), r)
})

// La portada de la configuración: el buscador encuentra lo que la gente pide con sus palabras, sólo ofrece lo que
// existe, y cada color de la maqueta tiene su imagen de respaldo. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const SECCIONES = [{ id: 'ticket', nombre: 'Ticket y folios' }, { id: 'apariencia', nombre: 'Apariencia' }, { id: 'avisos', nombre: 'Avisos y sonido' }]
let dir, m
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'configuracion-'))
  const contents = `export * from '~/site/buscar-ajustes'; export * from '~/data/papel'; export { TONOS_MAQUETA, PALETA_IDS } from '~/tokens'; export * from '~/ui/papeles'; export { armar } from '~/maqueta/escena'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const halla = (q, secciones = SECCIONES) => m.buscarAjustes(q, secciones).map((a) => a.id)

test('«quitar teléfono del ticket» da ese interruptor y nada más', () => {
  assert.deepEqual(halla('quitar teléfono del ticket'), ['ticket-telefono'])
  assert.deepEqual(halla('TELEFONO TICKET'), ['ticket-telefono'])
})

test('sin decir el papel, salen todos los que lo llevan', () => assert.deepEqual(halla('telefono'), ['ticket-telefono', 'precuenta-telefono']))

test('encuentra con otras palabras y a media palabra', () => {
  assert.deepEqual(halla('modo oscuro'), ['noche'])
  assert.deepEqual(halla('volumen'), ['sonido'])
  assert.ok(halla('fol').includes('folio'))
  assert.ok(halla('whatsapp').includes('ticket-telefono'))
})

test('entiende los verbos de prender y apagar, y las siglas con puntos', () => {
  assert.equal(halla('apagar sonido')[0], 'sonido')
  assert.deepEqual(halla('activar modo oscuro'), ['noche'])
  assert.deepEqual(halla('bajar volumen'), ['sonido'])
  assert.deepEqual(halla('desactivar qr'), halla('qr'))
  assert.ok(halla('agregar logo').includes('ticket-logo'))
  assert.deepEqual(halla('R.F.C.'), halla('rfc'))
})

test('a media palabra no dice que no hay nada', () => {
  assert.ok(halla('no').includes('noche'))
  assert.ok(halla('lo').includes('ticket-logo'))
  assert.ok(halla('me').includes('mensaje'))
})

test('al cambiar de color, la maqueta devuelve sus mapas de sombra', () => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }
  const t = m.armar({ noche: true, tono: m.TONOS_MAQUETA.morphiq, nombre: 'X', direccion: 'Y', mesas: 12, logo: null, soloLogo: false, tinta: null })
  delete globalThis.document
  let puestos = 0
  let devueltos = 0
  t.escena.traverse((o) => {
    if (!o.isLight || !o.castShadow) return
    puestos++
    o.shadow.map = { dispose: () => devueltos++ }
  })
  t.desmontar()
  assert.ok(puestos > 0)
  assert.equal(devueltos, puestos)
})

test('lo que no existe no se ofrece, ni lo de una sección sin construir', () => {
  assert.deepEqual(halla('propina'), [])
  assert.deepEqual(halla('quitar del'), [])
  assert.deepEqual(halla('   '), [])
  assert.deepEqual(halla('telefono', []), [])
})

test('si el negocio se llama largo, se corta su nombre y no el de la sección', async () => {
  const css = await readFile(path.join(SRC, 'styles/partes/configuracion.css'), 'utf8')
  const de = (que) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, cual]) => cual.replace(/\/\*[^]*?\*\//g, '').trim() === que).map(([, , dice]) => dice).join(' ')
  assert.match(de('.cf-lista button'), /white-space: nowrap/)
  assert.match(de('.cf-lista span'), /min-width: 0;[^]*text-overflow: ellipsis/)
})

test('los renglones de cada papel son los que de verdad puede llevar', () => {
  const t = { folio: 'MP-1', mesa: 1, mesero: 'A', cliente: 'B', fecha: '1', lineas: [], subtotal: 1, iva: 1, total: 1, pago: { metodo: 'Tarjeta' } }
  const claves = (partes) => [...new Set(partes.flatMap((p) => p.clave ?? []))].sort()
  const de = (papel) => [...m.PAPEL_TIENE[papel]].sort()
  assert.deepEqual(claves(m.partesDeTicket(t, { todo: true })), de('ticket'))
  assert.deepEqual(claves(m.partesDePrecuenta(t, { todo: true })), de('precuenta'))
  assert.deepEqual(claves(m.partesDeComanda({ mesa: 1, orden: '1', hora: '1', mesero: 'A', lineas: [] }, { todo: true })), de('comanda'))
  const corte = { caja: '1', cajera: 'A', entrega: 'B', fecha: '1', desde: '1', hasta: '1', tickets: 1, contado: 1, diferencia: 0, deposito: 1, folio: '1', formas: [] }
  assert.deepEqual(claves(m.partesDeCorte(corte, { todo: true })), de('corte'))
})

test('cada color de la maqueta trae su imagen de día y de noche', async () => {
  assert.deepEqual(Object.keys(m.TONOS_MAQUETA).sort(), ['morphiq', ...m.PALETA_IDS].sort())
  for (const tono of Object.keys(m.TONOS_MAQUETA))
    for (const hora of ['dia', 'noche']) {
      const { size } = await stat(path.join(AQUI, '..', 'assets/maqueta', `${tono}-${hora}.webp`))
      assert.ok(size > 20_000 && size < 150_000, `${tono}-${hora}: ${size}`)
    }
})

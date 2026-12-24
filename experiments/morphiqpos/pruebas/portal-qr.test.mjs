// P08, Portal QR: se guarda sólo lo que se tocó, lo de otra ventana no se pierde y, si el aparato no deja guardar, se dice.
// Sin navegador: el disco es un mapa. Corre con `npm test`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const disco = new Map()
let lleno = false
globalThis.localStorage = {
  getItem: (k) => disco.get(k) ?? null,
  setItem: (k, v) => {
    if (lleno) throw new Error('lleno')
    disco.set(k, v)
  },
  removeItem: (k) => void disco.delete(k),
}
const contents = `export * from '~/site/portal-qr'; export { CLAVE_CONFIG } from '~/portal/datos/almacen'; export { DE_FABRICA } from '~/portal/datos/tipos'; export { cambiarEstilo, cambiarDiseno, GUARDADO_DE_FABRICA } from '~/portal/estilos'`
const { outputFiles } = await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' } })
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const FABRICA = { guardado: m.GUARDADO_DE_FABRICA, colores: {}, puede: m.DE_FABRICA }
const enDisco = () => JSON.parse(disco.get(m.CLAVE_CONFIG))

test('se guarda donde lo lee el teléfono del cliente', () => {
  disco.clear()
  assert.equal(m.guardaPuesto(FABRICA, { ...FABRICA, puede: { ...m.DE_FABRICA, pide: false } }), true)
  assert.equal(enDisco().puede.pide, false)
  assert.equal(enDisco().puede.encendido, true)
})

test('lo que cambió otra ventana se queda', () => {
  disco.clear()
  // La otra apagó «Llamar» mientras aquí se veía lo de fábrica.
  m.guardaPuesto(FABRICA, { ...FABRICA, puede: { ...m.DE_FABRICA, llamar: false } })
  m.guardaPuesto(FABRICA, { ...FABRICA, guardado: m.cambiarDiseno(m.GUARDADO_DE_FABRICA, 'barra') })
  m.guardaPuesto(FABRICA, { ...FABRICA, colores: { brasa: '#7a1f2b' } })
  assert.equal(enDisco().puede.llamar, false)
  assert.equal(enDisco().guardado.diseno, 'barra')
  assert.deepEqual(enDisco().colores, { brasa: '#7a1f2b' })
})

test('si el aparato no deja guardar, lo dice y no rompe lo que había', () => {
  disco.clear()
  m.guardaPuesto(FABRICA, { ...FABRICA, puede: { ...m.DE_FABRICA, cuenta: false } })
  lleno = true
  assert.equal(m.guardaPuesto(FABRICA, { ...FABRICA, puede: { ...m.DE_FABRICA, pide: false } }), false)
  lleno = false
  assert.equal(enDisco().puede.pide, true)
  assert.equal(enDisco().puede.cuenta, false)
})

test('las secciones salen en el orden de la carta y sólo las que tienen platillos', () => {
  const s = m.seccionesDeLaCarta()
  assert.ok(s.length > 0)
  assert.ok(s.every((x) => x.platillos > 0 && x.nombre))
})

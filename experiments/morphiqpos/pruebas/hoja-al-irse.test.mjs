// La hoja, al acabar de irse, avisa que lo de atrás cambió: los botones de vidrio pintan la página con una foto, y la que tomaban mientras la
// hoja se iba se quedaba con sus letras. Aquí se ve cuándo avisa; lo que pinta el vidrio sólo se ve en un navegador. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { before, beforeEach, test } from 'node:test'
import { setImmediate as turno } from 'node:timers/promises'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC } from './pantalla-viva.mjs'

let vivir, Hoja
before(async () => {
  const { outputFiles } = await build({
    stdin: { contents: "export { Hoja } from '~/ui/hoja'; export { vivir } from 'react'", resolveDir: SRC, loader: 'tsx' },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'node',
    jsx: 'automatic',
    loader: { '.webp': 'empty' },
    tsconfig: path.join(SRC, '..', 'tsconfig.json'),
    banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)})` },
    plugins: [conGanchos({ '~/momentos': 'export const momento = () => {}' })],
  })
  ;({ vivir, Hoja } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`))
})

let avisos, cerro
beforeEach(() => {
  avisos = cerro = 0
  globalThis.document = { body: new EventTarget() }
  document.body.addEventListener('scroll', () => avisos++)
})
/** La hoja que se está yendo: lo que tarda su salida lo decide la prueba. */
function seVa(...salidas) {
  const hoja = { open: false, getAnimations: () => salidas.map(({ promise }) => ({ finished: promise })) }
  const viva = vivir(function Una() {
    return Hoja({ abierta: false, alCerrar: () => cerro++, titulo: 'Cliente de la cuenta', children: null })
  })
  piezas(viva.arbol()).find((e) => e.type === 'dialog').props.onClose({ currentTarget: hoja })
  return hoja
}

test('avisa cuando acabó de irse, no antes', async () => {
  const [opacidad, lugar] = [Promise.withResolvers(), Promise.withResolvers()]
  seVa(opacidad, lugar)
  assert.equal(cerro, 1, 'quien la abrió se entera enseguida')
  opacidad.resolve()
  await turno()
  assert.equal(avisos, 0, 'todavía se está yendo')
  lugar.resolve()
  await turno()
  assert.equal(avisos, 1)
})

test('sin animación avisa enseguida', async () => {
  seVa()
  await turno()
  assert.equal(avisos, 1)
})

test('si la vuelven a abrir mientras se iba, no avisa: la foto saldría con la hoja', async () => {
  const salida = Promise.withResolvers()
  const hoja = seVa(salida)
  hoja.open = true
  salida.reject(new Error('cancelada'))
  await turno()
  assert.equal(avisos, 0)
})

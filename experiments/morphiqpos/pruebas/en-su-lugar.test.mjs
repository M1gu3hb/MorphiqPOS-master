// Lo que se corrige donde se lee: si otra persona cambia lo mismo mientras alguien escribe, lo escrito no se borra; al salir se ve lo que hay,
// se dice, y lo suyo se pone con un toque. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import { before, beforeEach, describe, test } from 'node:test'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC } from './pantalla-viva.mjs'

let vivir, piezaCon, alSalirDe
const dicho = []
before(async () => {
  globalThis.DICHO_EN_SU_LUGAR = dicho
  const contents = `import { createElement, useState } from 'react'
    import { NoSeGuarda, NumeroEnSuLugar, TextoEnSuLugar } from '~/ui/en-su-lugar'
    export { alSalirDe } from '~/ui/en-su-lugar'
    export { vivir } from 'react'
    /** Un campo, y cómo cambiarle desde afuera lo que dice. */
    export function piezaCon(cual, inicial, mas) {
      const fuera = {}
      function Pieza() {
        const [valor, setValor] = useState(inicial)
        const [espera, setEspera] = useState(false)
        Object.assign(fuera, { llega: setValor, espera: setEspera })
        return createElement(NoSeGuarda, { value: espera }, createElement(cual === 'texto' ? TextoEnSuLugar : NumeroEnSuLugar, { valor, etiqueta: 'Campo', ...mas(setValor) }))
      }
      return { Pieza, fuera }
    }`
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: SRC, loader: 'tsx' }, bundle: true, format: 'esm', write: false, platform: 'node', jsx: 'automatic', keepNames: true,
    alias: { '~': SRC }, define: { __MOTOR__: 'true' }, logLevel: 'silent',
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.css': 'empty', '.woff2': 'dataurl' },
    banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)})` },
    plugins: [
      {
        name: 'aviso',
        setup(b) {
          b.onLoad({ filter: /ui[\\/]aviso\.tsx$/ }, () => ({ contents: 'export const avisar = (a) => (globalThis.DICHO_EN_SU_LUGAR.push(a), 0)', loader: 'js' }))
        },
      },
      conGanchos(),
    ],
  })
  ;({ vivir, piezaCon, alSalirDe } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`))
})
beforeEach(() => void (dicho.length = 0))

/** Un campo abierto. `guarda`: lo que mandó a guardar; por omisión se ve enseguida, como en la pantalla. */
function campo(cual, inicial, mas = {}) {
  const guarda = []
  const { Pieza, fuera } = piezaCon(cual, inicial, (setValor) => ({ alGuardar: (x) => (guarda.push(x), setValor(x)), ...mas }))
  const viva = vivir(Pieza, ['TextoEnSuLugar', 'NumeroEnSuLugar'])
  const suyo = () => piezas(viva.arbol()).find((e) => e.type === 'textarea' || e.type === 'input').props
  return {
    guarda,
    dice: () => suyo().value,
    entra: () => suyo().onFocus(),
    escribe: (value) => suyo().onChange({ target: { value } }),
    sale: () => suyo().onBlur(),
    llega: (x) => fuera.llega(x),
    espera: (si) => fuera.espera(si),
  }
}

for (const [cual, inicial, suyo, otro, mas, dice] of [
  ['texto', 'Taco al pastor', 'Taco de pastor', 'Pastor', {}, (x) => x],
  ['numero', 38, 41, 60, { antes: '$', decimales: 2 }, String],
])
  describe(cual === 'texto' ? 'un nombre' : 'un precio', () => {
    test('se guarda al salir, una vez', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.escribe(dice(suyo))
      c.sale()
      assert.deepEqual(c.guarda, [suyo])
      assert.equal(c.dice(), dice(suyo))
      assert.equal(dicho.length, 0)
    })

    test('si otra persona lo cambia a media palabra, lo escrito sigue ahí; al salir no se pasa por encima, se dice y se puede poner', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.escribe(dice(suyo))
      c.llega(otro)
      assert.equal(c.dice(), dice(suyo))
      c.sale()
      assert.deepEqual(c.guarda, [])
      assert.equal(c.dice(), dice(otro))
      assert.equal(dicho.length, 1)
      assert.match(dicho[0].titulo, new RegExp(`ahora dice «\\$?${otro}»`))
      assert.match(dicho[0].detalle, new RegExp(`«\\$?${suyo}»`))
      dicho[0].accion.alHacer()
      assert.deepEqual(c.guarda, [suyo])
      assert.equal(c.dice(), dice(suyo))
    })

    test('si sólo entró y salió, se queda lo de la otra persona y no se dice nada', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.llega(otro)
      c.sale()
      assert.deepEqual([c.guarda, c.dice(), dicho.length], [[], dice(otro), 0])
    })

    test('si los dos escribieron lo mismo, no hay nada que guardar', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.escribe(dice(suyo))
      c.llega(suyo)
      c.sale()
      assert.deepEqual([c.guarda, c.dice(), dicho.length], [[], dice(suyo), 0])
    })

    test('si por ahora no se puede guardar, lo escrito se queda en su campo y se guarda una vez en cuanto se puede', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.escribe(dice(suyo))
      c.espera(true)
      c.sale()
      assert.deepEqual([c.guarda, c.dice(), dicho.length], [[], dice(suyo), 0])
      // Entrar y salir otra vez no lo pierde.
      c.entra()
      assert.equal(c.dice(), dice(suyo))
      c.sale()
      c.espera(false)
      assert.equal(c.dice(), dice(suyo))
      assert.deepEqual([c.guarda, dicho.length], [[suyo], 0])
    })

    test('si se pudo otra vez mientras seguía escribiendo, se guarda al salir', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.espera(true)
      c.escribe(dice(suyo))
      c.espera(false)
      assert.deepEqual([c.guarda, c.dice()], [[], dice(suyo)])
      c.sale()
      assert.deepEqual(c.guarda, [suyo])
    })

    test('si no escribió nada, al volver no se guarda nada y se ve lo que llegue', () => {
      const c = campo(cual, inicial, mas)
      c.entra()
      c.espera(true)
      c.sale()
      c.llega(otro)
      c.espera(false)
      assert.deepEqual([c.guarda, c.dice(), dicho.length], [[], dice(otro), 0])
    })

    test('sin nadie escribiendo, lo que llega se ve enseguida', () => {
      const c = campo(cual, inicial, mas)
      c.llega(otro)
      assert.equal(c.dice(), dice(otro))
      c.entra()
      c.escribe(dice(suyo))
      c.sale()
      assert.deepEqual(c.guarda, [suyo], 'y lo que se escribe después ya es sobre lo que se vio')
    })
  })

test('lo que se borró también se dice', () => {
  const c = campo('texto', 'Con guacamole', { puede: () => true })
  c.entra()
  c.escribe('')
  c.llega('Con nopales')
  c.sale()
  assert.match(dicho[0].detalle, /lo habías borrado/)
  c.entra()
  c.escribe('Con todo')
  c.llega('')
  c.sale()
  assert.match(dicho[1].titulo, /ahora está en blanco/)
})

test('al salir: nada, se guarda o cambió mientras', () => {
  assert.equal(alSalirDe('a', 'a', 'b'), 'nada')
  assert.equal(alSalirDe('b', 'a', 'b'), 'nada')
  assert.equal(alSalirDe('c', 'a', 'a'), 'guarda')
  assert.equal(alSalirDe('c', 'a', 'b'), 'cambio')
})

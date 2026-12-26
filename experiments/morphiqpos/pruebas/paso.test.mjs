// EL PASO DE UNA PANTALLA A OTRA: la que se va no se quita hasta que la que llega ya se puede poner, y tocar otra cosa a medio
// camino no traba ni pierde el destino. Con un navegador de mentira. `npm run test:pantalla`.
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const FALSOS = {
  'site/routes.ts': `const una = (k) => ({ titulo: k, paleta: k, carga: () => globalThis.codigo(k) })
    export const ORDEN_RUTAS = ['mesas', 'orden', 'cobrar', '']
    export const RUTAS = Object.fromEntries([...ORDEN_RUTAS, 'configuracion', 'ticket'].map((k) => [k, una(k)]))
    export const esRuta = (k) => k in RUTAS, tituloDe = (k) => k`,
  'site/prefs.ts': `export const seMueve = () => true, efectivo = () => ({ movimiento: 'normal', transicion: 'gradiente', tema: 'light', paleta: null })`,
  'momentos.ts': `export const momento = (cual) => void globalThis.sonaron.push(cual)`,
  'site/datos/encendido.ts': `export const conectada = () => true`,
}
let codigo
const armar = async () => {
  codigo ??= (
    await build({
      stdin: { contents: `export * from '~/site/router'; export { loQueNoSeVe, pesaDeMas, yaEnSuLugar } from '~/site/paso'; export { preguntarAntes } from '~/site/antes-de-salir'`, resolveDir: SRC, loader: 'ts' },
      bundle: true,
      format: 'esm',
      write: false,
      platform: 'node',
      tsconfig: path.join(SRC, '..', 'tsconfig.json'),
      banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)})` },
      external: ['react', 'react-dom', '@/originals/fx'],
      plugins: [
        {
          name: 'falsos',
          setup(b) {
            const cuales = new Set(Object.keys(FALSOS).map((k) => path.join(SRC, k)))
            b.onLoad({ filter: /\.ts$/ }, (a) => (cuales.has(a.path) ? { contents: FALSOS[path.relative(SRC, a.path).replaceAll('\\', '/')], loader: 'js' } : undefined))
          },
        },
      ],
    })
  ).outputFiles[0].text
  // Cada prueba, con su propio enrutador: el estado vive en el módulo.
  const donde = path.join(SRC, '..', 'pruebas', `.paso-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`)
  const { writeFile, rm } = await import('node:fs/promises')
  await writeFile(donde, codigo)
  try {
    return await import(`file://${donde.replaceAll('\\', '/')}`)
  } finally {
    await rm(donde)
  }
}

let aclara, enDocumento, r, llega, historia, atributos, deMain, vistas, oyentes, cortadas
const turno = () => new Promise((f) => setImmediate(f))
/** El navegador guarda la foto y, en su siguiente cuadro, pone la nueva. */
const cuadro = async () => {
  for (const v of vistas.splice(0)) await v()
  await turno()
}
async function poner({ sabe = true, en = 'mesas', dura = false } = {}) {
  llega = {}
  historia = [en]
  atributos = new Map()
  deMain = new Map()
  aclara = 0
  enDocumento = {}
  vistas = []
  oyentes = {}
  cortadas = 0
  globalThis.sonaron = []
  globalThis.codigo = (k) => new Promise((f) => (llega[k] = () => (f({}), turno())))
  const nodo = () => ({ setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, focus() {}, style: { setProperty() {} }, getBoundingClientRect: () => new DOMRect(), textContent: '' })
  globalThis.DOMRect ??= class {
    constructor(x = 0, y = 0, width = 0, height = 0) {
      Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height })
    }
  }
  const main = { ...nodo(), children: [], animate: () => void aclara++, getAttribute: (k) => deMain.get(k) ?? null, setAttribute: (k, v) => void deMain.set(k, v), removeAttribute: (k) => void deMain.delete(k) }
  const document = {
    visibilityState: 'visible',
    documentElement: { setAttribute: (k, v) => void atributos.set(k, v), removeAttribute: (k) => void atributos.delete(k) },
    head: nodo(),
    body: nodo(),
    title: '',
    getElementById: nodo,
    createElement: nodo,
    querySelector: (q) => (q === 'main' ? main : null),
    querySelectorAll: () => [],
    addEventListener: (cual, f) => void (enDocumento[cual] = f),
  }
  if (sabe)
    document.startViewTransition = (cambia) => {
      let puesta
      const updateCallbackDone = new Promise((f) => (puesta = f))
      vistas.push(async () => puesta(await cambia()))
      return { ready: Promise.resolve(), finished: dura ? new Promise(() => {}) : updateCallbackDone, updateCallbackDone, skipTransition: () => void cortadas++ }
    }
  const a = (d) => String(d).split('/').at(-1)
  Object.assign(globalThis, {
    document,
    window: globalThis,
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    scrollTo() {},
    location: { pathname: `/morphiqpos/${en}` },
    history: { pushState: (_, __, d) => void historia.push(a(d)), replaceState: (_, __, d) => void (historia[historia.length - 1] = a(d)) },
    addEventListener: (cual, f) => void (oyentes[cual] = f),
  })
  r = await armar()
}
beforeEach(() => mock.timers.reset())

test('la que se va sigue puesta mientras baja el código de la que sigue, y la barra ya marca a dónde va', async () => {
  await poner()
  r.navegar('cobrar')
  await turno()
  assert.equal(r.rutaActual(), 'mesas')
  assert.deepEqual(historia, ['mesas', 'cobrar'])
  assert.equal(vistas.length, 0, 'no se toma la foto antes de tener qué poner')
  await llega.cobrar()
  assert.equal(r.rutaActual(), 'mesas', 'se quita hasta que el navegador guardó cómo se veía')
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  assert.equal(deMain.get('data-llega'), 'avanza')
  assert.equal(atributos.has('data-llega'), false, 'en la raíz, ponerla y quitarla vuelve a calcular la página entera')
})

test('el fondo se empieza a fundir al tocar; el vidrio de la que sigue a la vista no cambia de color hasta que se va', async () => {
  const dice = (hook) => renderToStaticMarkup(createElement(() => hook()))
  await poner()
  r.navegar('cobrar')
  await turno()
  assert.equal(dice(r.usePaletaPantalla), 'cobrar')
  assert.equal(dice(r.usePaletaRuta), 'mesas')
  await llega.cobrar()
  assert.equal(dice(r.usePaletaRuta), 'mesas', 'todavía se ve la de antes')
  await cuadro()
  assert.equal(dice(r.usePaletaRuta), 'cobrar')
})

test('si en la que sigue a la vista se empieza un cobro con tarjeta mientras baja la otra, no se quita sin preguntar', async () => {
  await poner({ en: 'cobrar' })
  let sigue
  r.navegar('mesas')
  await turno()
  // La de antes sigue viva: aquí se manda la tarjeta a la terminal.
  r.preguntarAntes((s) => (sigue = s))
  await llega.mesas()
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  assert.equal(historia.at(-1), 'cobrar')
  assert.equal(typeof sigue, 'function', 'pregunta')
  // Contesta que sí se va.
  sigue()
  await turno()
  await cuadro()
  assert.equal(r.rutaActual(), 'mesas')
})

test('lo mismo con «atrás»', async () => {
  await poner({ en: 'cobrar' })
  let sigue
  location.pathname = '/morphiqpos/mesas'
  oyentes.popstate({})
  await turno()
  r.preguntarAntes((s) => (sigue = s))
  await llega.mesas()
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  assert.equal(historia.at(-1), 'cobrar')
  assert.equal(typeof sigue, 'function', 'pregunta')
})

test('tocar otra cosa a medio camino: gana la última y no queda una dirección de más', async () => {
  await poner()
  r.navegar('orden')
  await turno()
  r.navegar('cobrar')
  await llega.cobrar()
  await llega.orden()
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  assert.deepEqual(historia, ['mesas', 'cobrar'])
  assert.deepEqual(sonaron, ['pantalla', 'pantalla'], 'uno por toque')
})

test('tocar otra cosa con la foto ya tomada: la primera ya no se pone', async () => {
  await poner()
  r.navegar('orden')
  await turno()
  await llega.orden()
  r.navegar('cobrar')
  await llega.cobrar()
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  assert.equal(r.rutaAnterior(), 'mesas')
  assert.deepEqual(historia, ['mesas', 'cobrar'])
})

test('arrepentirse antes de llegar: se queda donde está', async () => {
  await poner()
  r.navegar('cobrar')
  await turno()
  r.navegar('mesas')
  await llega.cobrar()
  await cuadro()
  assert.equal(r.rutaActual(), 'mesas')
  assert.equal(historia.at(-1), 'mesas')
  assert.equal(atributos.has('data-paso-espera'), false)
})

test('atrás: la de antes se pone en ese mismo turno, sin foto, y llega del otro lado', async () => {
  await poner({ en: 'configuracion' })
  r.navegar('ticket')
  await turno()
  await llega.ticket()
  await cuadro()
  assert.equal(deMain.get('data-llega'), 'entra')
  // Ya se había visto: su código está aquí.
  void r.precargar('configuracion')
  await llega.configuracion()
  location.pathname = '/morphiqpos/configuracion'
  oyentes.popstate({})
  await turno()
  assert.equal(vistas.length, 0, 'tomar la foto tarda más de lo que hoy tarda en llegar')
  assert.equal(r.rutaActual(), 'configuracion')
  assert.equal(deMain.get('data-llega'), 'regresa')
})

test('atrás: de la que se quitó sólo se vuelve a poner lo que se veía', async () => {
  await poner()
  const caja = (y, alto, ...children) => ({ children, getBoundingClientRect: () => new DOMRect(0, y, 390, alto) })
  const abajo = caja(900, 200)
  const [dentro, fuera] = [caja(700, 60), caja(820, 60)]
  const cortada = caja(600, 300, dentro, fuera)
  const arriba = caja(0, 300, caja(10, 40))
  assert.deepEqual(r.loQueNoSeVe(caja(0, 2400, arriba, cortada, abajo), 800), [fuera, abajo])
  assert.deepEqual(r.loQueNoSeVe(arriba, 800), [])
})

test('atrás: una pantalla muy cargada no se vuelve a poner, tardaría más que la que llega', async () => {
  await poner()
  const con = (n) => ({ getElementsByTagName: () => ({ length: n }) })
  assert.equal(r.pesaDeMas([con(1466)], [con(188)]), true)
  assert.equal(r.pesaDeMas([con(1249)], [con(1130)]), false, 'cuenta sólo lo que se veía')
  // Se corta: la que llega ya está entera, sin armarse otra vez, y sólo se aclara.
  document.querySelector('main').children.push({ ...con(570), children: [], isConnected: false, getBoundingClientRect: () => new DOMRect(0, 0, 1280, 700) })
  void r.precargar('orden')
  await llega.orden()
  location.pathname = '/morphiqpos/orden'
  oyentes.popstate({})
  await turno()
  assert.equal(r.rutaActual(), 'orden')
  assert.equal(deMain.get('data-llega'), 'ya')
  assert.equal(aclara, 1)
  await new Promise((f) => setTimeout(f, 2600))
  assert.equal(deMain.has('data-llega'), false, 'lo que aparezca después entra como siempre')
})

test('lo que ya está en su lugar no entra por su cuenta, y lo que no acaba nunca sigue', async () => {
  await poner()
  const anima = (endTime, y) => ({ effect: { target: { getBoundingClientRect: () => new DOMRect(0, y, 300, 80) }, getComputedTiming: () => ({ endTime }) }, finish() { this.acabada = true } })
  const [entra, respira, abajo] = [anima(320, 100), anima(Infinity, 100), anima(320, 900)]
  r.yaEnSuLugar({ getAnimations: (o) => (o.subtree ? [entra, respira, abajo] : []) })
  assert.deepEqual([entra.acabada, respira.acabada, abajo.acabada], [true, undefined, undefined], 'lo que no se ve no se toca')
})

test('atrás a la mitad de un cruce: ese cruce se corta y no se queda nada puesto', async () => {
  await poner({ en: 'mesas', dura: true })
  r.navegar('cobrar')
  await turno()
  await llega.cobrar()
  await cuadro()
  assert.equal(r.rutaActual(), 'cobrar')
  void r.precargar('mesas')
  await llega.mesas()
  location.pathname = '/morphiqpos/mesas'
  oyentes.popstate({})
  await turno()
  assert.equal(cortadas, 1)
  assert.equal(r.rutaActual(), 'mesas')
  assert.equal(atributos.has('data-paso'), false)
})

test('el dedo manda: al tocar la pantalla a medio cruce, el cruce se acaba y se puede deslizar', async () => {
  await poner({ en: 'mesas', dura: true })
  enDocumento.touchstart()
  assert.equal(cortadas, 0)
  r.navegar('cobrar')
  await turno()
  await llega.cobrar()
  await cuadro()
  enDocumento.touchstart()
  assert.equal(cortadas, 1)
  assert.equal(r.rutaActual(), 'cobrar')
})

test('si el teléfono ya la enseñó al deslizar, no se anima otra vez', async () => {
  await poner({ en: 'ticket' })
  location.pathname = '/morphiqpos/configuracion'
  oyentes.popstate({ hasUAVisualTransition: true })
  await turno()
  await llega.configuracion()
  assert.equal(r.rutaActual(), 'configuracion')
  assert.equal(vistas.length, 0)
  assert.equal(deMain.get('data-llega'), 'ya')
})

test('un navegador que no sabe cruzarlas: sale una cuando la otra ya puede entrar', async () => {
  await poner({ sabe: false })
  r.navegar('cobrar')
  await turno()
  assert.equal(atributos.has('data-saliendo'), false, 'nada se va mientras no haya qué poner')
  await llega.cobrar()
  assert.equal(atributos.has('data-saliendo'), true)
  await new Promise((f) => setTimeout(f, 260))
  assert.equal(r.rutaActual(), 'cobrar')
  assert.equal(atributos.has('data-saliendo'), false)
})

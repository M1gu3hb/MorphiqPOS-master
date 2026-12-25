// PERSONAS (P10): añadir a alguien es su nombre y ya, dos personas nunca quedan con el mismo PIN, lo que da mando pide el PIN de
// quien lo hace, nadie se quita a sí mismo y una baja no borra nada. Lo dibujado se revisa en texto. `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a algo lo lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
const cajon = new Map()
let dir, m, serie = 0, lleno = false
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.history = { state: null, replaceState() {}, pushState() {} }
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = {
    getItem: (k) => cajon.get(k) ?? null,
    setItem: (k, v) => {
      if (lleno) throw new Error('lleno')
      cajon.set(k, String(v))
    },
    removeItem: (k) => void cajon.delete(k),
  }
  dir = await mkdtemp(path.join(os.tmpdir(), 'personas-'))
  const contents = `export * from '~/data/puestos-del-equipo'; export * from '~/site/personas'; export { equipo, PERSONAS } from '~/data/personal'; export { entrar } from '~/site/persona'; export { loQueAbre } from '~/routes/piezas/personas-estado'
    export { ponerQuienCobra, ponerTope } from '~/site/ventas'; export { sesion, consumoDe } from '~/site/sesion'; export { cajasVivas } from '~/site/reglas-caja'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Pantalla from '~/routes/personas'; import { Suya } from '~/routes/piezas/personas-suya'
    export const pantalla = () => renderToStaticMarkup(createElement(Pantalla)); export const suya = (e) => renderToStaticMarkup(createElement(Suya, { e }))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
beforeEach(async () => {
  cajon.clear()
  lleno = false
  await recarga()
  m.entrar(m.PERSONAS[0])
})
const quien = (nombre) => m.personasVivas().personas.find((p) => p.corto === nombre)
const pinDe = (id) => m.equipo().find((p) => p.id === id)?.pin
const mio = () => pinDe('maydana')
const DE = { cobraElPiso: true, descuentos: { activos: true, mesero: 1000, cajero: 2000 }, retiroCentavos: 50_000, cancela: 'pin' }
const hace = (p, de = {}) => m.haceSolo(p, { ...DE, ...de }).map((h) => `${h.que} ${h.cuanto}`.replaceAll('\u00a0', ' '))

// ── Los puestos ──
test('cada puesto abre lo suyo; el mesero no llega a Cobrar si sólo cobra la caja', () => {
  assert.deepEqual(m.abreCon('mesero', DE), ['mesas', 'orden', 'cobrar'])
  assert.deepEqual(m.abreCon('mesero', { cobraElPiso: false }), ['mesas', 'orden'])
  assert.deepEqual(m.abreCon('cocina', DE), ['cocina'])
  assert.equal(m.abreCon('dueno', DE).length, m.PANTALLAS.length)
  assert.ok(!m.abreCon('gerente', DE).includes('configuracion'))
  assert.equal(m.loQueAbre(['mesas', 'orden', 'cobrar']), 'Abre Mesas, Orden y Cobrar.')
  assert.equal(m.loQueAbre(['cocina']), 'Abre Cocina.')
})
test('hasta dónde llega solo sale de Ventas y de Cajas', () => {
  assert.deepEqual(hace('mesero'), ['Cobra sí', 'Descuenta hasta 10 %', 'Cancela lo enviado con PIN'])
  assert.deepEqual(hace('cajero'), ['Descuenta hasta 20 %', 'Saca efectivo hasta $500', 'Cancela lo enviado con PIN'])
  assert.deepEqual(hace('cajero', { retiroCentavos: 0, cancela: 'gerencia', descuentos: { activos: true, mesero: 0, cajero: 0 } }), ['Descuenta con PIN', 'Saca efectivo con PIN', 'Cancela lo enviado no'])
  assert.deepEqual(hace('mesero', { descuentos: { activos: false, mesero: 1000, cajero: 0 }, cobraElPiso: false }), ['Cobra no', 'Descuenta no', 'Cancela lo enviado con PIN'])
  for (const p of ['cocina', 'gerente', 'administrador', 'dueno']) assert.deepEqual(hace(p), [], p)
})
test('quién da qué: la dueña todos, administración hasta gerencia, los demás ninguno', () => {
  assert.deepEqual(m.puedeDar('dueno'), m.PUESTOS_DADOS)
  assert.deepEqual(m.puedeDar('administrador'), ['mesero', 'cajero', 'cocina', 'gerente'])
  for (const p of ['gerente', 'cajero', 'mesero', 'cocina']) assert.deepEqual(m.puedeDar(p), [], p)
})
test('sólo se avisa de lo que no va bien', () => {
  const ahora = Date.UTC(2026, 11, 23, 18), dia = 86_400_000
  assert.equal(m.aviso({ conPin: true, ultima: ahora - dia }, ahora), null)
  assert.equal(m.aviso({ conPin: true, ultima: ahora - 29 * dia }, ahora), null)
  assert.equal(m.aviso({ conPin: true, ultima: ahora - 60 * dia }, ahora), 'No entra desde octubre')
  assert.equal(m.aviso({ conPin: true, ultima: null }, ahora), 'Aún no entra')
  assert.equal(m.aviso({ conPin: false, ultima: ahora }, ahora), 'Sin PIN')
})

// ── Lo que se hace ──
test('añadir es su nombre y ya: queda con un PIN libre que no se adivina, y se deshace', async () => {
  const antes = m.equipo().length, dados = new Set()
  for (let i = 0; i < 40; i++) {
    const h = await m.anadirPersona({ nombre: `  Renata   Flores ${i} `, puesto: 'mesero' })
    assert.ok(h.ok)
    assert.match(h.pin, /^\d{4}$/)
    assert.ok(new Set(h.pin).size > 1 && !'0123456789'.includes(h.pin) && !'9876543210'.includes(h.pin), 'se adivina')
    dados.add(h.pin)
  }
  assert.equal(dados.size, 40)
  assert.equal(new Set(m.equipo().map((p) => p.pin)).size, antes + 40)
  assert.equal(m.personasVivas().personas.at(-1).nombre, 'Renata Flores 39')
  assert.equal(m.personasVivas().personas.at(-1).ultima, null)
  assert.ok((await m.deshacerPersonas()).ok)
  assert.equal(m.equipo().length, antes + 39)
  assert.equal(m.personasVivas().puedeDeshacer, false)
})
test('sin nombre o repetido no se añade, y dice por qué', async () => {
  const antes = m.equipo().length
  assert.equal((await m.anadirPersona({ nombre: ' a ', puesto: 'mesero' })).porque, 'Escribe su nombre.')
  assert.match((await m.anadirPersona({ nombre: 'itzel ramírez', puesto: 'caja' })).porque, /^Ya hay alguien/)
  assert.equal(m.equipo().length, antes)
})
test('el PIN que se escribe: ni repetido, ni fácil, ni a medias; y no dice de quién es', async () => {
  const { id } = quien('Itzel'), antes = pinDe(id)
  for (const pin of [mio(), '1111', '1234', '9876', '12', 'abcd']) {
    const h = await m.darPin(id, { pin })
    assert.equal(h.ok, false, 'no debía')
    assert.ok(!/Maydana|es de/.test(h.porque))
  }
  assert.ok(pinDe(id) === antes, 'cambió')
  const h = await m.darPin(id)
  assert.ok(h.ok && h.pin === pinDe(id) && h.pin !== antes)
  assert.ok((await m.deshacerPersonas()).ok)
  assert.ok(pinDe(id) === antes, 'no regresó')
})
test('lo que da mando pide el PIN de quien lo hace, y no se deshace de un toque', async () => {
  const { id } = quien('Itzel')
  assert.equal((await m.ponerPuesto(id, 'gerente', '0000')).ok, false)
  assert.equal(quien('Itzel').puesto, 'mesero')
  assert.ok((await m.ponerPuesto(id, 'gerente', mio())).ok)
  assert.equal(quien('Itzel').puesto, 'gerente')
  assert.equal(m.equipo().find((p) => p.id === id).rol, 'duena')
  assert.equal(m.personasVivas().puedeDeshacer, false)
})
test('un PIN sólo se ve con el de la dueña, y nunca va en la lista', async () => {
  const { id } = quien('Itzel')
  assert.equal((await m.verPin(id, '0000')).ok, false)
  assert.ok((await m.verPin(id, mio())).pin === pinDe(id))
  const lista = JSON.stringify(m.personasVivas())
  for (const p of m.equipo()) assert.ok(!lista.includes(`"${p.pin}"`), 'un PIN en la lista')
  const html = m.pantalla()
  for (const p of m.equipo()) assert.ok(!html.includes(p.pin), 'un PIN en la pantalla')
})
/** Que alguien más sea quien mira, con ese puesto. */
const entraComo = async (nombre, puesto) => {
  const { id } = quien(nombre)
  if (puesto) assert.ok((await m.ponerPuesto(id, puesto, mio())).ok)
  m.entrar(m.equipo().find((p) => p.id === id))
  return id
}
const NO_LE_TOCA = 'Eso lo cambia quien es dueño.'
test('administración ve el PIN de su gente con el suyo; el de la dueña, ni verlo ni cambiarlo', async () => {
  const duena = mio(), paola = quien('Paola').id
  const id = await entraComo('Itzel', 'administrador')
  const v = m.personasVivas()
  assert.equal(v.veoPin, true)
  assert.deepEqual([quien('Paola').seCambia, quien('Itzel').seCambia, quien('Maydana').seCambia], [true, true, false])
  assert.equal((await m.verPin(paola, duena)).porque, 'Ese PIN no es el tuyo')
  assert.ok((await m.verPin(paola, pinDe(id))).pin === pinDe(paola))
  for (const h of [m.verPin('maydana', pinDe(id)), m.darPin('maydana', { conMiPin: pinDe(id) }), m.ponerNombre('maydana', 'Otra Cosa'), m.ponerPuesto('maydana', 'mesero', pinDe(id)), m.bajaPersona('maydana'), m.ponerPuesto(paola, 'dueno', pinDe(id)), m.anadirPersona({ nombre: 'Otra Dueña', puesto: 'dueno', conMiPin: pinDe(id) })])
    assert.equal((await h).porque, NO_LE_TOCA)
  assert.ok(pinDe('maydana') === duena, 'cambió')
})
test('los demás puestos no ven ningún PIN, ni con el suyo', async () => {
  const id = await entraComo('Itzel', 'gerente'), paola = quien('Paola').id
  assert.equal(m.personasVivas().veoPin, false)
  assert.equal((await m.verPin(paola, pinDe(id))).porque, NO_LE_TOCA)
  assert.equal((await m.darPin(paola)).porque, NO_LE_TOCA)
})
test('si el servidor contesta que no se ve ningún PIN, sólo sale «Cambiar»; a quien no le toca, nada', () => {
  const dibuja = (persona, veoPin) => m.suya({ vivas: { ...m.personasVivas(), veoPin }, persona, nueva: null, vista: null, nota: null, abre: ['mesas'], hace: [], al: {} })
  const itzel = quien('Itzel')
  assert.match(dibuja(itzel, true), />Ver</)
  const sin = dibuja(itzel, false)
  assert.ok(!/>Ver</.test(sin) && />Cambiar</.test(sin) && sin.includes('••••'), sin)
  const ajena = dibuja({ ...itzel, seCambia: false }, true)
  assert.ok(!/>Ver<|>Cambiar<|Dar de baja|a-selector/.test(ajena) && /readonly/i.test(ajena), ajena)
})
test('lo que da mando no pasa sin PIN, aunque la pantalla no lo pida', async () => {
  const { id } = quien('Paola')
  assert.equal((await m.ponerPuesto(id, 'gerente')).porque, 'Falta tu PIN.')
  assert.equal((await m.anadirPersona({ nombre: 'Renata Flores', puesto: 'administrador' })).porque, 'Falta tu PIN.')
  assert.ok((await m.ponerPuesto(id, 'gerente', mio())).ok)
  assert.equal((await m.darPin(id)).porque, 'Falta tu PIN.')
  assert.ok((await m.bajaPersona(id)).ok)
  // Que vuelva también: si no, sería la forma de subir a alguien sin él.
  assert.equal((await m.regresaPersona(id)).porque, 'Falta tu PIN.')
  assert.ok((await m.regresaPersona(id, mio())).ok)
  assert.equal(quien('Paola').puesto, 'gerente')
})
test('la última dueña ni se baja de puesto ni se da de baja; con otra, sí', async () => {
  await recarga() // Sin nadie adentro: aquí no la cuida «a sí mismo».
  assert.match((await m.bajaPersona('maydana')).porque, /^Alguien tiene que poder todo/)
  assert.match((await m.ponerPuesto('maydana', 'mesero')).porque, /^Alguien tiene que poder todo/)
  m.entrar(m.PERSONAS[0])
  const id = await entraComo('Itzel', 'dueno')
  assert.equal((await m.ponerPuesto('maydana', 'mesero', pinDe(id))).ok, true)
  assert.equal((await m.bajaPersona(id)).porque, 'No te puedes dar de baja.')
})
test('lo que alguien hizo no lo deshace otra persona', async () => {
  const id = await entraComo('Itzel', 'administrador')
  assert.ok((await m.ponerNombre(quien('Paola').id, 'Paola Luna')).ok)
  assert.equal(m.personasVivas().puedeDeshacer, true)
  m.entrar(m.PERSONAS[0])
  assert.equal(m.personasVivas().puedeDeshacer, false)
  assert.equal((await m.deshacerPersonas()).ok, false)
  assert.ok(id && quien('Paola').nombre === 'Paola Luna')
})
test('nadie se cambia ni se quita a sí mismo', async () => {
  assert.equal((await m.ponerPuesto('maydana', 'mesero', mio())).porque, 'Tu propio puesto no lo puedes cambiar.')
  assert.equal((await m.bajaPersona('maydana')).porque, 'No te puedes dar de baja.')
})
test('la baja no borra: puede volver, con su puesto y otro PIN', async () => {
  const { id } = quien('Paola'), antes = pinDe(id)
  assert.ok((await m.bajaPersona(id)).ok)
  assert.equal(quien('Paola'), undefined)
  assert.deepEqual(m.personasVivas().yaNoEstan, [{ id, nombre: 'Paola Méndez', puesto: 'mesero' }])
  await recarga()
  assert.equal(m.personasVivas().yaNoEstan.length, 1)
  const h = await m.regresaPersona(id)
  assert.ok(h.ok && h.pin === pinDe(id) && h.pin !== antes)
  assert.equal(quien('Paola').puesto, 'mesero')
  assert.equal(m.personasVivas().yaNoEstan.length, 0)
})
test('la baja dice cuántas mesas deja, y con su caja abierta espera al corte', async () => {
  const s = m.sesion()
  const conMesas = m.equipo().find((p) => p.mesero !== undefined && p.rol === 'mesero' && !m.cajasVivas().cajas.some((c) => c.turno?.quien === p.nombre) && s.mesas.some((x) => x.mesero === p.mesero && x.unidaCon === undefined && m.consumoDe(s, x.n) > 0))
  const suyas = s.mesas.filter((x) => x.mesero === conMesas.mesero && x.unidaCon === undefined && m.consumoDe(s, x.n) > 0).length
  const b = await m.bajaPersona(conMesas.id)
  assert.equal(b.mesas, suyas, b.porque)
  const abierta = m.cajasVivas().cajas.find((c) => c.turno)
  const deEsa = abierta && m.equipo().find((p) => p.nombre === abierta.turno.quien)
  assert.ok(deEsa, `nadie del equipo tiene ${JSON.stringify(abierta?.turno)}`)
  const h = await m.bajaPersona(deEsa.id)
  assert.equal(h.ok, false)
  assert.match(h.porque, new RegExp(abierta.nombre))
})
test('si no se pudo guardar lo dice, y se puede otra vez', async () => {
  lleno = true
  await m.ponerNombre(quien('Paola').id, 'Paola Luna')
  assert.equal(m.personasVivas().guardado, false)
  assert.equal(quien('Paola').nombre, 'Paola Luna')
  assert.equal((await m.reintentarPersonas()).ok, false)
  lleno = false
  assert.ok((await m.reintentarPersonas()).ok)
  assert.equal(m.personasVivas().guardado, true)
})

// ── Lo dibujado ──
test('la pantalla: el equipo, la primera persona y ningún botón negro sin que haga falta', () => {
  const html = m.pantalla()
  for (const p of m.equipo()) assert.ok(html.includes(p.nombre), p.nombre)
  assert.match(html, /Maydana puede/)
  assert.match(html, /Abre todas las pantallas\./)
  assert.ok(!/a-boton/.test(html))
  // Quien se está viendo es quien entró: ni se cambia de puesto ni se da de baja.
  assert.ok(!/Dar de baja|a-selector/.test(html))
  for (const palabra of ['permiso', 'rol ', 'usuario', 'empleado']) assert.ok(!html.toLowerCase().includes(palabra), palabra)
})

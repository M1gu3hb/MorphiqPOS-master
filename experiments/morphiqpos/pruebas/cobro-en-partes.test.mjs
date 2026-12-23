// Una cuenta que se paga en partes: lo ya cobrado vive con la mesa, no con la pantalla de Cobrar. Se puede ir y volver,
// mudar, unir, renumerar, pedir más, descontar o cancelar una parte, y siempre se pide lo que falta: ni un peso de más,
// ni uno contado dos veces. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
/** Lo poco de la página que se lee al cargar. Escondida: nada se mueve. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar una pantalla en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
let dir, serie = 0
/** Una ventana nueva: el código entero cargado otra vez, con su propia sesión y su caja abierta. */
async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  if (!v.sesion().turno) v.abrirTurno(2000, 'Ana Prueba')
  return { ...v, mesa: (n) => v.sesion().mesas.find((m) => m.n === n), debe: (n) => v.consumoDe(v.sesion(), n) }
}
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'partes-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * as editor from '~/site/mapa'; export { repartirSegun, consumoPorPersona } from '~/ui/cuenta/repartir'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Cobrar from '~/routes/cobrar'
    export const pantalla = () => renderToStaticMarkup(createElement(Cobrar))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const EN_DOS = { propina: { modo: 'pct', valor: 10 }, partes: 2, modo: 'iguales', reparto: {} }
/** Cobra la parte que sigue, como el botón de la pantalla. Devuelve lo que pagó. */
function cobra(v, n, elegido = EN_DOS, metodo = 'efectivo') {
  const c = v.cobroDe(v.sesion(), n, elegido)
  v.cobrarParte(n, c, metodo)
  if (c.ultima) v.cobrarMesa(n)
  return c.aPagar
}
const falta = (v, n) => v.cobroDe(v.sesion(), n, EN_DOS).falta
/** Todo lo que el corte cuenta de lo cobrado aquí: los tres métodos y las propinas. */
const enElCorte = (v) => suma(['efectivo', 'tarjeta', 'transferencia'].map((m) => v.cobradoCon(v.sesion(), m)).concat(v.propinasCobradas(v.sesion())))
const cancela = (v, folio) => v.cancelarTicket(folio, { motivo: 'Se cobró dos veces', quien: 'Ana', autorizo: 'Itzel' })
/** Lo que se lee en la pantalla, con la cifra grande como la dice el lector: «$1,920.05». */
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 900)
const bien = (h) => (assert.equal(h.ok, true, h.porque), h)
const mal = (h, dice) => (assert.equal(h.ok, false, 'no debía poderse'), assert.match(h.porque, dice))
/** Un platillo con sus opciones, sacado de la comanda del ejemplo. */
const unPlatillo = (v) => v.lineasDe(v.sesion(), 5)[0]

test('divide en 2, cobra la primera, se va y vuelve: la pantalla pide sólo lo que falta', async () => {
  const v = await ventana()
  assert.match(texto(v.pantalla()), /Total a cobrar .*\$3,840\.10/)
  assert.equal(cobra(v, 5), 1920.05)
  // Volver a entrar es dibujarla desde cero: no recuerda nada por su cuenta.
  const vuelve = texto(v.pantalla())
  assert.match(vuelve, /Falta por cobrar · van 1 de 2 partes \$1,920\.05/)
  assert.match(vuelve, /Faltan \$1,920\.05/)
  assert.doesNotMatch(vuelve, /Total a cobrar/)
  // Y no importa qué traiga elegido la pantalla nueva: manda con lo que se cobró.
  assert.equal(cobra(v, 5, { propina: { modo: 'pct', valor: 20 }, partes: 1, modo: 'iguales', reparto: {} }), 1920.05)
  assert.equal(v.mesa(5).estado, 'limpiar')
  assert.equal(v.mesa(5).cobrado, 3491, 'lo que dejó la mesa es la cuenta completa')
  assert.equal(enElCorte(v), 3840.1)
  const [ticket] = v.ticketsDe(v.pagosDelTurno(v.sesion()))
  assert.deepEqual([ticket.pagos.length, ticket.total, ticket.propina], [2, 3491, 349.1])
})

test('las partes salen al centavo como se dijeron al dividir, y suman la cuenta', async () => {
  for (const partes of [2, 3, 6, 7]) {
    const v = await ventana()
    const elegido = { ...EN_DOS, partes, propina: { modo: 'pct', valor: 15 } }
    const dicho = v.cobroDe(v.sesion(), 5, elegido).montos
    assert.deepEqual(dicho, v.repartirSegun(4014.65, Array(partes).fill(1)))
    const pagado = Array.from({ length: partes }, () => cobra(v, 5, elegido, 'tarjeta'))
    assert.deepEqual(pagado, dicho)
    assert.deepEqual([v.cobradoCon(v.sesion(), 'tarjeta'), v.propinasCobradas(v.sesion()), v.mesa(5).estado], [3491, 523.65, 'limpiar'], `en ${partes}`)
  }
})

test('cada quien lo suyo: quién pagó qué también se queda con la mesa', async () => {
  const v = await ventana()
  const [a, b] = v.lineasDe(v.sesion(), 5)
  const elegido = { ...EN_DOS, modo: 'platillos', partes: 3, reparto: { [`${a.id}#0`]: 0, [`${b.id}#0`]: 1 } }
  const dicho = v.cobroDe(v.sesion(), 5, elegido).montos
  assert.equal(new Set(dicho).size, 3)
  assert.equal(cobra(v, 5, elegido), dicho[0])
  assert.match(texto(v.pantalla()), /Persona 2 de 3/)
  assert.equal(v.moverCuenta(5, 4), true)
  assert.equal(cobra(v, 4), dicho[1])
  assert.equal(cobra(v, 4), dicho[2])
  assert.equal(enElCorte(v), 3840.1)
})

test('nadie paga en negativo, y a quien no le toca nada no se le cobra', async () => {
  const v = await ventana()
  // El centavo que sobra es de quien sí debe algo, aunque el último de la lista no deba nada.
  assert.deepEqual(v.repartirSegun(100, [1, 1, 1, 0]), [33.33, 33.33, 33.34, 0])
  assert.deepEqual(v.repartirSegun(100, [0, 0, 0]), [33.33, 33.33, 33.34], 'si nadie pidió nada suyo, va parejo')
  // Dos comparten todo, el tercero no pidió y la cuenta trae centavos nones: el último salía en −$0.01.
  assert.deepEqual(v.repartirSegun(100.01, [1, 1, 0]), [50.01, 50, 0])
  assert.deepEqual(v.repartirSegun(3840.1, [1, 1, 1]), [1280.03, 1280.03, 1280.04])
  assert.deepEqual(v.repartirSegun(0.02, [1, 1, 1, 1]), [0.01, 0.01, 0, 0])
  // En la mesa: 4 partes; todo es de la segunda y de la cuarta.
  const deQuien = (l, k) => [`${l.id}#${k}`, k % 2 ? 3 : 1]
  const reparto = Object.fromEntries(v.lineasDe(v.sesion(), 5).flatMap((l) => Array.from({ length: l.cantidad }, (_, k) => deQuien(l, k))))
  const elegido = { ...EN_DOS, modo: 'platillos', partes: 4, reparto }
  const { montos, sigue } = v.cobroDe(v.sesion(), 5, elegido)
  assert.deepEqual([montos[0], montos[2], sigue], [0, 0, 1])
  assert.equal(cobra(v, 5, elegido), montos[1])
  assert.match(texto(v.pantalla()), /van 3 de 4 partes/)
  assert.equal(v.cobroDe(v.sesion(), 5, elegido).sigue, 3)
  assert.equal(cobra(v, 5), montos[3])
  const suyos = v.pagosDelTurno(v.sesion()).filter((p) => !p.ejemplo)
  assert.deepEqual([v.mesa(5).estado, suyos.length, enElCorte(v)], ['limpiar', 2, 3840.1])
})

test('si una sola persona se lleva todo, con su pago se cierra', async () => {
  const v = await ventana()
  const reparto = Object.fromEntries(v.lineasDe(v.sesion(), 5).flatMap((l) => Array.from({ length: l.cantidad }, (_, k) => [`${l.id}#${k}`, 0])))
  assert.equal(cobra(v, 5, { ...EN_DOS, modo: 'platillos', reparto }), 3840.1)
  assert.deepEqual([v.mesa(5).estado, v.pagosDelTurno(v.sesion()).filter((p) => !p.ejemplo).length], ['limpiar', 1])
})

test('la que no pagaba nada y ya le toca algo: se le cobra, aunque pagaran después de ella', async () => {
  const v = await ventana()
  const [a, b] = v.lineasDe(v.sesion(), 5)
  for (const l of v.lineasDe(v.sesion(), 5).slice(2)) v.cancelarLinea(5, l.id, l.cantidad, { motivo: 'x', quien: 'y', autorizo: 'z' })
  // La primera y la tercera; la segunda no pidió, y falta la cuarta.
  const reparto = Object.fromEntries([...Array.from({ length: a.cantidad }, (_, k) => [`${a.id}#${k}`, k ? 2 : 0]), ...Array.from({ length: b.cantidad }, (_, k) => [`${b.id}#${k}`, 3])])
  const elegido = { ...EN_DOS, modo: 'platillos', partes: 4, reparto }
  assert.deepEqual([cobra(v, 5, elegido) > 0, v.cobroDe(v.sesion(), 5, elegido).sigue], [true, 2])
  cobra(v, 5)
  v.agregar(5, a.platillo, a.opciones)
  const c = v.cobroDe(v.sesion(), 5, elegido)
  assert.deepEqual([c.sigue, c.pagadas, c.ultima], [1, 2, false])
  cobra(v, 5)
  cobra(v, 5)
  assert.deepEqual([v.mesa(5).estado, enElCorte(v)], ['limpiar', c.total])
})

test('Mesas, Inicio y las listas dicen lo que falta; la comanda, la cuenta completa', async () => {
  const v = await ventana()
  assert.equal(v.debe(5), 3491)
  cobra(v, 5)
  assert.deepEqual([v.debe(5), v.mesa(5).consumo, v.cuentaDe(v.sesion(), 5)], [1745.5, 1745.5, 3491])
})

test('se atiende y se cobra otra mesa a medio cobro: cada una con lo suyo y con su folio', async () => {
  const v = await ventana()
  cobra(v, 5)
  const otra = v.sesion().mesas.find((m) => m.n !== 5 && v.debe(m.n) > 0).n
  v.elegirMesa(otra)
  assert.match(texto(v.pantalla()), /Total a cobrar/)
  const suya = v.debe(otra)
  cobra(v, otra, { ...EN_DOS, propina: { modo: 'monto', valor: 50 } }, 'tarjeta')
  assert.notEqual(v.cobroAbierto(v.sesion(), otra).folio, v.cobroAbierto(v.sesion(), 5).folio)
  v.elegirMesa(5)
  assert.match(texto(v.pantalla()), /van 1 de 2 partes/)
  cobra(v, 5)
  cobra(v, otra)
  assert.equal(enElCorte(v), centavos(3840.1 + suya + 50))
  assert.ok(!v.cobroAbierto(v.sesion(), 5) && !v.cobroAbierto(v.sesion(), otra))
})

test('se muda, se une, se separa y cambia de número a medio cobro: la cuenta va con ella', async () => {
  const v = await ventana()
  cobra(v, 5)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  const va = (n) => assert.deepEqual([falta(v, n), v.debe(n), v.mesa(n).consumo, v.cobroAbierto(v.sesion(), n)?.folio], [1920.05, 1745.5, 1745.5, folio], `en la ${n}`)
  assert.equal(v.moverCuenta(5, 4), true)
  va(4)
  assert.equal(v.cobroAbierto(v.sesion(), 5), undefined)
  // Otra gente se sienta donde estaban: no le toca nada de aquel cobro.
  v.limpiarMesa(5)
  v.abrirMesa(5, 2, 0)
  assert.equal(v.debe(5), 0)
  assert.equal(v.liberarMesa(5), true)
  v.unirMesas(4, 5)
  va(4)
  assert.equal(v.debe(5), 0)
  bien(v.editor.nombrarMesa(4, '40'))
  va(40)
  assert.equal(v.mesa(5).unidaCon, 40)
  v.separarMesas(40)
  va(40)
  assert.equal(v.mesa(5).estado, 'libre')
  // Otra toma el 4 y no hereda el cobro; al deshacer todo, vuelve a la 4.
  bien(v.editor.nombrarMesa(5, '4'))
  assert.equal(v.cobroAbierto(v.sesion(), 4), undefined)
  bien(v.editor.deshacer())
  bien(v.editor.deshacer())
  va(4)
  v.elegirMesa(4)
  assert.match(texto(v.pantalla()), /Falta por cobrar · van 1 de 2 partes/)
  cobra(v, 4)
  assert.equal(enElCorte(v), 3840.1)
  // El ticket dice la mesa del papel: donde se terminó de pagar.
  assert.equal(v.ticketsDe(v.pagosDelTurno(v.sesion()))[0].mesa, 4)
})

test('unida, se cobra entera y las dos quedan por limpiar', async () => {
  const v = await ventana()
  cobra(v, 5)
  v.unirMesas(5, 4)
  cobra(v, 5)
  assert.deepEqual([v.mesa(5).estado, v.mesa(4).estado, enElCorte(v)], ['limpiar', 'limpiar', 3840.1])
})

test('la que se unió vacía pidió y ya pagó una parte: al separarlas no queda libre', async () => {
  const v = await ventana()
  v.unirMesas(5, 4)
  const l = unPlatillo(v)
  v.agregar(4, l.platillo, l.opciones)
  cobra(v, 4)
  v.separarMesas(5)
  assert.notEqual(v.mesa(4).estado, 'libre')
  assert.ok(v.debe(4) > 0 && v.cobroAbierto(v.sesion(), 4))
})

test('piden algo más después de la primera parte: falta lo nuevo más lo que faltaba', async () => {
  const v = await ventana()
  cobra(v, 5)
  const l = unPlatillo(v)
  const antes = v.cuentaDe(v.sesion(), 5)
  v.agregar(5, l.platillo, l.opciones, 2)
  v.enviarACocina(5)
  const mas = centavos(v.cuentaDe(v.sesion(), 5) - antes)
  assert.ok(mas > 0)
  assert.equal(falta(v, 5), centavos(1920.05 + mas * 1.1))
  assert.deepEqual([v.debe(5), v.mesa(5).consumo], [centavos(1745.5 + mas), centavos(1745.5 + mas)])
  assert.equal(cobra(v, 5), centavos(1920.05 + mas * 1.1))
  assert.equal(enElCorte(v), centavos((antes + mas) * 1.1))
})

test('en 3 partes, lo que cambia se reparte entre los que no han pagado', async () => {
  const v = await ventana()
  const en3 = { ...EN_DOS, partes: 3 }
  assert.equal(cobra(v, 5, en3), 1280.03)
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Tardó' }, 'Ana')
  // 10 % de la cuenta completa, no de lo que falta: 3,491 − 349.10 = 3,141.90; con su propina, 3,456.09.
  assert.deepEqual([v.cuentaDe(v.sesion(), 5), falta(v, 5)], [3141.9, centavos(3456.09 - 1280.03)])
  assert.match(texto(v.pantalla()), /\$1,280\.03 · \$1,088\.03 · \$1,088\.03/)
  assert.deepEqual([cobra(v, 5), cobra(v, 5)], [1088.03, 1088.03])
  assert.deepEqual([suma(v.pagosDelTurno(v.sesion()).filter((p) => !p.ejemplo).map((p) => p.total)), enElCorte(v)], [3141.9, 3456.09])
})

test('un descuento más grande que lo que faltaba: falta cero, nunca menos, y se cierra con un toque', async () => {
  const v = await ventana()
  cobra(v, 5, { ...EN_DOS, partes: 3 })
  v.ponerDescuento(5, { tipo: 'pct', valor: 70, motivo: 'Tardó' }, 'Ana')
  const c = v.cobroDe(v.sesion(), 5, EN_DOS)
  // Queda en 1,047.30 más 104.73 de propina, y ya pagaron 1,280.03. Aunque se dijeran 3 partes, ya no hay otra.
  assert.deepEqual([c.falta, c.aPagar, v.debe(5), c.ultima, c.deMas], [0, 0, 0, true, 128])
  assert.match(texto(v.pantalla()), /pagaron de más \$128\.00/)
  const cuantos = v.sesion().pagos.length
  cobra(v, 5)
  assert.equal(v.sesion().pagos.length, cuantos, 'no se anota un cobro de cero')
  assert.deepEqual([v.mesa(5).estado, enElCorte(v)], ['limpiar', 1280.03])
})

test('cancelar el ticket de la primera parte: la mesa vuelve a deber todo, y se cobra con otro folio', async () => {
  const v = await ventana()
  cobra(v, 5, EN_DOS, 'tarjeta')
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  // Aunque se haya mudado entre tanto.
  v.moverCuenta(5, 4)
  cancela(v, folio)
  assert.deepEqual([v.debe(4), v.mesa(4).consumo, falta(v, 4), v.cobroAbierto(v.sesion(), 4), enElCorte(v)], [3491, 3491, 3840.1, undefined, 0])
  assert.match(texto(v.pantalla()), /Total a cobrar/)
  cobra(v, 4)
  assert.notEqual(v.cobroAbierto(v.sesion(), 4).folio, folio)
  cobra(v, 4)
  assert.equal(enElCorte(v), 3840.1)
  assert.equal(v.sesion().cancelaciones.length, 1)
  assert.equal(v.sesion().cancelaciones[0].monto, 1920.05)
})

test('cancelar un ticket ya cerrado no le abre cuenta a nadie', async () => {
  const v = await ventana()
  cobra(v, 5)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  cobra(v, 5)
  v.limpiarMesa(5)
  v.abrirMesa(5, 2, 0)
  cancela(v, folio)
  assert.deepEqual([v.debe(5), enElCorte(v), v.mesa(5).estado], [0, 0, 'sentada'])
})

test('con una parte cobrada no se libera, no sale de servicio ni se quita del mapa, aunque cancelen todo', async () => {
  const v = await ventana()
  cobra(v, 5)
  const zona = v.mesa(5).zona
  for (const l of v.lineasDe(v.sesion(), 5)) v.cancelarLinea(5, l.id, l.cantidad, { motivo: 'Se acabó', quien: 'Ana', autorizo: 'Itzel' })
  assert.deepEqual([v.lineasDe(v.sesion(), 5).length, v.debe(5)], [0, 0])
  const antes = v.sesion()
  assert.equal(v.liberarMesa(5), false)
  v.ponerFuera(5, 'Se rompió')
  assert.equal(v.sesion(), antes, 'nada cambió')
  mal(v.editor.quitarMesa(5), /cuenta abierta/)
  mal(v.editor.quitarSeccion(zona), /La 5 tiene la cuenta abierta|mesas/)
  // La pantalla no la da por vacía: se cierra desde ahí.
  assert.match(texto(v.pantalla()), /Falta por cobrar · van 2 de 2 partes/)
  cobra(v, 5)
  assert.deepEqual([v.mesa(5).estado, enElCorte(v)], ['limpiar', 1920.05])
})

test('«Deshacer» de antes de cobrar no le regresa la deuda ni la deja libre', async () => {
  const v = await ventana()
  const antes = v.mesa(5)
  v.pedirCuenta(5)
  cobra(v, 5)
  assert.equal(v.restaurarMesa(antes, 'cuenta'), true)
  assert.deepEqual([v.mesa(5).estado, v.mesa(5).consumo, v.debe(5)], [antes.estado, 1745.5, 1745.5])
  // Abierta, pidió, pagó una parte y quitaron lo que no se había mandado: abrirla ya no se deshace.
  const vacia = v.mesa(4)
  v.abrirMesa(4, 2, 0)
  const l = unPlatillo(v)
  v.agregar(4, l.platillo, l.opciones)
  cobra(v, 4)
  v.cambiarCantidad(4, v.lineasDe(v.sesion(), 4)[0].id, 0)
  assert.equal(v.restaurarMesa(vacia, 'sentada'), false)
  assert.ok(v.cobroAbierto(v.sesion(), 4))
})

test('cada parte se cuenta en el turno en que se cobró', async () => {
  const v = await ventana()
  cobra(v, 5)
  assert.equal(enElCorte(v), 1920.05)
  v.cerrarTurno(2000)
  v.abrirTurno(2000, 'Luis Prueba')
  assert.equal(enElCorte(v), 0)
  cobra(v, 5, EN_DOS, 'transferencia')
  assert.deepEqual([enElCorte(v), v.cobradoCon(v.sesion(), 'transferencia')], [1920.05, 1745.5])
})

// ─── Historias al azar ──────────────────────────────────────────────────────

const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
/** Tres en `npm test`. Para buscar más a fondo: PARTES_SEMILLAS=desde:cuántas node --test … */
const [DESDE, CUANTAS] = (process.env.PARTES_SEMILLAS ?? '0:3').split(':').map(Number)
test('lo que falta más lo pagado siempre es la cuenta, pase lo que pase entre parte y parte', async () => {
  for (let k = 0; k < CUANTAS; k++) {
    const dado = azar(7 + (DESDE + k) * 31)
    const uno = (xs) => xs[Math.floor(dado() * xs.length)]
    const v = await ventana()
    let [n, ultima] = [5, '']
    const base = unPlatillo(v)
    const vivos = () => v.sesion().pagos.filter((p) => !p.ejemplo && !p.cancelado)
    const elegido = () => ({ propina: uno([{ modo: 'pct', valor: uno([0, 10, 12.5, 15]) }, { modo: 'monto', valor: uno([0, 33.33, 100]) }]), partes: 1 + Math.floor(dado() * 5), modo: uno(['iguales', 'platillos']), reparto: Object.fromEntries(v.lineasDe(v.sesion(), n).flatMap((l) => (dado() < 0.5 ? [[`${l.id}#0`, Math.floor(dado() * 5)]] : []))) })
    const acciones = {
      cobra: () => cobra(v, n, elegido(), uno(['efectivo', 'tarjeta', 'transferencia'])),
      pide: () => { v.agregar(n, base.platillo, base.opciones, 1 + Math.floor(dado() * 3)); v.enviarACocina(n) },
      cancela: () => { const l = uno(v.lineasDe(v.sesion(), n)); if (l) v.cancelarLinea(n, l.id, 1, { motivo: 'x', quien: 'y', autorizo: 'z' }) },
      cortesia: () => { const l = uno(v.lineasDe(v.sesion(), n)); if (l) v.ponerCortesia(n, l.id, dado() < 0.6 ? { motivo: 'x', autorizo: 'z' } : null) },
      descuento: () => v.ponerDescuento(n, uno([null, { tipo: 'pct', valor: uno([5, 33, 100]), motivo: 'x' }, { tipo: 'monto', valor: uno([50, 777.77]), motivo: 'x' }])),
      muda: () => { const a = uno(v.sesion().mesas.filter(v.recibeCuenta)); if (a && v.moverCuenta(n, a.n)) { v.limpiarMesa(n); n = a.n } },
      une: () => { const a = uno(v.sesion().mesas.filter((m) => m.estado === 'libre')); if (a) v.unirMesas(n, a.n) },
      separa: () => v.separarMesas(n),
      numero: () => { const a = String(100 + Math.floor(dado() * 800)); if (v.editor.nombrarMesa(n, a).ok) n = Number(a) },
      libera: () => { const abierta = v.cobroAbierto(v.sesion(), n); if (abierta) assert.equal(v.liberarMesa(n), false) },
      anula: () => { const p = uno(vivos()); if (p) cancela(v, p.folio) },
      turno: () => { v.cerrarTurno(2000); v.abrirTurno(2000, 'Ana') },
      // Se toca «Cobrar» y, antes de que llegue el pago, pasa algo más: se anota lo que se tomó, y sólo se cierra si no falta nada.
      aMedias: () => {
        const c = v.cobroDe(v.sesion(), n, elegido())
        const t = v.tomarCobro(v.sesion(), n, c, uno(['efectivo', 'tarjeta', 'transferencia']))
        const pasa = Array.from({ length: 1 + Math.floor(dado() * 3) }, () => uno(['pide', 'anota', 'cancela', 'cortesia', 'descuento', 'muda', 'une', 'separa', 'numero', 'anula']))
        pasa.forEach((x) => (x === 'anota' ? v.agregar(n, base.platillo, base.opciones, 1) : acciones[x]()))
        const [habia, debia] = [suma(vivos().map((p) => p.total + p.propina)), v.cobroDe(v.sesion(), n, c.ajuste).falta]
        const porEnviar = pasa.includes('anota') && v.lineasDe(v.sesion(), n).some((l) => !l.enviada)
        const r = v.terminarCobro(t)
        const donde = `semilla ${DESDE + k}, a medias: ${pasa}`
        assert.equal(suma(vivos().map((p) => p.total + p.propina)), centavos(habia + c.aPagar), donde)
        assert.deepEqual([r.mesa, r.falta], [n, Math.max(0, centavos(debia - c.aPagar))], donde)
        assert.equal(r.abierta, !c.ultima || r.falta > 0 || porEnviar, donde)
        assert.equal(v.mesa(n).estado === 'limpiar', !r.abierta, donde)
        if (v.cobroAbierto(v.sesion(), n)) assert.equal(v.cobroDe(v.sesion(), n, EN_DOS).falta, r.falta, donde)
        v.soltarCobro()
      },
    }
    for (let paso = 0; paso < 120; paso++) {
      if (v.mesa(n).estado === 'limpiar') v.limpiarMesa(n)
      if (v.mesa(n).estado === 'libre') v.abrirMesa(n, 2, 0)
      const cual = uno(Object.keys(acciones))
      if (['cobra', 'aMedias'].includes(cual) && !v.cobroAbierto(v.sesion(), n) && !v.brutoDe(v.sesion(), n)) continue
      const antes = v.cobroDe(v.sesion(), n, { ...EN_DOS })
      const eran = suma(vivos().map((p) => p.total + p.propina))
      const devuelve = acciones[cual]()
      const donde = `semilla ${DESDE + k}, paso ${paso}: ${ultima} → ${cual}`
      ultima = cual
      const s = v.sesion()
      const c = v.cobroDe(s, n, EN_DOS)
      const pagado = suma(v.partesPagadas(s, n).map((p) => p.total + p.propina))
      assert.ok(c.falta >= 0 && v.debe(n) >= 0, donde)
      assert.equal(centavos(c.falta - c.deMas), centavos(c.total - pagado), donde)
      assert.equal(suma(c.montos), centavos(pagado + c.falta), `${donde}: las partes suman lo pagado y lo que falta`)
      assert.ok(c.aPagar > 0 || c.falta === 0, `${donde}: si falta algo, a alguien le toca`)
      assert.ok(c.montos.every((x) => x >= 0) && c.suConsumo >= 0 && c.suConsumo <= c.aPagar + 1e-9, donde)
      assert.ok(vivos().every((p) => p.total >= 0 && p.propina >= 0), `${donde}: nada se cobra en negativo`)
      if (cual === 'cobra') assert.equal(suma(vivos().map((p) => p.total + p.propina)), centavos(eran + devuelve), `${donde}: entra lo que se cobró`)
      else if (!['anula', 'aMedias'].includes(cual)) assert.equal(suma(vivos().map((p) => p.total + p.propina)), eran, `${donde}: sólo cobrar mueve lo cobrado`)
      if (['muda', 'une', 'separa', 'numero', 'libera', 'turno'].includes(cual)) assert.deepEqual([c.falta, c.montos, c.folio], [antes.falta, antes.montos, antes.folio], `${donde}: la cuenta va con la mesa`)
      // Cada cobro abierto es de una mesa que se ve, con gente, y su folio tiene al menos un pago vivo.
      for (const [m, abierto] of Object.entries(s.cobros ?? {})) {
        assert.ok(!['libre', 'limpiar', 'fuera', 'reservada'].includes(v.mesa(Number(m))?.estado ?? 'libre'), `${donde}: la ${m}`)
        assert.ok(s.pagos.some((p) => p.folio === abierto.folio && !p.cancelado), donde)
      }
      assert.ok(Object.keys(s.cobros ?? {}).every((m) => Number(m) === n), donde)
    }
  }
})

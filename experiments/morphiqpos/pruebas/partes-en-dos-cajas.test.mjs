// Una cuenta dividida que se cobra en dos cajas, o en una con su corte en medio: cada turno cuenta lo que él cobró, y cancelar
// sólo toca el turno abierto. Un corte ya cerrado no cambia solo. Corre con `npm test`.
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
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'dos-cajas-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import { HojaTickets } from '~/ui/caja'
    export const tickets = (mesa) => renderToStaticMarkup(createElement(HojaTickets, { abierta: true, mesa, alCerrar() {} }))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

/** Una ventana nueva, con Barra recién abierta y la mesa 5 por cobrar: $3,840.10 con su propina. */
async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  return { ...v, mesa: (n) => v.sesion().mesas.find((m) => m.n === n) }
}
const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const METODOS = ['efectivo', 'tarjeta', 'transferencia']
const enPartes = (partes) => ({ propina: { modo: 'pct', valor: 10 }, partes, modo: 'iguales', reparto: {} })
/** Cobra la parte que sigue de la mesa 5, como el botón de la pantalla. Devuelve lo que pagó. */
function cobra(v, metodo = 'efectivo', partes = 2) {
  const c = v.cobroDe(v.sesion(), 5, enPartes(partes))
  v.cobrarParte(5, c, metodo)
  if (c.ultima) v.cobrarMesa(5)
  return c.aPagar
}
const falta = (v) => v.cobroDe(v.sesion(), 5, enPartes(2)).falta
const cancela = (v, folio) => v.cancelarTicket(folio, { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' })
/** Lo que dice el corte de una caja: venta por método y propina. Lo de su último turno, si ya está cerrado. */
function corteDe(v, id) {
  const s = v.sesion()
  const suya = { ...s, ...v.cajaDe(s, id), aqui: id }
  const propina = v.propinasCobradas(suya)
  const venta = Object.fromEntries(METODOS.map((m) => [m, v.cobradoCon(suya, m)]))
  return { venta, propina, todo: suma([...Object.values(venta), propina]), tickets: v.ticketsDe(v.pagosDelTurno(suya)) }
}
const enDinero = ({ venta, propina }) => ({ venta, propina })
/** Lo que los clientes tienen pagado de la mesa 5, en todos los turnos. */
const pagado = (v) => suma(v.sesion().pagos.filter((p) => !p.ejemplo && !p.cancelado).map((p) => p.total + p.propina))
const laHoja = (v) => v.tickets().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** Cierra Barra y abre Para llevar en este aparato. */
function aLaOtra(v) {
  v.cerrarTurno(2000)
  v.usarCaja('llevar')
  v.abrirTurno(2000, 'Luis Prueba')
}
/** Las dos abiertas al mismo tiempo, y se cobra en Para llevar. */
function lasDosAbiertas(v) {
  v.usarCaja('llevar')
  v.abrirTurno(2000, 'Luis Prueba')
}

for (const [como, sigue] of [['Barra ya hizo su corte', aLaOtra], ['las dos abiertas', lasDosAbiertas]]) {
  test(`una parte en cada caja: cada una cuenta la suya y juntas suman la cuenta (${como})`, async () => {
    const v = await ventana()
    const uno = cobra(v, 'efectivo')
    sigue(v)
    const dos = cobra(v, 'tarjeta')
    const [barra, llevar] = [corteDe(v, 'barra'), corteDe(v, 'llevar')]
    assert.deepEqual([barra.todo, llevar.todo, suma([barra.todo, llevar.todo])], [uno, dos, 3840.1])
    assert.deepEqual([barra.venta, llevar.venta], [{ efectivo: 1745.5, tarjeta: 0, transferencia: 0 }, { efectivo: 0, tarjeta: 1745.5, transferencia: 0 }])
    assert.deepEqual([barra.propina, llevar.propina], [174.55, 174.55])
    assert.equal(v.mesa(5).estado, 'limpiar')
  })

  test(`cancelar en una caja no toca a la otra, ni en la venta ni en la propina (${como})`, async () => {
    const v = await ventana()
    cobra(v, 'efectivo', 3)
    sigue(v)
    const antes = enDinero(corteDe(v, 'barra'))
    const dos = cobra(v, 'tarjeta', 3)
    const { folio } = v.cobroAbierto(v.sesion(), 5)
    cancela(v, folio)
    assert.deepEqual(enDinero(corteDe(v, 'barra')), antes, 'la otra caja sigue igual')
    assert.equal(corteDe(v, 'llevar').todo, 0)
    // La mesa vuelve a deber sólo esa parte, en la misma cuenta y con el mismo reparto.
    assert.deepEqual([falta(v), v.cobroAbierto(v.sesion(), 5).folio, v.cobroAbierto(v.sesion(), 5).pagaron], [suma([3840.1, -antes.propina, -antes.venta.efectivo]), folio, [0]])
    assert.equal(v.mesa(5).consumo, v.consumoDe(v.sesion(), 5))
    assert.deepEqual(v.sesion().cancelaciones.map((c) => c.monto), [dos])
    // Se vuelve a cobrar esa parte y la que falta.
    assert.equal(cobra(v, 'transferencia', 3), dos)
    cobra(v, 'efectivo', 3)
    assert.deepEqual([v.mesa(5).estado, pagado(v), suma([corteDe(v, 'barra').todo, corteDe(v, 'llevar').todo])], ['limpiar', 3840.1, 3840.1])
    // En la lista, lo cancelado va aparte de lo que se volvió a cobrar con ese folio.
    assert.deepEqual(corteDe(v, 'llevar').tickets.filter((t) => t.folio === folio).map((t) => [!!t.cancelado, t.pagos.length, suma([t.total, t.propina])]), [[false, 2, suma([3840.1, -antes.propina, -antes.venta.efectivo])], [true, 1, dos]])
  })
}

test('una caja con su corte en medio: cancelar no cambia el corte que ya se hizo', async () => {
  const v = await ventana()
  cobra(v)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  const antes = enDinero(corteDe(v, 'barra'))
  const primero = v.sesion().turno.folio
  v.cerrarTurno(2000)
  v.abrirTurno(2000, 'Luis Prueba')
  // Todavía no cobra nada en este turno: aquí no hay nada que cancelar.
  const sinTocar = v.sesion()
  cancela(v, folio)
  assert.equal(v.sesion(), sinTocar)
  const dos = cobra(v, 'tarjeta')
  cancela(v, folio)
  assert.equal(corteDe(v, 'barra').todo, 0)
  const del = (turno) => v.sesion().pagos.filter((p) => p.turno === turno && p.folio === folio)
  assert.deepEqual(del(primero).map((p) => [p.total, p.propina, p.cancelado]), [[antes.venta.efectivo, antes.propina, undefined]])
  // Ya se había cerrado con la segunda parte: el dinero se devuelve, y lo del corte de antes sigue pagado.
  assert.deepEqual([pagado(v), v.sesion().cancelaciones.map((c) => c.monto)], [1920.05, [dos]])
})

test('cancelar las dos, cada una en su caja: la mesa vuelve a deber todo, con otro folio', async () => {
  const v = await ventana()
  const uno = cobra(v, 'efectivo', 3)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  lasDosAbiertas(v)
  const dos = cobra(v, 'tarjeta', 3)
  // Primero la de Barra, que fue la primera en pagar: quien queda pagado es el segundo.
  v.usarCaja('barra')
  cancela(v, folio)
  assert.deepEqual([v.cobroAbierto(v.sesion(), 5).pagaron, corteDe(v, 'barra').todo, corteDe(v, 'llevar').todo], [[1], 0, dos])
  v.usarCaja('llevar')
  cancela(v, folio)
  assert.deepEqual([v.cobroAbierto(v.sesion(), 5), falta(v), v.mesa(5).consumo, pagado(v)], [undefined, 3840.1, 3491, 0])
  assert.deepEqual(v.sesion().cancelaciones.map((c) => c.monto), [uno, dos])
  // Cancelar otra vez no devuelve dos veces.
  cancela(v, folio)
  assert.equal(v.sesion().cancelaciones.length, 2)
  cobra(v)
  assert.notEqual(v.cobroAbierto(v.sesion(), 5).folio, folio)
})

test('con la mesa ya cerrada: se devuelve lo de esta caja, lo de la otra sigue pagado y nadie queda debiendo', async () => {
  const v = await ventana()
  const uno = cobra(v)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  aLaOtra(v)
  const dos = cobra(v, 'tarjeta')
  v.limpiarMesa(5)
  v.abrirMesa(5, 2, 0)
  cancela(v, folio)
  assert.deepEqual([corteDe(v, 'barra').todo, corteDe(v, 'llevar').todo, v.sesion().cancelaciones.map((c) => c.monto)], [uno, 0, [dos]])
  assert.deepEqual([v.mesa(5).estado, v.mesa(5).consumo, v.cobroAbierto(v.sesion(), 5)], ['sentada', 0, undefined])
})

test('cerrada, cobrada en dos cajas y cancelada sólo en una: las dos dicen cuánto falta por devolver y dónde', async () => {
  for (const enBarra of [true, false]) {
    const v = await ventana()
    const uno = cobra(v)
    const { folio } = v.cobroAbierto(v.sesion(), 5)
    lasDosAbiertas(v)
    const dos = cobra(v, 'tarjeta')
    assert.deepEqual([v.mesa(5).estado, v.faltaDevolver(v.sesion(), folio)], ['limpiar', undefined], 'pagada y sin cancelar no le falta nada')
    if (enBarra) v.usarCaja('barra')
    cancela(v, folio)
    const [monto, donde] = enBarra ? [dos, 'Para llevar'] : [uno, 'Barra']
    assert.deepEqual(v.faltaDevolver(v.sesion(), folio), [{ caja: enBarra ? 'llevar' : 'barra', monto }])
    // Se lee igual desde la que ya devolvió y desde la que falta.
    for (const c of ['barra', 'llevar']) {
      v.usarCaja(c)
      assert.ok(laHoja(v).includes(`Falta devolver ${new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(monto)} en ${donde}`), laHoja(v))
    }
    v.usarCaja(enBarra ? 'llevar' : 'barra')
    cancela(v, folio)
    assert.deepEqual([v.faltaDevolver(v.sesion(), folio), pagado(v)], [undefined, 0])
    assert.doesNotMatch(laHoja(v), /Falta devolver/)
  }
})

test('si la otra parte ya entró en un corte, lo dice; y con la cuenta abierta no falta devolver: se vuelve a deber', async () => {
  const v = await ventana()
  const uno = cobra(v)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  aLaOtra(v)
  cobra(v, 'tarjeta')
  cancela(v, folio)
  assert.deepEqual(v.faltaDevolver(v.sesion(), folio), [{ caja: null, monto: uno }])
  assert.match(laHoja(v), /Falta devolver \$1,920\.05 de un corte ya hecho/)

  // Se cancela una parte a medio cobro, se vuelve a cobrar y se cierra: está pagada completa, aunque lleve algo cancelado.
  const x = await ventana()
  cobra(x, 'efectivo', 3)
  const suyo = x.cobroAbierto(x.sesion(), 5).folio
  lasDosAbiertas(x)
  cobra(x, 'tarjeta', 3)
  cancela(x, suyo)
  assert.equal(x.faltaDevolver(x.sesion(), suyo), undefined)
  cobra(x, 'tarjeta', 3)
  cobra(x, 'tarjeta', 3)
  assert.deepEqual([x.mesa(5).estado, pagado(x), x.faltaDevolver(x.sesion(), suyo)], ['limpiar', 3840.1, undefined])
  assert.doesNotMatch(laHoja(x), /Falta devolver/)
})

test('sin turno abierto no se cancela nada: ese corte ya se hizo', async () => {
  const v = await ventana()
  cobra(v)
  const { folio } = v.cobroAbierto(v.sesion(), 5)
  v.cerrarTurno(2000)
  const antes = v.sesion()
  cancela(v, folio)
  assert.equal(v.sesion(), antes)
})

test('la hoja dice cuánto se devuelve, de qué caja, y que la otra parte no se toca', async () => {
  const v = await ventana()
  cobra(v, 'efectivo', 3)
  let hoja = laHoja(v)
  assert.match(hoja, /van 1 de 3 partes/)
  assert.match(hoja, /Barra devuelve \$1,280\.03 en efectivo\. La mesa vuelve a deber la cuenta completa\./)
  assert.doesNotMatch(hoja, /no se toca/)
  aLaOtra(v)
  cobra(v, 'tarjeta', 3)
  hoja = laHoja(v)
  // Van dos entre las dos cajas, aunque aquí se haya cobrado una.
  assert.match(hoja, /van 2 de 3 partes/)
  assert.match(hoja, /Para llevar devuelve \$1,280\.03 con tarjeta\. La mesa vuelve a deber esa cantidad\. La otra parte, de \$1,280\.03, se cobró en otro turno y no se toca\./)
  // Con la mesa cerrada y dos formas de pago aquí.
  cobra(v, 'efectivo', 3)
  hoja = laHoja(v)
  assert.match(hoja, /2 de 3 partes/)
  assert.match(hoja, /Para llevar devuelve \$2,560\.07: \$1,280\.03 con tarjeta y \$1,280\.04 en efectivo\. La otra parte, de \$1,280\.03, se cobró en otro turno y no se toca\./)
  assert.doesNotMatch(hoja, /vuelve a deber/)
  // Lo ya cancelado sólo dice que se canceló: no cuántas partes van.
  cancela(v, v.sesion().pagos.at(-1).folio)
  assert.doesNotMatch(laHoja(v), /partes · |\d de 3 partes/)
})

test('al azar entre dos cajas: lo pagado más lo que falta es la cuenta, y los cortes suman lo pagado', async () => {
  let semilla = Number(process.env.DOS_CAJAS_SEMILLA ?? 11)
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  for (let k = 0; k < Number(process.env.DOS_CAJAS_CUANTAS ?? 12); k++) {
    const v = await ventana()
    const partes = 2 + azar(4)
    /** Lo que decía cada corte cuando se cerró. */
    const cerrados = []
    const deTurno = (turno) => suma(v.sesion().pagos.filter((p) => p.turno === turno && !p.ejemplo && !p.cancelado).map((p) => p.total + p.propina))
    const cierra = () => {
      const { folio } = v.sesion().turno
      v.cerrarTurno(2000)
      cerrados.push([folio, deTurno(folio)])
    }
    for (let i = 0; i < 24; i++) {
      const cuenta = v.cobroAbierto(v.sesion(), 5)
      const abierta = v.mesa(5).estado !== 'limpiar'
      const pasos = [
        () => v.sesion().turno && abierta && cobra(v, METODOS[azar(3)], partes),
        () => v.sesion().turno && cuenta && cancela(v, cuenta.folio),
        () => (v.sesion().turno ? cierra() : v.abrirTurno(2000, 'Ana Prueba')),
        () => v.usarCaja(azar(2) ? 'barra' : 'llevar'),
      ]
      pasos[azar(6) % 4]()
      const paso = `historia ${k}, paso ${i}`
      const debe = v.mesa(5).estado === 'limpiar' ? 0 : falta(v)
      assert.equal(suma([pagado(v), debe]), 3840.1, paso)
      for (const [turno, dijo] of cerrados) if (v.sesion().turno?.folio !== turno) assert.equal(deTurno(turno), dijo, `${paso}: cambió un corte cerrado`)
      assert.equal(suma([...new Set(v.sesion().pagos.map((p) => p.turno))].map(deTurno)), pagado(v), paso)
    }
  }
})

test('desde una cuenta a medias sólo se ven sus pagos, y si se cobraron en otra caja lo dice', async () => {
  const v = await ventana()
  cobra(v, 'efectivo', 3)
  const folio = v.sesion().pagos.at(-1).folio
  const otra = v.sesion().mesas.find((m) => m.n !== 5 && m.estado === 'comiendo' && v.cuentaDe(v.sesion(), m.n) > 0).n
  v.cobrarParte(otra, v.cobroDe(v.sesion(), otra, enPartes(1)), 'tarjeta')
  v.cobrarMesa(otra)
  const suFolio = v.sesion().pagos.at(-1).folio
  assert.ok(v.tickets().includes(folio) && v.tickets().includes(suFolio))
  assert.ok(v.tickets(5).includes(folio) && !v.tickets(5).includes(suFolio))
  v.usarCaja('llevar')
  v.abrirTurno(2000, 'Luis Prueba')
  assert.ok(!v.tickets(5).includes(folio))
  assert.match(v.tickets(5), /Se cobró en otra caja o en otro turno\./)
  // De regreso en la suya se cancela: ya no queda nada pagado, y no culpa a otra caja.
  v.usarCaja('barra')
  cancela(v, folio)
  assert.match(v.tickets(5), /Ya no hay nada pagado de esta cuenta\./)
})

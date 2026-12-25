// El anticipo de una reserva: lo que ya se pagó en línea baja lo que falta, una sola vez, y nunca se pierde. Aquí se compara
// siempre lo mismo: lo que pagaron en la caja, más lo que puso el anticipo, es la cuenta; y lo que sobró queda dicho.
// Corre con `npm test`.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const traer = createRequire(import.meta.url)
const REACT = traer.resolve('react')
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
/** El código armado, en memoria: cada ventana lo corre desde cero. */
let codigo
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export { conMapa, poner } from '~/site/datos/estado'; export { partesDeCorte, partesDeTicket, partesDePrecuenta, ticketDeMuestra } from '~/ui/papeles'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Cobrar from '~/routes/cobrar'
    export const pantalla = () => renderToStaticMarkup(createElement(Cobrar))`
  const { outputFiles } = await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node', outfile: 'm.cjs', alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', logOverride: { 'empty-import-meta': 'silent' } })
  codigo = new Function('require', 'module', 'exports', outputFiles.find((f) => f.path.endsWith('.cjs')).text)
})

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const SIN = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
const DIEZ = { ...SIN, propina: { modo: 'pct', valor: 10 } }
const FIRMA = { motivo: 'Prueba', quien: 'Caja', autorizo: 'Gerencia' }

/** Una ventana nueva con la caja abierta y `cuantas` mesas recién sentadas, cada una con su pedido. */
async function ventana(cuantas = 1) {
  const suyo = { exports: {} }
  codigo(traer, suyo, suyo.exports)
  const m = suyo.exports
  if (!m.sesion().turno) m.abrirTurno(2000, 'Ana Prueba')
  const mesas = m.sesion().mesas.filter((x) => x.estado === 'libre').slice(0, cuantas + 2).map((x) => x.n)
  const libre = () => m.sesion().mesas.find((x) => x.estado === 'libre').n
  const pide = (n, k = 2) => m.agregar(n, 'flan', {}, k)
  mesas.slice(0, cuantas).forEach((n) => (m.abrirMesa(n, 2, 0), pide(n)))
  const cobra = (n, ajuste = SIN, metodo = 'efectivo') => m.terminarCobro(m.tomarCobro(m.sesion(), n, m.cobroDe(m.sesion(), n, ajuste), metodo))
  const cerrados = () => m.sesion().anticiposCerrados ?? []
  const pagado = (folio) => m.sesion().pagos.filter((p) => p.folio === folio && !p.cancelado)
  return { m, mesas, libre, pide, cobra, cerrados, pagado }
}
/** Lo que pagaron en la caja más lo que puso el anticipo es la cuenta, y del anticipo no falta ni sobra un centavo sin decir. */
function cuadra(v, folio, cuenta, monto, reserva = 'R-1') {
  const uno = v.cerrados().find((a) => a.folio === reserva)
  assert.ok(uno, 'el anticipo quedó anotado')
  assert.equal(centavos(suma(v.pagado(folio).map((p) => p.total)) + uno.usado / 100), cuenta)
  assert.ok(Number.isInteger(uno.usado) && uno.usado >= 0 && uno.usado <= monto)
  assert.equal(uno.monto, monto)
  return uno
}

test('baja lo que falta por cobrar, y la propina sale de la cuenta completa', async () => {
  const v = await ventana(), [n] = v.mesas
  const cuenta = v.m.cuentaDe(v.m.sesion(), n)
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1', cliente: 'Ana Prueba' }), true)
  assert.equal(v.m.consumoDe(v.m.sesion(), n), centavos(cuenta - 50))
  assert.equal(v.m.sesion().mesas.find((x) => x.n === n).consumo, centavos(cuenta - 50), 'el mapa también lo sabe')
  const c = v.m.cobroDe(v.m.sesion(), n, DIEZ)
  assert.deepEqual([c.cuenta, c.anticipo, c.sobra, c.montoPropina, c.falta], [cuenta, 50, 0, centavos(cuenta / 10), centavos(cuenta * 1.1 - 50)])
  const { folio, abierta } = v.cobra(n, DIEZ)
  assert.equal(abierta, false)
  assert.equal(suma(v.pagado(folio).map((p) => p.propina)), centavos(cuenta / 10), 'la propina la cobra la caja, no el anticipo')
  const uno = cuadra(v, folio, cuenta, 5000)
  assert.deepEqual([uno.usado, uno.ticket, uno.mesa], [5000, folio, n])
  assert.equal(v.m.sesion().anticipos?.[n], undefined)
})

test('cada folio cuenta una sola vez: ni dos veces en su mesa, ni en otra, ni después de cobrado', async () => {
  const v = await ventana(2), [n, otra] = v.mesas
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' }), true)
  const antes = v.m.sesion()
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' }), false)
  assert.equal(v.m.ponerAnticipo(otra, { monto: 5000, folio: 'R-1' }), false)
  assert.equal(v.m.ponerAnticipo(n, { monto: 7000, folio: 'R-2' }), false, 'la cuenta ya trae uno')
  assert.equal(v.m.sesion(), antes, 'no movió nada')
  v.cobra(n)
  assert.equal(v.m.ponerAnticipo(otra, { monto: 5000, folio: 'R-1' }), false)
  assert.equal(v.cerrados().length, 1)
})

test('sólo centavos enteros, con folio y en una mesa con gente', async () => {
  const v = await ventana(), [n] = v.mesas
  for (const monto of [0, -100, 50.5, NaN, Infinity, '5000', undefined]) assert.equal(v.m.ponerAnticipo(n, { monto, folio: 'R-1' }), false, String(monto))
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: '' }), false)
  assert.equal(v.m.ponerAnticipo(v.libre(), { monto: 5000, folio: 'R-1' }), false, 'libre')
  assert.equal(v.m.ponerAnticipo(9999, { monto: 5000, folio: 'R-1' }), false, 'no existe')
  assert.equal(v.m.sesion().anticipos, undefined)
})

test('no es de esta caja: ni efectivo, ni venta con tarjeta, ni lo que debe haber en el cajón', async () => {
  const v = await ventana(), [n] = v.mesas
  const cifras = () => { const s = v.m.sesion(); return [v.m.loDelCajon(s).debeHaber, ...['efectivo', 'tarjeta', 'transferencia'].map((x) => v.m.cobradoCon(s, x)), s.pagos.length] }
  const antes = cifras()
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  assert.deepEqual(cifras(), antes)
  const falta = v.m.consumoDe(v.m.sesion(), n)
  v.cobra(n)
  assert.deepEqual(cifras(), [centavos(antes[0] + falta), centavos(antes[1] + falta), antes[2], antes[3], antes[4] + 1], 'sólo entra lo que faltaba')
})

test('más grande que la cuenta: se cierra en $0 y queda dicho cuánto sobró', async () => {
  const v = await ventana(), [n] = v.mesas
  const cuenta = v.m.cuentaDe(v.m.sesion(), n), monto = Math.round(cuenta * 100) + 12345
  v.m.ponerAnticipo(n, { monto, folio: 'R-1' })
  const c = v.m.cobroDe(v.m.sesion(), n, SIN)
  assert.deepEqual([c.falta, c.aPagar, c.anticipo, c.sobra, c.deMas], [0, 0, cuenta, 123.45, 0])
  const antes = v.m.loDelCajon(v.m.sesion()).debeHaber
  const { folio, abierta, sobra } = v.cobra(n)
  assert.deepEqual([abierta, sobra], [false, 123.45], 'y lo dice al cerrar')
  assert.equal(v.m.loDelCajon(v.m.sesion()).debeHaber, antes, 'no salió ni entró efectivo')
  const uno = cuadra(v, folio, cuenta, monto)
  assert.equal(uno.monto - uno.usado, 12345)
})

test('cubre la cuenta y dejan propina: la caja cobra sólo la propina', async () => {
  const v = await ventana(), [n] = v.mesas
  const cuenta = v.m.cuentaDe(v.m.sesion(), n)
  v.m.ponerAnticipo(n, { monto: Math.round(cuenta * 100) + 100000, folio: 'R-1' })
  const { folio } = v.cobra(n, DIEZ)
  assert.deepEqual(v.pagado(folio).map((p) => [p.total, p.propina]), [[0, centavos(cuenta / 10)]])
  cuadra(v, folio, cuenta, Math.round(cuenta * 100) + 100000)
})

test('sigue a la cuenta si la mudan o le cambian el número a la mesa', async () => {
  const v = await ventana(), [n] = v.mesas
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  const a = v.libre()
  assert.equal(v.m.moverCuenta(n, a), true)
  assert.deepEqual([v.m.sesion().anticipos[n], v.m.sesion().anticipos[a].folio], [undefined, 'R-1'])
  const s = v.m.sesion(), nuevo = 90
  const mapa = { ...s.mapa, mesas: s.mapa.mesas.map((x) => (x.n === a ? { ...x, n: nuevo } : x)) }
  v.m.poner(v.m.conMapa(s, s.mapa, mapa))
  assert.equal(v.m.sesion().anticipos[nuevo]?.folio, 'R-1')
  const cuenta = v.m.cuentaDe(v.m.sesion(), nuevo)
  cuadra(v, v.cobra(nuevo).folio, cuenta, 5000)
})

test('con mesas unidas es de la cuenta donde se puso, paguen en el orden que paguen', async () => {
  for (const primero of [0, 1]) {
    const v = await ventana(), [n] = v.mesas, con = v.libre()
    v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
    v.m.unirMesas(n, con)
    v.pide(con, 3)
    const cuentas = { [n]: v.m.cuentaDe(v.m.sesion(), n), [con]: v.m.cuentaDe(v.m.sesion(), con) }
    const orden = primero ? [con, n] : [n, con]
    const folios = {}
    for (const x of orden) folios[x] = v.cobra(x).folio
    cuadra(v, folios[n], cuentas[n], 5000)
    assert.equal(suma(v.pagado(folios[con]).map((p) => p.total)), cuentas[con])
    assert.equal(v.cerrados().length, 1)
  }
})

test('unida a otra que paga antes, y sin haber pedido nada: el anticipo no se va con ella', async () => {
  const v = await ventana(0)
  const n = v.libre()
  v.m.abrirMesa(n, 2, 0)
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  const con = v.libre()
  v.m.unirMesas(n, con)
  v.pide(con)
  v.cobra(con)
  assert.equal(v.m.sesion().anticipos?.[n]?.folio, 'R-1', 'sigue en su cuenta, que no se ha cerrado')
  v.m.separarMesas(n)
  assert.equal(v.m.sesion().anticipos?.[n]?.folio, 'R-1')
})

test('dividida parejo o por platillos: las partes más el anticipo suman la cuenta y la propina', async () => {
  for (const modo of ['iguales', 'platillos'])
    for (const partes of [2, 3, 7]) {
      const v = await ventana(), [n] = v.mesas
      v.pide(n, 5)
      const cuenta = v.m.cuentaDe(v.m.sesion(), n)
      v.m.ponerAnticipo(n, { monto: 10001, folio: 'R-1' })
      const ajuste = { ...DIEZ, partes, modo }
      const { montos, total } = v.m.cobroDe(v.m.sesion(), n, ajuste)
      assert.equal(centavos(suma(montos) + 100.01), total)
      let q, vueltas = 0
      do q = v.cobra(n, ajuste); while (q.abierta && ++vueltas < 9)
      const pagos = v.pagado(q.folio)
      assert.equal(centavos(suma(pagos.map((p) => p.total + p.propina)) + 100.01), total, `${modo} ${partes}`)
      cuadra(v, q.folio, cuenta, 10001)
    }
})

test('cancelar una parte, o el ticket ya cerrado, no pierde el anticipo', async () => {
  const v = await ventana(2), [n, otra] = v.mesas
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  const cuenta = v.m.cuentaDe(v.m.sesion(), n)
  const parte = v.cobra(n, { ...SIN, partes: 2 })
  assert.equal(parte.abierta, true)
  assert.equal(v.m.cancelarTicket(parte.folio, FIRMA), true)
  assert.deepEqual([v.m.sesion().anticipos[n].monto, v.m.consumoDe(v.m.sesion(), n)], [5000, centavos(cuenta - 50)])
  const { folio } = v.cobra(n)
  cuadra(v, folio, cuenta, 5000)
  // Ya cerrada: se devuelve lo de la caja, y el anticipo entero queda por resolver.
  assert.equal(v.m.cancelarTicket(folio, FIRMA), true)
  const uno = v.cerrados().find((a) => a.folio === 'R-1')
  assert.deepEqual([uno.usado, uno.monto], [0, 5000])
  assert.equal(v.m.ponerAnticipo(otra, { monto: 5000, folio: 'R-1' }), false, 'y no se vuelve a usar solo')
})

test('se van sin pedir: la mesa se libera y el anticipo queda por resolver; «Deshacer» lo regresa', async () => {
  const v = await ventana(0), n = v.libre()
  v.m.abrirMesa(n, 2, 0)
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  const antes = v.m.sesion().mesas.find((x) => x.n === n)
  assert.equal(v.m.liberarMesa(n), true)
  assert.deepEqual(v.cerrados().map((a) => [a.folio, a.usado, a.monto, a.mesa]), [['R-1', 0, 5000, n]])
  assert.equal(v.m.restaurarMesa(antes, 'libre'), true)
  assert.deepEqual([v.cerrados().length, v.m.sesion().anticipos[n].folio], [0, 'R-1'])
  // Con algo pedido no se libera: esa cuenta se cobra.
  v.pide(n)
  assert.equal(v.m.liberarMesa(n), false)
})

test('de una mesa que ya se liberó antes, «Deshacer» no le da a otra gente el anticipo de la primera', async () => {
  const v = await ventana(0), n = v.libre()
  v.m.abrirMesa(n, 2, 0)
  v.m.ponerAnticipo(n, { monto: 50000, folio: 'R-1', cliente: 'Primera' })
  assert.equal(v.m.liberarMesa(n), true)
  v.m.abrirMesa(n, 3, 0)
  const antes = v.m.sesion().mesas.find((x) => x.n === n)
  assert.equal(v.m.liberarMesa(n), true)
  assert.equal(v.m.restaurarMesa(antes, 'libre'), true)
  assert.equal(v.m.sesion().anticipos?.[n], undefined)
  assert.deepEqual(v.cerrados().map((a) => [a.folio, a.monto]), [['R-1', 50000]])
})

test('el folio es el mismo escrito de otro modo: con espacios, con guion o en minúsculas; y sin letras ni números no es un folio', async () => {
  const v = await ventana(2), [n, otra] = v.mesas
  const entra = (folio) => v.m.ponerAnticipo(otra, { monto: 5000, folio })
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'ABC2345' }), true)
  for (const folio of ['ABC2345 ', ' abc2345', 'ABC-2345', 'ABC 2345', 'abc–2345', '', '  ', ' - ']) assert.equal(entra(folio), false, JSON.stringify(folio))
  assert.equal(entra('ABC-2346'), true)
})

test('con otra reserva en pie, la mesa liberada queda apartada, y «Deshacer» también regresa su anticipo', async () => {
  const v = await ventana(0), { n } = v.m.sesion().mesas.find((x) => x.estado === 'reservada')
  v.m.poner({ ...v.m.sesion(), mesas: v.m.sesion().mesas.map((x) => (x.n === n ? { ...x, estado: 'sentada' } : x)) })
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' }), true)
  const antes = v.m.sesion().mesas.find((x) => x.n === n)
  assert.equal(v.m.liberarMesa(n), true)
  const { estado } = v.m.sesion().mesas.find((x) => x.n === n)
  assert.equal(v.m.restaurarMesa(antes, estado), true)
  assert.deepEqual([v.m.sesion().anticipos[n].folio, v.cerrados().length, estado], ['R-1', 0, 'reservada'])
})

test('deshacer «abrir la reserva» deja libre su folio: al sentarla otra vez, vuelve a entrar', async () => {
  const v = await ventana(0), n = v.libre()
  const antes = v.m.sesion().mesas.find((x) => x.n === n)
  v.m.abrirMesa(n, 2, 0)
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  assert.equal(v.m.restaurarMesa(antes, 'sentada'), true)
  assert.deepEqual([v.m.sesion().anticipos?.[n], v.cerrados().length], [undefined, 0])
  v.m.abrirMesa(n, 2, 0)
  assert.equal(v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' }), true)
})

test('al azar: mudan, piden, quitan, dividen, cancelan y cobran; nunca falta ni sobra un centavo sin decir', async () => {
  for (let semilla = 1; semilla <= 60; semilla++) {
    let x = semilla * 7919
    const azar = (k) => (x = (x * 1103515245 + 12345) & 0x7fffffff) % k
    const v = await ventana(2)
    let [n, otra] = v.mesas
    const monto = 1 + azar(90000)
    assert.equal(v.m.ponerAnticipo(n, { monto, folio: 'R-1' }), true)
    const ajuste = { ...SIN, propina: { modo: 'pct', valor: [0, 10, 15][azar(3)] }, partes: 1 + azar(4), modo: ['iguales', 'platillos'][azar(2)] }
    let cerro, vueltas = 0
    while (!cerro && ++vueltas < 60) {
      const s = v.m.sesion()
      const que = azar(6)
      if (que === 0) v.pide(n, 1 + azar(3))
      else if (que === 1 && s.mesas.find((y) => y.n === n).estado !== 'unida') { const a = v.libre(); if (v.m.moverCuenta(n, a)) n = a }
      else if (que === 2) { const f = s.cobros?.[n]?.folio; if (f) v.m.cancelarTicket(f, FIRMA) }
      else if (que === 3) { const l = v.m.lineasDe(s, n); if (l.length > 1) v.m.cancelarLinea(n, l[0].id, FIRMA) }
      else {
        const cuenta = v.m.cuentaDe(s, n)
        const q = v.cobra(n, ajuste)
        if (!q.abierta) cerro = { ...q, cuenta }
      }
      assert.equal(v.m.sesion().anticipos?.[n]?.monto ?? monto, monto)
    }
    assert.ok(cerro, `semilla ${semilla}`)
    const uno = v.cerrados().find((a) => a.folio === 'R-1')
    const caja = suma(v.pagado(cerro.folio).map((p) => p.total))
    // Si después de pagar quitaron algo, lo de la caja puede ser de más, y eso ya se avisa aparte. El anticipo sólo pone lo que falte.
    assert.equal(uno.usado / 100, Math.min(monto / 100, Math.max(0, centavos(cerro.cuenta - caja))), `semilla ${semilla}`)
    if (caja <= cerro.cuenta) assert.equal(centavos(caja + uno.usado / 100), cerro.cuenta, `semilla ${semilla}`)
  }
})

test('en el papel: el anticipo se resta después del total, y sin anticipo el papel es el de siempre', async () => {
  const { m } = await ventana(0)
  const t = m.ticketDeMuestra()
  for (const papel of [m.partesDeTicket, m.partesDePrecuenta]) {
    const sin = papel(t), con = papel({ ...t, anticipo: 200 })
    const i = con.findIndex((p) => p.tipo === 'total')
    assert.deepEqual(con.slice(i + 1, i + 3).map((p) => [p.nombre, p.valor]), [['Anticipo', '−200.00'], ['Por pagar', (t.total - 200).toFixed(2)]])
    assert.deepEqual(con.filter((_, k) => k !== i + 1 && k !== i + 2), sin)
  }
})

test('Corte lo dice aparte de lo que cobró la caja, con lo que sobró y de quién, y sale en su papel', async () => {
  const v = await ventana()
  const { m, mesas: [n] } = v
  const antes = m.cifrasDelTurno(m.sesion()).venta
  const cuenta = m.cuentaDe(m.sesion(), n)
  assert.equal(m.ponerAnticipo(n, { monto: Math.round(cuenta * 100) + 3000, folio: 'R-1', cliente: 'Prueba' }), true)
  assert.deepEqual(m.anticiposDelTurno(m.sesion()), { usado: 0, sobran: [] })
  v.cobra(n)
  const anticipos = m.anticiposDelTurno(m.sesion())
  assert.deepEqual(anticipos, { usado: cuenta, sobran: [{ quien: 'Prueba', monto: 30 }] })
  assert.deepEqual(m.cifrasDelTurno(m.sesion()).venta, antes)
  const papel = m.partesDeCorte({ caja: 'Caja 1', cajera: 'Ana', entrega: 'Ana', fecha: '', desde: '', hasta: '', tickets: 1, contado: 0, diferencia: 0, deposito: 0, alEquipo: 0, fondo: 0, venta: 0, folio: 'C', anticipos })
  assert.ok(papel.some((p) => p.nombre === 'Anticipos, fuera de caja'))
  assert.ok(papel.some((p) => p.nombre === 'Sobró de anticipo · Prueba' && p.valor === '30.00'))
})

test('un sobrante que quedó con la caja cerrada sale en el corte del turno que sigue, y sólo en ése', async () => {
  const { m, libre } = await ventana()
  const n = libre()
  const cierra = () => m.poner({ ...m.sesion(), turno: null, turnoPrevio: m.sesion().turno })
  m.abrirMesa(n, 2, 0)
  assert.equal(m.ponerAnticipo(n, { monto: 10000, folio: 'R-2', cliente: 'Prueba' }), true)
  cierra()
  assert.equal(m.liberarMesa(n), true)
  const suyo = [{ quien: 'Prueba', monto: 100 }]
  assert.deepEqual(m.anticiposDelTurno(m.sesion()).sobran, suyo)
  m.abrirTurno(500, 'Ana Prueba')
  assert.deepEqual(m.anticiposDelTurno(m.sesion()).sobran, suyo)
  cierra()
  m.abrirTurno(500, 'Ana Prueba')
  assert.deepEqual(m.anticiposDelTurno(m.sesion()).sobran, [])
})

/** Cierran la caja y, ya cerrada, se van de una mesa que había dejado $100: ese sobrante todavía no es de ningún turno. */
async function sobraYaCerrada() {
  const { m, libre } = await ventana()
  const n = libre(), mia = m.sesion().aqui
  const cierra = () => assert.equal(m.cerrarTurno(0), true)
  const sobran = () => m.anticiposDelTurno(m.sesion()).sobran.map((x) => x.monto)
  m.abrirMesa(n, 2, 0)
  assert.equal(m.ponerAnticipo(n, { monto: 10000, folio: 'R-2', cliente: 'Prueba' }), true)
  cierra()
  assert.equal(m.liberarMesa(n), true)
  return { m, mia, cierra, sobran }
}

test('si reabren para corregir el corte y cierran otra vez, el sobrante sale en ése y no en el siguiente', async () => {
  const { m, cierra, sobran } = await sobraYaCerrada()
  m.reabrirTurno()
  assert.deepEqual(sobran(), [100])
  cierra()
  assert.deepEqual(sobran(), [100])
  m.abrirTurno(500, 'Ana Prueba')
  assert.deepEqual(sobran(), [])
})

test('con dos cajas, sale en el corte de la que siguió abierta y no en el siguiente de la otra', async () => {
  const { m, mia, cierra, sobran } = await sobraYaCerrada()
  const [otra] = Object.entries(m.sesion().otras).find(([, c]) => c.turno)
  m.usarCaja(otra)
  assert.deepEqual(sobran(), [100])
  cierra()
  m.usarCaja(mia)
  m.abrirTurno(500, 'Ana Prueba')
  assert.deepEqual(sobran(), [])
})

test('un cobro por aclarar que llegó con la caja cerrada tampoco sale en dos cortes si la reabren', async () => {
  const { m, cierra } = await sobraYaCerrada()
  const porAclarar = () => m.porAclararDelTurno(m.sesion()).map((x) => x.monto)
  m.poner({ ...m.sesion(), porAclarar: [{ mesa: 5, monto: 80, hora: '20:00' }] })
  m.reabrirTurno()
  assert.deepEqual(porAclarar(), [80])
  cierra()
  m.abrirTurno(500, 'Ana Prueba')
  assert.deepEqual(porAclarar(), [])
})

test('Cobrar lo dice en su renglón y pide lo que falta; si alcanza para todo, sólo ofrece cerrar la cuenta', async () => {
  const lee = (v, n) => (v.m.elegirMesa(n), v.m.pantalla().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
  const v = await ventana(), [n] = v.mesas
  assert.doesNotMatch(lee(v, n), /anticipo/i)
  v.m.ponerAnticipo(n, { monto: 5000, folio: 'R-1' })
  assert.match(lee(v, n), /anticipo −\$50\.00/)
  assert.match(lee(v, n), /Forma de pago/)
  const w = await ventana(), [k] = w.mesas
  w.m.ponerAnticipo(k, { monto: Math.round(w.m.cuentaDe(w.m.sesion(), k) * 100) + 12345, folio: 'R-1', cliente: 'Ana Prueba' })
  const dice = lee(w, k)
  assert.match(dice, /El anticipo de Ana Prueba cubrió la cuenta/)
  assert.match(dice, /Sobran \$123\.45/)
  assert.match(dice, /Cerrar la cuenta/)
  assert.doesNotMatch(dice, /Forma de pago/)
})

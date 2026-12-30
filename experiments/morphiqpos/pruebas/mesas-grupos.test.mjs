// Mesas unidas: grupos de más de dos, sumar una a una unión, y juntar dos cuentas sin perder ni duplicar nada.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'mesas-'))
  const contents = `export * from '~/site/sesion'; export { poner } from '~/site/datos/estado'; export * from '~/site/cobro'; export * from '~/data/menu';  export { enCocina } from '~/data/cocina'; export { subyacente } from '~/data/salon'; export * as editor from '~/site/mapa'; export { repartirSegun, consumoPorPersona } from '~/ui/cuenta/repartir'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Mesas from '~/routes/mesas'; export * from '~/data/grupos'
    import { JuntarCuentas } from '~/ui/mesas/juntar-cuentas'; export const juntar = (par) => renderToStaticMarkup(createElement(JuntarCuentas, { par, alCerrar() {}, alJuntar() {} }))
    export const pantalla = () => renderToStaticMarkup(createElement(Mesas))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'tsx' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const texto = (h) => h.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const SIN_PARTIR = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
const de = (v, n) => v.sesion().mesas.find((m) => m.n === n)
/** Una mesa con gente y una que se le junta: las del ejemplo que sirven para lo que se prueba. */
const libres = (v) => v.sesion().mesas.filter((m) => m.estado === 'libre').map((m) => m.n)
const conCuenta = (v) => v.sesion().mesas.filter((m) => ['comiendo', 'esperando'].includes(m.estado) && v.cuentaDe(v.sesion(), m.n) > 0).map((m) => m.n)

test('una mesa con gente y dos libres: un grupo de tres con una sola cuenta', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c] = libres(v), antes = v.cuentaDe(v.sesion(), a), era = de(v, a).estado
  assert.equal(v.unirMesas(b, a).ok, true)
  assert.deepEqual(v.grupoDe(v.sesion().mesas, b), [a, b], 'la cuenta la lleva la que tenía gente, aunque se arrastre la libre')
  assert.equal(v.unirMesas(c, b).ok, true, 'se suma tocando cualquiera del grupo')
  for (const n of [a, b, c]) {
    assert.deepEqual(v.grupoDe(v.sesion().mesas, n), [a, b, c])
    assert.equal(de(v, n).estado, 'unida')
  }
  assert.equal(de(v, c).unidaCon, a, 'todas señalan a la que lleva la cuenta')
  assert.equal(v.cuentaDe(v.sesion(), a), antes)
  v.separarMesas(c)
  assert.deepEqual([a, b, c].map((n) => de(v, n).estado), [era, 'libre', 'libre'])
  assert.deepEqual(v.grupoDe(v.sesion().mesas, a), [a])
})

test('dos con gente: las cuentas se juntan y suman lo mismo; cocina sigue a la que quedó', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v)
  v.agregar(b, 'flan', {}, 2)
  const { id } = v.enviarACocina(b)
  v.agregar(b, 'cafe', {})
  const s = v.sesion(), suma = v.cuentaDe(s, a) + v.cuentaDe(s, b), lineas = v.lineasDe(s, a).length + v.lineasDe(s, b).length
  const u = v.unirMesas(b, a, { juntarCuentas: true })
  assert.deepEqual([u.ok, u.principal, u.juntan], [true, a, [b]])
  assert.equal(v.cuentaDe(v.sesion(), a), suma)
  assert.equal(v.cuentaDe(v.sesion(), b), 0)
  assert.equal(v.lineasDe(v.sesion(), a).length, lineas)
  assert.equal(v.sesion().cocina.find((c) => c.id === id).mesa, a)
  v.separarMesas(a)
  assert.equal(v.cuentaDe(v.sesion(), a), suma, 'al separar, la cuenta se queda entera donde estaba')
  assert.equal(de(v, b).estado, 'libre')
})

test('dos con consumo: los descuentos se quitan a las dos, y la hoja dice la cifra que queda', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v)
  v.ponerDescuento(a, { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente' }, 'Ana')
  v.ponerDescuento(b, { tipo: 'monto', valor: 50, motivo: 'Tardó' }, 'Ana')
  const s = v.sesion(), bruto = v.brutoDe(s, a) + v.brutoDe(s, b)
  assert.ok(v.cuentaDe(s, a) + v.cuentaDe(s, b) < bruto)
  assert.equal(v.unirMesas(b, a, { juntarCuentas: true }).ok, true)
  assert.equal(v.cuentaDe(v.sesion(), a), bruto)
  assert.deepEqual([v.sesion().descuentos[a], v.sesion().descuentos[b]], [undefined, undefined])
})

test('dos cuentas nunca se juntan sin un sí: soltar una sobre otra no cambia nada', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v), antes = v.sesion()
  const u = v.unirMesas(b, a)
  assert.deepEqual([u.ok, u.cuentas], [false, { queda: a, suma: b }])
  assert.equal(v.sesion(), antes, 'ni las mesas ni las cuentas')
  assert.equal(v.unirMesas(b, a, { juntarCuentas: true }).ok, true)
})

test('lo invitado también es suyo: una mesa con pura cortesía no se junta sin preguntar', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b] = libres(v)
  v.abrirMesa(b, 2, 0)
  v.agregar(b, 'flan', {})
  v.enviarACocina(b)
  v.ponerCortesia(b, v.lineasDe(v.sesion(), b)[0].id, { motivo: 'Cumpleaños', autorizo: 'Ana' }, 'Ana')
  assert.equal(v.consumoDe(v.sesion(), b), 0)
  const antes = v.sesion()
  assert.deepEqual(v.unirMesas(b, a).cuentas, { queda: a, suma: b })
  assert.equal(v.sesion(), antes)
})

test('unir no pierde una reserva ni a quien espera', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v), [c] = libres(v), reservadas = v.sesion().mesas.filter((m) => m.reserva), esperan = v.sesion().espera
  assert.ok(reservadas.length > 0 && esperan.length > 0)
  for (const r of reservadas) for (const [x, y] of [[r.n, a], [a, r.n], [r.n, c]]) assert.match(v.unirMesas(x, y, { juntarCuentas: true }).porque, /reservada/)
  v.unirMesas(b, a, { juntarCuentas: true }); v.unirMesas(c, a)
  assert.equal(v.sentarEspera(esperan[0].id, c), false, 'una mesa ya unida no recibe a otro grupo')
  v.separarMesas(a)
  assert.deepEqual(v.sesion().espera, esperan)
  assert.deepEqual(reservadas.map((r) => de(v, r.n)), reservadas)
})

test('con una de las dos cobrándose no se juntan, ni con el sí', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v)
  for (const n of [a, b]) {
    v.empezarCobro(n)
    const antes = v.sesion(), u = v.unirMesas(b, a, { juntarCuentas: true })
    assert.match(u.porque, /cobrando/i)
    assert.equal(u.cuentas, undefined, 'no pregunta algo que no se puede')
    assert.equal(v.sesion(), antes)
    v.soltarCobro()
  }
})

test('con una tarjeta en la terminal no se juntan las cuentas, ni con el sí, y el cobro sigue en su mesa', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v), [libre] = libres(v)
  for (const n of [a, b]) {
    const enTerminal = { [n]: { toma: { s: v.sesion(), mesa: n }, vuelta: { fase: 'enviando', fallo: null, trabajo: { id: `c${n}` }, intento: 1 } } }
    v.poner({ ...v.sesion(), enTerminal })
    const antes = v.sesion(), u = v.unirMesas(b, a, { juntarCuentas: true })
    assert.match(u.porque, /tarjeta en la terminal/)
    assert.equal(u.cuentas, undefined)
    assert.equal(v.sesion(), antes)
  }
  assert.equal(v.unirMesas(libre, b).ok, true, 'una vacía sí se suma: la cuenta no cambia')
  assert.ok(v.sesion().enTerminal[b], 'y su cobro ahí sigue')
})

test('lo que la terminal rechazó antes de juntar no se reintenta por la cifra vieja', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v)
  v.poner({ ...v.sesion(), enTerminal: { [a]: { toma: { s: v.sesion(), mesa: a }, vuelta: { fase: 'fallo', fallo: 'rechazada', trabajo: { id: 'viejo' }, intento: 1 } } } })
  assert.equal(v.unirMesas(b, a, { juntarCuentas: true }).ok, true)
  assert.equal(v.sesion().enTerminal[a], undefined)
})

test('tres unidas y una con su propia cuenta: cobrar una no toca a la otra, y con la última quedan las tres por limpiar', async () => {
  for (const primero of [0, 1]) {
    const v = await ventana()
    const [a] = conCuenta(v), [b, c] = libres(v)
    v.unirMesas(b, a); v.unirMesas(c, a)
    v.agregar(b, 'flan', {})
    const orden = primero ? [b, a] : [a, b], debe = v.cuentaDe(v.sesion(), orden[1])
    assert.ok(debe > 0)
    v.cobrarMesa(orden[0])
    assert.equal(v.cuentaDe(v.sesion(), orden[1]), debe, 'la otra debe lo mismo')
    assert.deepEqual([a, b, c].map((n) => de(v, n).estado), ['unida', 'unida', 'unida'])
    assert.match(v.unirMesas(libres(v)[0], a).porque, /ya pagó lo suyo/)
    v.cobrarMesa(orden[1])
    assert.deepEqual([a, b, c].map((n) => [de(v, n).estado, de(v, n).grupo]), [a, b, c].map(() => ['limpiar', undefined]))
  }
})

test('separar tres cuando una ya pagó: ésa por limpiar, la que debe con su cuenta y la vacía libre', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c] = libres(v)
  v.unirMesas(b, a); v.unirMesas(c, a)
  v.agregar(b, 'flan', {})
  const debe = v.cuentaDe(v.sesion(), b)
  v.cobrarMesa(a)
  v.separarMesas(c)
  assert.deepEqual([a, b, c].map((n) => de(v, n).estado), ['limpiar', 'comiendo', 'libre'])
  assert.equal(v.cuentaDe(v.sesion(), b), debe)
})

test('deshacer sumar una mesa: sale sólo ésa, aunque otra del grupo ya lleve su propia cuenta o se haya sumado otra después', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c, d] = libres(v)
  v.unirMesas(b, a)
  v.agregar(b, 'flan', {})
  const debe = v.cuentaDe(v.sesion(), b), antes = v.sesion()
  v.unirMesas(c, a); v.unirMesas(d, a)
  v.deshacerUnion(antes, a, c)
  assert.deepEqual([a, b, c, d].map((n) => de(v, n).estado), ['unida', 'unida', 'libre', 'unida'])
  assert.deepEqual(de(v, b).grupo, [a, b, d])
  assert.equal(v.cuentaDe(v.sesion(), b), debe)
  v.deshacerUnion(antes, a, d)
  assert.deepEqual([a, b].map((n) => [de(v, n).estado, de(v, n).unidaCon]), [['unida', b], ['unida', a]])
})

test('sólo una con consumo: su cuenta pasa tal cual, con su descuento', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b] = libres(v)
  v.abrirMesa(b, 2, 0)
  v.ponerDescuento(a, { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente' }, 'Ana')
  const debe = v.cuentaDe(v.sesion(), a)
  const u = v.unirMesas(a, b)
  assert.equal(u.ok, true)
  assert.equal(v.cuentaDe(v.sesion(), u.principal), debe)
  assert.equal(v.sesion().descuentos[u.principal].valor, 10)
})

test('con una que todavía no pide: se unen sin preguntar y al deshacer vuelve su gente', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c] = libres(v)
  v.unirMesas(b, a)
  v.abrirMesa(c, 2, 1)
  const s = v.sesion(), debe = v.cuentaDe(s, a), era = de(v, c)
  const u = v.unirMesas(c, a)
  assert.deepEqual([u.ok, u.juntan, v.consumoDe(s, c)], [true, [c], 0])
  v.deshacerUnion(s, a, c)
  assert.deepEqual(de(v, c), era, 'con sus personas y su mesero')
  assert.deepEqual(v.grupoDe(v.sesion().mesas, a), [a, b], 'las que ya iban juntas siguen juntas')
  assert.equal(v.cuentaDe(v.sesion(), a), debe)
})

test('lo que no se puede dice por qué y no cambia nada', async () => {
  const v = await ventana()
  const [a, b] = conCuenta(v), [c, d] = libres(v)
  const porque = (x, y) => {
    const antes = v.sesion(), u = v.unirMesas(x, y)
    assert.equal(v.sesion(), antes, `${x} con ${y}`)
    return u.porque
  }
  assert.match(porque(c, d), /Abre una primero/)
  assert.match(porque(a, a), /misma mesa/)
  assert.match(porque(20, a), /fuera de servicio/)
  assert.match(porque(16, a), /por limpiar/)
  assert.match(porque(1, 2), /Ya están unidas/)
  v.unirMesas(c, a)
  assert.match(porque(a, 1), /Separa un grupo/)
  v.cobrarParte(b, v.cobroDe(v.sesion(), b, { ...SIN_PARTIR, partes: 2 }), 'efectivo')
  assert.match(porque(b, a), /cobrando/i, 'a medio cobro no se juntan dos cuentas')
  assert.equal(v.unirMesas(d, b).ok, true, 'una vacía sí se suma')
})

test('cobrar, pasar de mesero y mudar tratan al grupo entero', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c] = libres(v)
  v.unirMesas(b, a); v.unirMesas(c, a)
  const otro = de(v, a).mesero === 0 ? 1 : 0
  v.pasarMesa(c, otro)
  assert.deepEqual([a, b, c].map((n) => de(v, n).mesero), [otro, otro, otro])
  assert.equal(v.moverCuenta(b, libres(v)[0]), false, 'un grupo no se muda por partes')
  v.cobrarMesa(a)
  assert.deepEqual([a, b, c].map((n) => [de(v, n).estado, de(v, n).grupo]), [['limpiar', undefined], ['limpiar', undefined], ['limpiar', undefined]])
})

test('lista de espera: se anotan en orden, se sientan donde caben, y deshacer los regresa a su lugar', async () => {
  const v = await ventana()
  const nombres = () => v.sesion().espera.map((e) => e.nombre)
  v.anotarEspera('Rocío', 3)
  assert.deepEqual(nombres(), ['Familia Ortega', 'Lucía', 'Rocío'])
  const primera = v.sesion().espera[0], [libre] = libres(v), ocupada = conCuenta(v)[0]
  assert.equal(v.sentarEspera(primera.id, ocupada), false)
  assert.equal(nombres().length, 3, 'si no se pudo, sigue en la lista')
  assert.equal(v.sentarEspera(primera.id, libre), true)
  assert.deepEqual([de(v, libre).estado, de(v, libre).comensales, nombres()], ['sentada', 5, ['Lucía', 'Rocío']])
  assert.equal(v.sentarEspera(primera.id, libres(v)[0]), false, 'no se sientan dos veces')
  v.regresarEspera(primera); v.regresarEspera(primera)
  assert.deepEqual(nombres(), ['Familia Ortega', 'Lucía', 'Rocío'])
  assert.match(texto(v.pantalla()), /Espera 3/)
})

test('deshacer haberlos sentado va junto: si su mesa ya pidió, ni ella se suelta ni ellos vuelven a la lista', async () => {
  const v = await ventana()
  const [grupo] = v.sesion().espera, [una, otra] = libres(v), antes = de(v, una)
  v.sentarEspera(grupo.id, una)
  assert.equal(v.regresarALaEspera(antes, grupo), true)
  assert.deepEqual([de(v, una).estado, v.sesion().espera[0].id], ['libre', grupo.id])
  const asi = de(v, otra)
  v.sentarEspera(grupo.id, otra)
  v.agregar(otra, 'flan', {})
  v.enviarACocina(otra)
  assert.equal(v.regresarALaEspera(asi, grupo), false)
  assert.ok(!v.sesion().espera.some((g) => g.id === grupo.id))
})

test('la pareja del ejemplo sigue igual, y crece', async () => {
  const v = await ventana()
  const grupo = v.grupoDe(v.sesion().mesas, 1)
  assert.deepEqual([...grupo].sort(), [1, 2])
  assert.deepEqual(v.grupoDe(v.sesion().mesas, 2), grupo)
  const [c] = libres(v)
  assert.equal(v.unirMesas(c, 2).ok, true)
  assert.deepEqual(v.grupoDe(v.sesion().mesas, 1), [...grupo, c])
  assert.match(texto(v.pantalla()), /3 mesas/)
})

// ─── El anticipo de su reserva ───────────────────────────────────────────────

/** Dos mesas con cuenta y, en la `cual` de las dos (0 o 1), un anticipo de $500. */
async function conAnticipo(cual, monto = 50_000) {
  const v = await ventana()
  const par = conCuenta(v).slice(0, 2)
  assert.equal(v.ponerAnticipo(par[cual], { monto, folio: 'R-1', cliente: 'Rocío' }), true)
  return { v, par, consumo: par.map((n) => v.cuentaDe(v.sesion(), n)) }
}

test('al juntar dos cuentas, el anticipo de cualquiera de las dos pasa a la que queda, y se descuenta una sola vez', async () => {
  for (const cual of [0, 1]) {
    const { v, par: [a, b], consumo } = await conAnticipo(cual)
    const { principal } = v.unirMesas(b, a, { juntarCuentas: true })
    const otra = principal === a ? b : a
    assert.deepEqual(Object.keys(v.sesion().anticipos), [String(principal)])
    assert.equal(v.sesion().anticipos[principal].folio, 'R-1')
    const total = v.cuentaDe(v.sesion(), principal)
    assert.ok(Math.abs(total - consumo[0] - consumo[1]) < 0.02)
    assert.deepEqual([v.debe(principal), v.mesa(principal).consumo, v.debe(otra)], [Math.round((total - 500) * 100) / 100, Math.round((total - 500) * 100) / 100, 0])
    assert.equal(v.ponerAnticipo(principal, { monto: 100, folio: 'r-1' }), false, 'el mismo folio no entra dos veces')
    // Se cobra lo demás, y el anticipo queda usado entero en esa cuenta.
    const q = v.terminarCobro(v.tomarCobro(v.sesion(), principal, v.cobroDe(v.sesion(), principal, SIN_PARTIR), 'efectivo'))
    assert.equal(q.abierta, false)
    assert.deepEqual(v.sesion().anticiposCerrados.map((x) => [x.mesa, x.monto, x.usado]), [[principal, 50_000, 50_000]])
    assert.equal(v.sesion().pagos.filter((p) => p.folio === q.folio).reduce((t, p) => t + p.total, 0), Math.round((total - 500) * 100) / 100)
  }
})

test('si las dos traen anticipo no se juntan, ni con el sí, y no cambia nada', async () => {
  const { v, par: [a, b] } = await conAnticipo(0)
  v.ponerAnticipo(b, { monto: 20_000, folio: 'R-2' })
  const antes = v.sesion()
  const union = v.unirMesas(b, a, { juntarCuentas: true })
  assert.equal(union.ok, false)
  assert.match(union.porque, /anticipo/)
  assert.equal(v.sesion(), antes)
})

test('una cuenta que el anticipo ya cubrió sigue siendo una cuenta: no se junta sin preguntar', async () => {
  for (const cual of [0, 1]) {
    const { v, par: [a, b] } = await conAnticipo(cual, 9_000_000)
    const antes = v.sesion()
    for (const [una, otra] of [[a, b], [b, a]]) {
      const union = v.unirMesas(una, otra)
      assert.deepEqual([union.ok, !!union.cuentas, v.sesion() === antes], [false, true, true])
    }
  }
})

test('con anticipo y sin pedir nada, se une sin preguntar; deshacer se lo regresa, y nunca el de quien estuvo antes ahí', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b] = libres(v), debia = v.debe(a)
  // Los de antes dejaron anticipo y se fueron sin pedir.
  v.abrirMesa(b, 2, 0)
  v.ponerAnticipo(b, { monto: 30_000, folio: 'R-VIEJO' })
  v.liberarMesa(b)
  v.abrirMesa(b, 2, 0)
  let antes = v.sesion()
  assert.equal(v.unirMesas(b, a).ok, true)
  v.deshacerUnion(antes, a, b)
  assert.deepEqual([v.mesa(b).estado, v.sesion().anticipos?.[b], v.sesion().anticiposCerrados.length], ['sentada', undefined, 1], 'el de los otros sigue por resolver')
  v.ponerAnticipo(b, { monto: 40_000, folio: 'R-2' })
  antes = v.sesion()
  assert.equal(v.unirMesas(b, a).ok, true)
  assert.deepEqual([v.sesion().anticipos[a].folio, v.sesion().anticipos[b], v.debe(a)], ['R-2', undefined, Math.round((debia - 400) * 100) / 100])
  v.deshacerUnion(antes, a, b)
  assert.deepEqual([v.sesion().anticipos[b].folio, v.sesion().anticipos[a], v.debe(a), v.mesa(a).consumo, v.mesa(b).estado], ['R-2', undefined, debia, debia, 'sentada'])
})

test('al separar, el anticipo se queda con la cuenta que lo lleva', async () => {
  const { v, par: [a, b] } = await conAnticipo(1)
  const { principal } = v.unirMesas(b, a, { juntarCuentas: true })
  const debe = v.debe(principal)
  v.separarMesas(principal)
  assert.deepEqual([Object.keys(v.sesion().anticipos), v.debe(principal)], [[String(principal)], debe])
})

test('la pregunta dice el anticipo que traen', async () => {
  const { v, par: [a, b] } = await conAnticipo(1)
  const { cuentas } = v.unirMesas(b, a)
  assert.match(texto(v.juntar(cuentas)), /anticipo de \$500\.00/)
})

// ─── La que ya pagó y se abre otra vez ───────────────────────────────────────

test('la que ya pagó y se abre otra vez sale de su grupo, y las demás terminan como si nada', async () => {
  for (const cuantas of [2, 3, 4]) {
    for (const paga of [0, 1]) {
      const v = await ventana()
      const [a] = conCuenta(v), sumadas = libres(v).slice(0, cuantas - 1), grupo = [a, ...sumadas], [b] = sumadas
      for (const n of sumadas) v.unirMesas(n, a)
      v.agregar(b, 'flan', {})
      const [pagada, debe] = paga ? [b, a] : [a, b]
      v.cobrarMesa(pagada)
      const era = v.subyacente(de(v, debe))
      v.abrirMesa(pagada, 3, 1)
      const quedan = grupo.filter((n) => n !== pagada), como = `${cuantas} unidas, paga la ${paga ? 'que se sumó' : 'que lleva la cuenta'}`
      assert.deepEqual([de(v, pagada).estado, de(v, pagada).grupo, de(v, pagada).unidaCon], ['sentada', undefined, undefined], como)
      assert.deepEqual([...v.grupoDe(v.sesion().mesas, debe)].sort(), [...quedan].sort(), como)
      if (quedan.length === 1) assert.deepEqual([de(v, debe).estado, de(v, debe).unidaCon], [era, undefined], como)
      else assert.equal(v.grupoDe(v.sesion().mesas, quedan.find((n) => n !== debe))[0], debe, 'la cuenta la lleva la que debe')
      v.cobrarMesa(debe)
      assert.deepEqual(quedan.map((n) => [de(v, n).estado, de(v, n).grupo]), quedan.map(() => ['limpiar', undefined]), como)
      assert.deepEqual([de(v, pagada).estado, de(v, pagada).comensales], ['sentada', 3], 'la gente nueva sigue en su mesa')
      for (const n of quedan) v.limpiarMesa(n)
      assert.ok(quedan.every((n) => de(v, n).estado === 'libre'), 'ninguna se queda trabada')
    }
  }
})

test('deshacer lo de una mesa que ya salió de su grupo no la vuelve a amarrar', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b] = libres(v)
  v.unirMesas(b, a)
  v.agregar(b, 'flan', {})
  v.cobrarMesa(a)
  const pagada = de(v, a)
  v.abrirMesa(a, 3, 1)
  assert.equal(v.restaurarMesa(pagada, 'sentada'), true)
  assert.deepEqual([de(v, a).estado, de(v, a).cobrado, de(v, a).unidaCon, de(v, a).grupo], ['limpiar', pagada.cobrado, undefined, undefined])
  const w = await ventana()
  const [c] = conCuenta(w), [d] = libres(w), debe = w.debe(c)
  w.unirMesas(d, c)
  const antes = de(w, c)
  w.pedirCuenta(c)
  w.separarMesas(c)
  assert.equal(w.restaurarMesa(antes, 'cuenta'), true)
  assert.deepEqual([de(w, c).unidaCon, de(w, c).grupo, w.debe(c), de(w, d).estado], [undefined, undefined, debe, 'libre'])
})

// ─── Mesas que llaman ────────────────────────────────────────────────────────

test('deshacer también separa si alguna está llamando, y el anticipo vuelve con su cuenta', async () => {
  for (const cual of [0, 1]) {
    const v = await ventana()
    const [a] = conCuenta(v), [b] = libres(v), debia = v.debe(a), era = de(v, a).estado
    v.abrirMesa(b, 2, 0)
    v.ponerAnticipo(b, { monto: 10_000, folio: 'R-1' })
    const antes = v.sesion()
    v.unirMesas(b, a)
    v.llamar([a, b][cual])
    v.deshacerUnion(antes, a, b)
    const llama = [a, b][cual], calla = [b, a][cual]
    assert.deepEqual([de(v, llama).estado, v.subyacente(de(v, llama)), de(v, calla).estado], ['llamando', [era, 'sentada'][cual], ['sentada', era][cual]])
    assert.deepEqual([a, b].map((n) => [de(v, n).unidaCon, de(v, n).grupo]), [[undefined, undefined], [undefined, undefined]])
    assert.deepEqual([v.sesion().anticipos[b].folio, v.sesion().anticipos[a], v.debe(a)], ['R-1', undefined, debia])
  }
})

test('deshacer no se lleva un anticipo que le pusieron después, ni el de la otra si ya no van juntas', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b] = libres(v)
  v.abrirMesa(b, 2, 0)
  v.ponerAnticipo(b, { monto: 10_000, folio: 'R-1' })
  const antes = v.sesion()
  v.unirMesas(b, a)
  assert.equal(v.ponerAnticipo(b, { monto: 60_000, folio: 'R-2' }), true)
  v.deshacerUnion(antes, a, b)
  assert.deepEqual([v.sesion().anticipos[a].folio, v.sesion().anticipos[b].folio, v.sesion().anticipos[b].monto], ['R-1', 'R-2', 60_000])
  assert.deepEqual([a, b].map((n) => de(v, n).unidaCon), [undefined, undefined])
  const s = v.sesion()
  v.deshacerUnion(antes, a, b)
  assert.equal(v.sesion(), s, 'ya separadas, no cambia nada')
})

test('separar un grupo que llama: se sueltan todas, y la que llamaba sigue llamando', async () => {
  const v = await ventana()
  const [a] = conCuenta(v), [b, c] = libres(v), debe = v.debe(a), era = de(v, a).estado
  v.unirMesas(b, a); v.unirMesas(c, a)
  v.llamar(a)
  v.separarMesas(b)
  assert.deepEqual([a, b, c].map((n) => [de(v, n).estado, de(v, n).grupo]), [['llamando', undefined], ['libre', undefined], ['libre', undefined]])
  v.atender(a)
  assert.deepEqual([de(v, a).estado, v.debe(a)], [era, debe])
})

test('si alguna de las dos llamaba, la que lleva la cuenta sigue llamando hasta que la atienden', async () => {
  for (const llaman of [[0], [1], [0, 1]]) {
    for (const vacia of [false, true]) {
      const v = await ventana()
      const [a, b] = vacia ? [conCuenta(v)[0], libres(v)[0]] : conCuenta(v), era = v.subyacente(de(v, a))
      if (vacia) v.abrirMesa(b, 2, 0)
      for (const i of llaman) v.llamar([a, b][i])
      const { ok, principal } = v.unirMesas(b, a, { juntarCuentas: true }), otra = principal === a ? b : a
      assert.ok(ok)
      assert.deepEqual([de(v, principal).estado, de(v, principal).llamada?.motivo, de(v, otra).estado], ['llamando', 'mesero', 'unida'])
      assert.equal(v.moverCuenta(principal, libres(v)[0]), false, 'llamando tampoco se muda por partes')
      v.atender(principal)
      assert.deepEqual([de(v, principal).estado, de(v, principal).llamada, v.grupoDe(v.sesion().mesas, otra)], ['unida', undefined, [principal, otra]])
      if (principal === a) assert.equal(v.subyacente(de(v, a)), era)
    }
  }
})

test('unida y llamando, lo que se manda a cocina no la saca de su grupo', async () => {
  const v = await ventana()
  const [a, b] = libres(v)
  v.abrirMesa(a, 2, 0)
  v.unirMesas(b, a)
  v.llamar(a)
  v.agregar(a, 'flan', {})
  v.enviarACocina(a)
  v.atender(a)
  assert.deepEqual([de(v, a).estado, v.subyacente(de(v, a)), de(v, a).unidaCon, de(v, a).grupo], ['unida', 'esperando', b, [a, b]])
})

test('al deshacer, la llamada vuelve con la mesa que llamaba; si ya la atendieron, no revive', async () => {
  for (const atendida of [false, true]) {
    const v = await ventana()
    const [a] = conCuenta(v), [b] = libres(v)
    v.abrirMesa(b, 2, 0)
    v.llamar(b)
    const antes = v.sesion()
    v.unirMesas(b, a)
    if (atendida) v.atender(a)
    v.deshacerUnion(antes, a, b)
    assert.deepEqual([de(v, a).estado, de(v, b).estado, v.subyacente(de(v, b))], [de({ sesion: () => antes }, a).estado, atendida ? 'sentada' : 'llamando', 'sentada'])
  }
})

// ─── Descuentos y cortesías en el reporte ────────────────────────────────────

const DIEZ = { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente', autorizo: 'Ana' }

test('al juntar sale del reporte sólo el descuento que se quita, no los de cuentas ya cobradas', async () => {
  for (const conSuyo of [false, true]) {
    const v = await ventana()
    const [a, b] = conCuenta(v)
    v.ponerDescuento(b, DIEZ, 'Ana')
    const cobrado = v.sesion().rebajas.at(-1)
    v.cobrarMesa(b)
    v.limpiarMesa(b)
    v.abrirMesa(b, 2, 0)
    v.agregar(b, 'flan', {})
    if (conSuyo) v.ponerDescuento(b, DIEZ, 'Ana')
    assert.equal(v.sesion().rebajas.filter((r) => r.clase === 'descuento').length, conSuyo ? 2 : 1, 'uno por cuenta')
    v.unirMesas(b, a, { juntarCuentas: true })
    assert.deepEqual(v.sesion().rebajas.filter((r) => r.clase === 'descuento'), [cobrado])
  }
})

test('si la cuenta cambia de mesa, su descuento y sus cortesías cambian con ella: ni se duplican ni se quedan', async () => {
  const v = await ventana()
  const [x, y] = libres(v)
  v.abrirMesa(x, 2, 0); v.abrirMesa(y, 2, 0)
  v.unirMesas(libres(v)[0], y) // y ya lleva un grupo: la cuenta de x pasa a y
  v.agregar(x, 'flan', {}, 2); v.agregar(x, 'cafe', {})
  const [flan] = v.lineasDe(v.sesion(), x)
  v.ponerCortesia(x, flan.id, { motivo: 'Cumpleaños', autorizo: 'Ana' }, 'Ana')
  v.ponerDescuento(x, DIEZ, 'Ana')
  const debe = v.debe(x)
  assert.equal(v.unirMesas(x, y, { juntarCuentas: true }).principal, y)
  assert.deepEqual([v.debe(y), v.sesion().rebajas.map((r) => [r.clase, r.mesa])], [debe, [['cortesia', y], ['descuento', y]]])
  v.ponerDescuento(y, { ...DIEZ, valor: 5 }, 'Ana')
  assert.equal(v.sesion().rebajas.filter((r) => r.clase === 'descuento').length, 1)
  v.ponerDescuento(y, null)
  v.ponerCortesia(y, v.lineasDe(v.sesion(), y).find((l) => l.cortesia).id, null)
  assert.deepEqual(v.sesion().rebajas, [])
})

test('la mesa vacía que llamaba al separarse no queda libre: lo que pide después no se pierde', async () => {
  for (const como of ['separar', 'deshacer']) {
    const v = await ventana()
    const [a, b] = libres(v)
    v.abrirMesa(a, 2, 0); v.agregar(a, 'flan', {})
    const antes = v.sesion()
    const { principal } = v.unirMesas(b, a)
    v.llamar(b)
    if (como === 'separar') v.separarMesas(principal)
    else v.deshacerUnion(antes, principal, b)
    assert.deepEqual([de(v, b).estado, v.subyacente(de(v, b))], ['llamando', 'sentada'], como)
    v.agregar(b, 'flan', {}, 2)
    const debe = v.debe(b)
    v.enviarACocina(b); v.atender(b)
    assert.notEqual(de(v, b).estado, 'libre', como)
    assert.equal(v.debe(b), debe)
  }
})

test('si una mesa libre llama y le toman su pedido sin abrirla, deja de estar libre', async () => {
  const v = await ventana()
  const [a] = libres(v)
  v.poner({ ...v.sesion(), mesas: v.sesion().mesas.map((m) => (m.n === a ? { ...m, estado: 'llamando', antes: 'libre', llamada: { motivo: 'mesero', hace: 0 } } : m)) })
  assert.equal(v.subyacente(de(v, a)), 'libre', 'llamar sola no la ocupa')
  v.agregar(a, 'flan', {}, 2)
  const debe = v.debe(a)
  v.enviarACocina(a); v.atender(a)
  assert.equal(de(v, a).estado, 'esperando')
  assert.ok(debe > 0)
  assert.equal(v.debe(a), debe)
})

test('juntar una cuenta toda invitada con descuento no deja ese descuento en Reportes', async () => {
  const v = await ventana()
  const [a, b] = libres(v)
  v.abrirMesa(a, 2, 0); v.agregar(a, 'flan', {}, 3); v.ponerDescuento(a, DIEZ, 'Ana')
  v.abrirMesa(b, 2, 0); v.agregar(b, 'flan', {}, 2); v.ponerDescuento(b, { ...DIEZ, valor: 20 }, 'Ana')
  v.ponerCortesia(b, v.lineasDe(v.sesion(), b)[0].id, { motivo: 'Cumpleaños', autorizo: 'Ana' }, 'Ana')
  v.unirMesas(b, a, { juntarCuentas: true })
  assert.equal(v.sesion().rebajas.filter((r) => r.clase === 'descuento').length, 1)
})

test('al mudar una cuenta, su descuento y sus cortesías se mudan en el reporte, y regresan al deshacer', async () => {
  const v = await ventana()
  const [a, b] = libres(v)
  v.abrirMesa(a, 2, 0)
  v.agregar(a, 'flan', {}, 2); v.agregar(a, 'cafe', {})
  v.ponerCortesia(a, v.lineasDe(v.sesion(), a)[0].id, { motivo: 'Cumpleaños', autorizo: 'Ana' }, 'Ana')
  v.ponerDescuento(a, DIEZ, 'Ana')
  const como = v.sesion().rebajas
  assert.equal(v.moverCuenta(a, b), true)
  assert.deepEqual(v.sesion().rebajas.map((r) => r.mesa), [b, b])
  v.moverCuenta(b, a)
  assert.deepEqual(v.sesion().rebajas, como)
  v.moverCuenta(a, libres(v)[0])
  const queda = v.sesion().mesa
  v.ponerCortesia(queda, v.lineasDe(v.sesion(), queda).find((l) => l.cortesia).id, null)
  v.ponerDescuento(queda, null)
  assert.deepEqual(v.sesion().rebajas, [])
})

// El dinero del cajón, con las reglas del servidor: lo que se queda para mañana nunca pasa de lo contado, las propinas se
// entregan con PIN y sin pasarse de lo que se debe, el cajón no queda en negativo y el papel
// deja rehacer la cuenta. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento, y lo que se teclea empieza
// en lo que diga `alEmpezar`.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f); export const useState = (i) => R.useState(i === '' ? (globalThis.alEmpezar ?? i) : i)`, resolveDir: SRC }))
  },
}
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'dinero-cajon-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * from '~/data/caja'; export { comoAbre, pideSalida, ponerRegla } from '~/site/reglas-caja'
    export { partesDeCorte } from '~/ui/papeles'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Corte from '~/routes/corte'; import { AbrirCaja } from '~/routes/piezas/abrir-caja'; import { Autorizacion } from '~/ui/autorizar'; import { HojaTickets } from '~/ui/caja'
    const dibuja = (C, p) => () => renderToStaticMarkup(createElement(C, p))
    export const corte = dibuja(Corte), pin = dibuja(Autorizacion), abrir = dibuja(AbrirCaja, { donde: 'corte', alSeguir() {} }), tickets = dibuja(HojaTickets, { abierta: true, alCerrar() {} })`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u2060/g, ' ').replace(/\s+/g, ' ')
/** Una ventana nueva: la caja del ejemplo, ya con ventas, o (con `fondo`) Barra recién abierta y en ceros. */
async function ventana({ fondo, rol = 'caja' } = {}) {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  if (fondo !== undefined) (v.ponerCajaDeEjemplo('cerrada'), v.abrirTurno(fondo, 'Ana Prueba'))
  return v
}
const hay = (v) => v.cifrasDelTurno(v.sesion()).debeHaber
const sinPropina = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
/** Cobra completa una mesa y dice su folio y cuánto fue. */
function cobra(v, mesa, metodo, propina = 0) {
  const c = v.cobroDe(v.sesion(), mesa, { ...sinPropina, propina: { modo: 'monto', valor: propina } })
  v.cobrarParte(mesa, c, metodo)
  v.cobrarMesa(mesa)
  const { folio, total } = v.sesion().pagos.at(-1)
  return { folio, total }
}
const cancela = (v, folio) => v.cancelarTicket(folio, { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' })
/** Lo que se teclea en Corte. */
function contando(v, cuanto) {
  globalThis.alEmpezar = cuanto
  try {
    return texto(v.corte())
  } finally {
    delete globalThis.alEmpezar
  }
}

test('para mañana se queda el fondo; si no alcanza, lo contado y nada más', async () => {
  const v = await ventana({ fondo: 2000 })
  const sinPropinas = { alEquipo: 0, faltaAlEquipo: 0 }
  assert.deepEqual(v.paraManana(2000, 5240.5, 0), { ...sinPropinas, seQueda: 2000, alBanco: 3240.5, falta: 0 })
  assert.deepEqual(v.paraManana(2000, 2000, 0), { ...sinPropinas, seQueda: 2000, alBanco: 0, falta: 0 })
  assert.deepEqual(v.paraManana(2000, 200, 0), { ...sinPropinas, seQueda: 200, alBanco: 0, falta: 1800 })
  assert.deepEqual(v.paraManana(2000, 0, 0), { ...sinPropinas, seQueda: 0, alBanco: 0, falta: 2000 })
  assert.deepEqual(v.paraManana(2000, 1999.99, 0), { ...sinPropinas, seQueda: 1999.99, alBanco: 0, falta: 0.01 })
})

test('lo contado se reparte en orden: las propinas del equipo, el fondo de mañana y, lo que sobre, al banco', async () => {
  const v = await ventana()
  const debe = 1407.5
  assert.deepEqual(v.paraManana(2000, 12822.4, debe), { alEquipo: 1407.5, seQueda: 2000, alBanco: 9414.9, faltaAlEquipo: 0, falta: 0 })
  assert.deepEqual(v.paraManana(2000, 3000, debe), { alEquipo: 1407.5, seQueda: 1592.5, alBanco: 0, faltaAlEquipo: 0, falta: 407.5 })
  assert.deepEqual(v.paraManana(2000, 1000, debe), { alEquipo: 1000, seQueda: 0, alBanco: 0, faltaAlEquipo: 407.5, falta: 2000 })
  assert.deepEqual(v.paraManana(2000, 3407.5, debe), { alEquipo: 1407.5, seQueda: 2000, alBanco: 0, faltaAlEquipo: 0, falta: 0 })
  assert.deepEqual(v.paraManana(2000, 3407.51, debe).alBanco, 0.01)
  for (const fondo of [0, 500, 2000, 1407.5]) for (const debe of [0, 0.1, 33.33, 1407.5]) for (const contado of [0, 0.01, 33.33, 1407.49, 1407.5, 1999.99, 3407.5, 12822.4]) {
    const r = v.paraManana(fondo, contado, debe)
    assert.ok(Object.values(r).every((n) => n >= 0), JSON.stringify({ fondo, contado, debe, r }))
    assert.equal(Math.round((r.alEquipo + r.seQueda + r.alBanco) * 100), Math.round(contado * 100), 'las tres partes suman lo contado')
  }
})

test('Corte aparta las propinas en efectivo del equipo, y dice qué falta si no alcanza', async () => {
  const v = await ventana()
  assert.equal(v.propinaEnElCajon(v.sesion()), 1407.5)
  const bien = contando(v, '12822.40')
  assert.ok(bien.includes('Del equipo, en propinas $1,407.50') && bien.includes('Al banco $9,414.90'), bien.slice(0, 1800))
  assert.doesNotMatch(bien, /Faltan \$/)
  const justo = contando(v, '3000')
  assert.ok(justo.includes('Del equipo, en propinas $1,407.50') && justo.includes('Al banco $0.00') && justo.includes('Se quedan $1,592.50. Faltan $407.50 para el fondo de mañana.'), justo.slice(0, 1800))
  const poco = contando(v, '1000')
  assert.ok(poco.includes('Del equipo, en propinas $1,000.00') && poco.includes('Al banco $0.00') && poco.includes('Faltan $407.50 de propinas y $2,000 para el fondo de mañana.'), poco.slice(0, 1800))
  // Sin propinas en efectivo no hay nada que apartar, y no se dice.
  const sin = await ventana({ fondo: 2000 })
  assert.doesNotMatch(contando(sin, '2000'), /Del equipo|Propinas de antes/)
  for (const m of [...sin.porCobrar(sin.sesion())]) cobra(sin, m, 'tarjeta')
  sin.cerrarTurno(2000, 2000)
  assert.doesNotMatch(texto(sin.abrir()), /del equipo/)
  sin.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual([sin.cajonDelTurno(sin.sesion()).deAntes, 'deAntes' in sin.sesion().turno], [0, false])
})

test('lo que ya se entregó de este cajón no se aparta otra vez; lo de la tarjeta no está en el cajón', async () => {
  const v = await ventana({ fondo: 2000 })
  const enCajon = () => v.propinaEnElCajon(v.sesion())
  cobra(v, 5, 'tarjeta', 300)
  assert.equal(enCajon(), 0)
  cobra(v, 8, 'efectivo', 200.5)
  assert.equal(enCajon(), 200.5)
  const pago = v.registrarMovimiento(v.PROPINAS_PAGADAS, -50.25)
  assert.equal(enCajon(), 150.25)
  v.deshacerMovimiento(pago)
  assert.equal(enCajon(), 200.5)
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -400)
  assert.equal(enCajon(), 0)
  assert.equal(v.propinaPorEntregar(v.sesion()), 100.5)
})

test('lo del equipo se queda en el cajón y se sigue debiendo: mañana la caja abre con su fondo y con eso, aparte', async () => {
  const v = await ventana({ fondo: 2000 })
  const debe = () => v.propinaPorEntregar(v.sesion())
  const enCajon = () => v.propinaEnElCajon(v.sesion())
  cobra(v, 5, 'tarjeta', 300)
  cobra(v, 8, 'efectivo', 200.5)
  for (const m of [...v.porCobrar(v.sesion())]) cobra(v, m, 'tarjeta')
  v.cerrarTurno(2000, hay(v))
  assert.equal(debe(), 500.5, 'el corte no le paga a nadie')
  assert.ok(texto(v.abrir()).includes('Aparte hay $200.50 del equipo, en propinas.'), texto(v.abrir()).slice(0, 900))
  // Reabrirlo no lo cuenta dos veces.
  const antes = v.sesion().turnoPrevio
  v.reabrirTurno({ motivo: 'Conté mal', autorizo: 'Maydana' })
  assert.equal(enCajon(), 200.5)
  assert.equal('alEquipo' in v.sesion().turno, false)
  v.cerrarTurno(2000, hay(v))
  assert.equal(v.sesion().turnoPrevio.alEquipo, antes.alEquipo)
  // Mañana: 2,000 de fondo y 200.50 del equipo.
  v.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual([hay(v), enCajon(), debe()], [2200.5, 200.5, 500.5])
  const corte = contando(v, '2200.50')
  assert.ok(/Propinas de antes \+ ?\$200\.50/.test(corte) && corte.includes('Cuadra al centavo') && corte.includes('Del equipo, en propinas $200.50') && corte.includes('Al banco $0.00'), corte.slice(0, 1800))
  const cajon = v.cajonDelTurno(v.sesion())
  const papel = v.partesDeCorte({ ...CORTE, cajon, contado: 2200.5, diferencia: 0, alEquipo: 200.5, deposito: 0, fondo: 2000, venta: 0 }).filter((p) => p.tipo === 'suma')
  assert.deepEqual(papel.map((p) => p.nombre), ['Fondo inicial', 'Propinas de antes', 'Ventas en efectivo', 'Debe haber', 'Efectivo contado', 'Diferencia', 'Del equipo, en propinas', 'Al banco', 'Fondo de mañana'])
  assert.equal(impreso(papel[0].valor) + impreso(papel[1].valor), impreso(papel[3].valor))
  // Se entregan: salen del cajón una sola vez, y queda el fondo. Cuentan para el tope: lo de antes y lo de tarjeta, ni un centavo más.
  assert.equal(v.registrarMovimiento(v.PROPINAS_PAGADAS, -500.51), null)
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -200.5)
  assert.deepEqual([hay(v), enCajon(), debe()], [2000, 0, 300])
  v.cerrarTurno(2000, 2000)
  v.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual([hay(v), enCajon()], [2000, 0])
})

test('dos días, cuando no alcanza: 3,000 contados, y mañana 1,592.50 de fondo y 1,407.50 del equipo', async () => {
  const v = await ventana()
  v.registrarMovimiento('Retiro a la caja fuerte', 3000 - hay(v))
  for (const m of [...v.porCobrar(v.sesion())]) cobra(v, m, 'tarjeta')
  const { aqui } = v.sesion()
  assert.equal(v.cerrarTurno(2000, 3000), true)
  assert.deepEqual([v.sesion().fondoDejado, v.sesion().turnoPrevio.alEquipo], [1592.5, 1407.5])
  // Irse a otra caja y volver no lo pierde ni se lo lleva.
  v.dejarCaja()
  v.usarCaja(aqui)
  v.abrirTurno(1592.5, 'Ana Prueba')
  assert.equal(hay(v), 3000)
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -1407.5)
  assert.equal(hay(v), 1592.5)
})

test('si otra caja ya le entregó al equipo lo que estaba en ésta, aquí ya no se aparta', async () => {
  const v = await ventana({ fondo: 2000 })
  cobra(v, 8, 'efectivo', 200.5)
  v.usarCaja('llevar')
  v.abrirTurno(2000, 'Ana Prueba')
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -200.5)
  v.usarCaja('barra')
  assert.equal(v.propinaEnElCajon(v.sesion()), 0)
})

test('con $2,000 de fondo, $1,800 de retiro y $200 contados, Corte lo dice, deja cerrar y mañana se sabe', async () => {
  const v = await ventana({ fondo: 2000 })
  v.registrarMovimiento('Retiro a la caja fuerte', -1800)
  const dice = contando(v, '200')
  assert.ok(dice.includes('Se quedan $200. Faltan $1,800 para el fondo de mañana.'), dice.slice(0, 1500))
  assert.ok(dice.includes('Cuadra al centavo') && dice.includes('Al banco $0.00'))
  assert.doesNotMatch(dice, /Cuenta el cajón para poder cerrar/)
  assert.doesNotMatch(contando(v, '2000'), /Faltan \$[\d,.]+ para el fondo/)
  assert.doesNotMatch(texto(v.corte()), /para el fondo de mañana/, 'sin contar no se adelanta')
  v.cerrarTurno(2000, 200)
  assert.equal(v.sesion().fondoDejado, 200)
  assert.deepEqual(v.comoAbre('barra'), { montoCentavos: 200_000, dejoCentavos: 20_000 })
  assert.match(texto(v.abrir()), /El último corte dejó \$200\./)
})

test('entregar propinas lleva el PIN de gerencia siempre, aunque sea un peso y aunque los retiros no lo pidan', async () => {
  const v = await ventana()
  v.ponerRegla('retiroCentavos', 2_000_000)
  assert.deepEqual(['Propinas pagadas', 'Retiro a la caja fuerte'].map((c) => v.pideSalida(c, 100)), ['pin', 'libre'])
  assert.equal((await ventana({ rol: 'duena' })).pideSalida('Propinas pagadas', 100), 'libre')
})

test('de propinas no sale más de lo que se debe, y lo que se deshace se vuelve a deber', async () => {
  const v = await ventana()
  assert.equal(v.propinaPorEntregar(v.sesion()), 5212.5, 'las de hoy, de todas las formas de pago')
  assert.equal(v.registrarMovimiento(v.PROPINAS_PAGADAS, -5212.51), null)
  const id = v.registrarMovimiento(v.PROPINAS_PAGADAS, -5212.5)
  assert.ok(id)
  assert.equal(v.propinaPorEntregar(v.sesion()), 0)
  assert.equal(v.registrarMovimiento(v.PROPINAS_PAGADAS, -0.01), null)
  assert.equal(v.deshacerMovimiento(id), true)
  assert.equal(v.propinaPorEntregar(v.sesion()), 5212.5)
  assert.equal(v.noPuedeSalir(v.PROPINAS_PAGADAS, 6000, { hay: 9000, debe: 5212.5 }), 'De propinas se deben $5,212.50')
  assert.equal(v.noPuedeSalir(v.PROPINAS_PAGADAS, 1, { hay: 9000, debe: 0 }), 'No se deben propinas')
  assert.equal(v.noPuedeSalir(v.PROPINAS_PAGADAS, 500, { hay: 300, debe: 5212.5 }), 'En el cajón debe haber $300.00')
  assert.equal(v.noPuedeSalir('Pago a proveedor', 6000, { hay: 9000, debe: 0 }), null)
  assert.equal(v.noPuedeSalir('Pago a proveedor', 0.3, { hay: 0.1 + 0.2, debe: 0 }), null)
})

test('la propina se debe aunque sea con tarjeta, de otro turno o de otra caja; la cancelada no', async () => {
  const v = await ventana({ fondo: 1000 })
  const debe = () => v.propinaPorEntregar(v.sesion())
  assert.equal(debe(), 0)
  cobra(v, 5, 'tarjeta', 200.25)
  const { folio } = cobra(v, 7, 'transferencia', 50)
  assert.equal(debe(), 250.25)
  cancela(v, folio)
  assert.equal(debe(), 200.25)
  assert.ok(v.registrarMovimiento(v.PROPINAS_PAGADAS, -100))
  v.cerrarTurno(900, 900)
  assert.equal(debe(), 100.25)
  v.abrirTurno(900, 'Ana Prueba')
  assert.equal(debe(), 100.25, 'abrir otro turno no borra lo que se debe ni lo que ya se entregó')
  v.usarCaja('llevar')
  v.abrirTurno(500, 'Itzel Prueba')
  assert.equal(v.registrarMovimiento(v.PROPINAS_PAGADAS, -100.26), null)
  assert.ok(v.registrarMovimiento(v.PROPINAS_PAGADAS, -100.25))
  v.usarCaja('barra')
  assert.equal(debe(), 0)
})

test('del cajón no sale lo que no hay', async () => {
  const v = await ventana({ fondo: 300 })
  assert.equal(v.registrarMovimiento('Pago a proveedor', -300.01), null)
  assert.equal(hay(v), 300)
  assert.ok(v.registrarMovimiento('Pago a proveedor', -300))
  assert.equal(hay(v), 0)
})

test('de propinas se propone lo de efectivo que se debe, sin tocar el fondo; se puede escribir más', async () => {
  const v = await ventana()
  const s = () => v.sesion()
  // En el ejemplo se deben 5,212.50, y en efectivo entraron 1,407.50.
  assert.deepEqual([v.propinaPorEntregar(s()), v.propinaPorProponer(s())], [5212.5, 1407.5])
  assert.equal(v.noPuedeSalir(v.PROPINAS_PAGADAS, 5212.5, { hay: hay(v), debe: 5212.5 }), null)
  // Se retira hasta que arriba del fondo sólo quedan 500, y luego hasta tocarlo.
  v.registrarMovimiento('Retiro a la caja fuerte', -(hay(v) - s().turno.fondo - 500), 'Ana', 'Maydana')
  assert.equal(v.propinaPorProponer(s()), 500)
  v.registrarMovimiento('Retiro a la caja fuerte', -600, 'Ana', 'Maydana')
  assert.equal(v.propinaPorProponer(s()), 0)
  // Mañana, con lo que se dejó: lo del equipo, y nada del fondo.
  const otro = await ventana()
  otro.cerrarTurno(2000, hay(otro))
  otro.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual([hay(otro), otro.propinaPorProponer(otro.sesion())], [3407.5, 1407.5])
})

test('si algo mueve el cajón mientras se cierra,el turno sigue: el papel no puede decir «Cuadra» con otra cuenta', async () => {
  const v = await ventana({ fondo: 2000 })
  v.registrarMovimiento('Compra de emergencia', -100, 'Ana')
  const visto = v.loDelCajon(v.sesion())
  assert.equal(visto.debeHaber, 1900)
  v.deshacerMovimiento(v.sesion().movimientos[0].id)
  assert.equal(v.cerrarTurno(2000, 1900, visto), false)
  assert.ok(v.sesion().turno)
  assert.equal(v.cerrarTurno(2000, 2000, v.loDelCajon(v.sesion())), true)
  assert.equal(v.sesion().turno, null)
})

test('también sigue si cambió lo que se le aparta al equipo, aunque deba haber lo mismo', async () => {
  const v = await ventana()
  const visto = v.loDelCajon(v.sesion())
  // Otra caja le entrega lo suyo: en ésta debe haber lo mismo, pero ya no se aparta nada.
  const { aqui } = v.sesion()
  v.usarCaja('terraza')
  v.abrirTurno(9000, 'Ana Prueba')
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -v.propinaPorEntregar(v.sesion()), 'Ana', 'Maydana')
  v.usarCaja(aqui)
  assert.equal(hay(v), visto.debeHaber)
  assert.equal(v.cerrarTurno(2000, visto.debeHaber, visto), false)
})

test('los porcentajes se redondean en centavos enteros, como el servidor', async () => {
  const v = await ventana()
  const baja = (valor, bruto) => v.montoDescuento({ tipo: 'pct', valor, motivo: 'x' }, bruto)
  const propina = (valor, cuenta) => v.propinaDe({ modo: 'pct', valor }, cuenta)
  for (const cuanto of [baja, propina]) assert.deepEqual([cuanto(2.5, 169), cuanto(5, 2.9), cuanto(10, 3491), cuanto(15, 100.1), cuanto(100, 0.07), cuanto(0, 500)], [4.23, 0.15, 349.1, 15.02, 0.07, 0])
  // Con la cuenta del servidor, en enteros: la mitad hacia arriba.
  for (let bruto = 1; bruto < 40000; bruto += 37) for (const pb of [250, 500, 750, 1000, 1250, 1500, 3500]) {
    const servidor = Number((BigInt(bruto) * BigInt(pb) + 5000n) / 10000n) / 100
    for (const cuanto of [baja, propina]) assert.equal(cuanto(pb / 100, bruto / 100), servidor, `${bruto} al ${pb}`)
  }
})

test('ninguna pantalla reabre un turno por su cuenta', async () => {
  const quienes = []
  for (const f of await readdir(SRC, { recursive: true })) if (/\.tsx?$/.test(f) && /\breabrirTurno\(/.test(await readFile(path.join(SRC, f), 'utf8'))) quienes.push(f.replaceAll('\\', '/'))
  assert.deepEqual(quienes.filter((f) => !f.startsWith('site/')), ['ui/caja.tsx'])
})

test('cancelar un ticket en efectivo que ya no está en el cajón no se hace: dice cuánto hay y ofrece meter cambio', async () => {
  const v = await ventana({ fondo: 0 })
  const { folio, total } = cobra(v, 5, 'efectivo', 100)
  const vuelve = total + 100
  v.registrarMovimiento('Retiro a la caja fuerte', -(vuelve - 300))
  assert.equal(hay(v), 300)
  const antes = v.sesion()
  assert.equal(cancela(v, folio), false)
  assert.equal(v.sesion(), antes, 'no cambia nada')
  assert.deepEqual(v.noAlcanzaParaCancelar(antes, folio), { caja: 'barra', hay: 300, sale: vuelve })
  const hoja = texto(v.tickets())
  assert.ok(hoja.includes(`En Barra hay $300; para devolver $${vuelve.toLocaleString('es-MX')} mete cambio primero.`), hoja)
  assert.ok(hoja.includes('Meter cambio') && !hoja.includes('Cancelar el ticket · pide gerencia'))
  v.registrarMovimiento(v.CAMBIO, vuelve - 300)
  assert.equal(v.noAlcanzaParaCancelar(v.sesion(), folio), null)
  assert.ok(!texto(v.tickets()).includes('Meter cambio'))
  assert.equal(cancela(v, folio), true)
  assert.equal(hay(v), 0)
  assert.equal(cancela(v, folio), false, 'dos toques no lo devuelven dos veces')
})

test('sólo cuenta lo que se devuelve en billetes', async () => {
  const v = await ventana({ fondo: 0 })
  const { folio } = cobra(v, 5, 'tarjeta', 100)
  assert.equal(v.noAlcanzaParaCancelar(v.sesion(), folio), null)
  assert.equal(cancela(v, folio), true)
  assert.equal(hay(v), 0)
})

test('deshacer una entrada que ya se gastó no se hace, tampoco desde otra caja; una salida siempre se deshace', async () => {
  const v = await ventana({ fondo: 100 })
  const entrada = v.registrarMovimiento(v.CAMBIO, 500)
  const salida = v.registrarMovimiento('Pago a proveedor', -400)
  v.usarCaja('llevar')
  const antes = v.sesion()
  assert.equal(v.deshacerMovimiento(entrada), false)
  assert.equal(v.sesion(), antes)
  assert.deepEqual(v.noAlcanzaParaDeshacer(antes, entrada), { caja: 'barra', hay: 200, sale: 500 })
  assert.equal(v.noAlcanzaParaDeshacer(antes, salida), null)
  assert.equal(v.deshacerMovimiento(salida), true)
  assert.equal(v.noAlcanzaParaDeshacer(v.sesion(), entrada), null)
  assert.equal(v.deshacerMovimiento(entrada), true)
  assert.equal(v.cifrasDelTurno({ ...v.sesion(), ...v.cajaDe(v.sesion(), 'barra') }).debeHaber, 100)
})

const CORTE = { caja: 'Barra', cajera: 'Ana', entrega: 'Ana', fecha: '22/12/2026 19:40', desde: '13:00', hasta: '19:40', tickets: 2, folio: 'MP-C-0214' }
/** Lo impreso, de regreso a centavos. */
const impreso = (valor) => (valor === 'Cuadra' ? 0 : Math.round(Number(valor.replace(/[$,+\s\u00a0\u2060]/g, '').replace('−', '-')) * 100))

test('con el papel se rehace la cuenta: del fondo a la diferencia, en orden y al centavo', async () => {
  const v = await ventana()
  v.registrarMovimiento(v.CAMBIO, 120.35)
  v.registrarMovimiento(v.PROPINAS_PAGADAS, -1000.1)
  cobra(v, 5, 'efectivo', 33.33)
  const cajon = v.cajonDelTurno(v.sesion())
  for (const contado of [cajon.debeHaber, cajon.debeHaber - 20.4, cajon.debeHaber + 0.49]) {
    const { alEquipo, seQueda, alBanco } = v.paraManana(2000, contado, v.propinaEnElCajon(v.sesion()))
    const sumas = v.partesDeCorte({ ...CORTE, cajon, contado, diferencia: Math.round((contado - cajon.debeHaber) * 100) / 100, alEquipo, deposito: alBanco, fondo: seQueda, venta: 1 }).filter((p) => p.tipo === 'suma')
    assert.deepEqual(sumas.map((p) => p.nombre), ['Fondo inicial', 'Ventas en efectivo', 'Propinas en efectivo', 'Pago a proveedor (hielo)', 'Retiro parcial a la caja fuerte', v.CAMBIO, v.PROPINAS_PAGADAS, 'Debe haber', 'Efectivo contado', 'Diferencia', 'Del equipo, en propinas', 'Al banco', 'Fondo de mañana'])
    const n = sumas.map((p) => impreso(p.valor))
    assert.equal(n.slice(0, 7).reduce((a, b) => a + b, 0), n[7], 'los renglones suman lo que debe haber')
    assert.equal(n[8] - n[7], n[9], 'lo contado menos lo que debe haber es la diferencia')
    assert.equal(n[10], 44073, 'las propinas en efectivo, menos las entregadas')
    assert.equal(n[10] + n[11] + n[12], n[8], 'lo del equipo, lo del banco y lo que se queda son lo contado')
  }
  assert.equal(cajon.debeHaber, hay(v))
})

test('sin propinas en efectivo ni movimientos, el papel no lleva esos renglones', async () => {
  const v = await ventana({ fondo: 2000 })
  const nombres = v.partesDeCorte({ ...CORTE, cajon: v.cajonDelTurno(v.sesion()), contado: 2000, diferencia: 0, deposito: 0, fondo: 2000, venta: 0 }).filter((p) => p.tipo === 'suma').map((p) => p.nombre)
  assert.deepEqual(nombres, ['Fondo inicial', 'Ventas en efectivo', 'Debe haber', 'Efectivo contado', 'Diferencia', 'Al banco', 'Fondo de mañana'])
})

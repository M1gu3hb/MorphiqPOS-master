// El anticipo de una reserva en Ventas y en Corte: se ve cuánto puso, no cuenta como dinero de la caja y, si se devuelve, su
// parte no sale del cajón. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getItem' ? () => null : nada), apply: () => nada, construct: () => nada, has: () => true })
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'anticipo-ventas-'))
  const contents = `export * from '~/site/sesion'; export { poner } from '~/site/datos/estado'; export * from '~/site/cobro'; export * from '~/data/tickets'; export { ventasDe, pagoDe } from '~/site/tickets'
    export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { partesDeCorte, partesDeTicket } from '~/ui/papeles'; export { papelDe } from '~/routes/piezas/tickets-estado'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') }, jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl', '.css': 'empty', '.glb': 'dataurl', '.woff2': 'dataurl' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, logLevel: 'silent' })
})
after(() => rm(dir, { recursive: true, force: true }))

async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'caja'))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(2000, 'Ana Prueba')
  return v
}
const mesaCon = (v) => v.sesion().mesas.find((m) => m.estado === 'comiendo' && v.cuentaDe(v.sesion(), m.n) > 100).n
/** Pone el anticipo (en pesos) y cobra lo que falte. */
function conAnticipo(v, pesos, metodo = 'efectivo', propina = 0) {
  const n = mesaCon(v), cuenta = v.cuentaDe(v.sesion(), n)
  assert.equal(v.ponerAnticipo(n, { monto: Math.round((pesos ?? cuenta) * 100), folio: 'R-1', cliente: 'Prueba' }), true)
  const abierta = v.ventasDe(v.sesion()).find((x) => x.id === `mesa-${n}`)
  v.terminarCobro(v.tomarCobro(v.sesion(), n, v.cobroDe(v.sesion(), n, { propina: { modo: 'monto', valor: propina }, partes: 1, modo: 'iguales', reparto: {} }), metodo), n)
  const folio = v.sesion().pagos.at(-1).folio
  return { n, cuenta, abierta, folio }
}
const venta = (v, id) => v.ventasDe(v.sesion()).find((x) => x.id === id)
const hay = (v) => v.cifrasDelTurno(v.sesion()).debeHaber
const devuelve = (v, una, piezas, propina = 0) => {
  const consumo = v.valeDevolver(una, piezas)
  return v.devolverVenta({ folio: una.folio, piezas, consumo, propina, por: v.porDondeSale(una, consumo + propina), motivo: 'No lo pidieron', quien: 'Ana', autorizo: 'Maydana' })
}
const nombres = (partes) => partes.map((p) => [p.nombre ?? p.texto, p.valor])

test('mientras está abierta, por cobrar es la cuenta menos su anticipo', async () => {
  const v = await ventana()
  const { cuenta, abierta } = conAnticipo(v, 50)
  assert.equal(abierta.anticipo, 50)
  assert.equal(v.quedanPorCobrar([abierta]), Math.round((cuenta - 50) * 100) / 100)
})

test('ya cobrada, la venta vale completa y dice cuánto puso su anticipo; la caja sólo suma lo que cobró', async () => {
  const v = await ventana()
  const { cuenta, folio } = conAnticipo(v, 50, 'efectivo', 20)
  const una = venta(v, folio)
  assert.equal(v.consumoDeVenta(una), cuenta)
  assert.equal(una.anticipo, 50)
  assert.deepEqual(v.formasDe(una), ['Anticipo', 'Efectivo'])
  assert.equal(hay(v), 2000 + cuenta - 50 + 20)
  assert.deepEqual(v.anticiposDelTurno(v.sesion()), { usado: 50, sobran: [] })
  const papel = nombres(v.partesDeTicket(v.papelDe(una)))
  assert.ok(papel.some(([n, x]) => n === 'Anticipo' && x === '−50.00'), JSON.stringify(papel))
})

test('si el anticipo pagó todo, no dice Efectivo ni deja corregir con qué pagó', async () => {
  const v = await ventana()
  const { cuenta, folio } = conAnticipo(v)
  const una = venta(v, folio)
  assert.deepEqual(v.formasDe(una), ['Anticipo'])
  assert.equal(v.pagoDe(una, v.sesion()), null)
  assert.equal(v.papelDe(una).pago.metodo, 'Anticipo')
  assert.equal(hay(v), 2000)
  assert.equal(v.anticiposDelTurno(v.sesion()).usado, cuenta)
  assert.deepEqual(v.buscarVentas(v.ventasDe(v.sesion()), 'anticipo').map((h) => h.venta.folio), [folio])
})

test('al devolver todo, sale de la caja lo que entró en ella y lo del anticipo queda para gerencia', async () => {
  const v = await ventana()
  const { cuenta, folio } = conAnticipo(v, 50)
  const una = venta(v, folio)
  const id = devuelve(v, una, v.todoLoQueQueda(una))
  assert.ok(id)
  assert.equal(hay(v), 2000)
  assert.deepEqual(v.anticiposDelTurno(v.sesion()), { usado: 50, sobran: [{ quien: 'Prueba', monto: 50 }] })
  assert.equal(v.devueltoDe(venta(v, folio)), cuenta)
  assert.equal(v.deshacerDevolucion(id), true)
  assert.equal(hay(v), 2000 + cuenta - 50)
  assert.deepEqual(v.anticiposDelTurno(v.sesion()), { usado: 50, sobran: [] })
})

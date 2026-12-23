// El IVA, apagado de fábrica: no se ve en ninguna pantalla ni papel. Encendido se desglosa como siempre. El total es el mismo de
// los dos modos, al centavo, en Orden, Cobrar, el ticket, la precuenta, el portal y el corte. Corre con `npm test`.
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
// Dibujar en texto, sin navegador: la sesión se lee como está en ese momento y los menús líquidos salen abiertos.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
    b.onResolve({ filter: /^~\/ui\/menus$/ }, (a) => (a.namespace === 'menus' ? undefined : { path: 'menus', namespace: 'menus' }))
    b.onLoad({ filter: /.*/, namespace: 'menus' }, () => ({ contents: `export * from '~/ui/menus'; const pasa = ({ children }) => children; export { pasa as Desplegable, pasa as DesplegableCaja, pasa as DesplegableTitulo, pasa as DesplegableNota }; export const DesplegableBoton = () => null`, resolveDir: SRC, loader: 'js' }))
  },
}
let dir, serie = 0, guardado = null
before(async () => {
  Object.assign(globalThis, { document: nada, window: nada, innerWidth: 1440, innerHeight: 900 })
  globalThis.localStorage = { getItem: (k) => (k === 'morphiqpos-ventas' ? guardado : null), setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'iva-'))
  const contents = `export * from '~/site/sesion'; export { desgloseDe, nombreDelPrecio, SIN_IVA } from '~/data/iva'; import { guardarVenta, ventaGuardada } from '~/site/venta-guardada'; export const ponerIva = (iva) => guardarVenta({ ...ventaGuardada(), iva }); export { MAPA_DE_SIEMPRE } from '~/data/mapa'
    export { cobroDe, cobrarParte } from '~/site/cobro'; export { buscarAjustes } from '~/site/buscar-ajustes'; export { SECCIONES } from '~/site/configuracion'
    export { partesDeTicket, partesDePrecuenta, ticketDeMuestra } from '~/ui/papeles'; export { textoDeTicket } from '~/site/compartir'
    export { cuentaDe as cuentaDelPortal } from '~/portal/datos/cuenta'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Orden from '~/routes/orden'; import Cobrar from '~/routes/cobrar'; import Ticket from '~/routes/ticket'; import Corte from '~/routes/corte'
    const dibuja = (C) => () => renderToStaticMarkup(createElement(C))
    export const orden = dibuja(Orden), cobrar = dibuja(Cobrar), papeles = dibuja(Ticket), corte = dibuja(Corte)`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const centavos = (x) => Math.round(x * 100) / 100
const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u2060/g, ' ').replace(/\s+/g, ' ')
const DE_IVA = /\bIVA\b|Subtotal/
const REBAJA = { tipo: 'pct', valor: 10, motivo: 'Cumpleaños' }

/** Una ventana nueva, con el IVA como se pida: de fábrica, encendido, o encendido con otra tasa. */
async function ventana(iva) {
  guardado = iva ? JSON.stringify({ iva: { puntosBase: 1600, incluido: true, ...iva } }) : null
  return import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
}
const conCuenta = (v) => v.sesion().mesas.filter((m) => v.consumoDe(v.sesion(), m.n) > 0).map((m) => m.n)
/** Lo que se cobra en una mesa, como lo arma la pantalla al cobrar. */
function ticketDe(v, n, propina = 0) {
  const s = v.sesion()
  const consumo = v.cuentaDe(s, n)
  const rebaja = v.descuentoDe(s, n)
  return { folio: 'MP-1', mesa: n, fecha: 'hoy', lineas: [{ cant: 1, nombre: 'Consumo', total: v.brutoDe(s, n) }], descuento: rebaja ? { nombre: '10 %', monto: rebaja } : undefined, ...v.desgloseDe(consumo, v.ivaDe(s, n)), propina, propinaPct: propina / consumo, total: centavos(consumo + propina) }
}
const sumas = (partes) => partes.filter((p) => p.tipo === 'suma' || p.tipo === 'total').map((p) => [p.nombre.replaceAll('\u00a0', ' '), p.valor])
const nombres = (partes) => sumas(partes).map(([nombre]) => nombre)

test('de fábrica no se ve el IVA, ni un subtotal que sólo existía por él', async () => {
  const v = await ventana()
  assert.ok(conCuenta(v).length > 5)
  for (const n of conCuenta(v)) {
    v.elegirMesa(n)
    for (const p of ['orden', 'cobrar']) assert.doesNotMatch(texto(v[p]()), DE_IVA, `${p}, mesa ${n}`)
  }
  assert.doesNotMatch(texto(v.papeles()), DE_IVA, 'Ticket y folios')
  for (const f of ['partesDeTicket', 'partesDePrecuenta']) assert.deepEqual(nombres(v[f](v.ticketDeMuestra(), { todo: true })), ['Total'], f)
  assert.doesNotMatch(v.textoDeTicket(v.ticketDeMuestra()), DE_IVA)
  assert.equal(v.nombreDelPrecio(v.SIN_IVA), 'Precio')
  // El buscador sólo encuentra dónde se enciende; de sus renglones en el papel, nada.
  assert.deepEqual(v.buscarAjustes('iva', v.SECCIONES).map((a) => a.id), ['iva'])
  for (const p of ['subtotal del ticket', 'impuestos precuenta']) assert.deepEqual(v.buscarAjustes(p, v.SECCIONES), [], p)
})

test('encendido se desglosa en todos lados, y suma el total', async () => {
  for (const [puntosBase, tasa] of [[1600, '16'], [800, '8']]) {
    const v = await ventana({ puntosBase })
    for (const n of conCuenta(v)) {
      v.elegirMesa(n)
      const total = v.cuentaDe(v.sesion(), n)
      const { subtotal, iva } = v.desgloseDe(total, v.ivaDe(v.sesion(), n))
      assert.equal(centavos(subtotal + iva), total)
      for (const p of ['orden', 'cobrar']) assert.ok(texto(v[p]()).includes(`Subtotal ${dinero(subtotal)} IVA ${tasa} % ${dinero(iva)}`), `${p}, mesa ${n}`)
    }
    assert.match(texto(v.papeles()), new RegExp(`Subtotal [\\d.]+ IVA ${tasa} %`))
    assert.deepEqual(nombres(v.partesDePrecuenta(v.ticketDeMuestra())), ['Subtotal', `IVA ${tasa} %`, 'Total'])
    assert.equal(v.nombreDelPrecio(v.ivaDe(v.sesion(), 5)), 'Precio, con IVA')
    assert.deepEqual(v.buscarAjustes('iva', v.SECCIONES).map((a) => a.id), ['iva', 'ticket-desglose', 'precuenta-desglose'])
  }
})

test('apagado o encendido, el total es el mismo, con y sin descuento', async () => {
  const [sin, con] = [await ventana(), await ventana({})]
  const paga = (v, p) => /(?<!\w)Total (\$[\d,.]+)/.exec(texto(v[p]()))?.[1]
  for (const rebaja of [null, REBAJA])
    for (const n of conCuenta(sin)) {
      const [apagado, encendido] = [sin, con].map((v) => {
        v.ponerDescuento(n, rebaja)
        v.elegirMesa(n)
        const s = v.sesion()
        const enElPortal = { mesa: { abierta: true }, rondas: [], lineas: [], ivaAparte: 0, pagado: 0, rebaja: Math.round(v.descuentoDe(s, n) * 100), delMesero: [{ nombre: 'Consumo', cantidad: 1, importe: Math.round(v.brutoDe(s, n) * 100) }] }
        return { orden: paga(v, 'orden'), cobrar: paga(v, 'cobrar'), ticket: sumas(v.partesDeTicket(ticketDe(v, n))).at(-1)[1], precuenta: sumas(v.partesDePrecuenta(ticketDe(v, n))).at(-1)[1], portal: v.cuentaDelPortal(enElPortal, null, null, []).total }
      })
      const total = sin.cuentaDe(sin.sesion(), n)
      assert.deepEqual(apagado, encendido, `mesa ${n}`)
      assert.ok(apagado.cobrar, `Cobrar dice el total de la mesa ${n}`)
      assert.deepEqual([apagado.orden, apagado.ticket, apagado.precuenta, apagado.portal], [dinero(total), dinero(total), dinero(total), Math.round(total * 100)])
    }
})

test('apagado o encendido, el corte es el mismo después de cobrar', async () => {
  const cortes = []
  for (const v of [await ventana(), await ventana({})]) {
    const antes = v.cifrasDelTurno(v.sesion()).debeHaber
    for (const [i, n] of conCuenta(v).entries()) {
      if (i % 2) v.ponerDescuento(n, REBAJA)
      v.cobrarParte(n, v.cobroDe(v.sesion(), n, { propina: { modo: 'pct', valor: 10 }, partes: 1, modo: 'iguales', reparto: {} }), ['efectivo', 'tarjeta', 'transferencia'][i % 3])
      v.cobrarMesa(n)
    }
    cortes.push({ cifras: v.cifrasDelTurno(v.sesion()), dice: texto(v.corte()) })
    assert.ok(cortes.at(-1).cifras.debeHaber > antes, 'se cobró de verdad')
  }
  assert.deepEqual(cortes[0], cortes[1])
  assert.doesNotMatch(cortes[0].dice, DE_IVA)
})

test('con descuento y propina, el subtotal sí se dice: de ahí sale la propina', async () => {
  const v = await ventana()
  const n = conCuenta(v)[0]
  v.ponerDescuento(n, REBAJA)
  v.elegirMesa(n)
  const consumo = v.cuentaDe(v.sesion(), n)
  assert.ok(texto(v.cobrar()).includes(` Subtotal ${dinero(consumo)} Propina 10 % `))
  assert.deepEqual(nombres(v.partesDeTicket(ticketDe(v, n, 50))), ['Descuento 10 %', 'Subtotal', `Propina ${Math.round(5000 / consumo)} %`, 'Total'])
  assert.equal(sumas(v.partesDeTicket(ticketDe(v, n, 50)))[1][1], dinero(consumo).slice(1))
  assert.deepEqual(nombres(v.partesDeTicket(ticketDe(v, n))), ['Descuento 10 %', 'Total'], 'sin propina sería el total dos veces')
})

test('un ticket se queda con el IVA que tenía al cobrarse', async () => {
  const v = await ventana({ puntosBase: 800 })
  const cobrado = v.ticketDeMuestra()
  const antes = v.partesDeTicket(cobrado)
  v.ponerIva(v.SIN_IVA)
  assert.deepEqual(v.partesDeTicket(cobrado), antes)
  assert.ok(nombres(antes).includes('IVA 8 %'))
})

test('cada cuenta se queda con el IVA con que se abrió, se mude, cambie de número o se apague', async () => {
  const v = await ventana()
  const [a, b, c] = v.sesion().mesas.filter((m) => m.estado === 'libre').map((m) => m.n)
  const pide = (n) => (v.abrirMesa(n, 2, 0), v.agregar(n, 'esquites', {}), v.elegirMesa(n))
  const dice = (n) => (v.elegirMesa(n), ['orden', 'cobrar'].map((p) => DE_IVA.test(texto(v[p]()))))
  pide(a)
  v.ponerIva({ puntosBase: 800, incluido: true })
  pide(b)
  assert.deepEqual([dice(a), dice(b)], [[false, false], [true, true]], 'el nuevo es sólo para las que se abren desde ahora')

  v.ponerIva(v.SIN_IVA)
  assert.equal(v.moverCuenta(b, c), true)
  assert.deepEqual([v.ivaDe(v.sesion(), c).puntosBase, dice(c)], [800, [true, true]], 'se va con su cuenta')
  assert.equal(v.ivaDe(v.sesion(), b).puntosBase, 0, 'y no se queda en la mesa que dejaron')

  const otroNumero = { ...v.MAPA_DE_SIEMPRE, mesas: v.MAPA_DE_SIEMPRE.mesas.map((m) => (m.n === c ? { ...m, n: 90 } : m)) }
  v.ponerMapa(v.MAPA_DE_SIEMPRE, otroNumero)
  assert.equal(v.ivaDe(v.sesion(), 90).puntosBase, 800, 'la mesa cambió de número')

  v.cobrarMesa(90)
  v.limpiarMesa(90)
  pide(90)
  assert.deepEqual(dice(90), [false, false], 'la siguiente cuenta de esa mesa empieza con el de ahora')
})

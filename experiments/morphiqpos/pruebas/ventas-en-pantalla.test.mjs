// Lo que se decide en Ventas y cobro (P03), visto en Cobrar y en la hoja del descuento: con qué se paga, la propina, dividir,
// los descuentos, el IVA aparte y quién cobra. Corre con `npm test`.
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
/** Lo que el portal tiene guardado en este aparato. */
let portal = {}
before(async () => {
  Object.assign(globalThis, { document: nada, window: nada, innerWidth: 1440, innerHeight: 900 })
  globalThis.localStorage = { getItem: (k) => (k === 'morphiqpos-ventas' ? guardado : (portal[k] ?? null)), setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'ventas-pantalla-'))
  const contents = `export * from '~/site/sesion'; export { VENTA_DE_FABRICA } from '~/data/ventas'; export { equipo } from '~/data/personal'; export { entrar } from '~/site/persona'; export { cobroDe, cobrarParte } from '~/site/cobro'
    export { mesaNueva } from '~/portal/datos/reglas'; export { claveDeCuenta } from '~/portal/datos/almacen'; export { CLAVE_CODIGOS } from '~/portal/datos/codigos'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Cobrar from '~/routes/cobrar'; import Orden from '~/routes/orden'
    const dibuja = (C) => () => renderToStaticMarkup(createElement(C))
    export const cobrar = dibuja(Cobrar), orden = dibuja(Orden)`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const centavos = (x) => Math.round(x * 100) / 100
const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u2060/g, ' ').replace(/\s+/g, ' ')

/** Una ventana nueva con esos ajustes, atendida por alguien de ese puesto. */
async function ventana(cambia = (v) => v, rol = 'caja') {
  guardado = null
  const { VENTA_DE_FABRICA } = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  guardado = JSON.stringify(cambia(structuredClone(VENTA_DE_FABRICA)))
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === rol))
  v.elegirMesa(5)
  return v
}
const conPropina = (p) => (v) => ({ ...v, propina: { ...v.propina, ...p } })
/** Los botones de un grupo de opciones, por su nombre. */
const opciones = (html, grupo) => {
  const desde = html.indexOf(`aria-label="${grupo}"`)
  return desde < 0 ? null : [...html.slice(desde, html.indexOf('</div>', desde)).matchAll(/<(?:button|label)[^>]*>(.*?)<\/(?:button|label)>/gs)].map((x) => texto(x[1]).trim())
}

test('de fábrica: 10 % puesta, se divide y se descuenta', async () => {
  const v = await ventana()
  const html = v.cobrar()
  assert.deepEqual(opciones(html, 'Propina rápida'), ['Sin propina', '10 %', '15 %', '20 %'])
  const t = texto(html)
  for (const x of ['propina $349.10', 'Dividir la cuenta', ' Descuento ', 'Propina 10 %']) assert.ok(t.includes(x), x)
  assert.doesNotMatch(t, /la elige|\bIVA\b/)
})

test('se ofrecen las propinas del negocio y sale puesta la suya', async () => {
  const v = await ventana(conPropina({ sugeridas: [12, 18], puesta: 18 }))
  assert.deepEqual(opciones(v.cobrar(), 'Propina rápida'), ['Sin propina', '12 %', '18 %'])
  assert.ok(texto(v.cobrar()).includes(`propina ${dinero(centavos(3491 * 0.18))}`))
  const sin = await ventana(conPropina({ puesta: null }))
  assert.ok(texto(sin.cobrar()).includes('propina $0.00'), 'ninguna puesta, pero se sigue ofreciendo')
})

test('sin propina en el negocio no se habla de ella; la que una cuenta ya traía se termina', async () => {
  const v = await ventana(conPropina({ activa: false }))
  assert.doesNotMatch(texto(v.cobrar()), /propina/i)
  assert.ok(texto(v.cobrar()).includes('$3,491.00'))
  v.cobrarParte(5, v.cobroDe(v.sesion(), 5, { propina: { modo: 'pct', valor: 10 }, partes: 2, modo: 'iguales', reparto: {} }), 'tarjeta')
  assert.ok(texto(v.cobrar()).includes('propina $349.10'))
})

test('el mesero: con «sólo caja» la ve sin control; si la elige el cliente, la pantalla lo dice', async () => {
  const de = async (elige, rol) => (await ventana(conPropina({ elige }), rol)).cobrar()
  const caja = await de('caja', 'mesero')
  assert.equal(opciones(caja, 'Propina rápida'), null)
  assert.ok(texto(caja).includes('Propina · la elige la caja') && texto(caja).includes('$349.10'))
  const cliente = await de('cliente', 'mesero')
  assert.ok(opciones(cliente, 'Propina rápida') && texto(cliente).includes('Propina · la elige el cliente'))
  for (const [elige, rol] of [['todos', 'mesero'], ['caja', 'caja'], ['caja', 'duena'], ['cliente', 'caja']]) assert.ok(opciones(await de(elige, rol), 'Propina rápida') && !texto(await de(elige, rol)).includes('la elige'), `${elige}, ${rol}`)
})

/** La mesa 5 eligió esa propina en su teléfono. */
function eligio(v, propina) {
  const e = { ...v.mesaNueva({ n: 5, ahora: 1, visita: 'v-1' }), estado: 'abierta', cuenta: { propina, pidio: 1 } }
  portal = { [v.CLAVE_CODIGOS]: JSON.stringify({ hay: null, con: {}, de: { 5: 'v-1' }, carta: {}, viejas: {} }), [v.claveDeCuenta('v-1')]: JSON.stringify(e) }
}
/** Cobrar, con esos ajustes y lo que la mesa eligió. */
async function conLaQueEligio(ajustes, propina, rol) {
  const v = await ventana(conPropina(ajustes), rol)
  eligio(v, propina)
  try {
    const html = v.cobrar()
    return { t: texto(html), ofrece: opciones(html, 'Propina rápida'), propia: /Propina propia: ([^.]*)\./.exec(html)?.[1].replace(/\u00a0/g, ' ') }
  } finally {
    portal = {}
  }
}

test('la que la mesa eligió en su teléfono llega puesta, también con otros porcentajes en el negocio', async () => {
  const suyas = { sugeridas: [12, 18, 25], puesta: 12 }
  const de = ['Sin propina', '12 %', '18 %', '25 %']
  const una = await conLaQueEligio(suyas, { modo: 'pct', valor: 18 })
  assert.deepEqual([una.ofrece, una.propia], [de, undefined])
  assert.ok(una.t.includes('Eligió 18 %') && una.t.includes(`propina ${dinero(centavos(3491 * 0.18))}`), una.t)
  // Una que el negocio ya no ofrece se respeta: sale en «Otra», con su porcentaje.
  const vieja = await conLaQueEligio(suyas, { modo: 'pct', valor: 10 })
  assert.deepEqual([vieja.ofrece, vieja.propia], [de, '10 %'])
  assert.ok(vieja.t.includes('Eligió 10 %') && vieja.t.includes('propina $349.10'), vieja.t)
  const pesos = await conLaQueEligio(suyas, { modo: 'monto', valor: 8550 })
  assert.ok(pesos.t.includes('Eligió $85.50') && pesos.t.includes('propina $85.50'), pesos.t)
  const nada = await conLaQueEligio(suyas, null)
  assert.ok(!nada.t.includes('Eligió') && nada.t.includes(`propina ${dinero(centavos(3491 * 0.12))}`), 'si no eligió, la del negocio')
})

test('con «sólo caja», el mesero ve la que eligió la mesa y no la cambia; la caja sí', async () => {
  const quince = { modo: 'pct', valor: 15 }
  const mesero = await conLaQueEligio({ elige: 'caja' }, quince, 'mesero')
  assert.equal(mesero.ofrece, null)
  assert.ok(mesero.t.includes('Propina · Eligió 15 %') && mesero.t.includes('propina $523.65') && !mesero.t.includes('la elige'), mesero.t)
  const caja = await conLaQueEligio({ elige: 'caja' }, quince)
  assert.ok(caja.ofrece && caja.t.includes('Eligió 15 %'))
  const cliente = await conLaQueEligio({ elige: 'cliente' }, quince, 'mesero')
  assert.ok(cliente.ofrece && cliente.t.includes('Propina · Eligió 15 %') && !cliente.t.includes('la elige'), 'ya la eligió')
})

test('si la apagan cuando la mesa ya había elegido, esa cuenta se termina con ella y se puede quitar', async () => {
  const { t, ofrece } = await conLaQueEligio({ activa: false }, { modo: 'pct', valor: 15 })
  assert.ok(t.includes('Eligió 15 %') && t.includes('propina $523.65'), t)
  assert.equal(ofrece[0], 'Sin propina')
  assert.doesNotMatch((await conLaQueEligio({ activa: false }, null)).t, /propina/i)
})

test('sólo salen las formas de pago que el negocio acepta, y empieza en la primera', async () => {
  const v = await ventana((x) => ({ ...x, formasDePago: ['tarjeta', 'transferencia'] }))
  const t = texto(v.cobrar())
  assert.doesNotMatch(t, /Efectivo|Recibido/)
  assert.match(t, /Tarjeta/)
})

test('sin dividir no se ofrece, y la cuenta que ya va en partes se termina', async () => {
  const v = await ventana((x) => ({ ...x, dividir: false }))
  assert.doesNotMatch(texto(v.cobrar()), /Dividir la cuenta/)
  v.cobrarParte(5, v.cobroDe(v.sesion(), 5, { propina: { modo: 'pct', valor: 10 }, partes: 2, modo: 'iguales', reparto: {} }), 'tarjeta')
  assert.match(texto(v.cobrar()), /van 1 de 2 partes/)
  assert.match(texto(v.cobrar()), /Dividir la cuenta/)
})

test('sin descuentos no sale el botón; el que ya tiene una cuenta se puede cambiar', async () => {
  const v = await ventana((x) => ({ ...x, descuentos: { ...x.descuentos, activos: false } }))
  assert.doesNotMatch(texto(v.cobrar()), /Descuento Ver la cuenta/)
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Cumpleaños' })
  assert.match(texto(v.cobrar()), /Cambiar descuento/)
})

test('el IVA aparte se ve donde se suma, con descuento y sin él', async () => {
  const v = await ventana((x) => ({ ...x, iva: { puntosBase: 1600, incluido: false } }))
  const revisa = (bruto, rebaja) => {
    const base = centavos(bruto - rebaja), iva = centavos(Math.round(base * 16) / 100), cuenta = centavos(base + iva), propina = centavos(Math.round(cuenta * 10) / 100)
    const t = texto(v.cobrar())
    assert.ok(t.includes(`${rebaja ? ` descuento −${dinero(rebaja)}` : ''} · IVA ${dinero(iva)} · propina ${dinero(propina)}`), t.slice(0, 900))
    assert.ok(t.includes(` Subtotal ${dinero(base)} IVA 16 % ${dinero(iva)} Propina 10 % ${dinero(propina)} Total ${dinero(centavos(cuenta + propina))}`))
    if (rebaja) assert.ok(t.includes(`−${dinero(rebaja)} Subtotal`), 'lo que baja el descuento no lleva IVA')
  }
  revisa(3491, 0)
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Cumpleaños' })
  revisa(3491, 349.1)
})

test('si sólo cobra la caja, Orden no le ofrece cobrar al mesero y le dice quién la cobra', async () => {
  const sirve = async (cobran, rol) => {
    const v = await ventana((x) => ({ ...x, cobran }), rol)
    v.llevarCuenta(5)
    const t = texto(v.orden())
    return [/Cobrar la mesa/.test(t), /La cobra la caja/.test(t)]
  }
  assert.deepEqual(await sirve('piso', 'mesero'), [true, false])
  assert.deepEqual(await sirve('caja', 'caja'), [true, false])
  assert.deepEqual(await sirve('caja', 'mesero'), [false, true])
})

test('al bajar la cuenta manda el tope de quien dio el descuento, en porcentaje o en pesos', async () => {
  const queda = async (rol, valor) => {
    const v = await ventana((x) => ({ ...x, descuentos: { ...x.descuentos, topes: { ...x.descuentos.topes, cajero: { puntosBase: 1000, centavos: 200_00 }, mesero: { puntosBase: 500, centavos: null } } } }))
    v.ponerDescuento(5, { tipo: 'pct', valor, motivo: 'Cumpleaños', rol })
    const [l] = v.lineasDe(v.sesion(), 5)
    v.cambiarCantidad(5, l.id, 0)
    assert.ok(v.brutoDe(v.sesion(), 5) > 0)
    return v.sesion().descuentos[5]?.valor
  }
  assert.equal(await queda('mesero', 5), 5)
  assert.equal(await queda('mesero', 8), undefined)
  assert.equal(await queda('caja', 5), 5)
  assert.equal(await queda('caja', 8), undefined, 'cabe en el 10 %, pero pasa de $200')
})

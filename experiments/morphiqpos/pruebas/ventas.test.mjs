// VENTAS Y COBRO (P03): la cuenta de $100 cuadra al centavo, de fábrica va sin IVA, cada cambio se guarda y se deshace, y lo
// que mueve el IVA o quién cobra no pasa sin su PIN. Lo dibujado se revisa en texto. `npm test`.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'ventas-'))
  const contents = `export * from '~/data/cuenta-de-cien'; export * from '~/site/ventas'; export { CLAVE_DE_VENTAS } from '~/data/ventas'; export { monedasDe, MAX_MONEDAS, LUGARES as EN_LA_MESA } from '~/maqueta/cuenta-lugares'; export { Papel } from '~/maqueta/cuenta-papel'
    export { cambioDeIva, lasAbiertas } from '~/routes/piezas/ventas-estado'; export { equipo } from '~/data/personal'; export { pedirLugar } from '~/site/lugar'; export { ponerRuta } from '~/site/router'; export { pedirAutorizacion } from '~/ui/autorizar'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Pantalla from '~/routes/ventas-y-cobro'; import { Autorizacion } from '~/ui/autorizar'
    export const pantalla = () => renderToStaticMarkup(createElement(Pantalla)); export const hoja = () => renderToStaticMarkup(createElement(Autorizacion))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
beforeEach(async () => {
  cajon.clear()
  lleno = false
  await recarga()
})
/** El de la dueña, en la demostración. */
const elBueno = () => m.equipo().find((p) => p.rol === 'duena').pin
const elMalo = () => String((Number(elBueno()) + 1) % 10_000).padStart(4, '0')
const con = (mas) => ({ ...m.VENTA_DE_FABRICA, ...mas })
const dice = (a, parte, puesto = 'mesero') => m.renglonesDe(a, parte, puesto).map((r) => `${r.izq} ${r.der ?? ''}`.trim())
/** Lo guardado, sin lo que se calcula. */
const guardadas = () => JSON.parse(cajon.get(m.CLAVE_DE_VENTAS))

// ── La cuenta ──
test('de fábrica: sin IVA ni subtotal en ninguna parte, propina de 10 %', () => {
  for (const parte of ['propina', 'descuento', 'cobro', 'iva']) assert.ok(!dice(m.ventasVivas(), parte).some((r) => /IVA|Subtotal/.test(r)), parte)
  assert.deepEqual(dice(m.ventasVivas(), 'propina'), ['Propina 10 % 10.00', 'Total $110.00'])
  assert.deepEqual(dice(m.ventasVivas(), 'iva'), ['Total $100.00'])
  assert.deepEqual(dice(m.ventasVivas(), 'descuento'), ['Descuento 10 % −10.00', 'Total $90.00'])
})

test('con IVA, incluido o aparte, subtotal e IVA suman el total al centavo', () => {
  assert.deepEqual(dice(con({ iva: { puntosBase: 1600, incluido: true } }), 'iva'), ['Subtotal 86.21', 'IVA 16 % 13.79', 'Total $100.00'])
  assert.deepEqual(dice(con({ iva: { puntosBase: 800, incluido: true } }), 'iva'), ['Subtotal 92.59', 'IVA 8 % 7.41', 'Total $100.00'])
  assert.deepEqual(dice(con({ iva: { puntosBase: 1600, incluido: false } }), 'iva'), ['Subtotal 100.00', 'IVA 16 % 16.00', 'Total $116.00'])
  for (const incluido of [true, false]) {
    for (let puntosBase = 0; puntosBase <= 3500; puntosBase += 25) {
      for (const parte of ['propina', 'descuento', 'cobro', 'iva']) {
        const c = m.cuentaDe(con({ iva: { puntosBase, incluido } }), parte)
        assert.equal(c.subtotal + c.iva + c.propina, c.total)
        for (const x of Object.values(c)) assert.ok(Number.isInteger(x), 'centavos enteros')
        if (incluido && parte === 'iva') assert.equal(c.total, m.PRECIO, 'incluido, el precio no cambia')
      }
    }
  }
})

test('el máximo en dinero detiene el descuento, y entonces el papel no dice el por ciento', () => {
  const topes = (mesero) => con({ descuentos: { activos: true, topes: { ...m.VENTA_DE_FABRICA.descuentos.topes, mesero } } })
  assert.deepEqual(dice(topes({ puntosBase: 2000, centavos: 200_00 }), 'descuento'), ['Descuento 20 % −20.00', 'Total $80.00'])
  assert.deepEqual(dice(topes({ puntosBase: 2000, centavos: 15_00 }), 'descuento'), ['Descuento −15.00', 'Total $85.00'])
  assert.deepEqual(dice(topes({ puntosBase: 0, centavos: null }), 'descuento'), ['Total $100.00'])
  assert.deepEqual(dice(con({ descuentos: { ...m.VENTA_DE_FABRICA.descuentos, activos: false } }), 'descuento'), ['Total $100.00'])
})

test('el papel dice con qué se pagó y quién cobró', () => {
  assert.deepEqual(dice(m.ventasVivas(), 'cobro').slice(-2), ['Pago Tarjeta', 'Cobró Itzel, mesera'])
  assert.deepEqual(dice(con({ formasDePago: ['efectivo'], cobran: 'caja' }), 'cobro').slice(-2), ['Pago Efectivo', 'Cobró Rocío, caja'])
})

test('las monedas del pie son la propina justa, y nunca más de las que caben', () => {
  for (let p = 1; p <= 100; p++) {
    const centavos = m.cuentaDe(con({ propina: { ...m.VENTA_DE_FABRICA.propina, puesta: p } }), 'propina').propina
    const salen = m.monedasDe(centavos)
    const suma = salen.reduce((s, v) => s + v, 0)
    assert.ok(salen.length <= m.MAX_MONEDAS && suma <= centavos, `${p} %`)
    if (p <= 50) assert.equal(suma, centavos, `${p} %: justa`)
  }
  assert.deepEqual(m.monedasDe(0), [])
})

// ── Lo que se guarda ──
test('cada cambio se guarda en el aparato y sigue ahí al recargar', async () => {
  m.ponerPropina(15)
  m.ponerQuienElige('caja')
  m.ponerTope('cajero', 2500)
  m.ponerForma('transferencia', false)
  m.ponerAlDividir('platillos')
  await recarga()
  const v = m.ventasVivas()
  assert.equal(v.propina.puesta, 15)
  assert.equal(v.propina.elige, 'caja')
  assert.deepEqual(v.descuentos.topes.cajero, { puntosBase: 2500, centavos: null })
  assert.deepEqual(v.formasDePago, ['efectivo', 'tarjeta'])
  assert.equal(v.alDividir, 'platillos')
  assert.equal(v.puedeDeshacer, false)
})

test('deshacer regresa el último cambio; el deslizador, de un jalón', () => {
  m.ponerTope('mesero', 1500)
  m.ponerTope('mesero', 2000, { sigue: true })
  m.ponerTope('mesero', 2500, { sigue: true })
  assert.ok(m.deshacerVentas().ok)
  assert.equal(m.ventasVivas().descuentos.topes.mesero.puntosBase, 1000)
  assert.equal(m.deshacerVentas().ok, false, 'uno solo')
  m.ponerTope('mesero', 1500)
  m.ponerTope('mesero', 2000)
  m.deshacerVentas()
  assert.equal(m.ventasVivas().descuentos.topes.mesero.puntosBase, 1500, 'otro gesto es otro cambio')
})

test('mover el tope respeta el máximo en dinero', async () => {
  const { topes } = m.VENTA_DE_FABRICA.descuentos
  cajon.set(m.CLAVE_DE_VENTAS, JSON.stringify(con({ descuentos: { activos: true, topes: { ...topes, mesero: { puntosBase: 1000, centavos: 200_00 } } } })))
  await recarga()
  m.ponerTope('mesero', 2000)
  assert.deepEqual(m.ventasVivas().descuentos.topes.mesero, { puntosBase: 2000, centavos: 200_00 })
})

test('las que se ofrecen: de menor a mayor, sin repetir, de 1 a 100, y la puesta va con la suya', () => {
  assert.ok(m.ponerSugerida(0, 25).ok)
  assert.deepEqual(m.ventasVivas().propina.sugeridas, [15, 20, 25])
  assert.equal(m.ventasVivas().propina.puesta, 25)
  assert.deepEqual(m.ponerSugerida(0, 20), { ok: false, porque: '20 % ya se ofrece.' })
  for (const mal of [0, 101, 12.5]) assert.equal(m.ponerSugerida(0, mal).ok, false)
  assert.deepEqual(m.ventasVivas().propina.sugeridas, [15, 20, 25])
})

test('siempre queda una forma de pago', () => {
  assert.ok(m.ponerForma('tarjeta', false).ok && m.ponerForma('efectivo', false).ok)
  assert.deepEqual(m.ponerForma('transferencia', false), { ok: false, porque: 'Transferencia es la única que queda.' })
  assert.ok(m.ponerForma('efectivo', true).ok)
  assert.deepEqual(m.ventasVivas().formasDePago, ['efectivo', 'transferencia'], 'en su orden de siempre')
})

test('el IVA y quién cobra no cambian con otro PIN, y deshacerlos también lo pide', async () => {
  const antes = m.ventasVivas()
  assert.equal((await m.ponerIva({ puntosBase: 1600, incluido: true }, elMalo())).ok, false)
  assert.equal((await m.ponerQuienCobra('caja', elMalo())).ok, false)
  assert.equal(m.ventasVivas(), antes, 'ni un dato')
  assert.equal(cajon.has(m.CLAVE_DE_VENTAS), false)
  const r = await m.ponerIva({ puntosBase: 1600, incluido: false }, elBueno())
  assert.ok(r.ok && r.autorizo)
  assert.deepEqual(m.ventasVivas().iva, { puntosBase: 1600, incluido: false })
  assert.equal(m.ventasVivas().deshacerPidePin, true)
  assert.equal((await m.deshacerVentasConPin(elMalo())).ok, false)
  assert.equal(m.ventasVivas().iva.puntosBase, 1600)
  assert.ok((await m.deshacerVentasConPin(elBueno())).ok)
  assert.equal(m.ventasVivas().iva.puntosBase, 0)
  await m.ponerQuienCobra('caja', elBueno())
  m.ponerPropina(20)
  assert.equal(m.ventasVivas().deshacerPidePin, false, 'lo último ya es otra cosa')
  assert.ok(![...cajon.values()].some((v) => v.includes(elBueno())), 'el PIN no se guarda')
})

test('si el aparato no deja guardar, se ve, se dice y se reintenta', async () => {
  lleno = true
  assert.ok(m.ponerPropina(20).ok)
  assert.equal(m.ventasVivas().guardado, false)
  assert.equal(m.reintentarGuardarVentas().ok, false)
  lleno = false
  assert.ok(m.reintentarGuardarVentas().ok)
  assert.equal(m.ventasVivas().guardado, true)
  assert.equal(guardadas().propina.puesta, 20)
})

test('lo que este aparato ya tenía puesto se respeta una vez', async () => {
  assert.equal(cajon.has(m.CLAVE_DE_VENTAS), false, 'leer no escribe')
  cajon.set('morphiqpos-personal', JSON.stringify({ topeDescuento: 25, dividir: 'platillos' }))
  await recarga()
  const { mesero, cajero, gerente } = m.ventasVivas().descuentos.topes
  assert.deepEqual([mesero, cajero, gerente].map((t) => t.puntosBase), [2500, 2500, 10_000])
  assert.equal(m.ventasVivas().alDividir, 'platillos')
  m.ponerTope('mesero', 500)
  cajon.set('morphiqpos-personal', JSON.stringify({ topeDescuento: 40, dividir: 'iguales' }))
  await recarga()
  assert.equal(m.ventasVivas().descuentos.topes.mesero.puntosBase, 500, 'después ya no se lee')
  assert.equal(m.ventasVivas().alDividir, 'platillos')
})

// ── Lo que se dice ──
test('las cuentas abiertas: con su número, en singular, sin saberlo y sin ninguna', () => {
  assert.equal(m.lasAbiertas(6), 'Las 6 cuentas abiertas no cambian.')
  assert.equal(m.lasAbiertas(1), 'La cuenta abierta no cambia.')
  assert.equal(m.lasAbiertas(null), 'Las cuentas abiertas no cambian.')
  assert.equal(m.lasAbiertas(0), undefined)
  assert.ok(m.ventasVivas().cuentasAbiertas > 0, 'en la muestra hay mesas con algo por cobrar')
})

test('el botón del IVA dice lo que va a pasar', () => {
  const [sin, si, aparte, ocho] = [[0, true], [1600, true], [1600, false], [800, true]].map(([puntosBase, incluido]) => ({ puntosBase, incluido }))
  for (const [de, a, dice] of [[sin, si, 'Encender el IVA'], [si, sin, 'Quitar el IVA'], [si, ocho, 'Cambiar a 8 %'], [si, aparte, 'Sumar el IVA'], [aparte, si, 'Ya lo trae']]) assert.equal(m.cambioDeIva(de, a).boton, dice)
})

const abre = (lugar) => {
  m.ponerRuta('configuracion')
  m.pedirLugar(lugar)
  m.ponerRuta('ventas-y-cobro')
  return m.pantalla()
}
const guarda = async (mas) => {
  cajon.set(m.CLAVE_DE_VENTAS, JSON.stringify(con(mas)))
  await recarga()
}

test('IVA apagado: lo dice, y sólo se ve el interruptor', () => {
  const html = abre('iva')
  assert.match(html, /Tus cuentas van sin iva/)
  assert.match(html, /aria-label="Tus cuentas llevan IVA"/)
  assert.ok(!/frontera|El precio ya/.test(html))
})

test('IVA encendido: cuánto y si el precio ya lo trae; uno que no existe es como apagado', async () => {
  await guarda({ iva: { puntosBase: 1600, incluido: true } })
  const html = abre('iva')
  for (const x of ['16 %', '8 % frontera', 'El precio ya lo trae']) assert.ok(html.includes(x), x)
  await guarda({ iva: { puntosBase: 1100, incluido: true } })
  assert.match(abre('iva'), /Tus cuentas van sin iva/)
})

test('apagados se dicen y se encienden ahí', async () => {
  const { propina, descuentos } = m.VENTA_DE_FABRICA
  await guarda({ propina: { ...propina, activa: false }, descuentos: { ...descuentos, activos: false } })
  const deDescuento = abre('descuento')
  assert.match(deDescuento, /Los descuentos están apagados/)
  assert.match(deDescuento, /Encenderlos/)
  assert.ok(!deDescuento.includes('type="range"'))
  assert.match(abre('propina'), /La propina está apagada/)
  assert.ok(m.encenderDescuentos().ok && m.encenderPropina().ok)
  assert.ok(abre('descuento').includes('type="range"'))
})

test('el tope con máximo en dinero se ve en su renglón', async () => {
  const { topes } = m.VENTA_DE_FABRICA.descuentos
  await guarda({ descuentos: { activos: true, topes: { ...topes, mesero: { puntosBase: 2000, centavos: 200_00 }, cajero: { puntosBase: 0, centavos: null } } } })
  const html = abre('descuento')
  assert.ok(html.includes('hasta 20 %, máximo $200'))
  assert.ok(html.includes('siempre pide PIN'))
})

test('las propinas que haya: cuatro a un toque, seis en un menú, y la que ya no se ofrece no sale puesta', async () => {
  const { propina } = m.VENTA_DE_FABRICA
  await guarda({ propina: { ...propina, sugeridas: [5, 10, 15, 20], puesta: 5 } })
  assert.equal(abre('propina').match(/aria-label="Propina de \d+ por ciento"/g).length, 4)
  await guarda({ propina: { ...propina, sugeridas: [5, 10, 12, 15, 18, 20], puesta: 12 } })
  assert.match(abre('propina'), /la propina sale en 12 por ciento/)
  await guarda({ propina: { ...propina, puesta: 12 } })
  assert.match(abre('propina'), /Al cobrar no sale propina ninguna/)
})

test('sin poder dividir, no se pregunta cómo', async () => {
  assert.ok(abre('formas').includes('Al dividir'))
  await guarda({ dividir: false })
  assert.ok(!abre('formas').includes('Al dividir'))
})

// ── La hoja del PIN ──
test('sin decir de quién, la hoja del PIN es la de siempre; con administración, lo dice en todo', () => {
  void m.pedirAutorizacion({ que: 'Descuento de 20 %', siempre: true })
  const siempre = m.hoja()
  for (const x of ['Lo autoriza gerencia', 'Escribe el PIN de gerencia', 'Teclado del PIN de gerencia', 'Usar el PIN de prueba de gerencia, ']) assert.ok(siempre.includes(x), x)
  assert.ok(!siempre.includes('administración'))
  void m.pedirAutorizacion({ que: 'Quitar el IVA', siempre: true, de: 'administracion', intenta: async () => ({ ok: true, autorizo: 'Alguien' }) })
  const suya = m.hoja()
  for (const x of ['Lo autoriza administración', 'Escribe el PIN de administración', 'Teclado del PIN de administración', 'Usar el PIN de prueba de administración, ']) assert.ok(suya.includes(x), x)
  assert.ok(!suya.includes('gerencia'))
})

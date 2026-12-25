// Orden: opciones con mínimo y máximo, medida, peso, para llevar por platillo y cuántos faltan por servir.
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'orden-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export { ventasDe } from '~/site/tickets'; export { unidadesDe } from '~/ui/cuenta/repartir'; export * from '~/data/menu'; export { ponerPrecio, ponerGrupo } from '~/site/carta'; export * as alm from '~/site/almacen'; export { insumoDe } from '~/data/almacen'; export * as portal from '~/portal/datos/carta'; export { enCocina } from '~/data/cocina'; export * as editor from '~/site/mapa'; export { repartirSegun, consumoPorPersona } from '~/ui/cuenta/repartir'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Orden from '~/routes/orden'; import { Grupos, useEleccion } from '~/ui/comanda/eleccion'; import { platillo as el } from '~/data/menu'
    const Caja = ({ id }) => { const p = el(id); return createElement(Grupos, { p, e: useEleccion(p) }) }
    export const caja = (id) => renderToStaticMarkup(createElement(Caja, { id }))
    export const pantalla = () => renderToStaticMarkup(createElement(Orden))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'tsx' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

/** La pantalla como se ve en la computadora, con la comanda a un lado. */
const enAncho = (v) => {
  globalThis.matchMedia = (q) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })
  try {
    return v.pantalla()
  } finally {
    delete globalThis.matchMedia
  }
}
const texto = (h) => h.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const ultima = (v, n = 5) => v.lineasDe(v.sesion(), n).at(-1)

test('un grupo obligatorio sin nada de fábrica: falta hasta elegir el mínimo, y no pasa del máximo', async () => {
  const v = await ventana()
  const p = v.platillo('pollo')
  let o = v.opcionesDe(p)
  assert.deepEqual(v.faltaElegir(p, o), ['guarnicion'])
  assert.equal(v.pideElegir(p), true)
  o = v.alternada('guarnicion', o, 'papas')
  assert.deepEqual(v.faltaElegir(p, o), [])
  o = v.alternada('guarnicion', o, 'nopales')
  assert.deepEqual(v.alternada('guarnicion', o, 'arroz').guarnicion, ['papas', 'nopales'], 'el tercero no entra')
  assert.deepEqual(v.alternada('guarnicion', o, 'papas').guarnicion, ['nopales'], 'quitar sí')
  assert.equal(v.precioDe(p, v.alternada('guarnicion', v.opcionesDe(p), 'elote')), p.precio + 25)
})

test('lo de siempre no cambia: un toque agrega lo de fábrica', async () => {
  const v = await ventana()
  for (const id of ['ribeye', 'esquites', 'cafe', 'mezcal']) assert.equal(v.pideElegir(v.platillo(id)), false, id)
  assert.deepEqual(v.alternada('termino', { termino: ['medio'] }, 'bien').termino, ['bien'])
  assert.deepEqual(v.alternada('extras', {}, 'queso').extras, ['queso'])
})

test('medida: cada una con su precio; la de fábrica no se dice y no se junta con otra', async () => {
  const v = await ventana()
  const p = v.platillo('mezcal'), [chica, , grande] = p.medidas
  assert.equal(v.precioDe(p, {}), p.precio)
  assert.equal(chica.precio, undefined, 'la de fábrica no guarda precio: vale lo que vale el platillo')
  assert.equal(v.precioDe(p, {}, { medida: grande.id }), grande.precio)
  assert.equal(v.precioDe(p, {}, { medida: 'no-existe' }), p.precio)
  const antes = v.cuentaDe(v.sesion(), 5)
  v.agregar(5, 'mezcal', {}); v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: grande.id }); v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: grande.id })
  assert.equal(v.cuentaDe(v.sesion(), 5) - antes, p.precio + 2 * grande.precio)
  assert.equal(ultima(v).cantidad, 2)
  assert.equal(v.resumenDe(ultima(v)), grande.nombre)
  assert.equal(v.resumenDe(v.lineasDe(v.sesion(), 5).at(-2)), '')
})

test('una sola lista: si la dueña cambia el precio en Carta, la medida de fábrica y el kilo valen lo nuevo', async () => {
  const v = await ventana()
  v.ponerPrecio('mezcal', 160)
  v.ponerPrecio('pescado', 500)
  assert.equal(v.precioDe(v.platillo('mezcal'), {}), 160)
  assert.match(texto(v.caja('mezcal')), /Caballito \$160 /)
  assert.equal(v.precioDe(v.platillo('pescado'), {}, { peso: 500 }), 250)
})

test('peso: se cobra lo que pesó, al centavo, y dos pesadas no se juntan', async () => {
  const v = await ventana()
  const p = v.platillo('pescado')
  assert.equal(v.pideElegir(p), true)
  assert.deepEqual(v.faltaElegir(p, v.opcionesDe(p), {}), ['peso'])
  assert.deepEqual(v.faltaElegir(p, v.opcionesDe(p), { peso: p.peso.minimo - 1 }), ['peso'], 'menos del mínimo no')
  assert.deepEqual(v.faltaElegir(p, v.opcionesDe(p), { peso: 735 }), [])
  assert.equal(v.precioDe(p, {}, { peso: 735 }), 308.7)
  assert.equal(v.precioDe(p, {}, { peso: 333 }), 139.86)
  assert.equal(v.precioDe(p, {}), p.precio, 'lo que ya estaba sin peso vale lo mismo')
  v.agregar(5, 'pescado', v.opcionesDe(p), 1, undefined, undefined, { peso: 735 }); v.agregar(5, 'pescado', v.opcionesDe(p), 1, undefined, undefined, { peso: 735 })
  assert.deepEqual(v.lineasDe(v.sesion(), 5).slice(-2).map((l) => [l.cantidad, v.resumenDe(l)]), [[1, '735 g'], [1, '735 g']])
  assert.equal(v.pesoEnTexto(1500), '1.5 kg')
})

test('para llevar, por platillo: cocina lo lee primero y no se junta con el de aquí', async () => {
  const v = await ventana()
  v.agregar(5, 'flan', {}); v.agregar(5, 'flan', {}, 1, undefined, undefined, { llevar: true })
  assert.equal(ultima(v).cantidad, 1)
  assert.equal(v.resumenDe(ultima(v)), 'Para llevar')
  const { id } = v.enviarACocina(5)
  assert.deepEqual(v.sesion().cocina.find((c) => c.id === id).piezas.map((x) => x.detalle), ['', 'Para llevar'])
  v.agregar(5, 'ribeye', { termino: ['bien'] }, 1, 'sin sal', undefined, { llevar: true })
  assert.equal(v.resumenDe(ultima(v)), 'Para llevar · bien cocido · «sin sal»')
  v.editarLinea(5, ultima(v).id, { termino: ['bien'] }, undefined, {})
  assert.equal(v.resumenDe(ultima(v)), 'Bien cocido')
})

test('cuántos faltan por servir: baja al servir, no cuenta lo cancelado, y al final no se dice', async () => {
  const v = await ventana()
  for (const c of v.rondasDe(v.sesion(), 5)) v.servirComanda(c.id)
  assert.equal(v.faltanPorServir(v.sesion(), 5), 0)
  assert.doesNotMatch(texto(enAncho(v)), /por servir/)
  v.agregar(5, 'flan', {}, 2); v.agregar(5, 'cafe', {})
  assert.equal(v.faltanPorServir(v.sesion(), 5), 0, 'lo que no se ha mandado todavía no se espera')
  const { id } = v.enviarACocina(5)
  v.llegoComanda(id)
  assert.equal(v.faltanPorServir(v.sesion(), 5), 3)
  assert.match(texto(enAncho(v)), /faltan 3 por servir/i)
  v.cancelarLinea(5, v.lineasDe(v.sesion(), 5).at(-1).id, 1, { motivo: 'x', quien: 'y', autorizo: 'z' })
  assert.equal(v.faltanPorServir(v.sesion(), 5), 2)
  v.servirComanda(id)
  assert.equal(v.faltanPorServir(v.sesion(), 5), 0)
})

test('la hoja dice qué se puede: «Elige de 1 a 2», las medidas con su precio, los pesos y para llevar', async () => {
  const v = await ventana()
  assert.match(texto(v.caja('pollo')), /Guarnición Elige de 1 a 2/)
  assert.match(texto(v.caja('mezcal')), /Medida .*\$145.*\$/)
  assert.match(texto(v.caja('pescado')), /Peso .*500 g .*1 kg/)
  assert.match(texto(v.caja('cafe')), /Para llevar/)
  assert.match(texto(v.caja('ribeye')), /Término Elige uno .*Extras Los que quieras/)
})

test('en el portal: lo obligatorio va elegido, no pasa del máximo, y lo que se pesa se pide al mesero', async () => {
  const v = await ventana()
  const carta = v.portal.cartaDelMenu(), pollo = carta.find((p) => p.id === 'pollo'), pescado = carta.find((p) => p.id === 'pescado')
  assert.deepEqual(v.portal.faltaElegir(pollo, v.portal.opcionesDe(pollo)), ['guarnicion'])
  assert.deepEqual(v.portal.opcionesLimpias(pollo, { guarnicion: ['papas', 'arroz', 'elote'] }).guarnicion, ['papas', 'arroz'])
  assert.match(pescado.nota, /Precio por kilo$/)
  assert.ok(pescado.peso)
})

test('mandado a cocina, su precio y lo que dice quedan fijos con su medida, su peso y si es para llevar', async () => {
  const v = await ventana()
  const doble = v.platillo('mezcal').medidas[1], antes = v.debe(5)
  v.agregar(5, 'mezcal', {}, 2, undefined, undefined, { medida: doble.id, llevar: true })
  v.agregar(5, 'pescado', v.opcionesDe(v.platillo('pescado')), 1, undefined, undefined, { peso: 750 })
  v.ponerPrecio('pescado', 480)
  assert.equal(v.debe(5) - antes, 2 * doble.precio + 360, 'sin mandar, sigue a la carta')
  v.enviarACocina(5)
  v.ponerPrecio('pescado', 1000)
  assert.equal(v.debe(5) - antes, 2 * doble.precio + 360, 'mandado, ya no')
  assert.deepEqual(v.lineasDe(v.sesion(), 5).slice(-2).map((l) => [l.unitario, v.resumenDe(l)]), [[doble.precio * 100, 'Para llevar · doble'], [36000, '750 g']])
})

test('una línea con el precio ya fijo: cambiar su peso o su medida la vuelve a la carta; la nota, no', async () => {
  const v = await ventana()
  v.agregar(5, 'pescado', {}, 1, undefined, 30000, { peso: 750 })
  const id = ultima(v).id
  v.editarLinea(5, id, {}, 'sin piel', { peso: 750, llevar: true })
  assert.equal(ultima(v).unitario, 30000)
  v.editarLinea(5, id, {}, 'sin piel', { peso: 1000, llevar: true })
  assert.equal(v.unitarioDe(ultima(v)), 42000)
})

test('si sólo cambia la nota (la alergia que llega del teléfono), la medida, el peso y para llevar se quedan', async () => {
  const v = await ventana()
  v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'doble', llevar: true })
  const era = ultima(v)
  v.editarLinea(5, era.id, era.opciones, 'Alergia: nuez')
  assert.deepEqual([ultima(v).nota, ultima(v).medida, ultima(v).llevar, v.unitarioDe(ultima(v))], ['Alergia: nuez', 'doble', true, v.unitarioDe(era)])
  assert.ok(v.unitarioDe(era) > 0)
})

test('subir la cantidad de una con precio fijo: la que se suma lleva su misma medida', async () => {
  const v = await ventana()
  v.agregar(5, 'mezcal', {}, 1, undefined, 20000, { medida: 'doble' })
  v.cambiarCantidad(5, ultima(v).id, 2)
  assert.deepEqual(v.lineasDe(v.sesion(), 5).slice(-2).map((l) => [l.cantidad, l.medida, v.unitarioDe(l)]), [[1, 'doble', 20000], [1, 'doble', 26000]])
})

test('lo que se quita de la carta: ya no se ofrece, pero lo pedido lo sigue diciendo, y el mínimo se puede cumplir', async () => {
  const v = await ventana()
  v.agregar(5, 'pollo', { guarnicion: ['elote'] })
  v.ponerGrupo('guarnicion', { ...v.GRUPOS.guarnicion, opciones: v.GRUPOS.guarnicion.opciones.filter((o) => o.id === 'papas') })
  assert.match(v.resumenDe(ultima(v)), /Elote tatemado/)
  assert.equal(v.unitarioDe(ultima(v)), (v.platillo('pollo').precio + 25) * 100)
  assert.doesNotMatch(texto(v.caja('pollo')), /Elote/)
  assert.deepEqual(v.faltaElegir(v.platillo('pollo'), v.alternada('guarnicion', v.opcionesDe(v.platillo('pollo')), 'papas')), [])
})

test('el almacén gasta la medida y el peso que se pidieron, y al cancelar regresa lo mismo', async () => {
  const v = await ventana()
  const hay = () => Object.fromEntries(['mezcal', 'pescado', 'cajita', 'aguacate'].map((id) => [id, Number(v.insumoDe(v.alm.almacenVivo(), id).existencia)]))
  const suelta = v.alm.escucharCocina(), antes = hay()
  const gasto = () => { const x = hay(); return Object.fromEntries(Object.keys(x).map((k) => [k, Math.round((antes[k] - x[k]) * 1e4) / 1e4])) }
  v.agregar(5, 'mezcal', {}); v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'doble' }); v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'botella' })
  v.agregar(5, 'pescado', {}, 1, undefined, undefined, { peso: 750, llevar: true })
  v.enviarACocina(5)
  // El pescado pierde 8 % al limpiarlo: 750 g en el plato son 815.2174 g de la charola. La caja es una, no tres cuartos.
  assert.deepEqual(gasto(), { mezcal: 45 + 90 + 750, pescado: 815.2174, cajita: 1, aguacate: 0 })
  for (const l of v.lineasDe(v.sesion(), 5).slice(-4)) v.cancelarLinea(5, l.id, 1, { motivo: 'x', quien: 'y', autorizo: 'z' })
  assert.deepEqual(gasto(), { mezcal: 0, pescado: 0, cajita: 0, aguacate: 0 })
  suelta()
})

test('Ventas dice la medida y el peso de lo que se cobró, para saber cuál se devuelve', async () => {
  const v = await ventana()
  v.agregar(5, 'mezcal', {}); v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'doble' }); v.agregar(5, 'pescado', {}, 1, undefined, undefined, { peso: 750 })
  const una = v.ventasDe(v.sesion()).find((x) => x.mesa === 5)
  assert.deepEqual(una.renglones.slice(-3).map((r) => [r.nombre, r.total]), [[v.platillo('mezcal').nombre, 145], [`${v.platillo('mezcal').nombre}, doble`, 260], [`${v.platillo('pescado').nombre}, 750 g`, 315]])
})

test('el kilo con centavos: el medio centavo sube, como en el motor', async () => {
  const v = await ventana()
  const p = v.platillo('pescado')
  assert.equal(v.precioDe({ ...p, precio: 256.9 }, {}, { peso: 750 }), 192.68)
  for (let cent = 101; cent < 60_000; cent += 97) for (const peso of [5, 125, 333, 750, 1005]) assert.equal(Math.round(v.precioDe({ ...p, precio: cent / 100 }, {}, { peso }) * 100), Number((BigInt(cent) * BigInt(peso) + 500n) / 1000n), `${cent} × ${peso}`)
})

test('lo que se cancela, se regala o paga cada quien dice su medida y su peso', async () => {
  const v = await ventana()
  const doble = `${v.platillo('mezcal').nombre}, doble`, kilo = `${v.platillo('pescado').nombre}, 750 g`
  v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'doble' }); v.agregar(5, 'pescado', {}, 1, undefined, undefined, { peso: 750 })
  v.enviarACocina(5)
  assert.deepEqual(v.unidadesDe(v.lineasDe(v.sesion(), 5)).slice(-2).map((u) => u.nombre), [doble, kilo])
  const [a, b] = v.lineasDe(v.sesion(), 5).slice(-2)
  v.cancelarLinea(5, a.id, 1, { motivo: 'x', quien: 'y', autorizo: 'z' })
  assert.equal(v.sesion().cancelaciones.at(-1).detalle, `1 × ${doble}`)
  v.ponerCortesia(5, b.id, { motivo: 'x', autorizo: 'z' }, 'y')
  assert.equal(v.sesion().rebajas.at(-1).detalle, `1 × ${kilo}`)
})

test('una medida a la que nadie le ha escrito receta gasta la del platillo', async () => {
  const v = await ventana()
  const hay = () => Number(v.insumoDe(v.alm.almacenVivo(), 'mezcal').existencia)
  v.alm.ponerReceta('mezcal/doble', [])
  const suelta = v.alm.escucharCocina(), antes = hay()
  v.agregar(5, 'mezcal', {}, 1, undefined, undefined, { medida: 'doble' })
  v.enviarACocina(5)
  assert.equal(antes - hay(), 45)
  suelta()
})

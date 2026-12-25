// El precio se queda como estaba al mandarse a cocina. Subir o bajar la carta, un extra, o darlo de baja, no le mueve un
// centavo a lo ya pedido: ni en Orden, ni al dividir, cobrar en partes, cancelar o invitar, ni en Para llevar. Lo que
// todavía no sale sigue a la carta. Corre con `npm test`.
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
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
// Dibujar una pantalla en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
/** La del ejemplo, que ya está comiendo; una recién abierta, sin nada; y una libre. */
const [MESA, NUEVA, LIBRE] = [5, 4, 9]
let dir, serie = 0
/** Una ventana nueva: el código entero cargado otra vez, con su propia sesión, su carta y su caja abierta. */
async function ventana() {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  if (!v.sesion().turno) v.abrirTurno(2000, 'Ana Prueba')
  v.abrirMesa(NUEVA, 2, 0)
  v.elegirMesa(MESA)
  return {
    ...v,
    debe: (n) => v.consumoDe(v.sesion(), n),
    lineas: (n) => v.lineasDe(v.sesion(), n),
    /** Pide eso y lo manda a cocina. Devuelve su renglón. */
    pide(n, id, cantidad, opciones = v.menu.opcionesDe(v.menu.platillo(id))) {
      v.agregar(n, id, opciones, cantidad)
      v.enviarACocina(n)
      return v.lineasDe(v.sesion(), n).at(-1)
    },
  }
}
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'precio-fijo-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export * as carta from '~/site/carta'; export * as menu from '~/data/menu'; export * as llevar from '~/site/llevar'; export * as bolsas from '~/data/llevar'; export { consumoPorPersona, repartirSegun } from '~/ui/cuenta/repartir'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Cobrar from '~/routes/cobrar'
    export const pantalla = () => renderToStaticMarkup(createElement(Cobrar))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const centavos = (x) => Math.round(x * 100) / 100
const suma = (xs) => centavos(xs.reduce((t, x) => t + x, 0))
const SIN_PROPINA = { modo: 'pct', valor: 0 }
const EN_DOS = { propina: SIN_PROPINA, partes: 2, modo: 'iguales', reparto: {} }
const cobra = (v, n, elegido = EN_DOS) => {
  const c = v.cobroDe(v.sesion(), n, elegido)
  v.cobrarParte(n, c, 'efectivo')
  if (c.ultima) v.cobrarMesa(n)
  return c.aPagar
}
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const precio = (v, id) => v.menu.platillo(id).precio

test('subir y luego bajar el precio no le mueve nada a una mesa abierta', async () => {
  const v = await ventana()
  const antes = v.debe(MESA)
  const era = precio(v, 'ribeye')
  v.carta.ponerPrecio('ribeye', era + 100)
  assert.equal(v.debe(MESA), antes, 'subió')
  assert.match(texto(v.pantalla()), /Total a cobrar .*\$3,840\.10/)
  v.carta.ponerPrecio('ribeye', era - 100.5)
  assert.equal(v.debe(MESA), antes, 'bajó')
  // Tampoco con todos de una vez, ni si sale de la carta.
  v.carta.ponerPrecios(new Map(v.carta.enCarta(v.menu.cartaViva()).map((p) => [p.id, p.precio * 2])))
  v.carta.darDeBaja('ribeye', true)
  assert.equal(v.debe(MESA), antes)
})

test('se guarda en centavos enteros, con sus extras, y desde que sale a cocina', async () => {
  const v = await ventana()
  v.carta.ponerPrecio('ribeye', 300.35)
  const con = { ...v.menu.opcionesDe(v.menu.platillo('ribeye')), extras: ['aguacate'] }
  const extra = v.menu.GRUPOS.extras.opciones.find((o) => o.id === 'aguacate').precio
  v.agregar(NUEVA, 'ribeye', con, 3)
  assert.equal(v.lineas(NUEVA).at(-1).unitario, undefined, 'sin mandar no lleva precio')
  v.enviarACocina(NUEVA)
  const l = v.lineas(NUEVA).at(-1)
  assert.equal(l.unitario, 30035 + extra * 100)
  assert.ok(Number.isInteger(l.unitario))
  assert.equal(v.menu.valorDe(l), centavos(3 * (300.35 + extra)))
})

test('el extra que cambia de precio no toca lo que ya salió', async () => {
  const v = await ventana()
  v.pide(NUEVA, 'ribeye', 2, { ...v.menu.opcionesDe(v.menu.platillo('ribeye')), extras: ['aguacate'] })
  const antes = v.debe(NUEVA)
  const g = v.menu.GRUPOS.extras
  const vuelve = v.carta.ponerGrupo('extras', { ...g, opciones: g.opciones.map((o) => (o.id === 'aguacate' ? { ...o, precio: o.precio + 40 } : o)) })
  assert.equal(v.debe(NUEVA), antes)
  // Quitarlo de las opciones tampoco lo regala.
  v.carta.ponerGrupo('extras', { ...g, opciones: g.opciones.filter((o) => o.id !== 'aguacate') })
  assert.equal(v.debe(NUEVA), antes)
  vuelve()
})

test('lo que no se ha mandado sigue a la carta, y se queda con el precio del momento en que sale', async () => {
  const v = await ventana()
  v.agregar(NUEVA, 'guacamole', {}, 2)
  v.carta.ponerPrecio('guacamole', 150)
  assert.equal(v.debe(NUEVA), 300)
  // «Va después» sigue sin salir: cambia con la carta hasta que se manda.
  v.agregar(NUEVA, 'esquites', {}, 1)
  v.marcarDespues(NUEVA, v.lineas(NUEVA).find((l) => l.platillo === 'guacamole').id, true)
  v.enviarACocina(NUEVA)
  const esquites = precio(v, 'esquites')
  v.carta.ponerPrecio('esquites', esquites + 30)
  v.carta.ponerPrecio('guacamole', 160)
  assert.equal(v.debe(NUEVA), 320 + esquites)
  v.enviarACocina(NUEVA)
  v.carta.ponerPrecio('guacamole', 10)
  assert.equal(v.debe(NUEVA), 320 + esquites)
})

test('otro igual después del cambio va en su propio renglón, con el precio nuevo', async () => {
  const v = await ventana()
  const era = precio(v, 'guacamole')
  v.pide(NUEVA, 'guacamole', 2)
  v.carta.ponerPrecio('guacamole', era + 8)
  v.pide(NUEVA, 'guacamole', 1)
  assert.deepEqual(v.lineas(NUEVA).map((l) => [l.cantidad, v.menu.valorDe(l)]), [[2, era * 2], [1, era + 8]])
  assert.equal(v.debe(NUEVA), era * 3 + 8)
})

test('dividida por platillo, cada quien paga lo que costaba y las partes suman la cuenta', async () => {
  const v = await ventana()
  const era = precio(v, 'guacamole')
  const l = v.pide(NUEVA, 'guacamole', 2)
  v.carta.ponerPrecio('guacamole', era + 60)
  const nuevo = v.pide(NUEVA, 'guacamole', 1)
  const reparto = { [`${l.id}#0`]: 0, [`${l.id}#1`]: 1, [`${nuevo.id}#0`]: 1 }
  assert.deepEqual(v.consumoPorPersona(v.lineas(NUEVA), 0, reparto, 2), [era, era * 2 + 60])
  const cada = { propina: SIN_PROPINA, partes: 2, modo: 'platillos', reparto }
  const pagos = [cobra(v, NUEVA, cada), cobra(v, NUEVA, cada)]
  assert.deepEqual(pagos, [era, era * 2 + 60])
})

test('cobrada en dos partes con un cambio de precio en medio, la segunda paga lo mismo que la primera', async () => {
  const v = await ventana()
  const total = v.debe(MESA)
  const una = cobra(v, MESA)
  v.carta.ponerPrecios(new Map(v.carta.enCarta(v.menu.cartaViva()).map((p) => [p.id, p.precio + 37.5])))
  assert.match(texto(v.pantalla()), /Falta por cobrar · van 1 de 2 partes \$1,745\.50/)
  const otra = cobra(v, MESA)
  assert.deepEqual([una, otra], [1745.5, 1745.5])
  assert.equal(suma([una, otra]), total)
  assert.equal(suma(v.sesion().pagos.filter((p) => p.mesa === MESA && !p.cancelado).slice(-2).map((p) => p.total)), total, 'y eso es lo que cuenta el corte')
  assert.equal(v.sesion().mesas.find((m) => m.n === MESA).estado, 'limpiar')
})

test('cancelar un renglón quita lo que costaba, y eso dice el reporte', async () => {
  const v = await ventana()
  const antes = v.debe(MESA)
  const l = v.lineas(MESA).find((x) => x.platillo === 'ribeye')
  const era = precio(v, 'ribeye')
  v.carta.ponerPrecio('ribeye', era * 2)
  v.cancelarLinea(MESA, l.id, 1, { motivo: 'Salió frío', quien: 'Ana', autorizo: 'Itzel' })
  assert.equal(v.sesion().cancelaciones.at(-1).monto, era)
  assert.equal(v.debe(MESA), centavos(antes - era))
  // Queda una, y sigue costando lo de antes.
  assert.equal(v.menu.valorDe(v.lineas(MESA).find((x) => x.id === l.id)), era)
})

test('una cortesía vale lo que costaba; si deja de serlo, regresa a la cuenta por lo mismo', async () => {
  const v = await ventana()
  const antes = v.debe(MESA)
  const l = v.lineas(MESA).find((x) => x.platillo === 'mezcal')
  const era = v.menu.valorDe(l)
  v.carta.ponerPrecio('mezcal', precio(v, 'mezcal') + 45)
  v.ponerCortesia(MESA, l.id, { motivo: 'Cumpleaños', autorizo: 'Itzel' }, 'Ana')
  assert.equal(v.sesion().rebajas.at(-1).monto, era)
  assert.equal(v.debe(MESA), centavos(antes - era))
  v.ponerCortesia(MESA, l.id, null)
  assert.equal(v.debe(MESA), antes)
})

test('el descuento en porcentaje se saca de lo que costaba', async () => {
  const v = await ventana()
  v.ponerDescuento(MESA, { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente', autorizo: 'Itzel' }, 'Ana')
  const antes = v.debe(MESA)
  v.carta.ponerPrecio('ribeye', 999)
  assert.equal(v.debe(MESA), antes)
})

test('mudar la cuenta a otra mesa se lleva también sus precios', async () => {
  const v = await ventana()
  const antes = v.debe(MESA)
  v.carta.ponerPrecio('ribeye', 999)
  assert.notEqual(v.moverCuenta(MESA, LIBRE), false)
  assert.equal(v.debe(LIBRE), antes)
})

test('una línea de antes, sin precio guardado, usa el de la carta', async () => {
  const v = await ventana()
  const vieja = { id: 'x1', platillo: 'guacamole', cantidad: 2, opciones: {}, enviada: true }
  assert.equal(v.menu.valorDe(vieja), precio(v, 'guacamole') * 2)
  v.carta.ponerPrecio('guacamole', 150)
  assert.equal(v.menu.valorDe(vieja), 300)
  assert.deepEqual(v.consumoPorPersona([vieja], 0, {}, 2), [150, 150])
})

test('Para llevar: ni la bolsa sin abrir, ni la abierta, ni lo que se devuelve cambian con la carta', async () => {
  const v = await ventana()
  const bolsas = () => v.llevar.pedidosConSuCuenta(v.sesion())
  const cifras = () => bolsas().map((p) => [p.numero, v.bolsas.totalPedido(p), v.bolsas.valorHecho(p), v.bolsas.seDevuelve(p)])
  const porCobrar = bolsas().find((p) => !p.pagado)
  const pagada = bolsas().find((p) => p.pagado)
  const antes = cifras()
  const sube = () => v.carta.ponerPrecios(new Map(v.carta.enCarta(v.menu.cartaViva()).map((p) => [p.id, p.precio + 25])))
  sube()
  assert.deepEqual(cifras(), antes, 'sin abrir')
  for (const p of [porCobrar, pagada]) v.llevar.atender(p)
  assert.deepEqual(cifras(), antes, 'al abrirlas')
  sube()
  assert.deepEqual(cifras(), antes, 'abiertas')
  // Lo que se le agrega después sí va al precio nuevo, en su renglón.
  const n = v.bolsas.cuentaDe(porCobrar)
  const debia = v.debe(n)
  v.pide(n, 'guacamole', 1)
  assert.equal(v.debe(n), centavos(debia + precio(v, 'guacamole')))
})

// ─── Al cobrar la primera parte ─────────────────────────────────────────────

/** Un rib eye que ya salió y un guacamole sin mandar, cada uno de una persona. */
function dosPersonas(v) {
  const r = v.pide(NUEVA, 'ribeye', 1)
  v.agregar(NUEVA, 'guacamole', v.menu.opcionesDe(v.menu.platillo('guacamole')), 1)
  const g = v.lineas(NUEVA).at(-1)
  return { r, g, elegido: { propina: SIN_PROPINA, partes: 2, modo: 'platillos', reparto: { [`${g.id}#0`]: 0, [`${r.id}#0`]: 1 } } }
}

test('cobrada la primera parte, los precios de esa cuenta ya no se mueven: a la otra persona se le cobra lo suyo', async () => {
  for (const nuevo of [200, 100]) {
    const v = await ventana()
    const { r, elegido } = dosPersonas(v)
    const total = v.debe(NUEVA)
    const una = cobra(v, NUEVA, elegido)
    v.carta.ponerPrecio('guacamole', nuevo)
    assert.equal(una, total - v.menu.valorDe(r))
    assert.equal(v.debe(NUEVA), v.menu.valorDe(r), 'lo que falta')
    assert.equal(cobra(v, NUEVA, elegido), v.menu.valorDe(r))
    assert.equal(v.cobroAbierto(v.sesion(), NUEVA), undefined, 'quedó cerrada')
  }
})

test('si el precio cambia mientras responde la terminal, se cobra y se cierra lo que decía al tocar «Cobrar»', async () => {
  const v = await ventana()
  v.agregar(NUEVA, 'guacamole', v.menu.opcionesDe(v.menu.platillo('guacamole')), 1)
  const era = precio(v, 'guacamole')
  const elegido = { propina: SIN_PROPINA, partes: 1, modo: 'iguales', reparto: {} }
  const toma = v.tomarCobro(v.sesion(), NUEVA, v.cobroDe(v.sesion(), NUEVA, elegido), 'tarjeta')
  v.carta.ponerPrecio('guacamole', 200)
  assert.equal(v.menu.importeDe(v.lineasDe(toma.s, NUEVA)[0]), era, 'el recibo')
  const fin = v.terminarCobro(toma)
  assert.deepEqual([fin.falta, fin.abierta], [0, false])
  assert.equal(v.sesion().pagos.at(-1).total, era)
})

test('si la tarjeta no pasa, nada se fijó: lo que no ha salido sigue a la carta', async () => {
  const v = await ventana()
  v.agregar(NUEVA, 'guacamole', v.menu.opcionesDe(v.menu.platillo('guacamole')), 1)
  v.tomarCobro(v.sesion(), NUEVA, v.cobroDe(v.sesion(), NUEVA, EN_DOS), 'tarjeta')
  v.soltarCobro()
  v.carta.ponerPrecio('guacamole', 200)
  assert.equal(v.debe(NUEVA), 200)
})

test('lo que se pide después de la primera parte va a la carta de ahora, y sumarle a un renglón fijo lo pone aparte', async () => {
  const v = await ventana()
  const { g, elegido } = dosPersonas(v)
  cobra(v, NUEVA, elegido)
  const antes = v.debe(NUEVA)
  v.carta.ponerPrecio('guacamole', 200)
  v.cambiarCantidad(NUEVA, g.id, 2)
  assert.deepEqual(v.lineas(NUEVA).filter((l) => l.platillo === 'guacamole').map((l) => l.cantidad), [1, 1])
  assert.equal(v.debe(NUEVA), antes + 200)
  const v2 = await ventana()
  const otra = dosPersonas(v2)
  cobra(v2, NUEVA, otra.elegido)
  v2.agregar(NUEVA, 'guacamole', v2.menu.opcionesDe(v2.menu.platillo('guacamole')), 1)
  assert.deepEqual(v2.lineas(NUEVA).filter((l) => l.platillo === 'guacamole').map((l) => l.cantidad), [2], 'si cuesta igual, se junta')
})

// ─── Un extra que se quita de la carta ──────────────────────────────────────

test('quitar un extra de la carta no se lo quita a lo ya pedido: ni el nombre, ni el precio, ni a cocina', async () => {
  const v = await ventana()
  const opciones = { ...v.menu.opcionesDe(v.menu.platillo('ribeye')), extras: ['aguacate'] }
  const mandada = v.pide(NUEVA, 'ribeye', 1, opciones)
  v.agregar(NUEVA, 'ribeye', opciones, 1)
  const antes = v.debe(NUEVA)
  const G = v.menu.GRUPOS.extras
  const vuelve = v.carta.ponerGrupo('extras', { ...G, opciones: G.opciones.filter((o) => o.id !== 'aguacate') })
  assert.equal(v.debe(NUEVA), antes)
  for (const l of v.lineas(NUEVA)) assert.match(v.menu.resumenDe(l), /con aguacate/)
  v.enviarACocina(NUEVA)
  assert.match(v.sesion().cocina.at(-1).piezas[0].detalle, /con aguacate/)
  assert.deepEqual(v.lineas(NUEVA).map((l) => l.unitario), [mandada.unitario, mandada.unitario])
  assert.equal(v.menu.opcionesConRetiradas('extras', []).some((o) => o.id === 'aguacate'), false, 'para pedir ya no se ofrece')
  assert.equal(v.menu.opcionesConRetiradas('extras', ['aguacate']).some((o) => o.id === 'aguacate'), true, 'en la línea que lo trae se puede quitar')
  vuelve()
  assert.equal(v.menu.opcionesConRetiradas('extras').filter((o) => o.id === 'aguacate').length, 1, 'al regresarlo no sale dos veces')
})

test('quitarle los extras a un platillo, o cambiarles el nombre, tampoco cambia lo que ya salió', async () => {
  const v = await ventana()
  const l = v.pide(NUEVA, 'ribeye', 1, { ...v.menu.opcionesDe(v.menu.platillo('ribeye')), extras: ['aguacate'] })
  const [debe, dice] = [v.debe(NUEVA), v.menu.resumenDe(l)]
  const G = v.menu.GRUPOS.extras
  v.carta.ponerGrupo('extras', { ...G, opciones: G.opciones.map((o) => (o.id === 'aguacate' ? { ...o, nombre: 'Guacamole' } : o)) })
  v.carta.editar('ribeye', { grupos: undefined })
  assert.deepEqual([v.debe(NUEVA), v.menu.resumenDe(v.lineas(NUEVA)[0])], [debe, dice])
  assert.deepEqual(v.menu.gruposCon(v.menu.platillo('ribeye'), l.opciones).includes('extras'), true, 'en su hoja todavía se le puede quitar')
  assert.deepEqual(v.menu.gruposCon(v.menu.platillo('ribeye'), {}), [], 'para pedir ya no sale')
})

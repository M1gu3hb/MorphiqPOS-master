// La Carta y el Almacén, tocándolos: lo que se teclea es lo que se guarda, «Deshacer» deshace lo último, y un pago equivocado
// se deshace desde su nota. Casos de la revisión de dinero del 24 de diciembre. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, construct: () => nada })
const ADENTRO = ['ListaCarta', 'Seccion', 'PrecioEnFila', 'NumeroEnSuLugar', 'TextoEnSuLugar', 'FichaViva', 'LaTarjeta', 'OpcionesDelGrupo', 'BotonDeshacer', 'PreciosEnLote', 'Receta', 'RenglonDeReceta', 'GastosFijos', 'LoUltimo', 'QueMasTrajo', 'Pagar', 'DeshacerPago', 'Boton']
let dir, url, serie = 0
/** Lo que se avisó, en orden. */
let dicho = []
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'carta-y-almacen-'))
  const contents = `export * from '~/site/sesion'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export * as alm from '~/site/almacen'; export * as reglas from '~/data/almacen'; export * as menu from '~/data/menu'; export { darDeBaja } from '~/site/carta'
    export * as numeros from '~/ui/en-su-lugar'; export * as editar from '~/data/carta-editar'; export * as nota from '~/data/nota-compra'; export { cifrasDelTurno } from '~/site/datos/estado'
    import { vivir } from 'react'; import { Carta } from '~/ui/negocio/carta'; import { Compras } from '~/ui/almacen/compras'; import { PorPagar } from '~/ui/almacen/por-pagar'
    const TODAS = ${JSON.stringify(ADENTRO)}
    export const abreCarta = () => vivir(Carta, TODAS), abreCompras = () => vivir(Compras, TODAS), abrePagar = () => vivir(PorPagar, TODAS)`
  const outfile = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents, resolveDir: SRC, loader: 'ts' }, outfile, bundle: true, format: 'esm', platform: 'node', keepNames: true, alias: { '~': SRC }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'silent',
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.css': 'empty', '.woff2': 'dataurl' },
    plugins: [conGanchos({ '~/momentos': 'export const momento = () => {}', '~/ui/aviso': 'export const avisar = (a) => (globalThis.DICHO.push(a), 0)' })],
  })
  url = pathToFileURL(outfile).href
  Object.assign(globalThis, { document: nada, window: globalThis, innerWidth: 1440, innerHeight: 900, location: { pathname: '/morphiqpos/negocio', search: '', hash: '' }, history: nada, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, IntersectionObserver: nada, ResizeObserver: nada })
  const g = {}
  globalThis.localStorage = globalThis.sessionStorage = { getItem: (k) => g[k] ?? null, setItem: (k, v) => void (g[k] = v), removeItem: (k) => void delete g[k] }
})
after(() => rm(dir, { recursive: true, force: true }))

/** Una ventana nueva, con la dueña adentro y su caja abierta. */
async function ventana() {
  globalThis.DICHO = dicho = []
  const v = await import(`${url}?v=${++serie}`)
  v.entrar(v.equipo().find((p) => p.rol === 'duena'))
  if (!v.sesion().turno) v.abrirTurno(2000, 'Maydana')
  return v
}
const todo = (p) => piezas(p.arbol())
const campo = (p, dice) => todo(p).find((e) => e.type === 'input' && e.props['aria-label'] === dice)
const botones = (p, dice) => todo(p).filter((e) => typeof e.type === 'string' && typeof e.props.onClick === 'function' && !e.props.disabled && (dice.test(texto(e).trim()) || dice.test(e.props['aria-label'] ?? '')))
function toca(p, dice, cual = 0) {
  const b = botones(p, dice).at(cual)
  assert.ok(b, `no hay botón ${dice}`)
  b.props.onClick({ currentTarget: nada, preventDefault() {} })
}
/** Entra al campo, teclea letra por letra y sale. */
function teclea(p, dice, que) {
  assert.ok(campo(p, dice), `no hay campo «${dice}»`)
  campo(p, dice).props.onFocus()
  campo(p, dice).props.onChange({ target: { value: '' } })
  for (const letra of que) campo(p, dice).props.onChange({ target: { value: campo(p, dice).props.value + letra } })
  campo(p, dice).props.onBlur()
}
const pega = (p, dice, que) => {
  campo(p, dice).props.onFocus()
  campo(p, dice).props.onChange({ target: { value: que } })
  campo(p, dice).props.onBlur()
}

// ─── Otra persona saca el platillo que se está escribiendo ──────────────────

const queLleva = (p) => todo(p).find((e) => e.type === 'textarea' && e.props['aria-label'] === 'Qué lleva')
const nombreEnFicha = (p) => todo(p).find((e) => e.type === 'textarea' && e.props['aria-label'] === 'Nombre del platillo').props.value
async function escribiendo() {
  const v = await ventana()
  const p = v.abreCarta()
  toca(p, /Rib eye/)
  const era = v.menu.platillo('ribeye')
  queLleva(p).props.onFocus()
  queLleva(p).props.onChange({ target: { value: 'Con nopales' } })
  v.darDeBaja('ribeye', true)
  return { v, p, era }
}
const avisaQueSalio = (p) => todo(p).some((e) => e.type?.name === 'SalioDeLaCarta')

test('la ficha no se cierra y lo escrito sigue ahí; al volver a ponerlo se guarda', async () => {
  const { v, p, era } = await escribiendo()
  assert.ok(avisaQueSalio(p))
  assert.deepEqual([nombreEnFicha(p), queLleva(p).props.value], [era.nombre, 'Con nopales'])
  queLleva(p).props.onBlur()
  assert.deepEqual([queLleva(p).props.value, v.menu.platillo('ribeye').nota], ['Con nopales', era.nota])
  todo(p).find((e) => e.type?.name === 'SalioDeLaCarta').props.alVolver()
  assert.ok(!avisaQueSalio(p))
  assert.deepEqual([v.menu.platillo('ribeye').baja, v.menu.platillo('ribeye').nota, queLleva(p).props.value], [undefined, 'Con nopales', 'Con nopales'])
})

test('si la cierra, se va lo escrito y se ve la primera', async () => {
  const { v, p, era } = await escribiendo()
  todo(p).find((e) => e.type?.name === 'SalioDeLaCarta').props.alCerrar()
  assert.ok(!avisaQueSalio(p))
  assert.notEqual(nombreEnFicha(p), era.nombre)
  assert.equal(v.menu.platillo('ribeye').nota, era.nota)
})

test('si la quita quien la está viendo, se cierra como siempre', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  toca(p, /Rib eye/)
  toca(p, /^Quitar de la carta/)
  assert.ok(v.menu.platillo('ribeye').baja)
  assert.ok(!avisaQueSalio(p))
  assert.notEqual(nombreEnFicha(p), v.menu.platillo('ribeye').nombre)
})

// ─── Lo que se teclea es lo que se guarda ───────────────────────────────────

test('el precio de un extra acepta centavos, con punto o con coma', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  const queso = () => v.menu.GRUPOS.extras.opciones[0]
  toca(p, /Rib eye/)
  toca(p, /^Extras/, -1)
  for (const [que, queda] of [['30.50', 30.5], ['35.00', 35], ['45,50', 45.5], ['28', 28]]) {
    teclea(p, `Cuánto cuesta ${queso().nombre}`, que)
    assert.equal(queso().precio, queda, que)
  }
})

test('todos los campos de dinero de la Carta y del Almacén aceptan centavos', async () => {
  const v = await ventana()
  const carta = v.abreCarta()
  toca(carta, /Rib eye/)
  toca(carta, /^Extras/, -1)
  const compras = v.abreCompras()
  toca(compras, /^Carnes El Roble/)
  toca(compras, /^Renta/)
  const pagar = v.abrePagar()
  toca(pagar, /^Carnes El Roble.*\$/)
  let cuantos = 0
  for (const p of [carta, compras, pagar])
    for (const e of todo(p).filter((x) => x.type === 'label' && /\$/.test(texto(x)))) {
      const i = piezas(e).find((x) => x.type === 'input')
      cuantos++
      assert.equal(i.props.inputMode, 'decimal', i.props['aria-label'])
    }
  assert.ok(cuantos > 30, `sólo se vieron ${cuantos}`)
})

test('lo que rinde una tanda también lleva decimales', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  const { recetas, preparaciones } = v.alm.almacenVivo()
  const de = v.menu.cartaViva().map((x) => [x, (recetas[x.id] ?? []).find((r) => r.de === 'preparacion')]).find(([, r]) => r)
  const prep = preparaciones.find((x) => x.id === de[1].id)
  toca(p, new RegExp(`^${de[0].nombre}`))
  toca(p, /Receta y costo/)
  toca(p, new RegExp(`^Más de ${prep.nombre}`))
  toca(p, /Ver cómo se hace/)
  teclea(p, 'Cuánto sale de una tanda', '1.5')
  assert.equal(v.alm.almacenVivo().preparaciones.find((x) => x.id === prep.id).rinde, '1.5')
})

test('lo que no se entiende no se guarda, y se dice', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  const cual = 'Precio de Guacamole al molcajete'
  const precio = () => v.menu.platillo('guacamole').precio
  const antes = precio()
  for (const [que, dice] of [['0', /más que cero/], ['1.250', /No se entiende/], ['99999999', /demasiado/]]) {
    const avisos = dicho.length
    teclea(p, cual, que)
    assert.equal(precio(), antes, que)
    assert.equal(dicho.length, avisos + 1, `${que}: no avisó`)
    assert.match(dicho.at(-1).detalle, dice)
  }
  pega(p, cual, '2x1 95')
  assert.equal(precio(), antes, 'dos números juntos no son uno')
  for (const [que, queda] of [['1,250', 1250], ['1.250,50', 1250.5], ['1,250.50', 1250.5], ['$ 150 pesos', 150]]) {
    pega(p, cual, que)
    assert.equal(precio(), queda, que)
  }
  pega(p, cual, '99.5')
  teclea(p, cual, '0')
  assert.equal(dicho.at(-1).titulo, 'Se queda en $99.50')
})

// ─── «Deshacer» deshace lo último ───────────────────────────────────────────

test('cambiar muchos precios entra a la misma lista: «Deshacer» los regresa todos, y luego el de antes', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  const precios = () => v.menu.cartaViva().map((x) => x.precio)
  const deFabrica = precios()
  pega(p, 'Precio de Guacamole al molcajete', '160')
  const conUno = precios()
  toca(p, /^Cambiar precios/)
  toca(p, /^Cambiar \d+ precios/)
  assert.notDeepEqual(precios(), conUno)
  toca(p, /^Deshacer$/)
  assert.deepEqual(precios(), conUno)
  toca(p, /^Deshacer$/)
  assert.deepEqual(precios(), deFabrica)
  assert.equal(botones(p, /^Deshacer$/).length, 0)
})

test('en computadora, «Deshacer» va en la orilla del panel y no llega a la ficha, donde está «Cambiar foto»', async () => {
  const lee = (f) => readFile(path.join(SRC, f), 'utf8')
  const [almacen, controles, carta] = await Promise.all(['styles/partes/almacen.css', 'styles/partes/piezas-controles.css', 'ui/negocio/carta.tsx'].map(lee))
  /** Lo que dice una regla, en pixeles. */
  const mide = (css, regla, que) => {
    const [, n, en] = css.split(`\n${regla} {`)[1].split('}')[0].match(new RegExp(`[\\s;]${que}: (-?[\\d.]+)(rem|px);`))
    return Number(n) * (en === 'rem' ? 16 : 1)
  }
  const arriba = mide(almacen, '.a-ficha-panel-deshacer', 'top')
  const alto = mide(controles, ".a-boton[data-talla='chico']", 'height')
  // De 640 px en adelante el panel lleva `p-7`: la ficha empieza ahí. En lo angosto la ficha va en una hoja, y «Deshacer», en su pie.
  const empieza = Number(carta.match(/className="a-ficha-panel p-6 sm:p-(\d+)"/)[1]) * 4
  assert.ok(arriba + alto <= empieza, `baja hasta ${arriba + alto} px y la ficha empieza en ${empieza}`)
  // Al bajar por la página el panel se queda a 24 px de arriba (`top-6`): el botón no se sale de la pantalla.
  assert.ok(Number(carta.match(/lg:sticky lg:top-(\d+)/)[1]) * 4 + arriba >= 0)
})
test('si se deshace desde el aviso, el botón de la pantalla ya no lo repite', async () => {
  const v = await ventana()
  const p = v.abreCarta()
  const precios = () => v.menu.cartaViva().map((x) => x.precio)
  const deFabrica = precios()
  toca(p, /^Cambiar precios/)
  toca(p, /^Cambiar \d+ precios/)
  assert.equal(botones(p, /^Deshacer$/).length, 1)
  dicho.at(-1).accion.alHacer()
  assert.deepEqual(precios(), deFabrica)
  assert.equal(botones(p, /^Deshacer$/).length, 0)
})

test('una baja nunca sube, y lo que no cuesta sigue sin costar', async () => {
  const { editar } = await ventana()
  assert.equal(editar.precioNuevo(5, { cuanto: -10, en: 'porcentaje', cierra: 10 }), 5)
  assert.equal(editar.precioNuevo(0, { cuanto: 5, en: 'porcentaje', cierra: 1 }), 0)
  assert.equal(editar.precioNuevo(48, { cuanto: -90, en: 'pesos', cierra: 10 }), 10)
})

// ─── Un pago equivocado ─────────────────────────────────────────────────────

/** Paga la primera nota de «Por pagar», completa o lo que se diga. */
async function conPago(forma, cuanto) {
  const v = await ventana()
  const p = v.abrePagar()
  const d = v.reglas.debe(v.alm.almacenVivo())[0]
  const caja = () => Math.round(v.cifrasDelTurno(v.sesion()).debeHaber * 100)
  const debe = () => v.reglas.debe(v.alm.almacenVivo()).find((x) => x.id === d.id)?.debe ?? 0
  const antes = { caja: caja(), debe: d.debe }
  todo(p).find((e) => e.type === 'button' && /min-h-14/.test(e.props.className ?? '') && e.props['aria-pressed'] === false).props.onClick()
  todo(p).find((e) => e.props.etiqueta === 'Con qué se paga').props.alCambiar(forma)
  if (cuanto) teclea(p, 'Cuánto se paga', cuanto)
  toca(p, /^(Pagar|Abonar) \$/)
  return { v, p, d, caja, debe, antes }
}

for (const forma of ['transferencia', 'efectivo'])
  test(`un pago por ${forma} se deshace desde la misma nota, aunque el aviso ya se haya ido`, async () => {
    const { p, caja, debe, antes } = await conPago(forma)
    assert.equal(debe(), 0)
    assert.equal(antes.caja - caja(), forma === 'efectivo' ? antes.debe : 0)
    toca(p, /^Deshacer el pago de/)
    assert.deepEqual({ caja: caja(), debe: debe() }, antes)
    assert.equal(botones(p, /^Deshacer el pago de/).length, 0)
  })

test('un abono también: la nota dice cuánto se abonó y vuelve a deber lo de antes', async () => {
  const { p, debe, antes } = await conPago('transferencia', '100.50')
  assert.equal(antes.debe - debe(), 10_050)
  assert.match(texto(p.arbol()), /Abono de \$100\.50/)
  toca(p, /^Deshacer el pago de/)
  assert.equal(debe(), antes.debe)
})

test('cortado el turno en que se pagó, ya no se ofrece ni se puede', async () => {
  const { v, p, debe } = await conPago('transferencia')
  const pago = v.alm.almacenVivo().operaciones.at(-1).id
  for (const m of v.sesion().mesas) if (v.cuentaDe(v.sesion(), m.n) > 0) v.cobrarMesa(m.n)
  assert.equal(v.cerrarTurno(1000), true)
  assert.equal(botones(p, /^Deshacer el pago de/).length, 0)
  assert.match(v.alm.deshacerOperacion(pago), /ya se cortó/)
  assert.equal(debe(), 0)
  v.abrirTurno(2000, 'Maydana')
  assert.equal(botones(p, /^Deshacer el pago de/).length, 0, 'el turno que sigue es otro')
})

test('un pago de varias notas dice que fue junto, y deshacerlo las regresa a todas', async () => {
  const v = await ventana()
  const p = v.abrePagar()
  const debe = () => v.reglas.totalQueSeDebe(v.alm.almacenVivo())
  const antes = debe()
  for (let k = 0; k < 2; k++) todo(p).filter((e) => e.type === 'button' && /min-h-14/.test(e.props.className ?? '') && e.props['aria-pressed'] === false)[0].props.onClick()
  toca(p, /^Pagar \$/)
  assert.ok(debe() < antes)
  assert.equal(botones(p, /^Deshacer el pago de/).length, 2)
  assert.match(texto(p.arbol()), /Pagada hoy, por transferencia, junto con 1 más/)
  toca(p, /^Deshacer el pago de/)
  assert.equal(debe(), antes)
})

// ─── Mientras carga ─────────────────────────────────────────────────────────

test('lo que se manda a cocina mientras el almacén termina de cargar también se descuenta', async () => {
  const v = await ventana()
  const hay = () => Number(v.reglas.insumoDe(v.alm.almacenVivo(), 'arrachera').existencia)
  const habia = v.sesion().cocina
  const n = v.sesion().mesas.find((m) => m.estado === 'libre').n
  v.abrirMesa(n, 2, 0)
  v.agregar(n, 'arrachera', v.menu.opcionesDe(v.menu.platillo('arrachera')), 2)
  v.enviarACocina(n)
  const antes = hay()
  const suelta = v.alm.escucharCocina(habia)
  assert.ok(hay() < antes, 'no se descontó')
  const una = antes - hay()
  v.agregar(n, 'arrachera', v.menu.opcionesDe(v.menu.platillo('arrachera')), 2)
  v.enviarACocina(n)
  assert.equal(antes - hay(), una * 2, 'cada pedido, una sola vez')
  suelta()
})

// ─── La nota de compra ──────────────────────────────────────────────────────

test('«500 g» en la nota son 500 gramos, no quinientas bolsas', async () => {
  const v = await ventana()
  const i = v.alm.almacenVivo().insumos.find((x) => x.id === 'arrachera')
  const trajo = (t) => {
    const r = v.nota.cuantoTrajo(i, v.reglas.entender(t, [i]))
    return Number(r.trae) * r.cuantas
  }
  const viene = Number(i.presentacion.trae)
  assert.equal(trajo('500 g arrachera'), 500)
  assert.equal(trajo('1.5 kg arrachera'), 1500)
  assert.equal(trajo('3 arrachera'), viene * 3)
  assert.equal(trajo('arrachera'), viene)
  assert.deepEqual(v.nota.cuantoTrajo(i, v.reglas.entender(`${(viene * 2) / 1000} kg arrachera`, [i])), { trae: String(viene), cuantas: 2 })
})

test('si la compra ya no se puede deshacer, no regresa al borrador para anotarse dos veces', async () => {
  const v = await ventana()
  const p = v.abreCompras()
  // Abre con quien pasa hoy, y a ése le puede faltar un precio: se toma el primero que ya esté completo.
  for (const quien of ['Carnes El Roble', 'Mariscos Brisa', 'Bebidas Cordillera', 'Quesos San Isidro']) {
    toca(p, new RegExp(`^${quien}`))
    if (/Entró al almacén/.test(texto(p.arbol()))) break
  }
  todo(p).find((e) => e.props.etiqueta === 'Cómo se pagó' && e.props.opciones).props.alCambiar('efectivo')
  toca(p, /^Entró al almacén/)
  const aviso = dicho.at(-1)
  for (const m of v.sesion().mesas) if (v.cuentaDe(v.sesion(), m.n) > 0) v.cobrarMesa(m.n)
  assert.equal(v.cerrarTurno(1000), true)
  v.abrirTurno(2000, 'Maydana')
  aviso.accion.alHacer()
  assert.match(dicho.at(-1).titulo, /no se puede deshacer/)
  assert.match(texto(p.arbol()), /Escribe qué trajo/)
})

test('un gasto de siempre que ya se anotó hoy lo dice antes de anotarlo otra vez', async () => {
  const v = await ventana()
  const p = v.abreCompras()
  toca(p, /^Renta/)
  assert.doesNotMatch(texto(p.arbol()), /Ya se anotó hoy/)
  todo(p).filter((e) => e.props.etiqueta === 'Cómo se pagó' && e.props.opciones).at(-1).props.alCambiar('transferencia')
  toca(p, /^Anotar el pago/)
  toca(p, /^Renta/)
  assert.match(texto(p.arbol()), /Ya se anotó hoy: \$/)
})

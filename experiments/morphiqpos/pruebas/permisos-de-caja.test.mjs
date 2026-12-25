// Quién puede qué con el dinero, con las reglas del servidor: un descuento se revisa cuando baja la cuenta, «Caja y gerencia» es de
// la dueña, los retiros se suman, deshacer anota el contrario, la última caja no cierra con mesas sin cobrar, un corte lo reabre la
// dueña con su porqué y «Deshacer» no se salta el PIN. Corre con `npm test`.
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
  globalThis.HTMLElement = class {}
  globalThis.screen = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'permisos-caja-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export { poner } from '~/site/datos/estado'; export * from '~/data/caja'; export { llevaRetirado, pideSalida, ponerRegla } from '~/site/reglas-caja'; export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'; export { valorDe } from '~/data/menu'
    export { exportarPrefs, importarPrefs, prefs, restablecer, setPersonal } from '~/site/prefs'; export { abrirPanel } from '~/site/panel/estado'; export { atender, pedidoDe, pedidosConSuCuenta } from '~/site/llevar'; export { cuentaDe as numeroDeBolsa, esDeLlevar } from '~/data/llevar'; export { cuidandoLaCaja } from '~/site/panel/permisos'; export { reponerDescuento } from '~/ui/cuenta/descuento'; export { reponerCortesia } from '~/ui/comanda/hoja-linea'; export { deshacer, reabrirCorte } from '~/ui/caja'; export { pedirAutorizacion } from '~/ui/autorizar'; export { conElDescuento } from '~/ui/cuenta/descuento-avisa'; export { guardarVenta, ventaGuardada } from '~/site/venta-guardada'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Cobrar from '~/routes/cobrar'; import Corte from '~/routes/corte'; import { Autorizacion } from '~/ui/autorizar'; import { Avisos } from '~/ui/aviso'; import { HojaReabrir } from '~/ui/caja'; import { PanelPersonalizacion } from '~/site/panel/panel'
    const dibuja = (C, p) => () => renderToStaticMarkup(createElement(C, p))
    export const cobrar = dibuja(Cobrar), corte = dibuja(Corte), pin = dibuja(Autorizacion), avisos = dibuja(Avisos), reabrir = dibuja(HojaReabrir, { abierta: true, caja: 'barra', alCerrar() {} }), panel = dibuja(PanelPersonalizacion, { id: 'panel' })`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u2060/g, ' ').replace(/\s+/g, ' ')
/** Una ventana nueva, con Barra recién abierta. `rol` en `null`: no ha entrado nadie. */
async function ventana({ fondo = 2000, rol = 'caja' } = {}) {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  if (rol) v.entrar(v.equipo().find((p) => p.rol === rol))
  v.ponerCajaDeEjemplo('cerrada')
  v.abrirTurno(fondo, 'Ana Prueba')
  return v
}
const RETIRO = 'Retiro a la caja fuerte'
/** Hasta qué porcentaje la caja da un descuento sola. */
const ponerTope = (v, pct) => v.guardarVenta({ ...v.ventaGuardada(), descuentos: { ...v.ventaGuardada().descuentos, topes: { ...v.ventaGuardada().descuentos.topes, cajero: { puntosBase: pct * 100, centavos: null } } } })
const hay = (v) => v.cifrasDelTurno(v.sesion()).debeHaber
/** Lo que se pide mientras la hoja del PIN está a la vista; se cierra sin autorizar. */
async function sinPin(v, va) {
  const pide = texto(v.pin())
  void v.pedirAutorizacion({ que: 'Otra cosa', siempre: true })
  return { pide, hizo: await va }
}

// ─── 1 · Un descuento no sobrevive a la cuenta con que se dio ───────────────

test('un descuento en monto se revisa cada vez que baja la cuenta: si ya pasa del tope y nadie lo autorizó, se quita', async () => {
  const v = await ventana()
  assert.equal(v.porQueSeQuita({ tipo: 'monto', valor: 100, motivo: 'x' }, 1000, { puntosBase: 1000, centavos: null }), null)
  assert.equal(v.porQueSeQuita({ tipo: 'monto', valor: 100, motivo: 'x' }, 999.99, { puntosBase: 1000, centavos: null }), 'tope')
  assert.equal(v.porQueSeQuita({ tipo: 'monto', valor: 100, motivo: 'x', autorizo: 'Maydana' }, 999.99, { puntosBase: 1000, centavos: null }), null)
  // Aunque lo haya autorizado: nadie autorizó regalar la cuenta entera.
  assert.equal(v.porQueSeQuita({ tipo: 'monto', valor: 100, motivo: 'x', autorizo: 'Maydana' }, 100, { puntosBase: 1000, centavos: null }), 'todo')
  assert.equal(v.porQueSeQuita({ tipo: 'monto', valor: 100, motivo: 'x', autorizo: 'Maydana' }, 100.01, { puntosBase: 1000, centavos: null }), null)
  // El de porcentaje sigue a la cuenta.
  assert.equal(v.porQueSeQuita({ tipo: 'pct', valor: 10, motivo: 'x' }, 1, { puntosBase: 1000, centavos: null }), null)
  assert.equal(v.porQueSeQuita({ tipo: 'pct', valor: 10, motivo: 'x' }, 0, { puntosBase: 1000, centavos: null }), null)
  assert.equal(v.porQueSeQuita({ tipo: 'pct', valor: 10, motivo: 'x' }, 500, { puntosBase: 500, centavos: null }), 'tope')
})

test('se quitan platillos: el descuento que ya no cabe se va con su renglón del reporte, y se dice', async () => {
  for (const como of ['cantidad', 'cancelar', 'cortesia']) {
    const v = await ventana()
    const n = v.sesion().mesas.find((m) => v.brutoDe(v.sesion(), m.n) > 0 && v.lineasDe(v.sesion(), m.n).some((l) => l.enviada)).n
    const l = v.lineasDe(v.sesion(), n).find((x) => x.enviada)
    const valor = Math.floor(v.brutoDe(v.sesion(), n) / 10)
    v.ponerDescuento(n, { tipo: 'monto', valor, motivo: 'Cumpleaños' }, 'Miguel')
    const antes = v.brutoDe(v.sesion(), n)
    if (como === 'cantidad') v.cambiarCantidad(n, l.id, 0)
    if (como === 'cancelar') v.cancelarLinea(n, l.id, l.cantidad, { motivo: 'Error al capturar', quien: 'Miguel', autorizo: 'Maydana' })
    if (como === 'cortesia') v.ponerCortesia(n, l.id, { motivo: 'Cumpleaños', autorizo: 'Maydana' }, 'Miguel')
    const s = v.sesion()
    assert.ok(v.brutoDe(s, n) < antes, como)
    assert.equal(s.descuentos[n], undefined, como)
    assert.equal(v.cuentaDe(s, n), v.brutoDe(s, n))
    assert.equal(s.mesas.find((m) => m.n === n).consumo, v.cuentaDe(s, n))
    assert.ok(!s.rebajas.some((r) => r.clase === 'descuento' && r.mesa === n), como)
    assert.deepEqual([s.quitado.mesa, s.quitado.porque, s.quitado.descuento.valor], [n, 'tope', valor])
    await null
    assert.ok(texto(v.avisos()).includes(`Se quitó el descuento de $${valor}`), texto(v.avisos()))
  }
})

test('lo autorizado, lo que todavía cabe y lo que sube se quedan', async () => {
  const v = await ventana()
  const n = v.sesion().mesas.find((m) => v.lineasDe(v.sesion(), m.n).length > 1).n
  const [una] = v.lineasDe(v.sesion(), n)
  v.ponerDescuento(n, { tipo: 'monto', valor: 50, motivo: 'Personal', autorizo: 'Maydana' }, 'Miguel')
  v.cambiarCantidad(n, una.id, 0)
  assert.equal(v.sesion().descuentos[n].valor, 50)
  v.ponerDescuento(n, { tipo: 'pct', valor: 10, motivo: 'Personal' }, 'Miguel')
  v.cambiarCantidad(n, v.lineasDe(v.sesion(), n)[0].id, 0)
  assert.equal(v.sesion().descuentos[n].valor, 10)
  // Ponerlo no lo revisa aquí (eso es de su hoja), ni agregar platillos.
  v.ponerDescuento(n, { tipo: 'monto', valor: 1, motivo: 'Personal' }, 'Miguel')
  v.agregar(n, 'guacamole', [])
  assert.equal(v.sesion().descuentos[n]?.valor, 1)
  assert.equal(v.sesion().quitado, undefined)
})

test('el tope que vale es el de cuando se dio: bajarlo después no quita un descuento ya dado', async () => {
  const v = await ventana()
  const [l] = v.lineasDe(v.sesion(), 5).filter((x) => v.valorDe(x) / x.cantidad === 118)
  assert.equal(v.brutoDe(v.sesion(), 5), 3491)
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Tardó' }, 'Ana')
  assert.equal(v.cuentaDe(v.sesion(), 5), 3141.9)
  ponerTope(v, 5)
  v.cancelarLinea(5, l.id, 1, { motivo: 'Error al capturar', quien: 'Ana', autorizo: 'Maydana' })
  assert.equal(v.cuentaDe(v.sesion(), 5), 3035.7)
  assert.equal(v.sesion().quitado, undefined)
  // Subirlo tampoco le da permiso a uno que ya no cabe en el suyo.
  v.ponerDescuento(5, { tipo: 'monto', valor: 150, motivo: 'Tardó' }, 'Ana')
  ponerTope(v, 50)
  for (const x of v.lineasDe(v.sesion(), 5).filter((x) => x.enviada).slice(1)) v.cancelarLinea(5, x.id, x.cantidad, { motivo: 'Error al capturar', quien: 'Ana', autorizo: 'Maydana' })
  assert.ok(150 / v.brutoDe(v.sesion(), 5) > 0.05)
  assert.equal(v.sesion().quitado?.porque, 'tope')
})

const FALLO = { motivo: 'Error al capturar', quien: 'Ana', autorizo: 'Maydana' }
/** La mesa 5 con $20 por pagar: un descuento que ya no cabe si se quita cualquier cosa. */
async function conDescuentoGrande() {
  const v = await ventana()
  v.ponerDescuento(5, { tipo: 'monto', valor: 3471, motivo: 'Personal', autorizo: 'Maydana' }, 'Ana')
  return { v, antes: v.sesion(), l: v.lineasDe(v.sesion(), 5).find((x) => x.enviada && v.valorDe(x) / x.cantidad === 118) }
}

test('un solo aviso dice que se canceló y que se fue el descuento, y «Deshacer» regresa los dos', async () => {
  const { v, antes, l } = await conDescuentoGrande()
  assert.equal(v.cuentaDe(antes, 5), 20)
  v.cancelarLinea(5, l.id, 1, FALLO)
  const aviso = v.conElDescuento({ titulo: '1 × Esquites cancelado', detalle: 'Mesa 5' })
  assert.deepEqual([aviso.titulo, texto(aviso.detalle), aviso.accion.texto], ['1 × Esquites cancelado', 'Se quitó el descuento de $3,471. La cuenta queda en $3,373.00.', 'Deshacer'])
  assert.equal(v.cuentaDe(v.sesion(), 5), 3373)
  await null
  assert.ok(!texto(v.avisos()).includes('Se quitó el descuento'), 'no sale otro aparte')
  aviso.accion.alHacer()
  const s = v.sesion()
  for (const cual of ['comandas', 'descuentos', 'cocina', 'cancelaciones', 'rebajas', 'mesas']) assert.deepEqual(s[cual], antes[cual], cual)
  assert.equal(v.cuentaDe(s, 5), 20)
  await null
  assert.ok(!texto(v.avisos()).includes('Se quitó el descuento'), 'al regresar no se vuelve a decir')
})

test('«Deshacer» no pisa lo que pasó después: si la cuenta ya cambió, no hace nada y lo dice', async () => {
  for (const pasa of [(v) => v.agregar(5, 'guacamole', []), (v) => v.ponerDescuento(5, { tipo: 'pct', valor: 5, motivo: 'Tardó' }, 'Ana'), (v) => v.liberarMesa(5)]) {
    const { v, l } = await conDescuentoGrande()
    v.cancelarLinea(5, l.id, 1, FALLO)
    const aviso = v.conElDescuento({ titulo: 'Cancelado' })
    pasa(v)
    const despues = v.sesion()
    aviso.accion.alHacer()
    assert.equal(v.sesion(), despues)
    assert.ok(texto(v.avisos()).includes('No se deshizo'))
  }
})

test('lo que cocina hizo mientras tanto se queda', async () => {
  const { v, l } = await conDescuentoGrande()
  v.cancelarLinea(5, l.id, 1, FALLO)
  const aviso = v.conElDescuento({ titulo: 'Cancelado' })
  const otra = v.sesion().cocina.find((c) => c.id !== l.ronda && !c.servida && c.piezas.some((p) => !p.hecha))
  const pieza = otra.piezas.find((p) => !p.hecha)
  v.alternarPieza(otra.id, pieza.id)
  aviso.accion.alHacer()
  assert.equal(v.cuentaDe(v.sesion(), 5), 20)
  assert.equal(v.sesion().cocina.find((c) => c.id === otra.id).piezas.find((p) => p.id === pieza.id).hecha, true)
})

test('la cortesía y lo que baja sin decir nada también regresan con su descuento; si no se fue, el aviso es el de siempre', async () => {
  const { v, l } = await conDescuentoGrande()
  v.ponerCortesia(5, l.id, { motivo: 'Cumpleaños', autorizo: 'Maydana' }, 'Ana')
  v.conElDescuento({ titulo: 'Cortesía', accion: { texto: 'Deshacer', alHacer: () => assert.fail('regresaba sólo la cortesía') } }).accion.alHacer()
  assert.equal(v.cuentaDe(v.sesion(), 5), 20)
  assert.equal(v.lineasDe(v.sesion(), 5).find((x) => x.id === l.id).cortesia, undefined)
  assert.ok(!v.sesion().rebajas.some((r) => r.clase === 'cortesia' && r.mesa === 5))
  v.cambiarCantidad(5, l.id, 0)
  await null
  assert.match(texto(v.avisos()), /Se quitó el descuento de \$3,471/)
  v.ponerDescuento(5, null, 'Ana')
  v.cambiarCantidad(5, v.lineasDe(v.sesion(), 5)[0].id, 0)
  const suyo = { titulo: 'Se quitó', detalle: 'Sin cebolla' }
  assert.equal(v.conElDescuento(suyo), suyo)
})

test('«Deshacer» lo pone de nuevo con el tope de hoy', async () => {
  const v = await ventana()
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Tardó' }, 'Ana')
  const suyo = v.sesion().descuentos[5]
  v.ponerDescuento(5, null, 'Ana')
  ponerTope(v, 5)
  assert.match((await sinPin(v, v.reponerDescuento(5, suyo))).pide, /Lo autoriza gerencia/)
  ponerTope(v, 20)
  await v.reponerDescuento(5, suyo)
  assert.equal(v.sesion().descuentos[5].tope.puntosBase, 2000)
})

// ─── 2 · «Caja y gerencia» es de la dueña ───────────────────────────────────

test('en el panel, «Caja y gerencia» sólo la ve la dueña; lo demás es de todos', async () => {
  for (const rol of ['duena', 'caja', 'mesero', 'cocina', null]) {
    const v = await ventana({ rol })
    v.abrirPanel()
    const ve = texto(v.panel())
    assert.equal(ve.includes('Caja y gerencia'), rol === 'duena', String(rol))
    assert.equal(ve.includes('La caja al empezar'), rol === 'duena', String(rol))
    assert.ok(ve.includes('Apariencia') && ve.includes('Rendimiento'), String(rol))
  }
})

test('pegar una configuración o restablecerla no mueve el tope si no está la dueña', async () => {
  for (const rol of ['duena', 'caja', null]) {
    const v = await ventana({ rol })
    const pegado = JSON.stringify({ ...JSON.parse(v.exportarPrefs()), topeDescuento: 50, cajaAlEmpezar: 'cerrada', densidad: v.prefs().densidad, version: 'ligera' })
    assert.equal(v.cuidandoLaCaja(() => v.importarPrefs(pegado)).ok, true)
    const manda = rol === 'duena'
    assert.deepEqual([v.prefs().topeDescuento, v.prefs().cajaAlEmpezar, v.prefs().version], [manda ? 50 : 10, manda ? 'cerrada' : 'abierta', 'ligera'])
    v.setPersonal('topeDescuento', 0)
    v.cuidandoLaCaja(v.restablecer)
    assert.deepEqual([v.prefs().topeDescuento, v.prefs().version], [manda ? 10 : 0, 'completa'])
  }
})

// ─── 3 y 4 · Lo que sale del cajón ──────────────────────────────────────────

test('el límite del retiro cuenta lo que ya se retiró sin PIN en el turno', async () => {
  const v = await ventana()
  assert.equal(v.pideSalida(RETIRO, 499_99), 'libre')
  const uno = v.registrarMovimiento(RETIRO, -300, 'Miguel')
  assert.equal(v.llevaRetirado(), 300)
  assert.equal(v.pideSalida(RETIRO, 199_99), 'libre')
  assert.equal(v.pideSalida(RETIRO, 200_00), 'pin')
  // Lo que salió con PIN no cuenta, ni al deshacerlo descuenta lo otro.
  const conPin = v.registrarMovimiento(RETIRO, -800, 'Miguel', 'Maydana')
  assert.equal(v.llevaRetirado(), 300)
  v.deshacerMovimiento(conPin, 'Miguel')
  assert.equal(v.llevaRetirado(), 300)
  v.deshacerMovimiento(uno, 'Miguel')
  assert.equal(v.llevaRetirado(), 0, 'lo deshecho ya no cuenta')
  v.registrarMovimiento(RETIRO, -499, 'Miguel')
  assert.equal(v.pideSalida(RETIRO, 1_00), 'pin')
  v.cerrarTurno(100, 100)
  v.abrirTurno(900, 'Ana Prueba')
  assert.equal(v.pideSalida(RETIRO, 499_00), 'libre', 'otro turno, otra cuenta')
})

test('un gasto sigue la regla de proveedores: gerencia siempre, ambos hasta el límite, la caja sola', async () => {
  const v = await ventana()
  const pide = (centavos) => ['Pago a proveedor', 'Compra de emergencia'].map((c) => v.pideSalida(c, centavos))
  for (const [pagan, ...espera] of [['ambos', 'libre', 'libre', 'pin'], ['caja', 'libre', 'libre', 'libre'], ['almacen', 'pin', 'pin', 'pin'], ['gerencia', 'pin', 'pin', 'pin']]) {
    v.ponerRegla('pagan', pagan)
    for (const [i, centavos] of [1, 499_99, 500_00].entries()) assert.deepEqual(pide(centavos), [espera[i], espera[i]], `${pagan} ${centavos}`)
  }
  assert.equal((await ventana({ rol: 'duena' })).pideSalida('Pago a proveedor', 900_000), 'libre')
})

test('gastos y retiros sin PIN suman juntos: cambiar de concepto no se brinca el límite', async () => {
  const v = await ventana()
  const compra = v.registrarMovimiento('Compra de emergencia', -200, 'Miguel')
  v.registrarMovimiento('Pago a proveedor', -100, 'Miguel')
  v.registrarMovimiento(RETIRO, -150, 'Miguel')
  // Ni lo que alguien autorizó, ni las propinas, ni lo que entra.
  v.registrarMovimiento('Pago a proveedor', -700, 'Miguel', 'Maydana')
  v.registrarMovimiento('Propinas pagadas', -50, 'Miguel', 'Maydana')
  v.registrarMovimiento('Más cambio', 400, 'Miguel')
  assert.equal(v.llevaRetirado(), 450)
  for (const c of [RETIRO, 'Pago a proveedor', 'Compra de emergencia']) assert.deepEqual([v.pideSalida(c, 49_99), v.pideSalida(c, 50_00)], ['libre', 'pin'], c)
  // Si los gastos los paga la caja sola, no le quitan de lo que puede retirar.
  v.ponerRegla('pagan', 'caja')
  assert.deepEqual([v.llevaRetirado(), v.pideSalida(RETIRO, 349_99), v.pideSalida(RETIRO, 350_00)], [150, 'libre', 'pin'])
  v.ponerRegla('pagan', 'ambos')
  v.deshacerMovimiento(compra, 'Miguel')
  assert.equal(v.llevaRetirado(), 250)
  assert.deepEqual([v.pideSalida('Pago a proveedor', 249_99), v.pideSalida('Pago a proveedor', 250_00)], ['libre', 'pin'])
})

// ─── 5 · Deshacer anota el contrario ────────────────────────────────────────

test('deshacer un movimiento no lo borra: anota el contrario, una sola vez', async () => {
  const v = await ventana()
  const id = v.registrarMovimiento('Pago a proveedor', -150.5, 'Miguel')
  assert.equal(v.deshacerMovimiento(id, 'Itzel'), true)
  const [uno, otro, ...mas] = v.sesion().movimientos
  assert.deepEqual([uno.id, uno.monto, mas.length], [id, -150.5, 0])
  assert.deepEqual([otro.concepto, otro.monto, otro.quien, otro.deshace], ['Se deshizo: Pago a proveedor', 150.5, 'Itzel', id])
  assert.equal(hay(v), 2000)
  assert.equal(v.deshacerMovimiento(id, 'Itzel'), false)
  assert.equal(v.deshacerMovimiento(otro.id, 'Itzel'), false)
  assert.equal(v.sesion().movimientos.length, 2)
  assert.match(texto(v.corte()), /Pago a proveedor [\d:]+ − ?\$150\.50 Se deshizo: Pago a proveedor [\d:]+ \+ ?\$150\.50/)
})

test('deshacer una salida es libre; deshacer una entrada pide PIN, porque baja lo que debe haber', async () => {
  const v = await ventana()
  const salida = v.registrarMovimiento('Pago a proveedor', -100, 'Miguel')
  await v.deshacer(salida)
  assert.equal(hay(v), 2000)
  const entrada = v.registrarMovimiento(v.CAMBIO, 500, 'Miguel')
  const { pide } = await sinPin(v, v.deshacer(entrada))
  assert.match(pide, /Lo autoriza gerencia.*Deshacer/)
  assert.equal(hay(v), 2500, 'sin PIN no se deshace')
  const d = await ventana({ rol: 'duena' })
  await d.deshacer(d.registrarMovimiento(d.CAMBIO, 500, 'Maydana'))
  assert.equal(hay(d), 2000)
  assert.equal(d.sesion().movimientos.at(-1).autorizo, 'Maydana')
})

// ─── 6 · La última caja no cierra con cuentas vivas ─────────────────────────

test('la última caja no cierra con mesas ni bolsas sin cobrar: dice cuántas son y lleva a ellas', async () => {
  const v = await ventana()
  assert.deepEqual(v.porCobrar(v.sesion()), [], 'hay otras cajas abiertas: ellas las cobran')
  for (const id of Object.keys(v.sesion().otras)) if (v.cajaDe(v.sesion(), id).turno) (v.usarCaja(id), v.cerrarTurno(0, 0), v.usarCaja('barra'))
  const faltan = v.porCobrar(v.sesion())
  assert.ok(faltan.length > 1)
  const mesas = v.sesion().mesas.filter((m) => v.brutoDe(v.sesion(), m.n) > 0 || v.lineasDe(v.sesion(), m.n).length).map((m) => m.n)
  const bolsas = v.pedidosConSuCuenta(v.sesion()).filter((b) => !b.pagado).map(v.numeroDeBolsa)
  assert.ok(bolsas.length > 1)
  assert.deepEqual(faltan, [...mesas, ...bolsas])
  const antes = v.sesion()
  assert.equal(v.cerrarTurno(2000, 2000), false)
  assert.equal(v.sesion(), antes)
  const dice = texto(v.corte())
  assert.ok(dice.includes(`Faltan ${faltan.length} cuentas por cobrar: ${mesas.length} mesas y ${bolsas.length} bolsas.`), dice.slice(-1500))
  assert.ok(dice.includes('Ver las mesas') && dice.includes('Ver las bolsas'), 'cada cosa con su botón')
  for (const n of bolsas) {
    v.atender(v.pedidoDe(n))
    v.cobrarParte(n, v.cobroDe(v.sesion(), n, { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }), 'tarjeta')
    v.cobrarMesa(n)
  }
  const sinBolsas = texto(v.corte())
  assert.ok(sinBolsas.includes(`Faltan ${mesas.length} mesas por cobrar.`) && !sinBolsas.includes('Ver las bolsas'), 'ya sin bolsas, dice mesas')
  for (const n of mesas.slice(1)) {
    v.cobrarParte(n, v.cobroDe(v.sesion(), n, { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }), 'tarjeta')
    v.cobrarMesa(n)
  }
  assert.deepEqual(v.porCobrar(v.sesion()), [faltan[0]])
  assert.ok(texto(v.corte()).includes(`Falta cobrar ${v.nombreDeMesa(faltan[0]).replace('Mesa', 'la mesa')}`), texto(v.corte()).slice(-1500))
  v.cobrarParte(faltan[0], v.cobroDe(v.sesion(), faltan[0], { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }), 'tarjeta')
  v.cobrarMesa(faltan[0])
  assert.equal(v.cerrarTurno(2000, 2000), true)
})

test('con una tarjeta que no se sabe si pasó, esta caja tampoco cierra, aunque haya otras abiertas: dice de cuál mesa', async () => {
  const v = await ventana()
  const { turno } = v.sesion()
  const cobro = v.cobroDe(v.sesion(), 5, { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} })
  const enTerminal = (fallo) => v.poner({ ...v.sesion(), enTerminal: { 5: { toma: { s: v.sesion(), mesa: 5, cobro, metodo: 'tarjeta' }, vuelta: { fase: fallo ? 'fallo' : 'encurso', fallo, trabajo: { id: 'c1', monto: cobro.aPagar }, intento: 1 } } } })
  for (const fallo of [null, 'sinRespuesta']) {
    enTerminal(fallo)
    assert.deepEqual(v.porCobrar(v.sesion()), [])
    assert.equal(v.cerrarTurno(2000, 2000), false)
    assert.equal(v.sesion().turno, turno)
    const dice = texto(v.corte())
    assert.ok(dice.includes('Todavía no se sabe si pasó la tarjeta de la mesa 5.') && dice.includes('Ver el cobro'), dice.slice(-1500))
  }
  // Rechazada: no se cobró nada, no hay qué esperar.
  enTerminal('rechazada')
  assert.doesNotMatch(texto(v.corte()), /Todavía no se sabe/)
  assert.equal(v.cerrarTurno(2000, 2000), true)
})

test('una mesa a la que se le invitó todo también se cobra, en $0, y no deja la caja sin poder cerrar', async () => {
  const v = await ventana()
  const n = v.sesion().mesas.find((m) => m.estado === 'libre').n
  v.abrirMesa(n, 2, 0)
  assert.match(texto(v.cobrar()), /No hay nada que cobrar/)
  v.agregar(n, 'flan', {}, 1)
  v.ponerCortesia(n, v.lineasDe(v.sesion(), n)[0].id, { motivo: 'De la casa', autorizo: 'Gerencia' })
  assert.equal(v.brutoDe(v.sesion(), n), 0)
  const t = texto(v.cobrar())
  assert.ok(!t.includes('No hay nada que cobrar') && /Consumo \$0\.00/.test(t), t.slice(0, 1200))
  const cobro = v.cobroDe(v.sesion(), n, { propina: { modo: 'pct', valor: 10 }, partes: 1, modo: 'iguales', reparto: {} })
  assert.equal(cobro.aPagar, 0)
  v.cobrarParte(n, cobro, 'efectivo')
  v.cobrarMesa(n)
  assert.equal(v.sesion().mesas.find((m) => m.n === n).estado, 'limpiar')
  assert.equal(v.lineasDe(v.sesion(), n).length, 0)
})

test('la que se quedó abierta de ayer sí cierra: las mesas las cobra la caja de hoy', async () => {
  const v = await ventana()
  v.ponerCajaDeEjemplo('ayer')
  assert.deepEqual(v.porCobrar(v.sesion()), [])
  assert.equal(v.cerrarTurno(2000, 2000), true)
})

// ─── 7 · Reabrir un corte ───────────────────────────────────────────────────

test('reabrir un corte lleva el PIN de la dueña siempre, también si es ella, y un motivo de la lista', async () => {
  for (const rol of ['duena', 'caja', 'mesero']) {
    const v = await ventana({ rol })
    v.cerrarTurno(2000, 2000)
    const hoja = texto(v.reabrir())
    for (const m of v.MOTIVOS_REABRIR) assert.ok(hoja.includes(m), m)
    const { pide, hizo } = await sinPin(v, v.reabrirCorte('barra', v.MOTIVOS_REABRIR[0]))
    assert.match(pide, /Lo autoriza administración.*Reabrir Barra/, rol)
    assert.ok(pide.includes(v.MOTIVOS_REABRIR[0]))
    assert.equal(hizo, false)
    assert.equal(v.sesion().turno, null, rol)
  }
  const v = await ventana()
  v.cerrarTurno(2000, 2000)
  v.reabrirTurno({ motivo: 'Conté mal', autorizo: 'Maydana' })
  assert.deepEqual(v.sesion().turno.reabierto, { motivo: 'Conté mal', autorizo: 'Maydana' })
})

// ─── 8 · Deshacer no se salta el PIN ────────────────────────────────────────

test('«Deshacer» después de quitar una cortesía o un descuento autorizado vuelve a pedir PIN', async () => {
  const v = await ventana()
  const n = v.sesion().mesas.find((m) => v.lineasDe(v.sesion(), m.n).length).n
  const [l] = v.lineasDe(v.sesion(), n)
  const cortesia = { motivo: 'Cumpleaños', autorizo: 'Maydana' }
  assert.match((await sinPin(v, v.reponerCortesia(n, l, cortesia))).pide, /Lo autoriza gerencia.*Cortesía/)
  assert.equal(v.lineasDe(v.sesion(), n)[0].cortesia, undefined)
  const grande = { tipo: 'pct', valor: 50, motivo: 'Personal', autorizo: 'Maydana' }
  assert.match((await sinPin(v, v.reponerDescuento(n, grande))).pide, /Lo autoriza gerencia.*Descuento de 50 %/)
  assert.equal(v.sesion().descuentos[n], undefined)
  // El que cabe en el tope vuelve sin más; si la cuenta bajó y ya no cabe, lo pide.
  await v.reponerDescuento(n, { tipo: 'pct', valor: 10, motivo: 'Personal' })
  assert.equal(v.sesion().descuentos[n].valor, 10)
  await v.reponerDescuento(n, null)
  assert.equal(v.sesion().descuentos[n], undefined)
  const mucho = { tipo: 'monto', valor: v.brutoDe(v.sesion(), n) - 1, motivo: 'Personal' }
  assert.match((await sinPin(v, v.reponerDescuento(n, mucho))).pide, /Lo autoriza gerencia/)
  await v.reponerDescuento(n, { ...mucho, valor: v.brutoDe(v.sesion(), n) + 1 })
  assert.equal(v.sesion().descuentos[n], undefined, 'más que la cuenta no se repone')
  const d = await ventana({ rol: 'duena' })
  await d.reponerCortesia(n, d.lineasDe(d.sesion(), n)[0], cortesia)
  assert.deepEqual(d.lineasDe(d.sesion(), n)[0].cortesia, cortesia)
})

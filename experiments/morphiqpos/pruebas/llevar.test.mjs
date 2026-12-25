// Para llevar: cuál va al frente, cuándo urge, cuándo parece que nadie viene, y que la bolsa es la misma cuenta en Orden, Cocina y Cobrar.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
globalThis.document ??= nada
let dir, m, A
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'llevar-'))
  const salida = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: `export * from '~/data/llevar'; export * from '~/site/llevar'; export { estacionDe } from '~/site/estaciones'; export { sesion, cancelarLinea, nombreDeMesa, delSalon, porCobrar, cobrarMesa, sacarComanda, soltarCobro, agregar, cuentaDe as debe, cifrasDelTurno, ponerCortesia, ponerDescuento, regresarCuenta, usarCaja, cancelarTicket } from '~/site/sesion'; export * as cobro from '~/site/cobro'; export { ventasVivas } from '~/site/ventas'; export * as venta from '~/site/venta-guardada'; export { poner } from '~/site/datos/estado'; export * as nombres from '~/site/nombres'; export * as editor from '~/site/mapa'`, resolveDir: SRC, loader: 'ts' },
    outfile: salida, bundle: true, format: 'esm', platform: 'node', alias: { '~': SRC }, define: { __MOTOR__: 'false' }, logLevel: 'silent', loader: { '.webp': 'empty', '.png': 'empty', '.css': 'empty', '.glb': 'empty' },
  })
  m = await import(pathToFileURL(salida))
  A = m.MINUTO_AHORA
})
after(() => rm(dir, { recursive: true, force: true }))
const bolsa = (id, para, listas, mas = {}) => ({ id, numero: Number(id.slice(1)), nombre: id, para, lineas: listas.map((lista) => ({ platillo: 'sopa', cantidad: 1, lista })), ...mas })

test('al frente va la que más urge: la que va tarde o la que ya espera a su dueño', () => {
  const luego = bolsa('p1', A + 30, [false])
  assert.equal(m.laQueUrge([luego, bolsa('p2', A + 40, [true])]).id, 'p2')
  assert.equal(m.laQueUrge([bolsa('p3', A - 2, [false]), luego]).id, 'p3')
  assert.equal(m.laQueUrge([luego, bolsa('p4', A + 45, [false])]).id, 'p1', 'si nada urge, la que sigue')
  assert.equal(m.laQueUrge([bolsa('p5', A - 90, [true], { desde: A - 95 }), luego]).id, 'p1', 'la que nadie recoge no tapa a las de ahora')
  assert.equal(m.laQueUrge([]), undefined)
})

test('la prisa corre mientras falta algo, y se apaga al cerrarse la bolsa', () => {
  assert.equal(m.prisaDe(bolsa('p1', A - 1, [true, false])), 'mal')
  assert.equal(m.prisaDe(bolsa('p1', A + 10, [false])), 'alerta')
  assert.equal(m.prisaDe(bolsa('p1', A + 11, [false])), 'bien')
  assert.equal(m.prisaDe(bolsa('p1', A - 20, [true])), 'bien')
})

test('parece que no viene a la media hora de lo prometido, o de que estuvo lista si salió tarde', () => {
  assert.equal(m.seOlvido(bolsa('p1', A - 29, [true])), false)
  assert.equal(m.seOlvido(bolsa('p1', A - 30, [true])), true)
  assert.equal(m.seOlvido(bolsa('p1', A - 60, [true], { desde: A - 5 })), false)
  assert.equal(m.seOlvido(bolsa('p1', A - 60, [false])), false, 'si falta algo, quien va tarde es la cocina')
})

test('la bolsa es una cuenta más: se atiende, se manda a cocina y se llama igual en todos lados', () => {
  const p = bolsa('p77', A + 25, [])
  m.ponerPedidos([p])
  m.atender(p)
  const n = m.cuentaDe(p)
  assert.equal(m.sesion().mesa, n)
  assert.ok(m.esDeLlevar(n) && !m.esDeLlevar(12))
  assert.equal(m.bolsaDe(n), 77)
  assert.match(m.nombreDeMesa(n), /77/)
  assert.equal(m.pedidoDe(n).id, 'p77')
})

test('sacarla de la repisa se deshace y vuelve a su lugar', () => {
  m.ponerPedidos([bolsa('p1', A + 5, [true]), bolsa('p2', A + 1, [true])])
  assert.equal(m.pedidoDe(m.cuentaDe({ numero: 2 })).id, 'p2')
  const vuelve = m.sacarPedido('p2')
  assert.equal(m.pedidoDe(m.cuentaDe({ numero: 2 })), undefined)
  vuelve()
  assert.equal(m.pedidoDe(m.cuentaDe({ numero: 2 })).id, 'p2')
})

test('cancelar una ya pagada no la borra: se devuelve y se queda hasta que alguien la quite', () => {
  const p = bolsa('p5', A, [true], { pagado: 'Tarjeta' })
  m.ponerPedidos([p])
  m.cancelarPedido(p, { motivo: 'No vino', quien: 'Ana', autorizo: 'Eva' })
  assert.equal(m.pedidoDe(m.cuentaDe(p)).devuelto, true)
  assert.equal(m.laQueUrge([m.pedidoDe(m.cuentaDe(p)), bolsa('p6', A + 30, [false])]).id, 'p6')
})

test('abrir una bolsa no le suma una mesa al salón, ni mover el mapa le quita nada a la bolsa', () => {
  const p = m.PEDIDOS.find((x) => !x.pagado && x.lineas.some((l) => !l.lista))
  const n = m.cuentaDe(p)
  m.ponerPedidos([p])
  const habia = m.delSalon(m.sesion()).mesas.length
  m.atender(p)
  assert.equal(m.delSalon(m.sesion()).mesas.length, habia)
  assert.ok(!m.delSalon(m.sesion()).mesas.some((x) => m.esDeLlevar(x.n)))
  const suyo = () => [m.sesion().mesa, m.sesion().comandas[n].length, m.sesion().cocina.filter((c) => c.mesa === n).length]
  const antes = suyo()
  assert.ok(antes[1] > 0 && antes[2] > 0)
  const nueva = m.editor.anadirMesa('salon')
  assert.deepEqual(suyo(), antes, 'su cuenta y su comanda siguen ahí')
  m.editor.quitarMesa(nueva.n)
  assert.deepEqual(suyo(), antes)
  assert.equal(m.nombres.laMesa(n), `la bolsa ${p.numero}`)
})

test('pagada ya no estorba para cerrar la caja; entregada, su comanda sale del pase, y deshacer lo regresa todo', () => {
  const p = m.PEDIDOS.find((x) => !x.pagado && x.lineas.some((l) => !l.lista))
  const n = m.cuentaDe(p)
  m.ponerPedidos([p])
  m.atender(p)
  // Como la última caja abierta, que es la que no puede dejar nada sin cobrar.
  const debe = () => m.porCobrar({ ...m.sesion(), otras: {} }).includes(n)
  assert.ok(debe(), 'sin pagar, la caja no la deja atrás')
  m.cobrarMesa(n)
  assert.ok(!debe())
  const suyas = () => m.sesion().cocina.filter((c) => c.mesa === n)
  assert.ok(suyas().every((c) => !c.salio && !c.servida), 'pagarla antes no la saca de cocina')
  suyas().forEach((c) => m.sacarComanda(c.id))
  const vuelve = m.sacarPedido(p.id)
  assert.ok(suyas().every((c) => c.servida))
  assert.ok(!m.sesion().mesas.some((x) => x.n === n))
  assert.ok(m.sesion().mesas.some((x) => x.n === m.sesion().mesa), 'Orden se queda en una mesa que existe')
  vuelve()
  assert.ok(suyas().every((c) => c.salio && !c.servida))
  assert.equal(m.sesion().comandas[n].length, p.lineas.length)
  assert.ok(!debe(), 'de regreso, sigue pagada')
})

test('lo que pidió sin algo se lee igual en la bolsa, en cocina y en su cuenta', () => {
  const p = m.PEDIDOS.find((x) => x.lineas.some((l) => l.nota))
  m.ponerPedidos([p])
  m.sacarPedido(p.id)
  m.ponerPedidos([p])
  const dice = () => comoVa(p).lineas.map((l) => l.detalle)
  const antes = dice()
  assert.ok(antes.some((d) => /cebolla/i.test(d ?? '')))
  m.atender(p)
  assert.deepEqual(dice(), antes)
  const enCocina = m.sesion().cocina.find((c) => c.mesa === m.cuentaDe(p)).piezas.map((x) => x.detalle || undefined)
  assert.deepEqual(enCocina, antes)
})

test('su comanda sale a las estaciones como la de una mesa, y lo que se cancela se tacha en cocina', () => {
  const p = m.PEDIDOS.findLast((x) => !x.pagado && x.lineas.some((l) => !l.lista))
  m.ponerPedidos([p])
  m.sacarPedido(p.id)
  m.ponerPedidos([p])
  m.atender(p)
  const n = m.cuentaDe(p)
  const piezas = () => m.sesion().cocina.find((c) => c.mesa === n && !c.servida).piezas
  assert.ok(piezas().every((x) => x.estacion === m.estacionDe(x.platillo)))
  const falta = comoVa(p).lineas.find((l) => !l.lista)
  m.cancelarLinea(n, falta.id, falta.cantidad, { motivo: 'Ya no lo quiso', quien: 'Ana', autorizo: 'Eva' })
  assert.deepEqual(piezas().filter((x) => x.canceladas).map((x) => [x.id, x.canceladas]), [[`r${n}.1-${falta.id}`, falta.cantidad]])
})

// ─── El dinero: por el mismo camino que una mesa ───
const SIN_PROPINA = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
const abre = () => {
  const p = m.PEDIDOS.find((x) => !x.pagado && x.lineas.some((l) => !l.lista))
  // Como recién llegada, aunque otra prueba ya la haya cobrado.
  m.ponerPedidos([p])
  m.sacarPedido(p.id)
  m.ponerPedidos([p])
  m.atender(p)
  return { p, n: m.cuentaDe(p) }
}
const comoVa = (p) => m.pedidosConSuCuenta(m.sesion()).find((x) => x.id === p.id)
const cobra = (n, ajuste = SIN_PROPINA, metodo = 'efectivo') => {
  const r = m.cobro.terminarCobro(m.cobro.tomarCobro(m.sesion(), n, m.cobro.cobroDe(m.sesion(), n, ajuste), metodo))
  m.soltarCobro()
  return r
}

test('se cobra como una mesa: lo que se tomó al tocar «Cobrar», con su folio, y cancelarla sale del corte', () => {
  const { p, n } = abre()
  const debia = m.debe(m.sesion(), n)
  const vendido = () => m.cifrasDelTurno(m.sesion()).debeHaber
  const antes = vendido()
  const r = cobra(n, { ...SIN_PROPINA, propina: { modo: 'pct', valor: 10 } })
  assert.equal(r.abierta, false)
  const ya = comoVa(p)
  assert.deepEqual([ya.pagado, ya.total, ya.folio, ya.devuelto], ['Efectivo', debia, r.folio, undefined])
  assert.equal(m.seDevuelve(ya), Math.round(debia * 110) / 100)
  assert.equal(m.sesion().cobros?.[n], undefined)
  assert.ok(vendido() > antes)
  assert.equal(m.cancelarPedido(ya, { motivo: 'No vino', quien: 'Ana', autorizo: 'Eva' }), true)
  assert.equal(vendido(), antes, 'el dinero salió del cajón')
  assert.deepEqual([comoVa(p).devuelto, comoVa(p).total], [true, debia])
  assert.equal(m.cancelarPedido(ya, { motivo: 'No vino', quien: 'Ana', autorizo: 'Eva' }), false, 'no se devuelve dos veces')
})

test('si entra algo mientras se cobra, la bolsa sigue abierta y no se da por pagada', () => {
  const { p, n } = abre()
  const toma = m.cobro.tomarCobro(m.sesion(), n, m.cobro.cobroDe(m.sesion(), n, SIN_PROPINA), 'tarjeta')
  m.poner({ ...m.sesion(), comandas: { ...m.sesion().comandas, [n]: [...m.sesion().comandas[n], { ...m.sesion().comandas[n][0], id: 'otra', enviada: false }] } })
  const r = m.cobro.terminarCobro(toma)
  m.soltarCobro()
  assert.equal(r.abierta, true)
  assert.ok(r.falta > 0)
  assert.equal(comoVa(p).pagado, undefined)
  assert.deepEqual([comoVa(p).parte, comoVa(p).total], [true, r.falta], 'la ficha dice lo que falta')
  assert.equal(m.cancelarPedido(comoVa(p), { motivo: 'No vino', quien: 'Ana', autorizo: 'Eva' }), false, 'lo que ya dio no se queda sin bolsa')
  cobra(n)
  assert.equal(comoVa(p).pagado, 'Varias formas')
  assert.equal(comoVa(p).folio, r.folio, 'es el mismo ticket')
})

test('con el IVA aparte, la bolsa dice lo mismo antes de abrirla, abierta y en Cobrar; de fábrica no suma nada', () => {
  const p = m.PEDIDOS.find((x) => !x.pagado && x.lineas.some((l) => !l.lista))
  const carta = m.totalPedido(p)
  m.sacarPedido(p.id)
  m.ponerPedidos([p])
  assert.equal(comoVa(p).total, carta)
  const estaba = m.venta.ventaGuardada()
  m.venta.guardarVenta({ ...estaba, iva: { puntosBase: 1600, incluido: false } })
  try {
    assert.equal(comoVa(p).total, Math.round(carta * 116) / 100)
    m.atender(p)
    assert.equal(comoVa(p).total, m.debe(m.sesion(), m.cuentaDe(p)))
    assert.equal(comoVa(p).total, Math.round(carta * 116) / 100)
  } finally {
    m.venta.guardarVenta(estaba)
  }
})

test('el número de una bolsa entregada no se vuelve a dar', () => {
  m.ponerPedidos([bolsa('p90', A, [true])])
  m.sacarPedido('p90')
  assert.equal(m.numeroNuevo(), 91)
})

// ─── Lo que encontró la revisión del dinero ───
const FIRMA = { motivo: 'No vino', quien: 'Ana', autorizo: 'Eva' }

test('recibir una bolsa nueva no congela lo que dicen las demás', () => {
  const { p, n } = abre()
  m.agregarPedido({ id: 'p95', numero: 95, nombre: 'Nueva', para: A + 40, lineas: [] })
  assert.equal(m.pedidoDe(m.cuentaDe({ numero: 95 })).nombre, 'Nueva')
  const antes = comoVa(p).total
  m.agregar(n, 'ribeye', {}, 1)
  assert.ok(comoVa(p).total > antes)
  assert.equal(comoVa(p).total, m.debe(m.sesion(), n), 'la ficha dice lo mismo que Cobrar')
})

test('si una parte se cobró en otra caja, la bolsa no dice que devolvió todo: primero se cancela allá', () => {
  const { p, n } = abre()
  const aqui = m.sesion().aqui
  const otra = Object.keys(m.sesion().otras).find((id) => m.sesion().otras[id].turno && !m.sesion().otras[id].turno.dia)
  const mitad = { ...SIN_PROPINA, partes: 2 }
  const total = m.debe(m.sesion(), n)
  cobra(n, mitad, 'tarjeta')
  m.usarCaja(otra)
  cobra(n, mitad, 'tarjeta')
  const { folio } = comoVa(p)
  assert.equal(comoVa(p).total, total)
  assert.equal(m.dondeSeCobro(m.sesion(), folio), 'otra')
  assert.equal(m.cancelarPedido(comoVa(p), FIRMA), false)
  assert.equal(comoVa(p).devuelto, undefined)
  assert.equal(comoVa(p).total, total, 'no salió nada')
  // Allá se cancela lo de allá, y aquí lo que queda.
  m.usarCaja(aqui)
  const [deAqui, deAlla] = [aqui, otra].map((caja) => m.sesion().pagos.filter((x) => x.folio === folio && x.turno === (caja === aqui ? m.sesion().turno : m.sesion().otras[otra].turno).folio).reduce((t, x) => t + x.total + x.propina, 0))
  assert.equal(m.cancelarTicket(folio, FIRMA), true)
  assert.ok(deAqui > 0)
  // A medias no está pagada ni devuelta: dice lo que falta y en cuál.
  assert.deepEqual([comoVa(p).devuelto, comoVa(p).porDevolver], [undefined, [{ caja: otra, monto: deAlla }]])
  assert.equal(m.seDevuelve(comoVa(p)), deAlla)
  m.usarCaja(otra)
  assert.equal(m.dondeSeCobro(m.sesion(), folio), 'aqui')
  assert.equal(m.cancelarPedido(comoVa(p), FIRMA), true)
  assert.deepEqual([comoVa(p).devuelto, comoVa(p).porDevolver], [true, undefined])
  assert.ok(m.sesion().pagos.filter((x) => x.folio === folio).every((x) => x.cancelado))
  m.usarCaja(aqui)
})

test('con una tarjeta en la terminal de la que no se sabe si pasó, la bolsa no se cancela', () => {
  const { p, n } = abre()
  const antes = m.sesion()
  const poner = (fallo) => m.poner({ ...antes, enTerminal: { [n]: { toma: { s: antes, mesa: n }, vuelta: { fase: 'fallo', fallo, trabajo: { id: 'c1', monto: 1 }, intento: 1 } } } })
  poner('sinRespuesta')
  assert.equal(m.cancelarPedido(comoVa(p), FIRMA), false)
  assert.ok(comoVa(p), 'sigue en la repisa')
  // Rechazada no se cobró nada: se cancela como siempre.
  poner('rechazada')
  assert.equal(m.cancelarPedido(comoVa(p), FIRMA), true)
  assert.equal(comoVa(p), undefined)
})

test('la última caja no se cierra con bolsas que deben, aunque nadie las haya abierto', () => {
  const p = m.PEDIDOS.findLast((x) => !x.pagado)
  const pagada = m.PEDIDOS.find((x) => x.pagado)
  m.ponerPedidos([p])
  m.sacarPedido(p.id)
  m.ponerPedidos([p, pagada, bolsa('p96', A + 60, [])])
  const n = m.cuentaDe(p)
  assert.ok(!m.sesion().mesas.some((x) => x.n === n), 'nadie la ha abierto')
  const suyas = [n, m.cuentaDe(pagada), m.cuentaDe({ numero: 96 })]
  const deben = () => m.porCobrar({ ...m.sesion(), otras: {} }).filter((x) => suyas.includes(x))
  assert.deepEqual(deben(), [n], 'ni la pagada ni la que todavía no pide nada')
  m.atender(p)
  assert.deepEqual(deben(), [n], 'abierta cuenta una sola vez')
  cobra(n)
  assert.deepEqual(deben(), [])
})

test('ya pagada, un «Deshacer» de antes no le mueve la cuenta', () => {
  const { p, n } = abre()
  const [l] = m.sesion().comandas[n]
  m.ponerCortesia(n, l.id, { motivo: 'Tardó', autorizo: 'Eva' })
  cobra(n)
  const pagado = comoVa(p).total
  m.ponerCortesia(n, l.id, null)
  assert.ok(m.sesion().comandas[n].find((x) => x.id === l.id).cortesia)
  m.ponerDescuento(n, null)
  m.cancelarLinea(n, l.id, 1, FIRMA)
  assert.equal(m.sesion().comandas[n].length, p.lineas.length)
  assert.equal(comoVa(p).total, pagado)

  const otra = abre()
  const antes = m.sesion()
  const quita = antes.comandas[otra.n].at(-1)
  m.cancelarLinea(otra.n, quita.id, quita.cantidad, FIRMA)
  const luego = m.sesion()
  cobra(otra.n)
  assert.equal(m.regresarCuenta(otra.n, antes, luego), false)
})

test('Ventas y cobro no cuenta la bolsa pagada como cuenta abierta', () => {
  const { n } = abre()
  const abiertas = m.ventasVivas().cuentasAbiertas
  cobra(n)
  assert.equal(m.ventasVivas().cuentasAbiertas, abiertas - 1)
})

// Lo que pasa con la tarjeta de cliente frecuente cuando se cobra o se cancela una cuenta.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { trae } from './fidelidad-ayuda.mjs'

let m, cuentaDeCobro, hayFrecuentes, CLAVE_FRECUENTES, S, DE_FABRICA, loQueCuenta
before(async () => {
  m = await trae({ C: '~/fidelidad/cuenta-de-cobro', F: '~/site/frecuentes', S: '~/fidelidad/datos/servidor', P: '~/fidelidad/datos/programa', L: '~/fidelidad/datos/libro' })
  ;({ C: { cuentaDeCobro }, F: { hayFrecuentes, CLAVE_FRECUENTES }, S, P: { DE_FABRICA }, L: { loQueCuenta } } = m)
})
after(() => m.fin())

const linea = (platillo, cantidad = 1, mas = {}) => ({ id: `${platillo}-${cantidad}`, platillo, cantidad, opciones: {}, enviada: true, ...mas })
const cobro = { folio: 'A-9001', mesa: 'Mesa 5', cuando: 1_000, llevar: false, bruto: 420, descuento: 0, consumo: 420, pase: 'pase-inventado' }

test('la cuenta va en centavos enteros, sin propina y ya con su descuento', () => {
  const c = cuentaDeCobro({ ...cobro, bruto: 420.5, descuento: 42.05, consumo: 378.45, lineas: [] })
  assert.equal(c.consumo, 37_845)
  assert.equal(c.rebaja, 4_205)
  assert.ok(Object.values(c).every((x) => typeof x !== 'number' || Number.isInteger(x)))
})
test('lo que se regaló no suma, y lo demás se reparte por sección', () => {
  const uno = cuentaDeCobro({ ...cobro, lineas: [linea('jamaica'), linea('aguachile', 2)] })
  const regalado = cuentaDeCobro({ ...cobro, lineas: [linea('jamaica', 1, { cortesia: { motivo: 'x', autorizo: 'y' } }), linea('aguachile', 2)] })
  assert.ok(Object.values(uno.por).every(Number.isInteger))
  assert.ok(Object.values(regalado.por).reduce((a, b) => a + b, 0) < Object.values(uno.por).reduce((a, b) => a + b, 0))
})
test('una cuenta en cero, por cortesía o descuento, no suma nada', () => {
  const c = cuentaDeCobro({ ...cobro, bruto: 420, descuento: 420, consumo: 0, lineas: [linea('aguachile')] })
  assert.equal(loQueCuenta({ ...DE_FABRICA, conDescuento: true }, c), 0)
})
test('con el IVA aparte, un descuento sigue siendo un descuento', () => {
  const c = cuentaDeCobro({ ...cobro, bruto: 400, descuento: 40, consumo: 417.6, lineas: [linea('aguachile')] })
  assert.equal(c.rebaja, 4_000)
  assert.equal(loQueCuenta({ ...DE_FABRICA, conDescuento: false }, c), 0)
})
test('la misma cuenta anotada dos veces es una sola', () => {
  const c = cuentaDeCobro({ ...cobro, lineas: [] })
  const e = S.anotaCuenta(S.anotaCuenta(S.VACIO, c), c)
  assert.equal(e.cuentas.length, 1)
})
test('sin nada guardado, sale apagada y no se ofrece al cobrar', () => {
  globalThis.localStorage = { getItem: () => null }
  assert.deepEqual(hayFrecuentes(), { si: false, enCobrar: false })
  globalThis.localStorage = { getItem: (k) => (k === CLAVE_FRECUENTES ? '{"si":true,"enCobrar":"sí"}' : null) }
  assert.deepEqual(hayFrecuentes(), { si: true, enCobrar: false })
  globalThis.localStorage = { getItem: () => '{roto' }
  assert.deepEqual(hayFrecuentes(), { si: false, enCobrar: false })
  delete globalThis.localStorage
})
test('el ticket lleva el código de su cuenta sólo si hay tarjeta, y se quita como cualquier otro', async () => {
  const t = await trae({ T: '~/ui/papeles', X: '~/site/compartir' })
  try {
    const base = { folio: 'A-9001', mesa: 5, fecha: '24/12/2026 14:08', lineas: [], propina: 0, propinaPct: 0, total: 420 }
    const qr = (x) => t.T.partesDeTicket(x).filter((p) => p.clave === 'qr')
    assert.equal(qr(base).length, 1)
    const [dice, codigo] = qr({ ...base, tarjeta: 'https://ejemplo.mx/morphiqpos/tarjeta#t=abc12345' })
    assert.equal(codigo.dato, 'https://ejemplo.mx/morphiqpos/tarjeta#t=abc12345')
    assert.match(dice.texto, /Suma esta cuenta/)
    // En un mensaje no hay código que escanear: va el enlace.
    assert.ok(t.X.textoDeTicket({ ...base, tarjeta: 'https://ejemplo.mx/morphiqpos/tarjeta#t=abc12345' }).includes('frecuente\nhttps://ejemplo.mx/morphiqpos/tarjeta#t=abc12345'))
    assert.ok(!t.X.textoDeTicket(base).includes('http'))
  } finally {
    await t.fin()
  }
})
test('de cobrar a devolver, con mesas unidas, anticipo y renglones por peso, por medida y para llevar: cuenta la cuenta completa; lo devuelto regresa la visita y deshacerlo la pone otra vez', async () => {
  const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : nada), apply: () => nada, construct: () => nada })
  const guardado = new Map()
  const antes = { document: globalThis.document, window: globalThis.window, localStorage: globalThis.localStorage }
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v), removeItem: (k) => void guardado.delete(k) }
  const t = await trae({ X: '~/site/sesion', C: '~/site/cobro', A: '~/fidelidad/datos/almacen', B: '~/fidelidad/datos/puerta', D: '~/site/devolucion', V: '~/data/tickets', T: '~/site/tickets' })
  try {
    const { X, C, A, B, D, V, T } = t, ajuste = { propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {} }
    await A.almacen().cambia((x) => [{ ...x, estado: { ...x.estado, programa: { ...x.estado.programa, encendido: true } } }, null])
    if (!X.sesion().turno) X.abrirTurno(2000, 'Ana Prueba')
    let n = X.sesion().mesas.find((x) => x.estado === 'libre').n
    X.abrirMesa(n, 2, 0)
    X.agregar(n, 'flan', {}, 2)
    X.agregar(n, 'pescado', { picante: ['sin'] }, 1, undefined, undefined, { peso: 735 })
    X.agregar(n, 'mezcal', {}, 2, undefined, undefined, { medida: 'doble' })
    const otra = X.sesion().mesas.find((x) => x.estado === 'libre').n
    X.abrirMesa(otra, 3, 0)
    X.agregar(otra, 'flan', {}, 3, undefined, undefined, { llevar: true })
    const deCadaUna = [n, otra].map((x) => X.cuentaDe(X.sesion(), x))
    assert.ok(deCadaUna.every((x) => x > 0))
    const union = X.unirMesas(n, otra, { juntarCuentas: true })
    assert.ok(union.ok, union.porque)
    n = [n, otra].find((x) => X.cuentaDe(X.sesion(), x) > 0)
    const cuenta = X.cuentaDe(X.sesion(), n)
    assert.equal(Math.round(cuenta * 100), Math.round((deCadaUna[0] + deCadaUna[1]) * 100), 'una sola cuenta, con lo de las dos')
    assert.equal(X.ponerAnticipo(n, { monto: 5000, folio: 'R-1' }), true)
    const cobrado = C.terminarCobro(C.tomarCobro(X.sesion(), n, C.cobroDe(X.sesion(), n, ajuste), 'efectivo'))
    assert.ok(!cobrado.abierta && cobrado.pase, 'se cerró, con el código para su ticket')
    const suya = () => A.almacen().foto().estado.cuentas.filter((c) => c.folio === cobrado.folio)
    for (let i = 0; i < 40 && !suya().length; i++) await new Promise((r) => setTimeout(r, 25))
    assert.deepEqual(suya().map((c) => [c.consumo, c.pase]), [[Math.round(cuenta * 100), cobrado.pase]])
    assert.equal(Object.values(suya()[0].por).reduce((x, y) => x + y, 0), Math.round(cuenta * 100), 'y por sección cuadra al centavo')
    assert.equal(suya()[0].llevar, false, 'comieron aquí, aunque pidieran algo para llevar')
    // La suma el personal; luego, en Ventas, se devuelve todo y se deshace.
    const caja = B.puertaDelNegocio(A.almacen(), { id: 'miguel', rol: 'caja' })
    A.almacen().entorno.hayRed = () => true
    const { id, saldo } = caja.buscar('robles')[0]
    const quedaEn = async (cuantas, que) => {
      for (let i = 0; i < 40 && caja.buscar('robles')[0].saldo !== cuantas; i++) await new Promise((r) => setTimeout(r, 25))
      assert.equal(caja.buscar('robles')[0].saldo, cuantas, que)
    }
    assert.ok((await caja.sumar({ tarjeta: id, cuenta: cobrado.folio, intento: 'a' })).ok)
    await quedaEn(saldo + 1, 'sumada')
    const venta = () => T.ventasDe(X.sesion()).find((x) => x.folio === cobrado.folio)
    assert.equal(V.consumoDeVenta(venta()), cuenta)
    const regresa = (piezas) => {
      const v = venta(), consumo = V.valeDevolver(v, piezas)
      return [D.devolver({ folio: v.folio, piezas, consumo, propina: 0, por: V.porDondeSale(v, consumo), motivo: 'Prueba', quien: 'Caja', autorizo: 'Gerencia' }, v), Math.round(consumo * 100)]
    }
    const pesado = venta().renglones.find((r) => r.platillo === 'pescado')
    const [parte, valia] = regresa({ [pesado.id]: 1 })
    assert.ok(parte && valia > 0)
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(suya()[0].devuelto, valia, 'sólo esa parte')
    await quedaEn(saldo + 1, 'lo que queda todavía da su visita')
    const [resto] = regresa(V.todoLoQueQueda(venta()))
    assert.ok(resto)
    await quedaEn(saldo, 'devuelta completa')
    assert.equal(D.deshacer(resto, venta()), true)
    await quedaEn(saldo + 1, 'deshecha')
    assert.equal(suya()[0].devuelto, valia)
  } finally {
    Object.assign(globalThis, antes)
    await t.fin()
  }
})

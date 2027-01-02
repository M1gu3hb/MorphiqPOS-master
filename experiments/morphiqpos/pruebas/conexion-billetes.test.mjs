// Con qué billetes pagaron y qué cambio se dio, contra el servidor: se suman antes de mandarlos, lo que no suma se cobra igual y sin ellos,
// un reintento repite el envío tal cual, y al regresar o cancelar también se regresan. Apagado, no viaja nada. El servidor es de mentira
// (conexion-cobro-motor.mjs) y revisa como el de verdad; contra ése lo recorre el guion de la entrega.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { AJUSTES, DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { dichoEn } from './conexion-orden-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0905': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
}
const [DUENA, CAJERA] = Object.keys(PINES)
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(`${DEL_COBRO}
    export { loQueDieron, repartir, valeEn, conPieza } from '~/data/billetes'
    export { loQueEntro, loQueSeRegresa, deRegreso } from '~/site/datos/billetes-vivos'
    export { billetesDelPago, billetesDe } from '@morphiqpos/domain/caja'`)
})
after(() => pantalla.cerrar())

async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  con.ponerRuta('cobrar')
  await con.traerCajas()
  await con.traerVenta()
  await con.traerPedidos()
  await con.traerOrdenes()
  return con
}
let serie = 0
/** Algo ya servido en esa cuenta, directo en el servidor. */
function consumo(cuentaId, ...platillos) {
  const pide = (ruta, cuerpo) => assert.ok(srv.mas(ruta, cuerpo, { ...PINES[DUENA], clave: `directo-${++serie}` }).ok)
  pide('guardar-renglones', { cuentaId, agregar: platillos.map(([productoId, cantidad = 1]) => ({ productoId, cantidad, opciones: productoId === 'p-filete' ? ['o-medio'] : [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false })) })
  pide('enviar-cocina', { cuentaId })
}
/** La mesa 1 debe $608.00. */
const TOTAL = 60_800
async function empieza({ anotar = true, pin = DUENA } = {}) {
  srv = servidorQueCobra({ ...PINES }, { ...AJUSTES, anotarBilletes: anotar })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  consumo(cuenta, ['p-sopa', 2], ['p-filete'], ['p-refresco', 3])
  a = aparato('Caja', srv)
  m = await abre(a, pin)
}
beforeEach(() => empieza())

const elegido = (mas) => ({ propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {}, ...mas })
/** Lo que se toma al tocar «Cobrar». Sin decir cuáles, los que la pantalla propone. */
function tomar(con, { recibido, billetes, ...ajuste } = {}, n = 1, metodo = 'efectivo') {
  const c = con.cobroDe(con.sesion(), n, elegido(ajuste))
  const propone = () => ({ entra: con.loQueDieron(recibido), sale: con.repartir(recibido - c.aPagar) })
  return con.tomarCobro(con.sesion(), n, c, metodo, undefined, billetes === undefined ? propone() : (billetes ?? undefined), recibido)
}
const cobra = async (con, como, n) => {
  const queda = await con.cobrar.cobrarVivo(tomar(con, como, n))
  con.soltarCobro()
  return queda
}
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)
const mandados = (de = a) => de.mandadas('cobrar').map(({ cuerpo }) => cuerpo.pagos[0]?.billetes)
const cuantas = (xs) => Object.fromEntries(xs.map((x) => [x.denominacionCentavos / 100, x.piezas]))
const deCuales = (b) => b && [cuantas(b.entran), cuantas(b.salen)]
const pagoDe = (queda) => queda.cuenta.pagos.filter((p) => !p.devuelto).at(-1)
const cajaDe = (con) => con.sesion().turno.folio

// ─── Lo que se manda ────────────────────────────────────────────────────────

test('van en centavos, con lo que dieron y lo que se dio, y el servidor los guarda', async () => {
  await cobra(m, { recibido: 1000 })
  const [{ cuerpo }] = a.mandadas('cobrar')
  assert.deepEqual(cuerpo.pagos, [
    {
      metodo: 'efectivo',
      montoCentavos: TOTAL,
      propinaCentavos: 0,
      recibidoCentavos: 100_000,
      billetes: {
        entran: [{ denominacionCentavos: 100_000, piezas: 1 }],
        salen: [
          { denominacionCentavos: 20_000, piezas: 1 },
          { denominacionCentavos: 10_000, piezas: 1 },
          { denominacionCentavos: 5000, piezas: 1 },
          { denominacionCentavos: 2000, piezas: 2 },
          { denominacionCentavos: 200, piezas: 1 },
        ],
      },
    },
  ])
  assert.deepEqual(srv.anotadoEn('u-1'), { 1000: 1, 200: -1, 100: -1, 50: -1, 20: -2, 2: -1 })
})

test('con el ajuste apagado no viaja nada, aunque la pantalla se haya quedado con unos', async () => {
  await empieza({ anotar: false })
  await cobra(m, { recibido: 1000 })
  assert.deepEqual(Object.keys(a.mandadas('cobrar')[0].cuerpo.pagos[0]).sort(), ['metodo', 'montoCentavos', 'propinaCentavos', 'recibidoCentavos'])
  assert.equal(srv.cuentas.get(cuenta).estado, 'pagada')
})

test('sin decir con cuáles, se cobra igual y sin ellos', async () => {
  await cobra(m, { recibido: 1000, billetes: null })
  assert.deepEqual(mandados(), [undefined])
})

test('con tarjeta o transferencia no van, aunque la pantalla se haya quedado con unos', async () => {
  await m.cobrar.cobrarVivo(tomar(m, { billetes: { entra: { 500: 1, 100: 1, 5: 1, 2: 1, 1: 1 }, sale: {} }, recibido: 608 }, 1, 'transferencia'))
  assert.equal('billetes' in a.mandadas('cobrar')[0].cuerpo.pagos[0], false)
})

for (const [que, billetes] of [
  ['se dio de más de cambio', { entra: { 1000: 1 }, sale: { 200: 2 } }],
  ['se dio de menos', { entra: { 1000: 1 }, sale: { 200: 1 } }],
  ['los que entraron no son lo recibido', { entra: { 500: 1 }, sale: { 200: 1, 100: 1, 50: 1, 20: 2, 2: 1 } }],
  ['no se dijo el cambio', { entra: { 1000: 1 }, sale: {} }],
])
  test(`no suman (${que}): se cobra igual, y no se manda algo que el servidor rechazaría`, async () => {
    const queda = await cobra(m, { recibido: 1000, billetes })
    assert.deepEqual(mandados(), [undefined])
    assert.equal(queda.abierta, false)
    assert.deepEqual(srv.anotadoEn('u-1'), {})
  })

test('lo que nadie puede dar en monedas no estorba: con $0.27 sueltos sí se anotan', async () => {
  srv.ajustes.iva = { puntosBase: 1600, incluido: false }
  await m.traerOrdenes()
  const queda = await cobra(m, { recibido: 1000 })
  assert.equal(pagoDe(queda).cambioCentavos, 100_000 - Math.round(TOTAL * 1.16))
  assert.ok(pagoDe(queda).cambioCentavos % 50 !== 0, 'si no, la prueba no dice nada')
  assert.ok(mandados()[0])
})

test('lo que la pantalla deja pasar es justo lo que el motor de verdad acepta', () => {
  let bien = 0
  for (let k = 0; k < 4000; k++) {
    // Números fijos: que no dependa de la suerte.
    const paga = ((k * 7919) % 150_000) + 1
    const recibido = paga + ((k * 104_729) % 60_000)
    const sale = m.repartir((recibido - paga) / 100)
    const b = { entra: k % 3 ? m.repartir(recibido / 100) : m.loQueDieron(recibido / 100), sale: k % 5 ? sale : m.conPieza(sale, [0.5, 1, 20, 500][k % 4], (sale[[0.5, 1, 20, 500][k % 4]] ?? 0) + 1) }
    const van = m.loQueEntro(b, { pagaCentavos: paga, recibidoCentavos: recibido })
    const enMotor = (xs) => Object.entries(xs).map(([v, piezas]) => ({ denominacionCentavos: Math.round(v * 100), piezas }))
    const alMotor = (x) => ({ ...x, montoCentavos: BigInt(paga), propinaCentavos: 0n, recibidoCentavos: BigInt(recibido) })
    let acepta = null
    try {
      acepta = m.billetesDelPago({ entran: enMotor(b.entra), salen: enMotor(b.sale) }, alMotor({ metodo: 'efectivo' }))
    } catch {}
    assert.equal(van !== undefined, acepta !== null, `paga ${paga}, recibe ${recibido}`)
    if (van) bien++
    const regresa = { entra: b.sale, sale: b.entra }
    let deja = null
    try {
      deja = m.billetesDe({ entran: enMotor(regresa.entra), salen: enMotor(regresa.sale) }, BigInt(-paga))
    } catch {}
    assert.equal(m.loQueSeRegresa(regresa, paga) !== undefined, deja !== null, `regresa ${paga}`)
  }
  assert.ok(bien > 1000 && bien < 4000, `${bien} de 4000`)
})

// ─── Repetirlo ──────────────────────────────────────────────────────────────

test('un reintento repite el envío tal cual, con sus billetes y su clave, y se anotan una vez', async () => {
  const toma = tomar(m, { recibido: 1000 })
  Object.assign(a.red, { cobrar: 'pierde', intento: 'noLlega' })
  await fallo(m.cobrar.cobrarVivo(toma))
  a.red = {}
  // Entretanto se apagó el ajuste en otro lado: el mismo cobro sigue siendo el mismo.
  srv.ajustes.anotarBilletes = false
  await m.traerVenta()
  await m.cobrar.cobrarVivo(toma)
  const [uno, otro] = a.mandadas('cobrar')
  assert.deepEqual([otro.cuerpo, otro.clave], [uno.cuerpo, uno.clave])
  assert.ok(otro.cuerpo.pagos[0].billetes)
  assert.deepEqual([srv.veces.cobrar, srv.anotadoEn('u-1')[1000]], [1, 1])
})

test('lo que se guarda en el aparato no dice con qué pagaron', async () => {
  Object.assign(a.red, { cobrar: 'pierde', intento: 'noLlega' })
  await fallo(m.cobrar.cobrarVivo(tomar(m, { recibido: 1000 })))
  assert.doesNotMatch(JSON.stringify([...a.local, ...a.deLaPestana.entries()].filter(([k]) => !/venta/.test(k))), /entran|salen|denominacion/)
})

// ─── Partes y propina ───────────────────────────────────────────────────────

test('cada parte lleva los suyos', async () => {
  const como = { partes: 2, tocoPartes: true }
  await cobra(m, { ...como, recibido: 500 })
  await cobra(m, { ...como, recibido: 1000 })
  assert.deepEqual(mandados().map(deCuales), [
    [{ 500: 1 }, { 100: 1, 50: 1, 20: 2, 5: 1, 1: 1 }],
    [{ 1000: 1 }, { 500: 1, 100: 1, 50: 1, 20: 2, 5: 1, 1: 1 }],
  ])
  assert.equal(srv.cuentas.get(cuenta).estado, 'pagada')
})

test('dejaron propina del cambio: el cambio es menos, y eso es lo que sale', async () => {
  await cobra(m, { recibido: 1000, propina: { modo: 'monto', valor: 92 } })
  assert.equal(a.mandadas('cobrar')[0].cuerpo.pagos[0].propinaCentavos, 9200)
  assert.deepEqual(mandados().map(deCuales), [[{ 1000: 1 }, { 200: 1, 100: 1 }]])
})

// ─── Regresar y cancelar ────────────────────────────────────────────────────

test('«Deshacer» una parte: salen los que dieron y vuelve el cambio, como si no se hubiera cobrado', async () => {
  const { cuenta: con } = await cobra(m, { partes: 2, tocoPartes: true, recibido: 500 })
  await m.regresarPago(cuenta, con.pagos[0])
  assert.deepEqual(deCuales(a.mandadas('devolver-pago')[0].cuerpo.billetes), [{ 100: 1, 50: 1, 20: 2, 5: 1, 1: 1 }, { 500: 1 }])
  assert.deepEqual(srv.anotadoEn('u-1'), {})
})

test('se regresó con otros: van ésos', async () => {
  const { cuenta: con } = await cobra(m, { partes: 2, tocoPartes: true, recibido: 500 })
  await m.regresarPago(cuenta, con.pagos[0], 'Se cobró doble', { entra: {}, sale: { 200: 1, 100: 1, 2: 2 } })
  assert.deepEqual(deCuales(a.mandadas('devolver-pago')[0].cuerpo.billetes), [{}, { 200: 1, 100: 1, 2: 2 }])
})

test('de un cobro que no se anotó aquí, o que no suma, no se inventan: se regresa sin ellos', async () => {
  const como = { partes: 3, tocoPartes: true }
  const uno = await cobra(m, { ...como, recibido: 500, billetes: null })
  await m.regresarPago(cuenta, pagoDe(uno))
  await m.traerOrdenes()
  const otro = await cobra(m, { ...como, recibido: 500 })
  await m.regresarPago(cuenta, pagoDe(otro), 'Se cobró doble', { entra: {}, sale: { 200: 1 } })
  assert.deepEqual(a.mandadas('devolver-pago').map(({ cuerpo }) => 'billetes' in cuerpo), [false, false])
  assert.equal(srv.cuentas.get(cuenta).estado, 'confirmada')
})

test('con tarjeta o transferencia, o con el ajuste apagado, se regresa sin billetes', async () => {
  const toma = tomar(m, { partes: 2, tocoPartes: true }, 1, 'transferencia')
  const con = await m.cobrar.cobrarVivo(toma)
  m.soltarCobro()
  await m.regresarPago(cuenta, pagoDe(con), 'Se cobró doble')
  await m.traerOrdenes()
  const otro = await cobra(m, { partes: 2, tocoPartes: true, recibido: 500 })
  srv.ajustes.anotarBilletes = false
  await m.traerVenta()
  await m.regresarPago(cuenta, pagoDe(otro))
  assert.deepEqual(a.mandadas('devolver-pago').map(({ cuerpo }) => 'billetes' in cuerpo), [false, false])
})

test('cancelar el cobro: lo de todas las partes regresa junto, y del cajón no queda nada anotado', async () => {
  const como = { partes: 2, tocoPartes: true }
  await cobra(m, { ...como, recibido: 500 })
  const { cuenta: con } = await cobra(m, { ...como, recibido: 1000 })
  assert.equal(await m.cancelarElCobro({ cuentaId: cuenta, dice: 'la mesa 1', centavos: TOTAL, motivo: 'Se cobró doble', pagos: con.pagos, billetes: m.deRegreso(con.pagos) }), true)
  assert.deepEqual(deCuales(a.mandadas('cancelar-cobro')[0].cuerpo.billetes), [{ 500: 1, 100: 2, 50: 2, 20: 4, 5: 2, 1: 2 }, { 1000: 1, 500: 1 }])
  assert.deepEqual([srv.cuentas.get(cuenta).estado, srv.anotadoEn('u-1')], ['reembolsada', {}])
})

/** La mitad se cobró en la barra y la otra aquí: de cada una, $304.00. */
async function enDosCajas() {
  srv.abreCaja('Barra', 2)
  const b = aparato('Barra', srv)
  const barra = await abre(b, DUENA)
  const como = { partes: 2, tocoPartes: true }
  await cobra(barra, { ...como, recibido: 500 })
  pantalla.usar(a)
  await m.traerCajas()
  await m.traerOrdenes()
  const { cuenta: con } = await cobra(m, { ...como, recibido: 1000 })
  assert.deepEqual([cajaDe(m), cajaDe(barra)], ['u-1', 'u-2'])
  const cancelar = (en, pagos) => {
    const { salen } = en.losDeEstaCaja(pagos)
    return en.cancelarElCobro({ cuentaId: cuenta, dice: 'la mesa 1', centavos: TOTAL, motivo: 'Se cobró doble', pagos, seVenden: [], billetes: en.deRegreso(salen) })
  }
  return { b, barra, pagos: con.pagos, cancelar }
}

test('una parte se cobró en otra caja: cada una cancela lo suyo con sus billetes, sin que el servidor diga que no suman', async () => {
  const { b, barra, pagos, cancelar } = await enDosCajas()
  const { salen, sale, alla, aviso } = m.losDeEstaCaja(pagos)
  assert.deepEqual([salen.map((p) => p.caja.id), sale, alla], [['u-1'], 30_400, 30_400])
  assert.match(aviso, /^De esta caja salen \$304\.00\. \$304\.00 entraron en .+: hasta regresarlos desde ella, la cuenta sigue cobrada\.$/)
  const antes = srv.anotadoEn('u-2')
  assert.equal(await cancelar(m, pagos), true)
  const [va, ...otros] = a.mandadas('cancelar-cobro')
  assert.deepEqual([deCuales(va.cuerpo.billetes), otros.length], [[{ 500: 1, 100: 1, 50: 1, 20: 2, 5: 1, 1: 1 }, { 1000: 1 }], 0])
  assert.match(dichoEn(m.avisos()), /otra caja/)
  assert.doesNotMatch(dichoEn(m.avisos()), /billetes no se anotaron/)
  // En el corte de ésta no queda ninguno, y en el de la barra siguen los suyos.
  assert.deepEqual([srv.anotadoEn('u-1'), srv.anotadoEn('u-2'), srv.cuentas.get(cuenta).estado], [{}, antes, 'pagada'])

  pantalla.usar(b)
  const quedan = srv.ver(cuenta).pagos
  assert.equal(barra.losDeEstaCaja(quedan).aviso, false, 'ya sólo queda lo de la barra')
  assert.equal(await cancelar(barra, quedan), true)
  assert.equal(b.mandadas('cancelar-cobro').length, 1)
  assert.deepEqual([srv.anotadoEn('u-1'), srv.anotadoEn('u-2'), srv.cuentas.get(cuenta).estado], [{}, {}, 'reembolsada'])
})

test('si mientras tanto la otra caja hizo su corte, todo sale de ésta: se cancela igual, y se dice que los billetes no se anotaron', async () => {
  const { pagos, cancelar } = await enDosCajas()
  srv.abiertas.splice(1, 1)
  assert.equal(await cancelar(m, pagos), true)
  assert.deepEqual(a.mandadas('cancelar-cobro').map(({ cuerpo }) => 'billetes' in cuerpo), [true, false])
  assert.equal(srv.veces['cancelar-cobro'], 1)
  assert.match(dichoEn(m.avisos()), /billetes no se anotaron/)
  assert.equal(srv.cuentas.get(cuenta).estado, 'reembolsada')
})

test('lo de una caja que ya hizo su corte sale de ésta; y si este aparato no tiene caja, no se separa nada', async () => {
  const { pagos } = await enDosCajas()
  const deAyer = pagos.map((p) => (p.caja.id === 'u-2' ? { ...p, caja: null } : p))
  assert.deepEqual([m.losDeEstaCaja(deAyer).sale, m.losDeEstaCaja(deAyer).aviso], [TOTAL, false])
  const sinCaja = await abre(aparato('Tableta', srv), DUENA)
  assert.equal(sinCaja.sesion().turno, null)
  assert.deepEqual([sinCaja.losDeEstaCaja(pagos).sale, sinCaja.losDeEstaCaja(pagos).aviso], [TOTAL, false])
})

test('si cancelar no se puede por otra cosa, se dice eso y no se intenta dos veces', async () => {
  const { cuenta: con } = await cobra(m, { recibido: 1000 })
  srv.cuentas.get(cuenta).estado = 'reembolsada'
  srv.cuentas.get(cuenta).pagos[0].devuelto = true
  const e = await fallo(m.cancelarElCobro({ cuentaId: cuenta, dice: 'la mesa 1', centavos: TOTAL, motivo: 'Se cobró doble', pagos: con.pagos, billetes: m.deRegreso(con.pagos) }))
  assert.equal(e.regla, 'TRANSICION_INVALIDA')
  assert.equal(a.mandadas('cancelar-cobro').length, 1)
})

test('dos cajas: a cada una se le anota lo suyo', async () => {
  srv.abreCaja('Barra', 2)
  const barra = await abre(aparato('Barra', srv), CAJERA)
  const como = { partes: 2, tocoPartes: true }
  await cobra(barra, { ...como, recibido: 500 })
  pantalla.usar(a)
  await m.traerCajas()
  await m.traerOrdenes()
  await cobra(m, { ...como, recibido: 1000 })
  assert.deepEqual(srv.anotadoEn('u-2'), { 500: 1, 100: -1, 50: -1, 20: -2, 5: -1, 1: -1 })
  assert.deepEqual(srv.anotadoEn('u-1'), { 1000: 1, 500: -1, 100: -1, 50: -1, 20: -2, 5: -1, 1: -1 })
})

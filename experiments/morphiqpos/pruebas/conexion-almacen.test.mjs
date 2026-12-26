// Almacén y recetas contra el servidor (MOTOR=1): lo que se cuenta, se compra o se paga se guarda una vez, el efectivo sale de la caja
// de quien paga, y lo de otra persona no se pisa. Corre con `npm test`. El servidor es de mentira (almacen-de-mentira.mjs); contra el
// de verdad lo recorre el guion del navegador.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { almacenDeMentira, enDias } from './almacen-de-mentira.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' } }
const [DUENA, GERENTE, MESERO] = Object.keys(PINES)

let pantalla, srv, s, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as alm from '~/site/almacen'
    export * as cuentas from '~/data/almacen'
    export { buscar as pideAlmacen } from '~/site/datos/almacen-vivo'
    export { conectada } from '~/site/datos/encendido'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    import Almacen from '~/routes/almacen'
    export const pintaAlmacen = () => renderToStaticMarkup(createElement(Almacen))
    import { Contar } from '~/ui/almacen/contar'
    import { Compras } from '~/ui/almacen/compras'
    import { PorPagar } from '~/ui/almacen/por-pagar'
    export const pinta = (cual) => renderToStaticMarkup(createElement({ Contar, Compras, PorPagar }[cual]))
    import { PorAtender } from '~/routes/piezas/por-atender'
    export const pintaDia = () => renderToStaticMarkup(createElement(PorAtender, {}))`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 60) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  con.entrar(r.persona)
  con.asentar()
  await pasan()
}
async function mira(con, ...que) {
  que.forEach((q) => con.alm.mirarAlmacen(q))
  await pasan()
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  s = almacenDeMentira(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await entra(m, DUENA)
})
const abre = async (pesos = 5_000) => {
  m.usarCaja('caja-1')
  await m.abrirTurno(pesos, '')
}
const alm = (con = m) => con.alm.almacenVivo()
const ins = (id, con = m) => alm(con).insumos.find((i) => i.id === id)
const avisos = (con = m) => texto(con.pintaAvisos())
/** Otra persona, en otro aparato y con su propia página. */
async function otra(que, hace, pin = GERENTE) {
  const b = aparato('Otro', srv)
  const n = await pantalla.abrir(b)
  await entra(n, pin)
  await mira(n, ...que)
  await hace(n, b)
  await pasan()
  pantalla.usar(a)
  return n
}
const QUESO = { insumo: 'i-queso', trae: '2500', cuantas: '2', total: 100_001 }
const nota = (mas = {}) => ({ proveedor: 'v-lacteos', folio: 'A-1', renglones: [QUESO], pagos: [{ forma: 'efectivo', centavos: 100_001 }], ...mas })

test('se ve lo del servidor y nada de ejemplo; se pide sólo lo de la vista abierta', async () => {
  assert.equal(m.conectada('almacen'), true)
  assert.match(texto(m.pintaAlmacen()), /Buscando el almacén/)
  assert.equal(a.mandadas('inventario').length, 0)
  await mira(m, { vista: 'hay' })
  assert.deepEqual(alm().insumos.map((i) => [i.nombre, i.existencia]), [['Queso', '5000'], ['Leche', '12000'], ['Tortilla', '300']])
  assert.equal(a.mandadas('por-pagar').length + a.mandadas('compras-y-gastos').length, 0)
  const html = texto(m.pintaAlmacen())
  assert.match(html, /Queso/)
  assert.doesNotMatch(html, /Buscando|Aguacate|Ribeye/)
  assert.deepEqual(m.cuentas.valorDelAlmacen(alm()).centavos, 90_000 + 28_800 + 300)
  assert.equal(m.cuentas.porComprar(alm(), Date.now())[0].renglones[0].insumo, 'i-queso')
})

test('contar: se guarda una vez, dice cuánto faltó, y corregirlo no se compara con lo mal contado', async () => {
  await mira(m, { vista: 'contar' }, { insumo: 'i-queso' })
  const r = await m.alm.anotarConteo('i-queso', '4000')
  assert.equal(r.diferencia, '-1000')
  assert.equal(ins('i-queso').existencia, '4000')
  assert.deepEqual(a.mandadas('anotar-conteo')[0].cuerpo.partes, [{ presentacionId: null, cuantas: '4000' }])
  const dos = await m.alm.anotarConteo('i-queso', '4900', undefined, r.operacion)
  assert.equal(dos.diferencia, '-100')
  assert.equal(s.hay('i-queso'), 4_900)
  assert.equal(m.cuentas.loQueNoCuadro(alm(), 'i-queso', dos.operacion).diferencia, '-100')
  a.red['anotar-conteo'] = 'pierde'
  const tres = await m.alm.anotarConteo('i-queso', '4800')
  assert.equal(tres.diferencia, '-100')
  assert.notEqual(tres.operacion, '')
  assert.equal(s.libro.filter((x) => x.tipo === 'conteo').length, 3)
  assert.equal(await m.alm.deshacerOperacion(tres.operacion), null)
  assert.equal(s.hay('i-queso'), 4_900)
})

test('lo que otra persona contó se ve aquí, y si las dos contaron distinto se dice', async () => {
  await mira(m, { vista: 'contar' })
  await otra([{ vista: 'contar' }], (n) => n.alm.anotarConteo('i-leche', '9000'))
  await m.pideAlmacen()
  assert.equal(ins('i-leche').existencia, '9000')
  await m.alm.anotarConteo('i-leche', '8000')
  assert.match(avisos(), /Gabi Prueba contó 9 L de leche.*Vale lo que acabas de contar/)
})

test('merma, lo del equipo y lo que llegó sin nota: con sus palabras, a la hora del servidor y con vuelta', async () => {
  await mira(m, { vista: 'contar' })
  const uno = await m.alm.anotarSalida({ insumo: 'i-queso' }, '500', 'merma', 'Se quemó')
  assert.equal(uno.valor, 9_000)
  const dos = await m.alm.anotarSalida({ platillo: 'p-taco' }, '2', 'consumo', 'Lo comió el equipo')
  assert.equal(s.hay('i-queso'), 5_000 - 500 - 160)
  const { cuerpo } = a.mandadas('registrar-merma')[0]
  assert.deepEqual({ ...cuerpo, hechoEn: null }, { que: { tipo: 'insumo', id: 'i-queso' }, cantidad: '500', nota: null, hechoEn: null, motivoId: 'mo-1' })
  assert.deepEqual(a.mandadas('registrar-consumo')[0].cuerpo.para, 'personal')
  const tres = await m.alm.anotarEntrada('i-tortilla', '40', 'Llegó sin nota')
  assert.equal(ins('i-tortilla').existencia, '340')
  for (const r of [tres, dos, uno]) assert.equal(await m.alm.deshacerOperacion(r.operacion), null)
  assert.deepEqual([s.hay('i-queso'), s.hay('i-tortilla')], [5_000, 300])
  // Lo que se tiró en otro aparato también se ve aquí, sin repetir lo de éste.
  await m.alm.anotarSalida({ insumo: 'i-queso' }, '100', 'merma', 'Se cayó')
  await otra([{ vista: 'contar' }], async (n) => assert.ok(await n.alm.anotarSalida({ insumo: 'i-leche' }, '700', 'merma', 'Se quemó'), avisos(n)))
  await m.pideAlmacen()
  const html = texto(m.pinta('Contar'))
  assert.equal(html.match(/Se cayó/g)?.length, 1)
  assert.match(html, /700 de i-leche.*Se quemó.*Gabi Prueba/)
})

test('dos personas tiran algo en el mismo segundo: se ven las dos', async () => {
  await mira(m, { vista: 'contar' })
  const mia = await m.alm.anotarSalida({ insumo: 'i-queso' }, '100', 'merma', 'Se quemó')
  let suya
  await otra([{ vista: 'contar' }], async (n) => (suya = await n.alm.anotarSalida({ insumo: 'i-leche' }, '700', 'merma', 'Se quemó')))
  // La hora del servidor llega en segundos: puede tocarles la misma.
  s.ops.get(suya.operacion).hecho.cuando = s.ops.get(mia.operacion).hecho.cuando
  await m.pideAlmacen()
  assert.match(texto(m.pinta('Contar')), /700 de i-leche.*Gabi Prueba/)
  assert.doesNotMatch(texto(m.pinta('Contar')), /100 de i-queso/)
  assert.equal(await m.alm.deshacerOperacion(mia.operacion), null)
  assert.match(texto(m.pinta('Contar')), /700 de i-leche.*Gabi Prueba/)
})

test('si los motivos no han llegado, lo que se tiró se anota igual, con el suyo', async () => {
  let suelta
  a.red['motivos-de-merma'] = { espera: new Promise((r) => (suelta = r)) }
  await mira(m, { vista: 'contar' })
  assert.deepEqual(alm().servidor.motivos, [])
  const va = m.alm.anotarSalida({ insumo: 'i-queso' }, '500', 'merma', 'Se quemó')
  await pasan()
  a.red = {}
  suelta()
  assert.equal((await va).valor, 9_000)
  assert.equal(a.mandadas('registrar-merma')[0].cuerpo.motivoId, 'mo-1')
})

test('una nota pagada con efectivo sale de la caja de quien la paga, una sola vez y con sus centavos', async () => {
  await abre()
  await mira(m, { vista: 'comprar' })
  a.red['registrar-compra'] = 'pierde'
  const r = await m.alm.registrarCompra(nota())
  assert.ok(r)
  assert.equal(s.notas.length, 1)
  assert.equal(s.efectivo['u-1'], 500_000 - 100_001)
  assert.equal(s.hay('i-queso'), 10_000)
  a.red = {}
  const { cuerpo } = a.mandadas('registrar-compra')[0]
  assert.deepEqual(cuerpo.pagos, [{ forma: 'efectivo', cajaId: 'u-1', centavos: 100_001 }])
  assert.deepEqual(cuerpo.renglones, [{ de: { insumoId: 'i-queso' }, presentacion: { id: 'pr-1', nombre: 'Pieza', trae: '2500' }, cuantas: '2', totalCentavos: 100_001 }])
  assert.equal(cuerpo.venceEn, null)
  // La caja la descuenta el servidor: aquí no se anota otra salida.
  assert.equal(srv.llego.filter((x) => /movimiento|retiro/.test(x.ruta)).length, 0)
})

test('lo que subió dice a qué platillos les pega; se deshace y el efectivo vuelve a su caja', async () => {
  await abre()
  await mira(m, { vista: 'comprar' })
  const r = await m.alm.registrarCompra(nota())
  assert.deepEqual(r.subieron.map((x) => [x.insumo, x.platillos.map((p) => [p.nombre, p.margenAntes, p.margenAhora])]), [['i-queso', [['Taco de queso', 7_000, 6_500]]]])
  assert.match(texto(m.pinta('Compras')), /Lácteos/)
  assert.equal(await m.alm.deshacerOperacion(r.operacion), null)
  assert.deepEqual([s.efectivo['u-1'], s.hay('i-queso')], [500_000, 5_000])
  assert.equal(await m.alm.deshacerOperacion(r.operacion), 'Ya se deshizo')
  // Si esa caja ya se cortó, el servidor dice en cuál entró.
  const otraVez = await m.alm.registrarCompra(nota())
  s.cortada = 'Salón'
  await m.alm.deshacerOperacion(otraVez.operacion)
  assert.match(avisos(), /El efectivo volvió a la caja.*Entró en Salón/)
  // Lo que otra compra ya cambió no vuelve: se dice de qué insumo.
  const tercera = await m.alm.registrarCompra(nota())
  s.seQuedaron = [{ id: 'i-queso', nombre: 'Queso', porque: 'cambio' }]
  await m.alm.deshacerOperacion(tercera.operacion)
  assert.match(avisos(), /Revisa el costo de Queso.*no volvió al de antes/)
  // Con varias abiertas y ninguna de aquí no hay cuál elegir: se dice desde dónde.
  const cuarta = await m.alm.registrarCompra(nota())
  s.variasAbiertas = true
  assert.equal(await m.alm.deshacerOperacion(cuarta.operacion), false)
  assert.match(avisos(), /No se deshizo.*Deshazlo desde la caja donde va a entrar el efectivo/)
  assert.doesNotMatch(avisos(), /elige cuál/)
})

test('sin caja abierta o sin efectivo no se anota nada, y se dice', async () => {
  await mira(m, { vista: 'comprar' })
  assert.match(m.alm.noSaleDeLaCaja(m.sesion(), 100), /no está abierta/)
  await abre(100)
  assert.equal(m.alm.noSaleDeLaCaja(m.sesion(), 100), null)
  assert.equal(await m.alm.registrarCompra(nota()), false)
  assert.match(avisos(), /La compra no entró al almacén.*En la caja no hay tanto efectivo/)
  assert.deepEqual([s.notas.length, s.hay('i-queso')], [0, 5_000])
})

test('un folio que ya está se pregunta, y se puede seguir; a crédito vence cuando dice el proveedor', async () => {
  await mira(m, { vista: 'comprar' })
  const fiada = nota({ pagos: [] })
  assert.ok((await m.alm.registrarCompra(fiada)).operacion)
  assert.equal(a.mandadas('registrar-compra')[0].cuerpo.venceEn, enDias(15))
  const r = await m.alm.registrarCompra(fiada)
  assert.match(r.repetida, /El folio A-1 ya se anotó/)
  assert.equal(avisos().includes('El folio'), false)
  assert.equal(s.notas.length, 1)
  assert.ok((await m.alm.registrarCompra(fiada, true)).operacion)
  assert.equal(s.notas.length, 2)
  // El folio se lee como se escribió.
  assert.ok(alm().operaciones.some((o) => o.dice.endsWith(', nota A-1')), alm().operaciones.map((o) => o.dice).join())
})

test('después de medianoche la nota va con el día del negocio, que sigue siendo el de anoche', async () => {
  s.hoy = enDias(-1)
  await mira(m, { vista: 'comprar' })
  assert.ok((await m.alm.registrarCompra(nota({ pagos: [] }))).operacion)
  const { cuerpo } = a.mandadas('registrar-compra')[0]
  assert.deepEqual([cuerpo.fecha, cuerpo.venceEn], [enDias(-1), enDias(14)])
  assert.ok(await m.alm.registrarGasto({ dice: 'Gas', total: 500, pagos: [{ forma: 'transferencia', centavos: 500 }] }))
  assert.equal(m.alm.diaDe(alm()), new Date(`${enDias(-1)}T00:00`).getTime())
})

test('lo que se da de alta a media nota entra con ella y ya no se crea otro', async () => {
  await mira(m, { vista: 'comprar' })
  const i = m.alm.insumoNuevo('epazote', 'g')
  m.alm.guardarInsumo(i)
  assert.equal(ins(i.id).nombre, 'Epazote')
  assert.equal(a.mandadas('guardar-insumo').length, 0)
  const con = { proveedor: null, renglones: [{ insumo: i.id, trae: '1000', cuantas: '1', total: 4_000 }], pagos: [{ forma: 'transferencia', centavos: 4_000 }] }
  assert.ok(await m.alm.registrarCompra(con))
  assert.deepEqual(a.mandadas('registrar-compra')[0].cuerpo.renglones[0].de, { nuevo: 'Epazote', unidad: 'g' })
  assert.equal(alm().insumos.filter((x) => x.nombre === 'Epazote').length, 1)
  assert.ok(await m.alm.registrarCompra({ ...con, renglones: [{ ...con.renglones[0], insumo: m.alm.idReal(i.id) }] }))
  assert.equal(s.insumos.filter((x) => x.nombre === 'Epazote').length, 1)
  assert.equal(s.hay(m.alm.idReal(i.id)), 2_000)
})

test('gastos: el de siempre se pregunta si ya se anotó; uno nuevo puede quedarse en los de siempre', async () => {
  await mira(m, { vista: 'comprar' })
  const renta = { dice: 'Renta', total: 1_800_000, fijo: 'f-renta', pagos: [{ forma: 'transferencia', centavos: 1_800_000 }] }
  assert.ok((await m.alm.registrarGasto(renta)).operacion)
  assert.match((await m.alm.registrarGasto(renta)).repetida, /Renta ya se anotó este mes/)
  assert.ok((await m.alm.registrarGasto(renta, true)).operacion)
  assert.equal(a.mandadas('registrar-gasto')[0].cuerpo.categoriaId, 'c-local')
  assert.ok(await m.alm.registrarGasto({ dice: 'Gas', total: 90_050, pagos: [], vence: Date.now(), cada: { semana: 0 } }))
  assert.deepEqual(s.fijos.at(-1).cada, { tipo: 'semana', dia: 7 })
  assert.equal(alm().fijos.at(-1).dice, 'Gas')
  assert.equal(s.notas.at(-1).fijoId, s.fijos.at(-1).id)
  // El gasto no pasó: el de siempre ya se quedó, y al repetir no se crea otro.
  a.red['registrar-gasto'] = 'noLlega'
  const luz = { dice: 'Luz', total: 50_000, pagos: [], vence: Date.now(), cada: { mes: 5 } }
  assert.equal(await m.alm.registrarGasto(luz), false)
  a.red = {}
  assert.ok(await m.alm.registrarGasto(luz))
  assert.equal(s.fijos.filter((f) => f.concepto === 'Luz').length, 1)
})

test('pagar a dos proveedores: uno por cada uno, y si el segundo no pasa se dice cuál sí', async () => {
  await abre(1_500)
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [], folio: 'A-1' }))
  await m.alm.registrarCompra(nota({ pagos: [], folio: 'B-1', proveedor: 'v-verdura', renglones: [{ insumo: 'i-tortilla', trae: '1', cuantas: '10', total: 90_000 }] }))
  const debe = () => alm().porPagar.filter((d) => d.debe > 0).map((d) => ({ id: d.id, centavos: d.debe }))
  assert.equal(m.cuentas.totalQueSeDebe(alm()), 190_001)
  assert.equal(await m.alm.registrarPago(debe(), { forma: 'efectivo', centavos: 190_001 }, 'los dos'), false)
  assert.match(avisos(), /Sólo se pagó a Lácteos.*no hay tanto efectivo/)
  assert.equal(s.efectivo['u-1'], 150_000 - 100_001)
  assert.equal(m.cuentas.totalQueSeDebe(alm()), 90_000)
  // La que ya se pagó sigue ahí, saldada y con su vuelta, aunque el servidor ya no la mande.
  assert.deepEqual(alm().porPagar.map((d) => [d.debe, d.total]), [[90_000, 90_000], [0, 100_001]])
  assert.match(texto(m.pinta('PorPagar')), /Lácteos/)
  const r = await m.alm.registrarPago(debe(), { forma: 'transferencia', centavos: 90_000 }, 'Verdura')
  assert.equal(r.todas.length, 1)
  assert.equal(m.cuentas.totalQueSeDebe(alm()), 0)
  assert.equal(await m.alm.deshacerOperacion(r.operacion), null)
  assert.equal(m.cuentas.totalQueSeDebe(alm()), 90_000)
})

test('si del segundo proveedor se perdió la respuesta, no se dice que no se le pagó', async () => {
  await abre()
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [], folio: 'A-1' }))
  await m.alm.registrarCompra(nota({ pagos: [], folio: 'B-1', proveedor: 'v-verdura', renglones: [{ insumo: 'i-tortilla', trae: '1', cuantas: '10', total: 90_000 }] }))
  const debe = alm().porPagar.filter((d) => d.debe > 0).map((d) => ({ id: d.id, centavos: d.debe }))
  // El segundo llega, se pierde su respuesta y tampoco hay con quién aclararlo.
  const fetch = a.fetch
  let van = 0
  a.fetch = async (url, o) => {
    if (String(url).endsWith('/pagar') && ++van === 2) a.red = { pagar: 'pierde', intento: 'noLlega' }
    return fetch(url, o)
  }
  assert.equal(await m.alm.registrarPago(debe, { forma: 'transferencia', centavos: 190_001 }, 'los dos'), false)
  assert.equal(s.notas.reduce((t, n) => t + n.debe, 0), 0)
  assert.match(avisos(), /Se pagó a Lácteos.*De lo demás no se sabe/)
  assert.doesNotMatch(avisos(), /Lo demás no:/)
})

test('lo que se cuenta va con la hora del servidor, con sus milésimas', async () => {
  s.reloj = -3_600_500
  await mira(m, { vista: 'contar' })
  await m.alm.anotarConteo('i-queso', '4000')
  const tarde = Date.now() - 3_600_500 - new Date(a.mandadas('anotar-conteo')[0].cuerpo.hechoEn).getTime()
  assert.ok(tarde >= 0 && tarde < 400, `${tarde} ms`)
})

test('dos personas pagan la misma nota: se paga una vez', async () => {
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [] }))
  const [{ id }] = alm().porPagar
  await otra([{ vista: 'pagar' }], (n) => n.alm.registrarPago([{ id, centavos: 100_001 }], { forma: 'transferencia', centavos: 100_001 }, 'Lácteos'))
  assert.equal(await m.alm.registrarPago([{ id, centavos: 100_001 }], { forma: 'transferencia', centavos: 100_001 }, 'Lácteos'), false)
  assert.match(avisos(), /No se pagó: Lácteos.*Esa nota ya se pagó/)
  assert.equal([...s.ops.values()].filter((o) => o.pago).length, 1)
})

test('vencer después se ve ya, y sin conexión regresa a su día', async () => {
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [] }))
  const [d] = alm().porPagar
  const luego = d.vence + 7 * 86_400_000
  const va = m.alm.cambiarVencimiento(d.id, luego)
  assert.equal(alm().porPagar[0].vence, luego)
  assert.equal(await va, true)
  assert.equal(s.notas[0].vence, enDias(22))
  a.hayRed = false
  assert.equal(await m.alm.cambiarVencimiento(d.id, d.vence), false)
  assert.equal(alm().porPagar[0].vence, luego)
  assert.match(avisos(), /No se guardó: cuándo vence.*No hay conexión/)
})

test('un insumo: nombre, costo y quién lo trae; lo demás se conserva y lo de otra persona no se pisa', async () => {
  await mira(m, { vista: 'hay' }, { insumo: 'i-queso' })
  const v = m.alm.guardarInsumo({ ...ins('i-queso'), costo: 200_000 })
  assert.equal(ins('i-queso').costo, 200_000)
  assert.equal(await v.listo, true)
  assert.deepEqual(a.mandadas('poner-costo')[0].cuerpo, { insumoId: 'i-queso', centavos: 20_000, por: '1000', antes: 180_000 })
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso Oaxaca' }).listo, true)
  assert.deepEqual(s.de('i-queso').presentaciones.map((p) => p.trae), ['2500'])
  await otra([{ vista: 'hay' }], (n) => n.alm.guardarInsumo({ ...ins('i-queso', n), costo: 210_000 }).listo)
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), costo: 190_000 }).listo, false)
  assert.match(avisos(), /No se guardó: Queso Oaxaca.*Alguien más lo cambió/)
  await pasan()
  assert.deepEqual([s.de('i-queso').costo, ins('i-queso').costo], [210_000, 210_000])
  // Con el nombre pasa igual: queda el que puso la otra persona, y eso es lo que se ve.
  await otra([{ vista: 'hay' }], (n) => n.alm.guardarInsumo({ ...ins('i-queso', n), nombre: 'Quesillo' }).listo)
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso de hebra' }).listo, false)
  await pasan()
  assert.deepEqual([s.de('i-queso').nombre, ins('i-queso').nombre], ['Quesillo', 'Quesillo'])
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), proveedor: 'v-verdura' }).listo, true)
  assert.equal(s.de('i-queso').proveedorId, 'v-verdura')
})

test('un proveedor: lo que no se toca se conserva, y uno nuevo no se crea dos veces', async () => {
  await mira(m, { vista: 'pagar' })
  const p = () => alm().proveedores.find((x) => x.id === 'v-lacteos')
  assert.deepEqual([p().pasa, p().credito, p().contacto], [[0, 1], 15, 'Con el de la camioneta'])
  const v = m.alm.guardarProveedor({ ...p(), pasa: [0, 3] })
  assert.equal(await v.listo, true)
  assert.deepEqual([s.proveedores[0].vieneLos, s.proveedores[0].contacto, s.proveedores[0].diasDeCredito], [[3, 7], 'Con el de la camioneta', 15])
  v()
  await pasan()
  assert.deepEqual(s.proveedores[0].vieneLos, [1, 7])
  a.red['guardar-proveedor'] = 'pierde'
  const id = await m.alm.agregarProveedor()
  assert.equal(s.proveedores.find((x) => x.id === id).nombre, 'Proveedor nuevo')
  a.red = {}
  const otroId = await m.alm.agregarProveedor()
  assert.equal(s.proveedores.find((x) => x.id === otroId).nombre, 'Proveedor nuevo 2')
})

const renglon = (id, cantidad, mas = {}) => ({ de: 'insumo', id, cantidad, mermaPb: 0, cuando: 'siempre', ...mas })
test('una receta: se ve al instante, con un ingrediente nuevo, y se deshace', async () => {
  await mira(m, { receta: 'p-taco' })
  const antes = alm().recetas['p-taco']
  assert.deepEqual(antes, [renglon('i-queso', '80')])
  const v = m.alm.ponerReceta('p-taco', [...antes, renglon('i-tortilla', '2')])
  assert.equal(alm().recetas['p-taco'].length, 2)
  assert.equal(await v.listo, true)
  v()
  await pasan()
  assert.equal(s.recetas.get('platillo p-taco').renglones.length, 1)
  const i = m.alm.insumoNuevo('cilantro', 'g')
  m.alm.guardarInsumo(i)
  assert.equal(await m.alm.ponerReceta('p-taco', [...antes, renglon(i.id, '5')]).listo, true)
  const real = s.insumos.find((x) => x.nombre === 'Cilantro').id
  assert.equal(m.alm.idReal(i.id), real)
  // Con el id de antes todavía a la mano, sigue siendo el mismo.
  assert.equal(await m.alm.ponerReceta('p-taco', [...antes, renglon(i.id, '8')]).listo, true)
  assert.equal(s.insumos.filter((x) => x.nombre === 'Cilantro').length, 1)
  assert.deepEqual(s.recetas.get('platillo p-taco').renglones.map((r) => [r.de.id, r.cantidad]), [['i-queso', '80'], [real, '8']])
})

test('dos personas en la misma receta: la segunda no borra lo de la primera', async () => {
  await mira(m, { receta: 'p-taco' })
  const antes = alm().recetas['p-taco']
  await otra([{ receta: 'p-taco' }], (n) => n.alm.ponerReceta('p-taco', [...antes, renglon('i-tortilla', '2')]).listo)
  assert.equal(await m.alm.ponerReceta('p-taco', [renglon('i-queso', '90')]).listo, false)
  await pasan()
  assert.equal(alm().recetas['p-taco'].length, 2)
  assert.match(avisos(), /No se guardó: la receta.*Alguien más lo cambió/)
})

test('una preparación nueva existe en cuanto entra en la receta, y lo que rinde va con ella', async () => {
  await mira(m, { receta: 'p-taco' })
  const x = { id: m.alm.idNuevo('prep'), nombre: 'Adobo', unidad: 'ml', rinde: '1000', renglones: [] }
  const uno = m.alm.guardarPreparacion(x)
  const dos = m.alm.ponerReceta('p-taco', [renglon('i-queso', '80'), { ...renglon(x.id, '30'), de: 'preparacion' }])
  assert.deepEqual(await Promise.all([uno.listo, dos.listo]), [true, true])
  const real = s.prep.find((p) => p.nombre === 'Adobo').id
  assert.equal(s.recetas.get('platillo p-taco').renglones[1].de.id, real)
  const suya = () => alm().preparaciones.find((p) => p.id === m.alm.idReal(x.id))
  assert.equal(await m.alm.guardarPreparacion({ ...suya(), rinde: '1500', renglones: [renglon('i-leche', '900')] }).listo, true)
  assert.deepEqual([s.recetas.get(`preparacion ${real}`).rinde, s.recetas.get(`preparacion ${real}`).renglones[0].cantidad], ['1500', '900'])
  assert.equal(alm().preparaciones.filter((p) => p.nombre === 'Adobo').length, 1)
  // Empezar con la de otro.
  assert.equal(await m.alm.copiarReceta('p-taco', 'p-nuevo').listo, true)
  assert.equal(s.recetas.get('platillo p-nuevo').renglones.length, 2)
})

test('sin conexión no se queda pintado lo que no se guardó, y si no ha llegado nada se dice', async () => {
  await mira(m, { vista: 'hay' })
  a.hayRed = false
  assert.equal(await m.alm.anotarSalida({ insumo: 'i-queso' }, '500', 'merma', 'Se quemó'), false)
  assert.equal(ins('i-queso').existencia, '5000')
  assert.match(avisos(), /No se anotó lo que salió No hay conexión/)
  const v = m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Otro' })
  assert.equal(await v.listo, false)
  assert.equal(ins('i-queso').nombre, 'Queso')
  const b = aparato('Sin red', srv)
  const n = await pantalla.abrir(b)
  await entra(n, DUENA)
  b.red.todo = 'noLlega'
  await mira(n, { vista: 'hay' })
  assert.match(texto(n.pintaAlmacen()), /No se puede ver el almacén.*No hay conexión/)
  pantalla.usar(a)
})

test('lo que venía en camino de antes de guardar no regresa lo de antes', async () => {
  await mira(m, { vista: 'hay' })
  let suelta
  const viejo = structuredClone(srv.temas.inventario.hace())
  const real = srv.temas.inventario.hace
  a.red.inventario = { espera: new Promise((r) => (suelta = r)) }
  const pide = m.pideAlmacen(['inventario'])
  await pasan(5)
  a.red = {}
  await m.alm.anotarSalida({ insumo: 'i-queso' }, '500', 'merma', 'mo-1')
  srv.temas.inventario.hace = () => viejo
  suelta()
  await pide
  srv.temas.inventario.hace = real
  assert.equal(ins('i-queso').existencia, '4500')
})

test('nada sale con la sesión de otra persona, ni le toca lo que no se pudo', async () => {
  await mira(m, { vista: 'contar' }, { receta: 'p-taco' })
  let suelta
  a.red['anotar-conteo'] = { espera: new Promise((r) => (suelta = r)) }
  const uno = m.alm.anotarConteo('i-queso', '4000')
  const dos = m.alm.anotarConteo('i-leche', '1000')
  const tres = m.alm.ponerReceta('p-taco', [renglon('i-queso', '1')])
  await pasan(5)
  m.salir()
  await pasan()
  await entra(m, MESERO)
  assert.equal(alm().insumos.length, 0)
  suelta()
  assert.deepEqual(await Promise.all([uno, dos, tres.listo]), [false, false, false])
  await pasan()
  assert.equal(srv.llego.filter((x) => x.ruta === 'anotar-conteo' && x.cuerpo.insumoId === 'i-leche').length, 0)
  assert.equal(srv.llego.filter((x) => x.ruta === 'guardar-receta').length, 0)
  assert.doesNotMatch(avisos(), /conteo|receta|permiso/i)
  assert.equal(alm().insumos.length, 0)
})

test('lo que se acaba, para Día, sale del almacén', async () => {
  s.libro.push({ id: 'z', insumoId: 'i-tortilla', cantidad: -260, tipo: 'venta', operacionId: null, cuando: new Date().toISOString(), quien: null, texto: 'Mesa 1' })
  assert.deepEqual(alm().servidor.seAcaba, [])
  await mira(m, { dia: true })
  assert.deepEqual(alm().servidor.seAcaba, [{ id: 'i-tortilla', nombre: 'Tortilla', queda: '40 piezas', alcanza: 'hoy' }])
  assert.match(texto(m.pintaDia()), /1 insumo bajo/)
  assert.equal(a.mandadas('inventario').length, 0)
})

test('en el aparato no queda nada del almacén: ni nombres, ni proveedores, ni recetas', async () => {
  await abre()
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' }, { receta: 'p-taco' })
  a.red['registrar-compra'] = 'noLlega'
  await m.alm.registrarCompra(nota())
  a.red = {}
  await m.alm.guardarProveedor({ ...alm().proveedores[0], telefono: '55 0000 0000' }).listo
  const todo = JSON.stringify([...a.local, ...a.deLaPestana])
  assert.doesNotMatch(todo, /Lácteos|Queso|A-1|0000 0000|camioneta/)
})

// ─── Dos personas en lo mismo, y lo que va en camino ────────────────────────

/** Detiene esa respuesta hasta que se llame lo que devuelve. */
function detiene(ruta, en = a) {
  let suelta
  en.red[ruta] = { espera: new Promise((r) => (suelta = r)) }
  return () => {
    delete en.red[ruta]
    suelta()
  }
}

test('recargar o cerrar con algo del almacén sin guardar pregunta; ya guardado, no', async (t) => {
  const alCerrar = []
  const de = globalThis.window.addEventListener
  t.after(() => void (globalThis.window.addEventListener = de))
  globalThis.window.addEventListener = (que, hace) => void (que === 'beforeunload' && alCerrar.push(hace))
  m = await pantalla.abrir(a)
  await entra(m, DUENA)
  await mira(m, { vista: 'contar' }, { vista: 'hay' })
  const preguntan = () => {
    let n = 0
    for (const hace of alCerrar) hace({ preventDefault: () => n++ })
    return n
  }
  assert.equal(preguntan(), 0)
  const suelta = detiene('anotar-conteo')
  const uno = m.alm.anotarConteo('i-queso', '4000')
  const dos = m.alm.guardarInsumo({ ...ins('i-leche'), nombre: 'Leche entera' })
  await pasan()
  assert.equal(ins('i-leche').nombre, 'Leche entera', 'ya se ve, y todavía no sale')
  assert.equal(preguntan(), 1, 'una sola para la carta y el almacén')
  suelta()
  assert.ok(await uno)
  assert.equal(await dos.listo, true)
  assert.equal(preguntan(), 0)
})

test('lo que otra persona cambió y nunca se vio no se cambia encima, aunque haya llegado debajo de lo mío', async () => {
  await mira(m, { vista: 'hay' }, { insumo: 'i-queso' })
  const suelta = detiene('movimientos-de-insumo')
  const uno = m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso Oaxaca' })
  await pasan()
  await otra([{ vista: 'hay' }], (n) => n.alm.guardarInsumo({ ...ins('i-queso', n), nombre: 'Quesillo' }).listo)
  delete a.red['movimientos-de-insumo']
  await m.pideAlmacen()
  assert.equal(ins('i-queso').nombre, 'Queso Oaxaca', 'se sigue viendo lo mío')
  const dos = m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso de hebra' })
  suelta()
  assert.deepEqual([await uno.listo, await dos.listo], [false, false])
  await pasan()
  assert.deepEqual([s.de('i-queso').nombre, ins('i-queso').nombre], ['Quesillo', 'Quesillo'])
  // Ya visto, sí.
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso de hebra' }).listo, true)
})

test('si lo primero no se guardó, lo segundo no le echa la culpa a nadie más', async () => {
  await mira(m, { vista: 'hay' }, { insumo: 'i-queso' })
  a.red['guardar-insumo'] = 'noLlega'
  const uno = m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso Oaxaca' })
  const dos = m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso de hebra' })
  void uno.listo.then(() => (a.red = {}))
  assert.deepEqual([await uno.listo, await dos.listo], [false, true])
  assert.equal(s.de('i-queso').nombre, 'Queso de hebra')
  assert.doesNotMatch(avisos(), /Alguien más/)
})

test('deshacer no borra lo que otra persona puso después: ni el nombre, ni el costo, ni el proveedor, ni la receta', async () => {
  await mira(m, { vista: 'hay' }, { vista: 'pagar' }, { insumo: 'i-queso' }, { receta: 'p-taco' })
  const p = (con = m) => alm(con).proveedores.find((x) => x.id === 'v-lacteos')
  const receta = alm().recetas['p-taco']
  const son = [
    m.alm.guardarInsumo({ ...ins('i-queso'), nombre: 'Queso Oaxaca' }),
    m.alm.guardarInsumo({ ...ins('i-leche'), costo: 30_000 }),
    m.alm.guardarProveedor({ ...p(), contacto: 'Con Lupe' }),
    m.alm.ponerReceta('p-taco', [renglon('i-queso', '90')]),
  ]
  assert.deepEqual(await Promise.all(son.map((x) => x.listo)), [true, true, true, true])
  await otra([{ vista: 'hay' }, { vista: 'pagar' }, { receta: 'p-taco' }], async (n) => {
    await n.alm.guardarInsumo({ ...ins('i-queso', n), nombre: 'Quesillo' }).listo
    await n.alm.guardarInsumo({ ...ins('i-leche', n), costo: 35_000 }).listo
    await n.alm.guardarProveedor({ ...p(n), contacto: 'Con Beto' }).listo
    await n.alm.ponerReceta('p-taco', [renglon('i-queso', '100')]).listo
  })
  await m.pideAlmacen()
  assert.equal(ins('i-queso').nombre, 'Quesillo', 'ya se ve lo de la otra persona')
  son.forEach((vuelve) => vuelve())
  await pasan(200)
  assert.deepEqual([s.de('i-queso').nombre, s.de('i-leche').costo, s.proveedores[0].contacto, s.recetas.get('platillo p-taco').renglones[0].cantidad], ['Quesillo', 35_000, 'Con Beto', '100'])
  // Y lo propio sí vuelve.
  const v = m.alm.ponerReceta('p-taco', receta)
  assert.equal(await v.listo, true)
  v()
  await pasan()
  assert.equal(s.recetas.get('platillo p-taco').renglones[0].cantidad, '100')
})

test('un costo puesto por primera vez se deshace y se queda sin costo', async () => {
  s.pon({ id: 'i-sal', nombre: 'Sal', hay: 100 })
  await mira(m, { vista: 'hay' }, { insumo: 'i-sal' })
  const v = m.alm.guardarInsumo({ ...ins('i-sal'), costo: 5_000 })
  assert.equal(await v.listo, true)
  v()
  await pasan()
  assert.deepEqual([s.de('i-sal').costo, ins('i-sal').costo], [null, null])
})

test('dos personas cuentan el mismo insumo: quedan las dos cuentas, y volver a contar sólo quita la propia', async () => {
  await mira(m, { vista: 'contar' })
  const mia = await m.alm.anotarConteo('i-leche', '8000')
  await otra([{ vista: 'contar' }], (n) => n.alm.anotarConteo('i-leche', '9000'))
  await m.pideAlmacen()
  await m.alm.anotarConteo('i-leche', '8500', undefined, mia.operacion)
  const cuentas = [...new Set(s.libro.filter((x) => x.insumoId === 'i-leche' && x.tipo === 'conteo').map((x) => x.operacionId))].map((op) => ({ de: s.libro.find((x) => x.operacionId === op).quien.nombre, deshecha: s.ops.get(op).deshecha }))
  assert.deepEqual(cuentas, [{ de: 'Dora Prueba', deshecha: true }, { de: 'Gabi Prueba', deshecha: false }, { de: 'Dora Prueba', deshecha: false }])
  assert.match(avisos(), /Gabi Prueba contó 9 L de leche/)
})

test('si se pierde la respuesta y otra persona cuenta enseguida, lo que se puede deshacer es lo propio', async () => {
  await mira(m, { vista: 'contar' })
  const de = a.fetch
  a.fetch = async (url, x) => {
    const r = await de.call(a, url, x)
    if (!url.endsWith('anotar-conteo')) return r
    s.ops.set('op-otra', { deshaz: () => {}, deshecha: false })
    s.libro.push({ id: 'mov-otra', insumoId: 'i-leche', cantidad: 50, tipo: 'conteo', operacionId: 'op-otra', cuando: new Date().toISOString(), quien: { id: 'g', nombre: 'Gabi Prueba' }, texto: 'Conteo' })
    throw new TypeError('se perdió')
  }
  const { operacion } = await m.alm.anotarConteo('i-leche', '8000')
  a.fetch = de
  assert.equal(s.libro.find((x) => x.operacionId === operacion)?.quien.nombre, 'Dora Prueba')
})

test('dos personas abonan a la misma nota: cuentan los dos abonos, y de más no se paga', async () => {
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [] }))
  const [{ id }] = alm().porPagar
  const abona = (con, centavos) => con.alm.registrarPago([{ id, centavos }], { forma: 'transferencia', centavos }, 'Lácteos')
  await otra([{ vista: 'pagar' }], (n) => abona(n, 30_000))
  assert.ok(await abona(m, 20_000))
  assert.equal(s.notas[0].debe, 50_001)
  assert.equal(await abona(m, 100_001), false)
  assert.equal(s.notas[0].debe, 50_001)
})

test('la nota que otra persona ya movió no se mueve encima, ni al deshacer', async () => {
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  await m.alm.registrarCompra(nota({ pagos: [] }))
  const [d] = alm().porPagar
  const mas = (n) => new Date(`${enDias(15 + n)}T00:00`).getTime()
  await otra([{ vista: 'pagar' }], (n) => n.alm.cambiarVencimiento(d.id, mas(15)))
  assert.equal(await m.alm.cambiarVencimiento(d.id, mas(7)), false)
  assert.equal(s.notas[0].vence, enDias(30))
  assert.match(avisos(), /No se guardó: cuándo vence.*Alguien más lo cambió/)
  await pasan()
  assert.equal(alm().porPagar[0].vence, mas(15))
  assert.equal(await m.alm.cambiarVencimiento(d.id, mas(22)), true)
  await otra([{ vista: 'pagar' }], (n) => n.alm.cambiarVencimiento(d.id, mas(29)))
  await m.pideAlmacen()
  assert.equal(await m.alm.cambiarVencimiento(d.id, mas(15), mas(22)), false)
  assert.equal(s.notas[0].vence, enDias(44))
})

test('si otra persona guarda entre que se mira y se guarda, tampoco se pisa: ni el costo ni cuándo vence', async () => {
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' }, { insumo: 'i-queso' })
  await m.alm.registrarCompra(nota({ pagos: [] }))
  const [d] = alm().porPagar
  s.justoAntes = () => (s.de('i-queso').costo = 210_000)
  assert.equal(await m.alm.guardarInsumo({ ...ins('i-queso'), costo: 190_000 }).listo, false)
  s.justoAntes = () => (s.notas[0].vence = enDias(30))
  assert.equal(await m.alm.cambiarVencimiento(d.id, new Date(`${enDias(22)}T00:00`).getTime()), false)
  assert.deepEqual([s.de('i-queso').costo, s.notas[0].vence], [210_000, enDias(30)])
  assert.match(avisos(), /Alguien más cambió el costo de Queso/)
  assert.match(avisos(), /Alguien más cambió cuándo vence/)
})

test('una preparación: lo que rinde y cómo se llama no borran lo que otra persona le cambió', async () => {
  // La lleva un platillo: así llega con sus renglones.
  s.recetas.get('platillo p-taco').renglones.push({ de: { tipo: 'preparacion', id: 'x-salsa' }, cantidad: '30', mermaPb: 0, cuando: 'siempre' })
  await mira(m, { receta: 'p-taco' })
  const suya = (con = m) => alm(con).preparaciones.find((p) => p.id === 'x-salsa')
  const enServidor = () => s.recetas.get('preparacion x-salsa')
  await otra([{ receta: 'p-taco' }], (n) => n.alm.guardarPreparacion({ ...suya(n), rinde: '1500' }).listo)
  assert.equal(await m.alm.guardarPreparacion({ ...suya(), rinde: '2000' }).listo, false)
  assert.equal(enServidor().rinde, '1500')
  await pasan()
  assert.equal(suya().rinde, '1500')
  // Lo distinto sí se junta.
  await otra([{ receta: 'p-taco' }], (n) => n.alm.guardarPreparacion({ ...suya(n), rinde: '1800' }).listo)
  assert.equal(await m.alm.guardarPreparacion({ ...suya(), renglones: [renglon('i-leche', '700')] }).listo, true)
  assert.deepEqual([enServidor().rinde, enServidor().renglones[0].cantidad], ['1800', '700'])
  await otra([{ receta: 'p-taco' }], (n) => n.alm.guardarPreparacion({ ...suya(n), rinde: '1900' }).listo)
  assert.equal(await m.alm.guardarPreparacion({ ...suya(), nombre: 'Salsa de la casa' }).listo, true)
  assert.deepEqual([s.prep[0].nombre, s.prep[0].rinde], ['Salsa de la casa', '1900'])
})

test('al salir con algo en camino: a quien entra no se le dice; a quien salió, al volver', async () => {
  await mira(m, { vista: 'hay' }, { vista: 'contar' })
  const suelta = detiene('anotar-conteo')
  void m.alm.anotarConteo('i-queso', '4000')
  void m.alm.guardarInsumo({ ...ins('i-leche'), nombre: 'Leche entera' })
  await pasan()
  m.salir()
  await entra(m, GERENTE)
  await mira(m, { vista: 'hay' })
  suelta()
  await pasan()
  assert.doesNotMatch(avisos(), /Revisa/)
  assert.equal(s.de('i-leche').nombre, 'Leche')
  m.salir()
  await entra(m, DUENA)
  await mira(m, { vista: 'hay' })
  assert.match(avisos(), /Revisa: el conteo de Queso, Leche.*Saliste antes de saber si se guardó/)
})

test('deshacer es de lo que uno hizo, aunque llegue tarde la respuesta de quien estaba antes', async () => {
  await mira(m, { vista: 'contar' })
  const suelta = detiene('registrar-entrada')
  void m.alm.anotarEntrada('i-queso', '1000', 'Me lo regalaron')
  await pasan()
  m.salir()
  delete a.red['registrar-entrada']
  await entra(m, GERENTE)
  await mira(m, { vista: 'contar' })
  const sigue = detiene('inventario')
  const suya = m.alm.anotarEntrada('i-leche', '500', 'Me lo regalaron')
  await pasan()
  suelta()
  await pasan()
  sigue()
  const { operacion } = await suya
  assert.equal(s.libro.find((x) => x.operacionId === operacion).insumoId, 'i-leche')
})

test('de madrugada, lo que trae la fecha del calendario es de hoy: la nota, su gasto y el pago', async () => {
  s.hoy = enDias(-1)
  // Todavía no llega cuál es el día de trabajo: va con la del calendario, y el motor la recibe.
  await mira(m, { vista: 'hay' })
  assert.ok((await m.alm.registrarCompra(nota({ pagos: [] }))).operacion)
  assert.equal(a.mandadas('registrar-compra')[0].cuerpo.fecha, enDias(0))
  await otra([{ vista: 'comprar' }, { vista: 'pagar' }], async (n) => {
    const [d] = alm(n).porPagar
    await n.alm.registrarPago([{ id: d.id, centavos: 30_000 }], { forma: 'transferencia', centavos: 30_000 }, 'Lácteos')
  })
  await mira(m, { vista: 'comprar' }, { vista: 'pagar' })
  const deHoy = m.alm.diaDe(alm())
  assert.equal(deHoy, new Date(`${enDias(-1)}T00:00`).getTime())
  assert.deepEqual(alm().operaciones.filter((o) => o.tipo === 'compra').map((o) => o.cuando), [deHoy])
  assert.doesNotMatch(texto(m.pinta('Compras')), /Mañana/)
  assert.equal(alm().operaciones.filter((o) => o.tipo === 'pago').length, 1, 'el pago de esta madrugada ya se ve')
})

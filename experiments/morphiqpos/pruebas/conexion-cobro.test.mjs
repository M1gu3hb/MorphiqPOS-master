// Cobrar contra el servidor, con la red fallando en cada punto: el total lo pone él, lo que cambió no se cobra, y pase lo que pase con la
// red, la terminal, otra caja u otra persona, una cuenta se cobra una sola vez y nada se da por cobrado sin estarlo. El servidor es de
// mentira (conexion-cobro-motor.mjs); contra el de verdad lo recorren los guiones de la entrega.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { AJUSTES, DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor, texto } from './conexion-motor.mjs'
import { cuando, dichoEn } from './conexion-orden-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
  '0905': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
}
const [DUENA, MESERO, CAJERA] = Object.keys(PINES)
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(DEL_COBRO)
})
after(() => pantalla.cerrar())

async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
  con.ponerRuta('cobrar')
  await con.traerCajas()
  await con.traerVenta()
  await con.traerPedidos()
  await con.traerOrdenes()
  return con
}
/** Sin pasar por el PIN: se recarga la página con la sesión puesta. */
async function recarga(en) {
  const con = await pantalla.abrir(en)
  con.ponerRuta('cobrar')
  await con.traerMesas()
  await con.traerCajas()
  await con.traerOrdenes()
  return con
}
/** Algo ya servido en esa cuenta, directo en el servidor. */
function consumo(cuentaId, ...platillos) {
  s('guardar-renglones', { cuentaId, agregar: platillos.map(([productoId, cantidad = 1]) => ({ productoId, cantidad, opciones: productoId === 'p-filete' ? ['o-medio'] : [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false })) })
  s('enviar-cocina', { cuentaId })
}
let serie = 0
const s = (ruta, cuerpo, pin = DUENA) => {
  const r = srv.mas(ruta, cuerpo, { ...PINES[pin], clave: `directo-${++serie}` })
  assert.ok(r.ok, JSON.stringify(r.error))
  return r.datos
}
let enCamino = 0
beforeEach(async () => {
  srv = servidorQueCobra({ ...PINES })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  consumo(cuenta, ['p-sopa', 2], ['p-filete'], ['p-refresco', 3])
  a = aparato('Caja', srv)
  const { fetch } = a
  a.fetch = (...x) => {
    enCamino++
    return fetch(...x).finally(() => enCamino--)
  }
  m = await abre(a, CAJERA)
})
// Lo que se mandó sin esperarlo (`tarjeta-en-terminal`) guarda en el aparato al volver: si llega tarde, cae en el de la prueba que sigue.
afterEach(async () => {
  m.tarjeta.ponerTerminal()
  await cuando(() => !enCamino, 'lo que seguía en camino')
  await new Promise((listo) => setImmediate(listo))
})

const TOTAL = 8350 * 2 + 31_500 + 4200 * 3
const elegido = (mas) => ({ propina: { modo: 'pct', valor: 0 }, partes: 1, modo: 'iguales', reparto: {}, ...mas })
const cobroEn = (con, n, ajuste) => con.cobroDe(con.sesion(), n, elegido(ajuste))
const tomar = (con, n, metodo = 'efectivo', ajuste = {}, recibido) => con.tomarCobro(con.sesion(), n, cobroEn(con, n, ajuste), metodo, undefined, undefined, recibido)
const cobra = async (con, n, metodo, ajuste, recibido) => {
  const queda = await con.cobrar.cobrarVivo(tomar(con, n, metodo, ajuste, recibido))
  con.soltarCobro()
  return queda
}
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)
const estado = (id = cuenta) => srv.cuentas.get(id).estado
const dicho = (con = m) => dichoEn(con.avisos())
const enTerminal = (con = m, n = 1) => con.sesion().enTerminal?.[n]?.vuelta
/** Hasta que la cuenta de esa mesa vuelva a estar como en el servidor. */
const alDia = (con = m) => con.traerOrdenes()

// ─── El total y lo que se manda ─────────────────────────────────────────────

test('en efectivo: se manda lo que falta, su propina y con cuánto pagaron, y la mesa se cierra', async () => {
  const queda = await cobra(m, 1, 'efectivo', { propina: { modo: 'pct', valor: 10 } }, 1000)
  const [{ cuerpo }] = a.mandadas('cobrar')
  assert.deepEqual(cuerpo, { cuentaId: cuenta, cajaId: 'u-1', totalCentavos: TOTAL, pagos: [{ metodo: 'efectivo', montoCentavos: TOTAL, propinaCentavos: 6080, recibidoCentavos: 100_000 }] })
  assert.equal(estado(), 'pagada')
  assert.deepEqual([queda.folio, queda.abierta, queda.falta], ['C-001', false, 0])
  assert.equal(queda.cuenta.pagos[0].cambioCentavos, 100_000 - TOTAL - 6080)
})

test('el IVA aparte y sin IVA: se cobra el total del servidor, no la suma de los renglones', async () => {
  for (const [iva, total] of [[{ puntosBase: 1600, incluido: false }, Math.round(TOTAL * 1.16)], [{ puntosBase: 0, incluido: true }, TOTAL]]) {
    srv = servidorQueCobra({ ...PINES }, { ...AJUSTES, iva })
    srv.abreCaja('Caja')
    cuenta = srv.mesas[0].cuentaId
    consumo(cuenta, ['p-sopa', 2], ['p-filete'], ['p-refresco', 3])
    a = aparato('Caja', srv)
    m = await abre(a, CAJERA)
    await cobra(m, 1)
    assert.equal(srv.entro(cuenta), total)
    assert.equal(estado(), 'pagada')
  }
})

test('si la cuenta cambió desde que se vio, se dice cuánto es ahora y no se cobra', async () => {
  const toma = tomar(m, 1)
  consumo(cuenta, ['p-refresco'])
  const e = await fallo(m.cobrar.cobrarVivo(toma))
  assert.equal(e.titulo, 'El total cambió')
  assert.match(e.detalle, /Ahora son \$650\.00/)
  assert.equal(a.mandadas('cobrar').length, 0)
  assert.equal(srv.entro(cuenta), 0)
  // Ya con el total nuevo, sí.
  m.soltarCobro()
  await cobra(m, 1)
  assert.equal(srv.entro(cuenta), TOTAL + 4200)
})

test('si cambia entre que se lee y que se cobra, el servidor no la cobra', async () => {
  const toma = tomar(m, 1)
  const leidas = a.mandadas('cuenta').length
  a.red.cobrar = { espera: cuando(() => a.mandadas('cuenta').length > leidas).then(() => consumo(cuenta, ['p-refresco'])) }
  const e = await fallo(m.cobrar.cobrarVivo(toma))
  assert.equal(e.regla, 'TOTAL_DESACTUALIZADO')
  assert.equal(srv.entro(cuenta), 0)
  assert.equal(estado(), 'confirmada')
})

test('una cuenta que ya cobró otra caja no se cobra otra vez', async () => {
  const toma = tomar(m, 1)
  s('cobrar', { cuentaId: cuenta, totalCentavos: TOTAL, pagos: [{ metodo: 'efectivo', montoCentavos: TOTAL, recibidoCentavos: TOTAL }] })
  const e = await fallo(m.cobrar.cobrarVivo(toma))
  assert.match(e.detalle, /ya se cobró/)
  assert.equal(srv.entro(cuenta), TOTAL)
})

// ─── La red ─────────────────────────────────────────────────────────────────

test('se perdió la respuesta y se aclara solo: quedó cobrado una vez, y se dice', async () => {
  a.red.cobrar = 'pierde'
  const queda = await cobra(m, 1)
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(queda.abierta, false)
  assert.equal(queda.cuenta?.folio, 'C-001', 'la cuenta se vuelve a pedir para el ticket')
})

test('no se supo si pasó: repetir es el mismo cobro, con su misma clave', async () => {
  const toma = tomar(m, 1)
  a.red = { cobrar: 'pierde', intento: 'noLlega' }
  assert.ok((await fallo(m.cobrar.cobrarVivo(toma))) instanceof m.NoSeSabe)
  a.red = {}
  const queda = await m.cobrar.cobrarVivo(toma)
  assert.equal(queda.abierta, false)
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.veces.cobrar, 1)
  const [una, dos] = a.mandadas('cobrar')
  assert.equal(dos?.clave ?? una.clave, una.clave)
})

test('no llegó: se puede repetir, y se cobra una sola vez aunque después cambie la persona', async () => {
  const toma = tomar(m, 1)
  a.red = { cobrar: 'pierde', intento: 'noLlega' }
  await fallo(m.cobrar.cobrarVivo(toma))
  a.red = {}
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  await m.cobrar.cobrarVivo(toma)
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.veces.cobrar, 1)
})

test('dos toques son un cobro', async () => {
  const toma = tomar(m, 1)
  await Promise.allSettled([m.cobrar.cobrarVivo(toma), m.cobrar.cobrarVivo(toma)])
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.veces.cobrar, 1)
})

test('recargar a la mitad no lo repite: al volver, la cuenta ya se ve cobrada', async () => {
  const toma = tomar(m, 1)
  a.red = { cobrar: 'pierde', intento: 'noLlega' }
  await fallo(m.cobrar.cobrarVivo(toma))
  a.red = {}
  const otra = await recarga(a)
  await otra.revisar?.()
  await otra.traerOrdenes()
  await otra.traerMesas()
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(otra.sesion().cuentas?.[1], undefined, 'la mesa ya no tiene cuenta')
})

test('dos cajas con la misma cuenta: la cobra una, la otra lo dice', async () => {
  srv.abreCaja('Barra', 2)
  const otro = aparato('Barra', srv)
  const n = await abre(otro, MESERO)
  const [deUna, deOtra] = [tomar(m, 1), tomar(n, 1)]
  pantalla.usar(otro)
  await n.cobrar.cobrarVivo(deOtra)
  pantalla.usar(a)
  const e = await fallo(m.cobrar.cobrarVivo(deUna))
  assert.equal(e.codigo === 'ORDEN_NO_EDITABLE' || e.regla === 'ORDEN_NO_EDITABLE', true)
  assert.equal(srv.entro(cuenta), TOTAL)
})

test('sin caja abierta no se cobra', async () => {
  srv.abiertas.length = 0
  await m.traerCajas()
  const e = await fallo(cobra(m, 1))
  assert.equal(e.regla, 'CAJA_CERRADA')
  assert.equal(srv.entro(cuenta), 0)
  assert.match(texto(m.enCobrar()), /caja/i)
})

// ─── Partes ─────────────────────────────────────────────────────────────────

test('en tres partes: se divide al cobrar la primera y entre las tres suman la cuenta', async () => {
  const como = { partes: 3, tocoPartes: true, propina: { modo: 'pct', valor: 15 } }
  for (let i = 0; i < 3; i++) {
    const c = cobroEn(m, 1, como)

    assert.deepEqual([c.sigue, c.pagadas, c.ultima], [i, i, i === 2])
    const queda = await cobra(m, 1, 'efectivo', como)
    assert.equal(queda.abierta, i < 2)
    if (i < 2) assert.equal(queda.folio, 'C-001')
  }
  assert.equal(a.mandadas('dividir-cuenta').length, 1)
  assert.equal(srv.entro(cuenta), TOTAL + Math.round(TOTAL * 0.15))
  assert.equal(estado(), 'pagada')
})

test('parejo y con el IVA aparte: las partes que se ven son las que guarda el servidor, hasta el centavo que sobra', async () => {
  for (const partes of [2, 3, 6, 7]) {
    srv = servidorQueCobra({ ...PINES }, { ...AJUSTES, iva: { puntosBase: 1600, incluido: false } })
    srv.abreCaja('Caja')
    cuenta = srv.mesas[0].cuentaId
    consumo(cuenta, ['p-sopa', 2], ['p-filete'], ['p-refresco', 3])
    a = aparato('Caja', srv)
    m = await abre(a, CAJERA)
    const como = { partes, tocoPartes: true }
    const { montos } = cobroEn(m, 1, como)
    await cobra(m, 1, 'efectivo', como)
    assert.deepEqual(srv.cuentas.get(cuenta).partes.map((p) => p.totalCentavos / 100), montos)
    // Piden algo más y lo que falta se vuelve a dividir, también igual.
    consumo(cuenta, ['p-refresco'])
    await alDia()
    while (estado() !== 'pagada') await cobra(m, 1, 'efectivo', { partes: partes + 1, tocoPartes: true })
    assert.equal(srv.entro(cuenta), Math.round((TOTAL + 4200) * 1.16))
  }
})

test('cada quien lo suyo, y lo de todos parejo', async () => {
  const [sopas, filete, refrescos] = m.lineasDe(m.sesion(), 1)
  const como = { partes: 2, modo: 'platillos', tocoPartes: true, reparto: { [`${filete.id}#0`]: 1, [`${sopas.id}#0`]: 0, [`${sopas.id}#1`]: 0, [`${refrescos.id}#0`]: 0, [`${refrescos.id}#1`]: 1 } }
  const c = cobroEn(m, 1, como)
  assert.deepEqual(c.montos, [8350 * 2 + 4200 + 2100, 31_500 + 4200 + 2100].map((x) => x / 100))
  await cobra(m, 1, 'efectivo', como)
  assert.deepEqual(srv.cuentas.get(cuenta).partes.map((p) => p.totalCentavos), [23_000, 37_800])
  await cobra(m, 1, 'transferencia', como)
  assert.deepEqual([estado(), srv.entro(cuenta)], ['pagada', TOTAL])
})

test('si la cuenta creció después de una parte, lo que falta se cobra completo', async () => {
  const como = { partes: 2, tocoPartes: true }
  await cobra(m, 1, 'efectivo', como)
  consumo(cuenta, ['p-refresco'])
  await alDia()
  const c = cobroEn(m, 1, como)
  assert.equal(c.falta * 100, TOTAL + 4200 - srv.entro(cuenta))
  while (estado() !== 'pagada') await cobra(m, 1, 'efectivo', como)
  assert.equal(srv.entro(cuenta), TOTAL + 4200)
})

test('a quien no le toca nada no se le cobra, y la cuenta se cierra', async () => {
  const [sopas, filete, refrescos] = m.lineasDe(m.sesion(), 1)
  const reparto = Object.fromEntries([[sopas, 2], [filete, 1], [refrescos, 3]].flatMap(([l, n]) => Array.from({ length: n }, (_, k) => [`${l.id}#${k}`, 0])))
  await cobra(m, 1, 'efectivo', { partes: 2, modo: 'platillos', tocoPartes: true, reparto })
  assert.deepEqual([estado(), srv.entro(cuenta)], ['pagada', TOTAL])
})

test('dejar el cambio de propina o pagar con dos formas: lo que no cierra la parte va como abono y la cuenta sigue abierta', async () => {
  const c = cobroEn(m, 1)
  const toma = m.tomarCobro(m.sesion(), 1, { ...c, aPagar: 300, suConsumo: 300, ultima: false }, 'transferencia')
  const queda = await m.cobrar.cobrarVivo(toma)
  m.soltarCobro()
  const [{ cuerpo }] = a.mandadas('cobrar')
  assert.deepEqual([cuerpo.abono, cuerpo.totalCentavos, cuerpo.pagos[0].montoCentavos], [true, TOTAL, 30_000])
  assert.deepEqual([queda.abierta, queda.falta], [true, (TOTAL - 30_000) / 100])
  await cobra(m, 1, 'efectivo')
  assert.deepEqual([estado(), srv.entro(cuenta)], ['pagada', TOTAL])
})

// ─── La tarjeta ─────────────────────────────────────────────────────────────

const pasa = async (con = m, n = 1, ajuste) => {
  await con.tarjeta.pasarTarjeta(tomar(con, n, 'tarjeta', ajuste))
  const { id } = con.sesion().enTerminal[n].vuelta.trabajo
  con.tarjeta.verTarjeta(id) // Está en pantalla, como en Cobrar.
  return id
}

test('la tarjeta: se revisa la cuenta, se pasa, alguien dice «Ya pasó» y entonces se anota', async () => {
  const id = await pasa(m, 1, { propina: { modo: 'pct', valor: 10 } })
  assert.equal(enTerminal().fase, 'recibido')
  assert.equal(srv.entro(cuenta), 0, 'nada se da por cobrado todavía')
  assert.match(m.diceTarjeta(enTerminal()).titulo, /Pasa la tarjeta por \$668\.80/)
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fase === 'listo')
  const queda = m.tarjeta.tomarAnotado(id)
  assert.equal(queda.folio, 'C-001')
  const [{ cuerpo, clave }] = a.mandadas('cobrar')
  assert.equal(clave, id)
  assert.equal(cuerpo.pagos[0].referencia, m.tarjeta.referenciaDe(id))
  assert.equal(srv.entro(cuenta), TOTAL + 6080)
  assert.equal(enTerminal(), undefined)
  assert.equal(a.local.has('morphiqpos-en-terminal'), false)
})

test('si la cuenta cambió, la terminal ni se entera', async () => {
  const toma = tomar(m, 1, 'tarjeta')
  consumo(cuenta, ['p-refresco'])
  const e = await fallo(m.tarjeta.pasarTarjeta(toma))
  assert.equal(e.titulo, 'El total cambió')
  assert.equal(enTerminal(), undefined)
})

test('pasó y se perdió la respuesta: se anota una sola vez', async () => {
  const id = await pasa()
  a.red = { cobrar: 'pierde', intento: 'noLlega' }
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fallo === 'sinAnotar')
  assert.match(m.diceTarjeta(enTerminal()).titulo, /falta anotar/)
  assert.equal(m.yaCobro(enTerminal()), true, 'ya no se ofrece pasarla otra vez')
  a.red = {}
  m.tarjeta.otraVez(1)
  await cuando(() => enTerminal()?.fase === 'listo')
  assert.equal(m.tarjeta.tomarAnotado(id).abierta, false)
  assert.equal(srv.veces.cobrar, 1)
  assert.equal(srv.entro(cuenta), TOTAL)
})

test('mientras no se sabe si pasó, no sale otra de esa cuenta', async () => {
  const id = await pasa()
  await m.tarjeta.pasarTarjeta(tomar(m, 1, 'tarjeta'))
  assert.equal(enTerminal().trabajo.id, id)
  assert.equal(Object.keys(m.sesion().enTerminal).length, 1)
})

test('recargar con la tarjeta en la terminal: sigue pendiente, y al decir que pasó se anota con la misma clave', async () => {
  const id = await pasa()
  const otra = await recarga(a)
  assert.equal(enTerminal(otra).trabajo.id, id)
  assert.match(otra.diceTarjeta(enTerminal(otra)).titulo, /Pasa la tarjeta/)
  otra.tarjeta.yaPaso(1)
  await cuando(() => srv.entro(cuenta) === TOTAL)
  assert.equal(a.mandadas('cobrar')[0].clave, id)
})

/** Recargar en Cobrar con el reloj detenido: lo que contesta el servidor es idéntico a lo que la pestaña recordaba, y con eso no se pone nada. */
async function recargaIgual(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  await m.traerMesas()
  globalThis.location = { pathname: '/morphiqpos/cobrar' }
  return pantalla.abrir(a).finally(() => delete globalThis.location)
}

test('recargar y que el servidor conteste lo mismo que ya se recordaba: la tarjeta que se quedó en la terminal se ve sin que llegue nada más', async (t) => {
  const id = await pasa()
  const otra = await recargaIgual(t)
  const leidas = a.mandadas('cuenta').length
  assert.equal(enTerminal(otra)?.trabajo.id, id, 'desde el primer cuadro')
  assert.match(texto(otra.enCobrar()), /Pasa la tarjeta por/)
  const antes = otra.sesion()
  await otra.traerMesas()
  await pantalla.quieta()
  assert.equal(otra.sesion(), antes, 'lo que contestó no movió nada')
  assert.equal(a.mandadas('cuenta').length, leidas, 'y empezar no pide la cuenta: de eso se encarga el vigía')
})

test('entra otra persona y las mesas no llegan: la tarjeta que se quedó en la terminal ya se ve', async () => {
  const id = await pasa()
  m.salir()
  m.cerrar()
  a.red = { mesas: 'noLlega', caja: 'noLlega' }
  assert.equal((await m.puerta.probarPin(DUENA)).persona.id, 'd')
  assert.equal(enTerminal()?.trabajo.id, id)
  a.red = {}
  await m.traerMesas()
  assert.equal(enTerminal().trabajo.id, id)
})

test('en otra pestaña entró alguien más: aquí la tarjeta que está en la terminal no deja de verse', async () => {
  const id = await pasa()
  const vistas = new Set()
  const deja = m.alCambiarSesion(() => vistas.add(enTerminal()?.trabajo.id))
  a.sesion = PINES[DUENA]
  const para = m.arrancarMotor()
  await cuando(() => m.personaActual().id === 'd')
  await pantalla.quieta()
  para()
  deja()
  assert.deepEqual([...vistas], [id])
})

test('una cuenta, una tarjeta a la vez: se ve en la mesa donde está su cuenta, y no sale otra', async () => {
  const toma = tomar(m, 1, 'tarjeta')
  const id = await pasa()
  srv.mesas[0].cuentaId = null
  srv.mesas[2].cuentaId = cuenta
  await m.traerMesas()
  assert.deepEqual([enTerminal(m, 1), enTerminal(m, 3)?.trabajo.id], [undefined, id])
  await m.tarjeta.pasarTarjeta(toma)
  assert.deepEqual(JSON.parse(a.local.get('morphiqpos-en-terminal')).map((g) => g.id), [id])
  assert.equal(a.mandadas('tarjeta-en-terminal').length, 1)
})

test('rechazada: la misma cuenta se puede volver a pasar', async () => {
  m.tarjeta.ponerTerminal((_c, r) => (r.recibido(), r.fallo('rechazada'), () => undefined))
  const primera = await pasa()
  m.tarjeta.ponerTerminal()
  const segunda = await pasa()
  assert.notEqual(segunda, primera)
  assert.equal(enTerminal().fase, 'recibido')
})

test('ya pasó y se recargó antes de anotarse: al volver se anota solo y se avisa', async () => {
  const id = await pasa()
  a.red = { cobrar: 'noLlega' }
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fallo === 'sinAnotar')
  a.red = {}
  const otra = await recarga(a)
  assert.equal(enTerminal(otra)?.fallo, 'sinAnotar')
  await otra.tarjeta.anotarLoAprobado()
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.veces.cobrar, 1)
  assert.equal(enTerminal(otra), undefined)
  assert.match(dicho(otra), /mesa 1/i)
  assert.equal(a.mandadas('cobrar').at(-1).clave, id)
})

test('ya pasó y otra persona entró: no se manda solo con la sesión de otro, pero cualquiera puede tocar «Anotarlo otra vez»', async () => {
  await pasa()
  a.red = { cobrar: 'noLlega' }
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fallo === 'sinAnotar')
  a.red = {}
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  await m.tarjeta.anotarLoAprobado()
  assert.equal(srv.entro(cuenta), 0)
  m.tarjeta.otraVez(1)
  await cuando(() => srv.entro(cuenta) === TOTAL)
})

test('«No pasó» queda firmado, y si el banco dice después que sí, no se abona: queda por aclarar', async () => {
  let r
  m.tarjeta.ponerTerminal((_c, responde) => {
    r = responde
    responde.recibido()
    return () => undefined
  })
  const id = await pasa()
  await m.tarjeta.dijoQueNoPaso(1)
  assert.deepEqual(srv.noPasaron, [m.tarjeta.referenciaDe(id)])
  assert.equal(enTerminal(), undefined)
  // Y se cobra en efectivo.
  m.soltarCobro()
  await cobra(m, 1)
  r.listo()
  await cuando(() => srv.sinAplicar.length === 1)
  await cuando(() => /por aclarar/.test(dicho()))
  assert.equal(srv.entro(cuenta), TOTAL, 'se cobró una sola vez')
})

test('decir «No pasó» sin conexión no la suelta', async () => {
  const id = await pasa()
  a.red = { 'tarjeta-no-paso': 'noLlega' }
  await fallo(m.tarjeta.dijoQueNoPaso(1))
  assert.equal(enTerminal().trabajo.id, id)
  a.red = {}
  await m.tarjeta.dijoQueNoPaso(1)
  assert.equal(enTerminal(), undefined)
  assert.equal(srv.noPasaron.length, 1)
})

test('pidieron algo más mientras pasaba la tarjeta: lo cobrado entra a la cuenta y se ve lo que falta', async () => {
  const id = await pasa()
  consumo(cuenta, ['p-refresco'])
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fase === 'listo')
  const queda = m.tarjeta.tomarAnotado(id)
  assert.deepEqual([queda.abierta, queda.falta], [true, 42])
  assert.deepEqual([srv.entro(cuenta), srv.veces.cobrar], [TOTAL, 1])
  assert.equal(srv.sinAplicar.length, 1, 'el primer intento quedó escrito')
})

test('quitaron algo mientras pasaba la tarjeta: no se decide solo, queda por aclarar y no se vuelve a pasar', async () => {
  await pasa()
  const r = srv.vivos(cuenta).find((x) => x.productoId === 'p-refresco')
  s('cancelar-renglon', { cuentaId: cuenta, lineaId: r.id, motivo: 'Ya no lo quiso' })
  m.tarjeta.yaPaso(1)
  await cuando(() => enTerminal()?.fallo === 'porAclarar')
  assert.equal(srv.entro(cuenta), 0)
  assert.match(m.diceTarjeta(enTerminal()).titulo, /no entró a la cuenta/)
  m.tarjeta.dejarPorAclarar(1)
  assert.equal(enTerminal(), undefined)
})

test('otra caja la cobró mientras pasaba la tarjeta: no se cobra dos veces, queda por aclarar y se avisa', async () => {
  await pasa()
  s('cobrar', { cuentaId: cuenta, totalCentavos: TOTAL, pagos: [{ metodo: 'efectivo', montoCentavos: TOTAL, recibidoCentavos: TOTAL }] })
  m.tarjeta.yaPaso(1)
  await cuando(() => /por aclarar/.test(dicho()))
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.sinAplicar.length, 1)
  assert.equal(enTerminal(), undefined)
})

test('rechazada: no se cobró nada y se puede cobrar de otra forma', async () => {
  m.tarjeta.ponerTerminal((_c, r) => {
    r.recibido()
    r.fallo('rechazada')
    return () => undefined
  })
  await pasa()
  assert.equal(enTerminal().fallo, 'rechazada')
  m.soltarCobro()
  await cobra(m, 1)
  assert.equal(srv.entro(cuenta), TOTAL)
})

/** Las dos páginas de este aparato, y cómo se entera cada una de lo que guardó la otra (el navegador no le avisa a la que escribe). */
async function dosPestanas() {
  const oyen = [[], []]
  let cual = 0
  window.addEventListener = (que, f) => void (que === 'storage' && oyen[cual].push(f))
  const una = await recarga(a)
  cual = 1
  const otra = await recarga(a)
  const CLAVE = 'morphiqpos-en-terminal'
  const guardado = () => JSON.parse(a.local.get(CLAVE) ?? '[]').map((g) => g.id)
  const conAviso = async (hace, quien) => {
    const oldValue = a.local.get(CLAVE) ?? null
    const r = await hace()
    for (const f of oyen[quien]) f({ key: CLAVE, oldValue, newValue: a.local.get(CLAVE) ?? null })
    return r
  }
  return { una, otra, guardado, conAviso }
}

test('dos pestañas de la misma caja: de una cuenta sale una sola tarjeta, aunque la otra no se haya enterado', async () => {
  const { una, otra, guardado } = await dosPestanas()
  const id = await pasa(una)
  await otra.tarjeta.pasarTarjeta(tomar(otra, 1, 'tarjeta'))
  assert.equal(enTerminal(otra).trabajo.id, id, 'en la otra se ve la misma')
  assert.deepEqual(guardado(), [id])
})

test('las dos la mandan a la vez: la que llega después no sale a la terminal, y lo dice', async () => {
  const { una, otra, guardado } = await dosPestanas()
  const [x, y] = await Promise.allSettled([una, otra].map((con) => con.tarjeta.pasarTarjeta(tomar(con, 1, 'tarjeta'))))
  const no = [x, y].filter((r) => r.status === 'rejected')
  assert.equal(no.length, 1)
  assert.equal(no[0].reason.titulo, 'No se mandó a la terminal')
  assert.equal(guardado().length, 1)
  assert.equal(enTerminal(una).trabajo.id, enTerminal(otra).trabajo.id)
})

test('lo que una pestaña tiene en la terminal no lo borra la otra: al recargar sigue pendiente', async () => {
  const { una, otra, guardado } = await dosPestanas()
  const id = await pasa(una)
  otra.elegirMesa(2)
  const segunda = srv.mesas[1].cuentaId
  consumo(segunda, ['p-sopa'])
  await otra.traerMesas()
  await otra.traerOrdenes()
  await otra.cobrar.alDia(2)
  const suya = await pasa(otra, 2)
  assert.deepEqual(guardado().sort(), [id, suya].sort())
  otra.tarjeta.yaPaso(2)
  await cuando(() => estado(segunda) === 'pagada' && guardado().length === 1)
  assert.deepEqual(guardado(), [id])
  assert.equal(enTerminal(await recarga(a)).trabajo.id, id)
})

test('la que se resuelve en una pestaña se suelta en la otra, y ninguna la cobra dos veces', async () => {
  const { una, otra, guardado, conAviso } = await dosPestanas()
  await conAviso(() => pasa(una), 1)
  assert.equal(enTerminal(otra).fase, 'recibido', 'la otra ya sabe que esa cuenta tiene una tarjeta')
  await conAviso(async () => {
    otra.tarjeta.yaPaso(1)
    await cuando(() => estado() === 'pagada')
    await cuando(() => guardado().length === 0)
  }, 0)
  assert.equal(enTerminal(una), undefined)
  una.tarjeta.yaPaso(1)
  assert.equal(srv.entro(cuenta), TOTAL)
  assert.equal(srv.sinAplicar.length, 0)
})

test('lo guardado a medias no detiene a la pantalla: lo que se puede anotar sigue pendiente, y lo que no, se dice', async () => {
  const id = await pasa()
  const [bueno] = JSON.parse(a.local.get('morphiqpos-en-terminal'))
  a.local.set('morphiqpos-en-terminal', JSON.stringify([{ ...bueno, cobro: undefined }]))
  let con = await recarga(a)
  assert.deepEqual([enTerminal(con).trabajo.id, enTerminal(con).trabajo.monto], [id, TOTAL / 100])
  for (const malo of ['{{{', 'null', '[null, 3]', JSON.stringify([{ ...bueno, cuerpo: { cuentaId: cuenta } }])]) {
    a.local.set('morphiqpos-en-terminal', malo)
    con = await recarga(a)
    assert.equal(enTerminal(con), undefined)
    assert.match(dicho(con), /Revisa la terminal/)
    assert.equal(a.local.has('morphiqpos-en-terminal'), false, 'se dice una vez')
  }
})

// ─── La que quedó pendiente siempre tiene salida ────────────────────────────

/** La caja se apagó y se abre otra vez: entra con su PIN, sin lo que recordaba la pestaña. */
async function paginaNueva() {
  a.deLaPestana.clear()
  a.sesion = null
  return abre(a, CAJERA)
}
/** Otra caja cobra esa cuenta en efectivo. */
function cobraOtraCaja(id) {
  const { faltaCentavos } = srv.ver(id)
  s('cobrar', { cuentaId: id, totalCentavos: faltaCentavos, pagos: [{ metodo: 'efectivo', montoCentavos: faltaCentavos, recibidoCentavos: faltaCentavos }] })
}

test('se abrió la caja otra vez y esa cuenta ya la cobró otra: se dice si pasó, y a quien se sentó después se le cobra', async () => {
  await pasa()
  cobraOtraCaja(cuenta)
  const nueva = srv.abrirCuenta({ mesas: [1] })
  srv.mesas[0].cuentaId = nueva
  consumo(nueva, ['p-sopa'])
  const con = await paginaNueva()
  assert.match(texto(con.enCobrar()), /Consumo \$608\.00 [^]*Pasa la tarjeta por \$608\.00/)
  assert.deepEqual(con.sesion().enTerminal[1].toma.s.comandas[1], [], 'lo que pidió la otra gente no se enseña aquí')
  await con.tarjeta.dijoQueNoPaso(1)
  await con.traerOrdenes()
  await pasa(con)
  con.tarjeta.yaPaso(1)
  await cuando(() => estado(nueva) === 'pagada')
  assert.deepEqual([srv.entro(cuenta), srv.entro(nueva)], [TOTAL, 8350])
})

test('se abrió la caja otra vez y la cuenta tarda en llegar: Cobrar ya la enseña', async () => {
  await pasa()
  a.red = { cuenta: 'noLlega' }
  const con = await paginaNueva()
  assert.equal(con.sesion().cuentas?.[1]?.de, undefined, 'la cuenta no ha llegado')
  assert.match(texto(con.enCobrar()), /Pasa la tarjeta por \$608\.00/)
})

test('la cuenta de esa tarjeta no es de este negocio: «No pasó» la suelta, y esa mesa se puede cobrar', async () => {
  await pasa()
  const [suya] = JSON.parse(a.local.get('morphiqpos-en-terminal'))
  a.local.set('morphiqpos-en-terminal', JSON.stringify([{ ...suya, aviso: undefined, cuerpo: { ...suya.cuerpo, cuentaId: 'de-otro-negocio' } }]))
  const con = await paginaNueva()
  await con.tarjeta.dijoQueNoPaso(1)
  assert.equal(a.local.has('morphiqpos-en-terminal'), false)
  await pasa(con)
  con.tarjeta.yaPaso(1)
  await cuando(() => srv.entro(cuenta) === TOTAL)
})

test('una bolsa que ya cobró otra caja, y aquí se recargó: se puede decir si pasó, y después se va', async () => {
  const id = srv.abrirCuenta({ paraLlevar: { numero: 7, nombre: 'Rosa Prueba', telefono: null, prometida: null } })
  consumo(id, ['p-sopa'])
  await m.traerPedidos()
  await m.traerOrdenes()
  const n = Number(Object.entries(m.sesion().cuentas).find(([, v]) => v.de.id === id)[0])
  m.elegirMesa(n)
  await pasa(m, n)
  cobraOtraCaja(id)
  srv.cuentas.get(id).paraLlevar = null // Ya no está en la repisa.
  const con = await recarga(a)
  const esta = () => con.sesion().mesas.some((x) => x.n === n)
  await con.traerPedidos()
  con.elegirMesa(n)
  assert.match(texto(con.enCobrar()), /Pasa la tarjeta por \$83\.50/)
  await con.tarjeta.dijoQueNoPaso(n)
  await con.traerPedidos()
  assert.deepEqual([esta(), a.local.has('morphiqpos-en-terminal')], [false, false])
})

test('lo que se guarda en el aparato no lleva nombres ni teléfonos', async () => {
  const id = srv.abrirCuenta({ paraLlevar: { numero: 7, nombre: 'Rosa Prueba', telefono: '5550000000', prometida: null } })
  consumo(id, ['p-sopa'])
  await m.traerPedidos()
  await m.traerOrdenes()
  const n = Number(Object.entries(m.sesion().cuentas).find(([, v]) => v.de.id === id)[0])
  await pasa(m, n)
  const guardado = [...a.local.values(), ...a.deLaPestana.values()].join(' ')
  assert.match(a.local.get('morphiqpos-en-terminal'), new RegExp(id))
  assert.doesNotMatch(a.local.get('morphiqpos-en-terminal'), /Rosa|5550000000/)
  assert.ok(guardado)
})

// ─── Antes y después ────────────────────────────────────────────────────────

test('con algo sin mandar se pregunta: «Mandarlo y cobrar» lo manda todo, «Quitarlo» lo quita', async () => {
  for (const [hacer, entra] of [['mandarParaCobrar', TOTAL + 4200 + 9500], ['quitarParaCobrar', TOTAL]]) {
    if (hacer === 'quitarParaCobrar') {
      srv = servidorQueCobra({ ...PINES })
      srv.abreCaja('Caja')
      cuenta = srv.mesas[0].cuentaId
      consumo(cuenta, ['p-sopa', 2], ['p-filete'], ['p-refresco', 3])
      a = aparato('Caja', srv)
      m = await abre(a, CAJERA)
    }
    m.agregar(1, 'p-refresco', {})
    m.agregar(1, 'p-mezcal', {})
    m.marcarDespues(1, m.lineasDe(m.sesion(), 1).at(-1).id, true)
    await cuando(() => !m.hayPorGuardar())
    const faltan = m.porMandar(m.sesion(), 1, cobroEn(m, 1)).map((l) => l.id)
    assert.equal(faltan.length, 2)
    m[hacer](1, faltan)
    await cuando(() => !m.hayPorGuardar())
    await alDia()
    assert.equal(m.porMandar(m.sesion(), 1, cobroEn(m, 1)).length, 0)
    await cobra(m, 1)
    assert.equal(srv.entro(cuenta), entra)
  }
})

test('una bolsa se cobra igual, y lo nuevo sale a cocina con el cobro', async () => {
  const id = srv.abrirCuenta({ paraLlevar: { numero: 7, nombre: 'Rosa Prueba', telefono: null, prometida: null } })
  s('guardar-renglones', { cuentaId: id, agregar: [{ productoId: 'p-sopa', cantidad: 1, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: true }] })
  await m.traerPedidos()
  await m.traerOrdenes()
  const n = Number(Object.entries(m.sesion().cuentas).find(([, v]) => v.de.id === id)[0])
  const faltan = m.porMandar(m.sesion(), n, cobroEn(m, n)).map((l) => l.id)
  if (faltan.length) m.mandarParaCobrar(n, faltan)
  await cuando(() => !m.hayPorGuardar())
  const queda = await cobra(m, n)
  assert.deepEqual([estado(id), srv.entro(id), queda.abierta], ['pagada', 8350, false])
  assert.ok(srv.vivos(id).every((r) => r.enviado))
})

test('el ticket dice lo que cobró el servidor', async () => {
  const queda = await cobra(m, 1, 'efectivo', { propina: { modo: 'pct', valor: 10 } }, 1000)
  const t = m.ticketDelCobro(queda.cuenta, { mesa: 1, mesero: 'Memo', fecha: 'hoy' })
  assert.deepEqual([t.folio, t.total, t.propina, t.cambio], ['C-001', (TOTAL + 6080) / 100, 60.8, (100_000 - TOTAL - 6080) / 100])
})

test('regresar un pago en efectivo de esta caja es de un toque; con todo cobrado se cancela, con gerencia y motivo', async () => {
  const como = { partes: 2, tocoPartes: true }
  const { cuenta: con } = await cobra(m, 1, 'efectivo', como)
  const pago = con.pagos[0]
  assert.equal(pago.sePuedeQuitar, 'toque')
  await m.devolverPago({ cuentaId: cuenta, pagoId: pago.id }, 'los $304.00 en efectivo')
  assert.deepEqual([estado(), srv.entro(cuenta)], ['confirmada', 0])
  await alDia()
  while (estado() !== 'pagada') await cobra(m, 1, 'efectivo', como)
  const e = await fallo(m.cancelarCobro({ cuentaId: cuenta, motivo: 'Se cobró doble' }, 'la mesa 1'))
  assert.equal(e.regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(DUENA, () => m.cancelarCobro({ cuentaId: cuenta, motivo: 'Se cobró doble' }, 'la mesa 1'))
  assert.deepEqual([estado(), srv.entro(cuenta)], ['reembolsada', 0])
})

// ─── Tocar antes de que llegue la cuenta: su total ya se ve, porque viene con las mesas ───
/** Cobrar recién abierto en la mesa 1, con la cuenta todavía en camino. */
async function sinSuCuenta(dice = TOTAL) {
  const aqui = aparato('Pronto', srv)
  aqui.red = { cuenta: 'noLlega' }
  const con = await pantalla.abrir(aqui)
  con.entrar((await con.puerta.probarPin(CAJERA)).persona)
  con.asentar()
  con.ponerRuta('cobrar')
  for (const trae of [con.traerMesas, con.traerCajas, con.traerVenta]) await trae()
  con.elegirMesa(1)
  assert.equal(con.sesion().cuentas?.[1], undefined, 'la cuenta no ha llegado')
  assert.equal(cobroEn(con, 1).aPagar, dice / 100, 'el botón ya dice cuánto')
  aqui.red = {}
  return con
}
test('un toque a «Cobrar» antes de que llegue la cuenta cobra lo que decía el botón', async () => {
  srv.abreCaja('Pronto', 2)
  const con = await sinSuCuenta()
  await cobra(con, 1, 'efectivo', { propina: { modo: 'pct', valor: 10 } }, 1000)
  assert.deepEqual([srv.entro(cuenta), estado()], [TOTAL + 6080, 'pagada'])
})
test('con tarjeta, ese toque la manda a la terminal: no se queda callado', async () => {
  srv.abreCaja('Pronto', 2)
  const con = await sinSuCuenta()
  await pasa(con, 1)
  assert.equal(enTerminal(con).fase, 'recibido')
  con.tarjeta.yaPaso(1)
  await cuando(() => estado() === 'pagada')
  assert.equal(srv.entro(cuenta), TOTAL)
  con.tarjeta.ponerTerminal()
})
test('si entretanto la cuenta cambió, se dice y no se cobra', async () => {
  srv.abreCaja('Pronto', 2)
  const con = await sinSuCuenta()
  const [efectivo, tarjeta] = [tomar(con, 1), tomar(con, 1, 'tarjeta')]
  consumo(cuenta, ['p-refresco'])
  for (const no of [await fallo(con.cobrar.cobrarVivo(efectivo)), await fallo(con.tarjeta.pasarTarjeta(tarjeta))]) assert.equal(no.titulo, 'El total cambió')
  assert.deepEqual([srv.entro(cuenta), enTerminal(con)], [0, undefined])
})
test('si ya venía dividida desde otra caja, no se cobra media cuenta con el botón diciendo la entera', async () => {
  srv.abreCaja('Pronto', 2)
  s('dividir-cuenta', { cuentaId: cuenta, personas: 2 })
  const con = await sinSuCuenta()
  assert.equal((await fallo(con.cobrar.cobrarVivo(tomar(con, 1)))).titulo, 'El total cambió')
  assert.equal(srv.entro(cuenta), 0)
})
test('si trae algo que nadie mandó a cocina, tampoco: primero se decide', async () => {
  srv.abreCaja('Pronto', 2)
  s('guardar-renglones', { cuentaId: cuenta, agregar: [{ productoId: 'p-refresco', cantidad: 1, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
  const con = await sinSuCuenta(TOTAL + 4200)
  const [efectivo, tarjeta] = [tomar(con, 1), tomar(con, 1, 'tarjeta')]
  for (const no of [await fallo(con.cobrar.cobrarVivo(efectivo)), await fallo(con.tarjeta.pasarTarjeta(tarjeta))]) assert.match(no.detalle, /nadie mandó a cocina/)
  assert.deepEqual([srv.entro(cuenta), enTerminal(con)], [0, undefined])
})
test('mientras no llegan los ajustes del negocio no se cobra con los de fábrica; al llegar sale su propina, no otra', async () => {
  srv = servidorQueCobra({ ...PINES }, { ...AJUSTES, propina: { ...AJUSTES.propina, puesta: 15 } })
  srv.abreCaja('Nueva')
  consumo(srv.mesas[0].cuentaId, ['p-filete'])
  const con = await pantalla.abrir(aparato('Nueva', srv))
  con.entrar((await con.puerta.probarPin(CAJERA)).persona)
  con.asentar()
  con.ponerRuta('cobrar')
  await con.traerMesas()
  await con.traerCajas()
  await con.traerOrdenes()
  con.elegirMesa(1)
  assert.match(texto(con.enCobrar()), /Esperando al servidor/)
  await con.traerVenta()
  assert.match(texto(con.enCobrar()), /propina \$47\.25/)
})

test('la pantalla se dibuja con lo del servidor, y dice cómo se paga con tarjeta', async () => {
  m.elegirMesa(1)
  const html = texto(m.enCobrar())
  assert.match(html, /608\.00/)
  await pasa()
  assert.match(texto(m.enCobrar()), /Ya pasó/)
})

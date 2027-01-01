// Mesas, Orden y Cocina a la vez, en un aparato y en dos: cada comanda es una sola de principio a fin (no aparece ni suena dos veces), se
// pregunta por cocina una vez por vuelta, y lo que se quitó por error regresa. Servidor de mentira: conexion-orden-motor.mjs.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando, DE_LA_ORDEN, dichoEn, servidorConCuentas } from './conexion-orden-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' }, '0904': { id: 'k', quien: 'Kike Prueba', rol: 'cocina' } }
const [DUENA, MESERO, COCINA] = Object.keys(PINES)
let pantalla, srv, a, m, cuenta, vio
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(`${DE_LA_ORDEN}
    export { arrancarAvisosDeCocina } from '~/site/cocina-avisa'
    export { faseDeComanda } from '~/data/cocina'
    export { regresable } from '~/site/sesion'`)
})
after(() => pantalla.cerrar())

/** Todo lo que fue enseñando la pantalla: qué comandas aparecieron y por qué fases pasó cada una. */
function mirar(con) {
  const fases = new Map()
  const juntas = []
  con.alCambiarSesion(() => {
    const { cocina } = con.sesion()
    juntas.push(cocina.map((c) => c.id))
    for (const c of cocina) {
      const suyas = fases.get(c.id) ?? []
      const fase = c.servida ? 'servida' : con.faseDeComanda(c)
      if (suyas.at(-1) !== fase) fases.set(c.id, [...suyas, fase])
    }
  })
  return { fases, juntas }
}
async function abre(en, pin, ruta = 'orden') {
  const con = await pantalla.abrir(en)
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
  con.ponerRuta(ruta)
  if (persona.rol !== 'cocina') await con.traerMesas()
  await vuelta(con)
  return con
}
/** Lo que pide el vigía en cada vuelta. */
const vuelta = async (con = m) => {
  await con.traerCocina().catch(() => undefined)
  await con.traerOrdenes()
}
beforeEach(async () => {
  srv = servidorConCuentas({ ...PINES })
  a = aparato('Tableta', srv)
  m = await abre(a, MESERO)
  cuenta = srv.mesas[0].cuentaId
  vio = mirar(m)
})

const lineas = (con = m, n = 1) => con.lineasDe(con.sesion(), n)
const rondas = (con = m, n = 1) => con.rondasDe(con.sesion(), n)
const guardado = (con = m) => cuando(() => !con.hayPorGuardar(), 'guardarlo todo')
const asienta = () => new Promise((listo) => setTimeout(listo, 25))
const dicho = (con = m) => dichoEn(con.avisos())
const conOtro = async (pin, ruta, hacer) => {
  const otro = aparato('La otra', srv)
  const n = await abre(otro, pin, ruta)
  try {
    return await hacer(n, otro)
  } finally {
    pantalla.usar(a)
  }
}
/** Pide y manda; devuelve el id con que se ve la comanda desde que se tocó «Enviar». */
const manda = async (que = [['p-sopa', 1]], n = 1) => {
  for (const [p, cuantos] of que) m.agregar(n, p, {}, cuantos)
  const { id } = m.enviarACocina(n)
  await guardado()
  await asienta()
  return id
}
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)

// ─── Un solo dueño ──────────────────────────────────────────────────────────

test('la que se manda es una sola de principio a fin: mismo id, una vez cada fase', async () => {
  const id = await manda()
  await vuelta()
  srv.cocinar(cuenta, 1, 'en_preparacion')
  await vuelta()
  srv.cocinar(cuenta, 1, 'listo')
  await vuelta()
  await vuelta()
  assert.deepEqual([...vio.fases], [[id, ['enviando', 'recibido', 'encurso', 'listo']]])
  assert.ok(vio.juntas.every((ids) => new Set(ids).size === ids.length && ids.length <= 1), 'nunca hay dos a la vez')
  assert.deepEqual(lineas().map((l) => l.ronda), [id])
})

test('al mandar se pregunta por cocina sin esperar a la siguiente vuelta, y ya es la del servidor', async () => {
  await manda()
  await cuando(() => rondas()[0].piezas[0].id.startsWith('pl-'))
  assert.equal(rondas()[0].cuenta, cuenta)
  assert.equal(rondas()[0].propia, true)
})

test('cocina la trae antes de saber que llegó: no salen dos', async () => {
  let suelta
  a.red.cuenta = { espera: new Promise((listo) => (suelta = listo)) }
  m.agregar(1, 'p-sopa', {})
  const { id } = m.enviarACocina(1)
  await cuando(() => srv.cuentas.get(cuenta).rondas === 1)
  await m.traerCocina()
  await asienta()
  assert.deepEqual(m.sesion().cocina.map((c) => c.id), [id])
  suelta()
  a.red = {}
  await guardado()
  await vuelta()
  assert.deepEqual(m.sesion().cocina.map((c) => c.id), [id])
  assert.deepEqual([...vio.fases.keys()], [id])
})

test('se perdió la respuesta y cocina ya la tiene: sigue siendo la misma al reintentar', async () => {
  m.agregar(1, 'p-sopa', {})
  await guardado()
  a.red = { 'enviar-cocina': 'pierde', intento: 'noLlega' }
  const { id } = m.enviarACocina(1)
  await cuando(() => rondas().at(-1).envio?.fase === 'fallo')
  await m.traerCocina()
  assert.deepEqual(m.sesion().cocina.map((c) => c.id), [id])
  a.red = {}
  m.reintentarEnvio(id)
  await guardado()
  await vuelta()
  assert.deepEqual([...vio.fases.keys()], [id])
  assert.equal(srv.cuentas.get(cuenta).rondas, 1)
})

test('la de otro aparato aparece una vez, y sus platillos son los de la cuenta', async () => {
  await conOtro(DUENA, 'orden', async (n) => {
    n.agregar(1, 'p-sopa', {}, 2)
    n.enviarACocina(1)
    await guardado(n)
  })
  await m.traerOrdenes()
  assert.equal(rondas().length, 1, 'la cuenta llegó antes que cocina: ya se ve en curso, no servida')
  await vuelta()
  const [c] = rondas()
  assert.equal(vio.fases.size, 1)
  assert.deepEqual(lineas().map((l) => l.ronda), [c.id])
  srv.cocinar(cuenta, 1, 'listo')
  await vuelta()
  assert.deepEqual(rondas()[0].piezas.map((p) => [p.linea, p.hecha]), [[lineas()[0].id, true]])
})

test('una sola petición de cocina por vuelta, en Orden y en Para llevar', async () => {
  await manda()
  for (const ruta of ['orden', 'para-llevar']) {
    m.ponerRuta(ruta)
    await asienta()
    srv.llego.length = 0
    const para = m.arrancarMotor()
    await cuando(() => a.mandadas('mesas').length > 0 && a.mandadas(ruta === 'orden' ? 'cuenta' : 'para-llevar').length > 0)
    await asienta()
    para()
    assert.equal(a.mandadas('cocina').length, a.mandadas('mesas').length, ruta)
  }
})

test('un toque en Cocina se ve al instante en la comanda de la mesa del mismo aparato', async () => {
  a = aparato('Mostrador', srv)
  m = await abre(a, DUENA)
  vio = mirar(m)
  const id = await manda([['p-sopa', 1], ['p-refresco', 1]])
  a.red['mover-platillos'] = 'noLlega'
  const [sopa, refresco] = rondas()[0].piezas
  m.alternarPieza(id, sopa.id)
  assert.deepEqual(rondas()[0].piezas.map((p) => p.hecha), [true, false])
  assert.deepEqual(m.sesion().mesas.find((x) => x.n === 1).cocina, { ...m.sesion().mesas.find((x) => x.n === 1).cocina, ronda: id, hechas: 1, total: 2 })
  assert.deepEqual(rondas()[0].piezas.map((p) => p.linea), lineas().map((l) => l.id), 'la palomita va en su línea')
  m.alternarPieza(id, refresco.id)
  m.sacarComanda(id)
  assert.ok(rondas()[0].salio)
  m.servirComanda(id)
  assert.equal(rondas().length, 0, 'ya está en la mesa')
  a.red = {}
  await m.mandarToques()
  await vuelta()
  assert.equal(srv.vivos(cuenta).every((r) => r.estado === 'entregado'), true)
  assert.deepEqual([...vio.fases.keys()], [id])
})

test('la que no llevaba nada para cocina se da por servida', async () => {
  srv.sinCocina.add('p-refresco')
  const id = await manda([['p-refresco', 1]])
  await vuelta()
  assert.equal(rondas().length, 0)
  assert.ok(m.sesion().cocina.find((c) => c.id === id)?.servida)
  assert.deepEqual(m.sesion().cocina.map((c) => c.id), [id])
})

test('a quien no le toca Cocina, sus mesas siguen diciendo en qué va', async () => {
  srv.niegaCocina = 'Tu puesto no ve Cocina.'
  const id = await manda()
  const para = m.arrancarMotor()
  await cuando(() => m.sesion().comandasDelMotor?.porque)
  para()
  srv.cocinar(cuenta, 1, 'en_preparacion')
  await m.traerOrdenes()
  assert.deepEqual(rondas().map((c) => [c.id, m.faseDeComanda(c)]), [[id, 'encurso']])
  srv.cocinar(cuenta, 1, 'listo')
  await m.traerOrdenes()
  assert.deepEqual([...vio.fases], [[id, ['enviando', 'recibido', 'encurso', 'listo']]])
  assert.throws(() => m.servirComanda(id), (e) => e.detalle === 'Tu puesto no ve Cocina.', 'servirla no se queda callado')
  const van = a.mandadas('cocina').length
  await manda([['p-refresco', 1]])
  assert.equal(a.mandadas('cocina').length, van, 'no se le insiste a quien ya dijo que no')
})

test('cocina ya soltó la que se sirvió: no vuelve, y la siguiente no toma su nombre', async () => {
  const id = await manda()
  srv.cocinar(cuenta, 1, 'entregado')
  await vuelta()
  srv.yaNo.add(`${cuenta}:1`)
  await vuelta()
  assert.deepEqual(m.sesion().cocina, [])
  const otra = await manda([['p-refresco', 1]])
  assert.notEqual(otra, id)
  await vuelta()
  assert.deepEqual(rondas().map((c) => [c.id, c.piezas.length]), [[otra, 1]])
  assert.deepEqual(lineas().map((l) => l.ronda), [id, otra])
})

test('se cambian de mesa: la comanda se va con ellos y sigue siendo la misma', async () => {
  const id = await manda()
  await vuelta()
  srv.mesas[2].cuentaId = cuenta
  srv.mesas[0].cuentaId = null
  await m.traerMesas()
  assert.deepEqual([rondas(m, 1).length, rondas(m, 3).map((c) => c.id)], [0, [id]])
  srv.cuentas.get(cuenta).mesas = [3]
  await vuelta()
  assert.deepEqual(rondas(m, 3).map((c) => c.id), [id])
  assert.deepEqual([...vio.fases.keys()], [id])
})

test('ya pagó y se fue: lo suyo que sigue en el fuego no se mete en la cuenta de los que llegan', async () => {
  const id = await manda()
  await vuelta()
  srv.cuentas.get(cuenta).estado = 'pagada'
  srv.mesas[0].cuentaId = null
  await m.traerMesas()
  await vuelta()
  assert.deepEqual([...vio.fases.keys()], [id], 'sigue siendo la misma')
  srv.mesas[0].cuentaId = srv.abrirCuenta({ mesas: [1] })
  await m.traerMesas()
  await vuelta()
  assert.equal(rondas().length, 0)
  assert.equal(m.sesion().cocina.length, 1, 'en Cocina se sigue viendo')
})

test('en Cocina entra una vez, y dice que está lista una vez a quien la mandó', async () => {
  await conOtro(COCINA, 'cocina', async (k, otro) => {
    k.arrancarAvisosDeCocina()
    const deCocina = mirar(k)
    pantalla.usar(a)
    m.arrancarAvisosDeCocina()
    await manda()
    pantalla.usar(otro)
    for (let i = 0; i < 3; i++) await k.traerCocina()
    assert.equal((dicho(k).match(/Entra comanda/g) ?? []).length, 1)
    assert.equal(deCocina.fases.size, 1)
    k.sacarComanda(k.sesion().cocina[0].id)
    await k.mandarToques()
  })
  m.ponerRuta('mesas')
  for (let i = 0; i < 3; i++) await m.traerCocina()
  assert.equal((dicho().match(/lista para servir/g) ?? []).length, 1)
})

test('la mesa que abrió un comensal no es de nadie: que está lista le suena a todos los meseros, y cuando alguien la toma, sólo a esa persona', async () => {
  srv.atiende = { 2: 'Otra Prueba' }
  await m.traerMesas()
  m.ponerRuta('mesas')
  m.arrancarAvisosDeCocina()
  const sale = async (n) => {
    await conOtro(DUENA, 'orden', async (d) => {
      d.agregar(n, 'p-sopa', {}, 1)
      d.enviarACocina(n)
      await guardado(d)
    })
    const { cuentaId } = srv.mesas.find((x) => x.numero === n)
    await m.traerCocina()
    srv.cocinar(cuentaId, srv.cuentas.get(cuentaId).rondas, 'listo')
    await m.traerCocina()
  }
  const veces = (n) => (dicho().match(new RegExp(`Mesa ${n} · lista para servir`, 'g')) ?? []).length
  await sale(2)
  assert.equal(veces(2), 0, 'la 2 ya tiene a alguien')
  await sale(1)
  assert.equal(veces(1), 1, 'la 1 no es de nadie')
  srv.atiende = { 1: 'Otra Prueba', 2: 'Otra Prueba' }
  await m.traerMesas()
  await sale(1)
  assert.equal(veces(1), 1, 'ya la tomó alguien: la segunda ronda no le suena a los demás')
})

// ─── Regresar ───────────────────────────────────────────────────────────────

/** Pasa de la mitad de lo que cuesta cualquiera de los dos platillos: con uno menos, ya no cabe. */
const descuenta = () => m.conPin(DUENA, () => m.ponerDescuento(1, { tipo: 'monto', valor: 50, motivo: 'Cliente frecuente' }))
const CANCELA = { motivo: 'Ya no lo quiso' }
const cancela = async (cuantos, linea = lineas()[0]) => {
  const regresa = m.regresable(1, linea.id)
  await m.conPin(DUENA, () => m.cancelarLinea(1, linea.id, cuantos, CANCELA))
  return regresa
}

test('cancelar una parte y deshacerlo: vuelve justo eso, y a la cocina', async () => {
  await manda([['p-sopa', 3]])
  const regresa = await cancela(1)
  assert.deepEqual(lineas().map((l) => l.cantidad), [2])
  assert.deepEqual(rondas()[0].piezas.map((p) => [p.cantidad, p.canceladas]), [[2, undefined], [0, 1]], 'cocina ya lo ve tachado')
  assert.equal(m.sesion().mesas.find((x) => x.n === 1).cocina.total, 1, 'lo cancelado no cuenta como algo por salir')
  await regresa()
  assert.equal(srv.veces['regresar-renglon'], 1)
  assert.equal(lineas().reduce((t, l) => t + l.cantidad, 0), 3)
  assert.equal(rondas()[0].piezas.reduce((t, p) => t + p.cantidad, 0), 3)
  assert.equal(m.cuentaDe(m.sesion(), 1) * 100, srv.ver(cuenta).totalCentavos)
})

test('cancelar toda la comanda la quita de la mesa, no de Cocina; deshacerlo la regresa con su descuento', async () => {
  const id = await manda([['p-sopa', 1]])
  await manda([['p-refresco', 1]])
  await descuenta()
  const regresa = await cancela(1)
  assert.equal(m.sesion().descuentos[1], undefined)
  assert.ok(!rondas().some((c) => c.id === id))
  assert.ok(m.sesion().cocina.some((c) => c.id === id), 'falta que en cocina lo vean')
  await regresa()
  assert.equal(m.sesion().descuentos[1].valor, 50)
  assert.ok(rondas().some((c) => c.id === id))
  assert.equal(vio.fases.size, 2)
})

test('quitar algo sin mandar se llevó el descuento: «Deshacer» regresa los dos', async () => {
  m.agregar(1, 'p-sopa', { 'g-sin': ['o-cebolla'] })
  m.agregar(1, 'p-refresco', {})
  await guardado()
  await descuenta()
  const l = lineas()[0]
  m.cambiarCantidad(1, l.id, 0)
  await guardado()
  await cuando(() => !m.sesion().descuentos[1])
  m.regresarLinea(1, l, 0)
  await cuando(() => m.sesion().descuentos[1]?.valor === 50)
  assert.equal(lineas().length, 2)
  assert.equal(srv.veces['regresar-descuento'], 1)
})

test('una cortesía se llevó el descuento: al quitarla vuelve; sin descuento de por medio no se pide nada', async () => {
  await manda([['p-sopa', 1], ['p-refresco', 1]])
  const l = lineas()[0]
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, { motivo: 'Tardó mucho', autorizo: '' }))
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, null))
  assert.equal(srv.veces['regresar-descuento'], undefined)
  await descuenta()
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, { motivo: 'Tardó mucho', autorizo: '' }))
  assert.equal(m.sesion().descuentos[1], undefined)
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, null))
  await cuando(() => m.sesion().descuentos[1]?.valor === 50)
})

test('el descuento que alguien quitó a mano no vuelve por deshacer otra cosa', async () => {
  await manda([['p-sopa', 1], ['p-refresco', 1]])
  const l = lineas()[0]
  await m.conPin(DUENA, () => m.ponerDescuento(1, { tipo: 'monto', valor: 10, motivo: 'Cliente frecuente' }))
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, { motivo: 'Tardó mucho', autorizo: '' }))
  assert.equal(m.sesion().descuentos[1].valor, 10, 'todavía cabía')
  await m.ponerDescuento(1, null)
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, null))
  await asienta()
  assert.equal(a.mandadas('regresar-descuento').length, 0)
})

test('se canceló sin red de vuelta: «Deshacer» dice por qué no, y no regresa otra cosa', async () => {
  await manda([['p-sopa', 2]])
  const regresa = await cancela(1)
  srv.cuentas.get(cuenta).estado = 'pagada'
  const e = await fallo(regresa())
  assert.equal(e.titulo, 'El platillo no volvió')
  assert.equal(srv.veces['regresar-renglon'], undefined)
})

test('sale quien lo quitó y entra otra persona: ni su descuento ni su platillo vuelven con esa sesión', async () => {
  await manda([['p-sopa', 2]])
  m.agregar(1, 'p-refresco', {})
  await guardado()
  await descuenta()
  const regresa = await cancela(1)
  const l = lineas().at(-1)
  m.cambiarCantidad(1, l.id, 0)
  await guardado()
  let suelta
  a.red['guardar-renglones'] = { espera: new Promise((listo) => (suelta = listo)) }
  m.regresarLinea(1, l, 0)
  await asienta()
  m.salir()
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  m.asentar()
  suelta()
  a.red = {}
  await asienta()
  assert.equal((await fallo(Promise.resolve().then(regresa))).titulo, 'El platillo no volvió')
  assert.deepEqual([srv.veces['regresar-descuento'], srv.veces['regresar-renglon']], [undefined, undefined])
})

test('la comanda de quien salió no le suena como suya a quien entra', async () => {
  const id = await manda()
  m.salir()
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  m.asentar()
  await m.traerMesas()
  await vuelta()
  const [c] = rondas()
  assert.deepEqual([c.id, c.propia], [`${cuenta}:1`, undefined])
  assert.notEqual(c.id, id)
})

// ─── Lo que se dice cuando ya pasó ──────────────────────────────────────────

test('la mesa que pidió la cuenta y ya no', async () => {
  await manda()
  await m.pedirCuenta(1)
  assert.equal(m.sesion().mesas.find((x) => x.n === 1).estado, 'cuenta')
  await m.restaurarMesa(m.sesion().mesas.find((x) => x.n === 1), 'cuenta')
  assert.equal(srv.cuentas.get(cuenta).pedida, false)
})

// La orden de una mesa contra el servidor, con la red fallando en cada punto: el precio lo pone él, nada se pierde ni se repite, y lo que se
// acaba a media orden se dice. El servidor es de mentira (conexion-orden-motor.mjs); contra el de verdad lo recorre el guion del navegador.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando, DE_LA_ORDEN, dichoEn, servidorConCuentas } from './conexion-orden-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
  '0905': { id: 'n', quien: 'Nora Prueba', rol: 'mesero' },
}
const [DUENA, MESERO, OTRA] = Object.keys(PINES)
let pantalla, srv, a, m, cuenta
before(async () => void (pantalla = await pantallaConMotor(DE_LA_ORDEN)))
after(() => pantalla.cerrar())

async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
  con.ponerRuta('orden')
  await con.traerOrdenes()
  return con
}
beforeEach(async () => {
  srv = servidorConCuentas({ ...PINES })
  a = aparato('Tableta', srv)
  m = await abre(a, MESERO)
  cuenta = srv.mesas[0].cuentaId
})

const lineas = (con = m, n = 1) => con.lineasDe(con.sesion(), n)
const enServidor = (id = cuenta) => srv.vivos(id).map((r) => [r.nombre, r.cantidad])
const guardado = async (con = m) => {
  await cuando(() => !con.hayPorGuardar(), 'guardarlo todo')
  await con.traerOrdenes()
}
const vuelveLaRed = async (con = m) => {
  a.red = {}
  await con.mandarLoFormado()
  await guardado(con)
}
const dicho = (con = m) => dichoEn(con.avisos())
const conOtro = async (hacer) => {
  const otro = aparato('Otra tableta', srv)
  const n = await abre(otro, OTRA)
  try {
    return await hacer(n)
  } finally {
    pantalla.usar(a)
  }
}
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)

// ─── La carta ───────────────────────────────────────────────────────────────

test('la carta es la del servidor, con sus secciones, medidas, peso y lo que hay que elegir', () => {
  assert.deepEqual(m.CATEGORIAS, [{ id: 'entradas', nombre: 'Botanas' }, { id: 'brasa', nombre: 'A la parrilla' }, { id: 'bebidas', nombre: 'Bebidas' }].map((c, i) => (i === 1 ? { ...c, id: m.CATEGORIAS[1].id } : c)))
  assert.deepEqual(m.cartaViva().map((p) => [p.nombre, p.precio]), [['Sopa de fideo', 83.5], ['Filete', 315], ['Cabrito', 689.99], ['Refresco', 42], ['Mezcal', 95]])
  const de = (id) => m.cartaViva().find((p) => p.id === id)
  assert.deepEqual(de('p-cabrito').peso, { unidad: 'g', minimo: 250, sugeridas: [500, 750] })
  assert.deepEqual(de('p-mezcal').medidas, [{ id: 'm-sencillo', nombre: 'Sencillo' }, { id: 'm-doble', nombre: 'Doble', precio: 160.5 }])
  assert.deepEqual(m.faltaElegir(de('p-filete'), m.opcionesDe(de('p-filete'))), ['g-termino'])
  assert.deepEqual(m.faltaElegir(de('p-refresco'), {}), [])
})

test('una opcional de una sola se puede quitar', () => {
  const una = m.alternada('g-vaso', {}, 'o-hielo')
  assert.deepEqual(una['g-vaso'], ['o-hielo'])
  assert.deepEqual(m.alternada('g-vaso', una, 'o-tiempo')['g-vaso'], ['o-tiempo'])
  assert.deepEqual(m.alternada('g-vaso', una, 'o-hielo')['g-vaso'], [])
})

test('al recargar se lee con la última carta que llegó, nunca con la de muestra', async () => {
  a.red.carta = 'noLlega'
  const otra = await pantalla.abrir(a)
  assert.equal(otra.cartaViva()[0].nombre, 'Sopa de fideo')
  const limpio = aparato('Nuevo', srv)
  assert.deepEqual((await pantalla.abrir(limpio)).cartaViva().length > 0, true, 'sin nadie dentro todavía no se toca')
  limpio.red.carta = 'noLlega'
  const n = await pantalla.abrir(limpio)
  const { persona } = await n.puerta.probarPin(MESERO)
  assert.ok(persona)
  assert.deepEqual(n.cartaViva(), [])
})

// ─── Agregar, cambiar y quitar ──────────────────────────────────────────────

test('se ve al momento y se guarda solo, sin mandar ningún precio', async () => {
  m.agregar(1, 'p-filete', { 'g-termino': ['o-medio'], 'g-extras': ['o-queso'] }, 2, ' Sin sal ')
  assert.equal(lineas().length, 1)
  assert.equal(m.cuentaDe(m.sesion(), 1), 681)
  const { id } = lineas()[0]
  await guardado()
  const [{ cuerpo }] = a.mandadas('guardar-renglones')
  assert.deepEqual(cuerpo, { cuentaId: cuenta, agregar: [{ productoId: 'p-filete', cantidad: 2, opciones: ['o-medio', 'o-queso'], nota: 'Sin sal', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }], cambiar: [], quitar: [] })
  assert.equal(lineas()[0].id, id, 'la misma línea, para que la pantalla no la vuelva a dibujar')
  assert.equal(lineas()[0].unitario, 34_050)
  assert.equal(m.cuentaDe(m.sesion(), 1) * 100, srv.ver(cuenta).totalCentavos)
})

test('dos refrescos a propósito son dos, aunque el segundo se toque antes de que conteste el primero', async () => {
  m.agregar(1, 'p-refresco', {})
  m.agregar(1, 'p-refresco', {})
  await guardado()
  m.agregar(1, 'p-refresco', {})
  await guardado()
  assert.equal(srv.vivos(cuenta).reduce((t, r) => t + r.cantidad, 0), 3)
  assert.equal(lineas().reduce((t, l) => t + l.cantidad, 0), 3)
  assert.equal(lineas().length, 1)
})

test('dos pesadas iguales son dos renglones; medida, peso y opciones cobran lo que dice el servidor', async () => {
  m.agregar(1, 'p-cabrito', {}, 1, undefined, undefined, { peso: 755 })
  m.agregar(1, 'p-cabrito', {}, 1, undefined, undefined, { peso: 755 })
  m.agregar(1, 'p-mezcal', {}, 1, undefined, undefined, { medida: 'm-doble' })
  m.agregar(1, 'p-sopa', { 'g-sin': ['o-tortilla'] })
  const antes = m.cuentaDe(m.sesion(), 1)
  await guardado()
  assert.deepEqual(srv.vivos(cuenta).map((r) => r.precioCentavos), [52_094, 52_094, 16_050, 7850])
  assert.equal(Math.round(antes * 100), srv.ver(cuenta).totalCentavos)
  assert.equal(Math.round(m.cuentaDe(m.sesion(), 1) * 100), srv.ver(cuenta).totalCentavos)
  assert.deepEqual(lineas().map((l) => m.resumenDe(l)), ['755 g', '755 g', 'Doble', 'Sin tortilla'])
})

test('cambia cantidad, opciones, nota y «va después», y sólo manda lo que cambió', async () => {
  m.agregar(1, 'p-filete', { 'g-termino': ['o-medio'] })
  await guardado()
  const { id } = lineas()[0]
  m.cambiarCantidad(1, id, 3)
  m.editarLinea(1, id, { 'g-termino': ['o-bien'] }, 'Para compartir', {})
  m.marcarDespues(1, id, true)
  await guardado()
  const cambios = a.mandadas('guardar-renglones').slice(1).map((x) => x.cuerpo.cambiar[0])
  for (const c of cambios) assert.ok(!Object.keys(c).some((k) => /precio/i.test(k)))
  const [r] = srv.vivos(cuenta)
  assert.deepEqual([r.cantidad, r.nota, r.vaDespues, r.opciones[0].opciones[0].id], [3, 'Para compartir', true, 'o-bien'])
  assert.deepEqual([lineas()[0].id, lineas()[0].cantidad, lineas()[0].despues], [id, 3, true])
  const van = a.mandadas('guardar-renglones').length
  m.editarLinea(1, id, { 'g-termino': ['o-bien'] }, 'Para compartir', {})
  await guardado()
  assert.equal(a.mandadas('guardar-renglones').length, van, 'guardar sin cambiar nada no manda nada')
})

test('para llevar dentro de una mesa', async () => {
  m.agregar(1, 'p-sopa', {}, 1, undefined, undefined, { llevar: true })
  await guardado()
  assert.equal(srv.vivos(cuenta)[0].paraLlevar, true)
  assert.equal(m.resumenDe(lineas()[0]), 'Para llevar')
})

test('quitar, y deshacerlo: antes y después de que conteste', async () => {
  m.agregar(1, 'p-sopa', {})
  await guardado()
  const [l] = lineas()
  m.cambiarCantidad(1, l.id, 0)
  assert.equal(lineas().length, 0)
  await guardado()
  assert.deepEqual(enServidor(), [])
  assert.equal(m.regresarLinea(1, l, 0), true)
  await guardado()
  assert.deepEqual(enServidor(), [['Sopa de fideo', 1]])
})

test('agregar y quitar antes de que salga no le pide nada al servidor', async () => {
  a.red.cuenta = { espera: new Promise(() => {}) }
  m.agregar(1, 'p-refresco', {})
  m.agregar(1, 'p-sopa', {})
  m.cambiarCantidad(1, lineas()[1].id, 0)
  await cuando(() => srv.vivos(cuenta).length === 1)
  assert.deepEqual(enServidor(), [['Refresco', 1]])
  assert.equal(a.mandadas('guardar-renglones').length, 1)
})

// ─── La red ─────────────────────────────────────────────────────────────────

for (const modo of ['noLlega', 'pierde', 'cae'])
  test(`se agrega con la red en «${modo}»: se queda en la comanda y al volver hay uno`, async () => {
    a.red = { 'guardar-renglones': modo, intento: 'noLlega' }
    m.agregar(1, 'p-refresco', {})
    await cuando(() => /Sin conexión/.test(dicho()))
    assert.equal(lineas().length, 1)
    assert.ok(m.hayPorGuardar())
    await vuelveLaRed()
    assert.deepEqual(enServidor(), [['Refresco', 1]])
    assert.equal(srv.veces['guardar-renglones'], 1)
    assert.equal(lineas().length, 1)
  })

test('sin red se sigue anotando, y al volver llega todo en su orden', async () => {
  a.red = { todo: 'noLlega' }
  m.agregar(1, 'p-sopa', {})
  m.agregar(1, 'p-refresco', {}, 2)
  m.agregar(1, 'p-mezcal', {})
  m.cambiarCantidad(1, lineas()[1].id, 4)
  await cuando(() => /Sin conexión/.test(dicho()))
  assert.equal(dicho().match(/Sin conexión/g).length, 1, 'se dice una vez')
  assert.deepEqual(lineas().map((l) => l.cantidad), [1, 4, 1])
  await vuelveLaRed()
  assert.deepEqual(enServidor(), [['Sopa de fideo', 1], ['Refresco', 4], ['Mezcal', 1]])
})

test('se perdió la respuesta y mientras se cambió la cantidad: queda la última, y uno solo', async () => {
  a.red = { 'guardar-renglones': 'pierde', intento: 'noLlega' }
  m.agregar(1, 'p-refresco', {})
  await cuando(() => /Sin conexión/.test(dicho()))
  m.cambiarCantidad(1, lineas()[0].id, 5)
  assert.equal(lineas()[0].cantidad, 5)
  await vuelveLaRed()
  assert.deepEqual(enServidor(), [['Refresco', 5]])
  assert.equal(lineas().length, 1)
})

test('en el aparato no queda qué se pidió, sólo su huella', async () => {
  a.red = { 'guardar-renglones': 'pierde', intento: 'noLlega' }
  m.agregar(1, 'p-sopa', {}, 1, 'Para la señora Rosa')
  await cuando(() => /Sin conexión/.test(dicho()))
  assert.ok(a.local.get('morphiqpos-intentos'))
  assert.doesNotMatch([...a.local.values(), ...a.deLaPestana.values()].join(), /Rosa/)
})

// ─── A cocina ───────────────────────────────────────────────────────────────

test('manda lo que toca, y el doble toque es una comanda', async () => {
  m.agregar(1, 'p-sopa', {})
  m.agregar(1, 'p-refresco', {})
  m.marcarDespues(1, lineas()[1].id, true)
  const una = m.enviarACocina(1)
  assert.equal(una.piezas, 1)
  assert.equal(m.rondasDe(m.sesion(), 1).at(-1).id, una.id)
  assert.equal(m.rondasDe(m.sesion(), 1).at(-1).envio.fase, 'enviando')
  // Sólo queda lo que va después: el segundo toque mandaría eso; en la pantalla el botón ya cambió, así que aquí se prueba con la misma.
  m.reintentarEnvio(una.id)
  await guardado()
  assert.equal(srv.cuentas.get(cuenta).rondas, 1)
  const [sopa, refresco] = lineas()
  assert.deepEqual([sopa.enviada, sopa.ronda, refresco.enviada, refresco.despues], [true, una.id, false, true])
  const comanda = m.rondasDe(m.sesion(), 1).at(-1)
  assert.deepEqual([comanda.id, comanda.envio, comanda.piezas.length], [una.id, undefined, 1])
})

test('lo que se agrega después de mandar sale en la siguiente', async () => {
  m.agregar(1, 'p-refresco', {})
  m.enviarACocina(1)
  m.agregar(1, 'p-refresco', {})
  await guardado()
  assert.deepEqual(srv.vivos(cuenta).map((r) => [r.cantidad, r.enviado]), [[1, true], [1, false]])
  m.enviarACocina(1)
  await guardado()
  assert.equal(srv.cuentas.get(cuenta).rondas, 2)
  assert.equal(new Set(m.rondasDe(m.sesion(), 1).map((c) => c.id)).size, 2)
})

for (const modo of ['noLlega', 'pierde', 'cae'])
  test(`la comanda con la red en «${modo}»: lo dice, y al reintentar sale una sola`, async () => {
    m.agregar(1, 'p-sopa', {})
    await guardado()
    a.red = { 'enviar-cocina': modo, intento: 'noLlega' }
    const { id } = m.enviarACocina(1)
    await cuando(() => m.rondasDe(m.sesion(), 1).at(-1).envio?.fase === 'fallo')
    a.red = {}
    m.reintentarEnvio(id)
    await guardado()
    assert.equal(srv.cuentas.get(cuenta).rondas, 1)
    assert.equal(m.rondasDe(m.sesion(), 1).length, 1)
    assert.equal(m.rondasDe(m.sesion(), 1)[0].id, id)
  })

test('se acaba a media orden: dice cuál, no manda nada y lo demás sigue ahí', async () => {
  m.agregar(1, 'p-sopa', {})
  m.agregar(1, 'p-refresco', {})
  await guardado()
  srv.agotar('p-sopa')
  // La carta de la pantalla todavía no lo sabe.
  await new Promise((listo) => setTimeout(listo, 2100))
  m.enviarACocina(1)
  await cuando(() => /Sopa de fideo se agotó/.test(dicho()))
  assert.match(dicho(), /No se mandó nada a cocina/)
  assert.equal(srv.cuentas.get(cuenta).rondas, 0)
  assert.equal(lineas().length, 2)
  assert.equal(m.rondasDe(m.sesion(), 1).length, 0)
  m.cambiarCantidad(1, lineas()[0].id, 0)
  m.enviarACocina(1)
  await guardado()
  assert.deepEqual(srv.vivos(cuenta).map((r) => [r.nombre, r.enviado]), [['Refresco', true]])
})

test('ya estaba agotado al agregarlo: se dice, no se queda en la comanda y lo mandado con él no sale sin revisarse', async () => {
  srv.agotar('p-sopa')
  m.agregar(1, 'p-refresco', {})
  m.agregar(1, 'p-sopa', {})
  m.enviarACocina(1)
  await cuando(() => /Sopa de fideo/.test(dicho()))
  await guardado()
  assert.match(dicho(), /Sopa de fideo se agotó por hoy.*La comanda no salió/)
  assert.deepEqual(srv.vivos(cuenta).map((r) => [r.nombre, r.enviado]), [['Refresco', false]])
  assert.deepEqual(lineas().map((l) => [l.platillo, l.enviada]), [['p-refresco', false]])
  await cuando(() => m.cartaViva().find((p) => p.id === 'p-sopa').agotado)
})

test('lo que termina cocina se ve en su comanda', async () => {
  m.agregar(1, 'p-sopa', {})
  m.enviarACocina(1)
  await guardado()
  srv.cocinar(cuenta, 1, 'listo')
  await m.traerCocina()
  const [c] = m.rondasDe(m.sesion(), 1)
  assert.ok(c.salio && !c.servida && c.piezas.every((x) => x.hecha))
  srv.cocinar(cuenta, 1, 'entregado')
  await m.traerCocina()
  assert.ok(m.sesion().cocina.find((x) => x.id === c.id).servida)
})

test('la comanda cancelada de otra estación no tapa a qué hora salió lo demás', async () => {
  m.agregar(1, 'p-sopa', {})
  m.enviarACocina(1)
  await guardado()
  srv.cocinar(cuenta, 1, 'listo')
  srv.pasan(3)
  const salio = new Date(srv.ahora()).toISOString()
  srv.pasan(5)
  srv.cuentas.get(cuenta).listas[1] = salio
  const [suya] = srv.enCocina()
  srv.deMas = [{ ...suya, id: 'barra', estado: 'cancelado', empezo: null, salio: null, platillos: suya.platillos.map((p) => ({ ...p, id: 'pl-barra', renglonId: null, estado: 'cancelado' })) }]
  await m.traerCocina()
  const [c] = m.rondasDe(m.sesion(), 1)
  assert.ok(Math.abs(Date.now() - c.salio - 300_000) < 2000, 'en la hora de este aparato')
})

// ─── Dos aparatos ───────────────────────────────────────────────────────────

test('dos aparatos en la misma cuenta: cada quien ve lo del otro y nada se encima', async () => {
  m.agregar(1, 'p-refresco', {})
  await guardado()
  await conOtro(async (n) => {
    assert.deepEqual(lineas(n).map((l) => l.platillo), ['p-refresco'])
    n.agregar(1, 'p-refresco', {})
    n.agregar(1, 'p-sopa', {})
    await guardado(n)
  })
  await m.traerOrdenes()
  assert.deepEqual(lineas().map((l) => [l.platillo, l.cantidad]), [['p-refresco', 1], ['p-refresco', 1], ['p-sopa', 1]], 'al renglón de otra persona no se le suma')
})

test('el otro ya lo quitó: cambiarlo no truena, y quitarlo es lo que se quería', async () => {
  m.agregar(1, 'p-refresco', {})
  m.agregar(1, 'p-sopa', {})
  await guardado()
  const [r, s] = lineas()
  srv.cuentas.get(cuenta).renglones = []
  m.cambiarCantidad(1, r.id, 0)
  await guardado()
  assert.equal(lineas().length, 0)
  assert.doesNotMatch(dicho(), /no se quitó/)
  assert.ok(s)
})

test('la carta sube mientras se toma la orden: lo que no se ha mandado cobra lo que diga el servidor', async () => {
  m.agregar(1, 'p-refresco', {})
  await guardado()
  srv.vivos(cuenta)[0].precioCentavos = 4500
  await m.traerOrdenes()
  assert.equal(m.cuentaDe(m.sesion(), 1), 45)
})

// ─── Lo que autoriza gerencia ───────────────────────────────────────────────

const mandada = async () => {
  m.agregar(1, 'p-refresco', {}, 3)
  m.enviarACocina(1)
  await guardado()
  return lineas()[0]
}
test('cancelar lo enviado: sin PIN no; con PIN, sólo las que son', async () => {
  const l = await mandada()
  const e = await fallo(m.cancelarLinea(1, l.id, 1, { motivo: 'Ya no lo quiso' }))
  assert.equal(e.regla, 'PIN_DE_GERENCIA_REQUERIDO')
  assert.equal(lineas()[0].cantidad, 3)
  assert.equal((await fallo(m.conPin(OTRA, () => m.cancelarLinea(1, l.id, 1, { motivo: 'Ya no lo quiso' })))).regla, 'PIN_DE_GERENCIA_INVALIDO')
  await m.conPin(DUENA, () => m.cancelarLinea(1, l.id, 1, { motivo: 'Ya no lo quiso' }))
  assert.deepEqual(lineas().map((x) => [x.id, x.cantidad]), [[l.id, 2]])
  assert.deepEqual(a.mandadas('cancelar-renglon').at(-1).cuerpo, { cuentaId: cuenta, lineaId: srv.vivos(cuenta)[0].id, piezas: 1, motivo: 'Ya no lo quiso', pinDeGerencia: DUENA })
  assert.doesNotMatch([...a.local.values(), ...a.deLaPestana.values()].join(), new RegExp(DUENA))
})

test('cortesía: se sirve, no se cobra, y se puede quitar', async () => {
  const l = await mandada()
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, { motivo: 'Tardó mucho', autorizo: '' }))
  assert.deepEqual(lineas()[0].cortesia, { motivo: 'Tardó mucho', autorizo: 'Dora' })
  assert.equal(m.cuentaDe(m.sesion(), 1), 0)
  await m.conPin(DUENA, () => m.ponerCortesia(1, l.id, null))
  assert.equal(m.cuentaDe(m.sesion(), 1), 126)
})

test('descuento: en su tope lo pone quien atiende; arriba, gerencia; y la cuenta dice lo mismo que el servidor', async () => {
  await mandada()
  await m.ponerDescuento(1, { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente' })
  assert.deepEqual(a.mandadas('descuento')[0].cuerpo.descuento, { tipo: 'porcentaje', valor: 1000, motivo: 'Cliente frecuente' })
  assert.equal(m.cuentaDe(m.sesion(), 1), 113.4)
  assert.equal((await fallo(m.ponerDescuento(1, { tipo: 'pct', valor: 20, motivo: 'Cliente frecuente' }))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(DUENA, () => m.ponerDescuento(1, { tipo: 'monto', valor: 50.5, motivo: 'Cliente frecuente' }))
  assert.equal(m.cuentaDe(m.sesion(), 1) * 100, srv.ver(cuenta).totalCentavos)
  await m.ponerDescuento(1, null)
  assert.equal(m.sesion().descuentos[1], undefined)
  assert.doesNotMatch(dicho(), /Se quitó el descuento/, 'lo quitó a propósito')
})

test('el servidor quitó el descuento al bajar la cuenta: se dice', async () => {
  const l = await mandada()
  await m.ponerDescuento(1, { tipo: 'pct', valor: 10, motivo: 'Cliente frecuente' })
  srv.cuentas.get(cuenta).descuento = null
  await m.conPin(DUENA, () => m.cancelarLinea(1, l.id, 1, { motivo: 'Ya no lo quiso' }))
  assert.match(dicho(), /Se quitó el descuento/)
})

test('cancelar algo que todavía va en camino a cocina: que espere', async () => {
  m.agregar(1, 'p-refresco', {})
  await guardado()
  a.red = { 'enviar-cocina': 'noLlega' }
  m.enviarACocina(1)
  await cuando(() => m.rondasDe(m.sesion(), 1).at(-1)?.envio?.fase === 'fallo')
  assert.throws(() => m.cancelarLinea(1, lineas()[0].id, 1, { motivo: 'Ya no lo quiso' }), (e) => e.codigo === 'EN_CAMINO')
})

// ─── Quién y dónde ──────────────────────────────────────────────────────────

test('una mesa sin cuenta no toma orden: se dice, y no se inventa', () => {
  assert.throws(() => m.agregar(3, 'p-refresco', {}), (e) => /no tiene una cuenta abierta/.test(e.detalle))
  assert.equal(a.mandadas('guardar-renglones').length, 0)
})

test('sale con algo sin guardar: si vuelve, sigue; si entra otra persona, no se guarda a su nombre y se le dice', async () => {
  a.red = { 'guardar-renglones': 'noLlega' }
  m.agregar(1, 'p-refresco', {})
  await cuando(() => /Sin conexión/.test(dicho()))
  m.puerta.cerrarSesion()
  a.red = {}
  const { persona } = await m.puerta.probarPin(OTRA)
  m.entrar(persona)
  m.asentar()
  await m.mandarLoFormado()
  assert.deepEqual(enServidor(), [])
  assert.match(dicho(), /Quedó algo sin guardar de Memo/)
})
test('vuelve la misma persona y lo que dejó formado se guarda', async () => {
  a.red = { 'guardar-renglones': 'noLlega' }
  m.agregar(1, 'p-refresco', {})
  await cuando(() => /Sin conexión/.test(dicho()))
  m.puerta.cerrarSesion()
  a.red = {}
  const { persona } = await m.puerta.probarPin(MESERO)
  m.entrar(persona)
  m.asentar()
  await m.mandarLoFormado()
  await guardado()
  assert.deepEqual(enServidor(), [['Refresco', 1]])
})

// ─── Cada cambio cae en lo suyo ─────────────────────────────────────────────

const seSuelta = () => {
  let suelta
  return { espera: new Promise((r) => (suelta = r)), suelta: () => suelta() }
}
const unRato = () => new Promise((r) => setTimeout(r, 30))
const cuales = () => srv.vivos(cuenta).map((r) => [r.nombre, r.medida?.nombre, r.paraLlevar && 'llevar', r.cantidad].filter(Boolean).join(' '))

for (const [que, id, como, queda] of [
  ['otra medida', 'p-mezcal', { medida: 'm-doble' }, 'Mezcal Doble 1'],
  ['uno para llevar', 'p-refresco', { llevar: true }, 'Refresco llevar 1'],
]) {
  test(`el mismo platillo en ${que}: quitar el primero mientras se guardan no quita el segundo`, async () => {
    const p = seSuelta()
    a.red = { 'guardar-renglones': { espera: p.espera } }
    m.agregar(1, id, {})
    await unRato()
    m.agregar(1, id, {}, 1, undefined, undefined, como)
    m.cambiarCantidad(1, lineas()[0].id, 0)
    a.red = {}
    p.suelta()
    await guardado()
    assert.deepEqual(cuales(), [queda])
  })
}
test('la segunda comanda no se confunde con una que llegó tarde: lo nuevo sí sale a cocina', async () => {
  m.agregar(1, 'p-refresco', {})
  await guardado()
  const p = seSuelta()
  a.red = { 'enviar-cocina': { tarde: p.espera }, intento: 'noLlega' }
  m.enviarACocina(1)
  await unRato()
  a.red = {}
  const reloj = Date.now
  Date.now = () => reloj() + 20_000
  try {
    m = await pantalla.abrir(a)
    m.asentar()
    m.ponerRuta('orden')
    await m.traerMesas()
    await m.traerOrdenes()
    await m.revisar()
    p.suelta()
    await unRato()
    await m.traerOrdenes()
    m.agregar(1, 'p-sopa', {}, 2)
    await guardado()
    m.enviarACocina(1)
    await guardado()
  } finally {
    Date.now = reloj
  }
  assert.deepEqual(srv.vivos(cuenta).map((r) => [r.nombre, !!r.enviado]), [['Refresco', true], ['Sopa de fideo', true]])
})
test('sale a media fila y entra otra persona: lo que faltaba no se manda con su sesión', async () => {
  const p = seSuelta()
  a.red = { 'guardar-renglones': { espera: p.espera } }
  m.agregar(1, 'p-refresco', {})
  await unRato()
  m.agregar(1, 'p-sopa', {})
  m.puerta.cerrarSesion()
  const { persona } = await m.puerta.probarPin(OTRA)
  m.entrar(persona)
  m.asentar()
  a.red = {}
  p.suelta()
  await unRato()
  await m.mandarLoFormado()
  assert.ok(!cuales().some((x) => /Sopa/.test(x)))
  assert.doesNotMatch(dicho(), /ya no se agregó/, 'lo que iba en camino pudo llegar: no se afirma')
})
test('cancelar una pieza llega tarde: se dice, y cancelar otra después sí la cancela', async () => {
  m.agregar(1, 'p-refresco', {}, 4)
  await guardado()
  m.enviarACocina(1)
  await guardado()
  const una = () => m.conPin(DUENA, () => m.cancelarLinea(1, lineas()[0].id, 1, { motivo: 'Ya no lo quiso' }))
  const p = seSuelta()
  a.red = { 'cancelar-renglon': { tarde: p.espera } }
  await fallo(una())
  a.red = {}
  p.suelta()
  await unRato()
  assert.equal(m.hayQuePreguntar(), true)
  await m.revisar()
  assert.match(dicho(), /sí se hizo/)
  await m.traerOrdenes()
  assert.equal(lineas()[0].cantidad, 3)
  await una()
  assert.equal(srv.vivos(cuenta)[0].cantidad, 2)
})

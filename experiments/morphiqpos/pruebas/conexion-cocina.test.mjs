// Cocina contra el servidor, con la red fallando en cada punto: lo que se toca se ve al instante, se manda una sola vez con la
// hora en que pasó, y lo que no se pudo se dice mesa por mesa. El servidor es de mentira, con las reglas del de verdad que
// aquí importan (packages/app/src/cocina); contra el de verdad lo recorre el guion del navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' }, '0904': { id: 'k', quien: 'Kike Prueba', rol: 'cocina' }, '0905': { id: 'l', quien: 'Lola Prueba', rol: 'cocina' } }
const [DUENA, MESERO, COCINA, OTRA] = Object.keys(PINES)
const RANGO = { pendiente: 0, en_preparacion: 1, listo: 2, entregado: 3 }
const BRASA = { id: 'e-brasa', nombre: 'Parrilla', color: '#f2743a' }
const BARRA = { id: 'e-barra', nombre: 'Bebidas', color: '#7d5bd8' }
const HOY = Date.parse('2026-12-25T20:00:00.000Z')

/** Un platillo como lo manda el motor. */
const elige = (grupo, ...son) => ({ grupoId: `g-${grupo}`, grupo, opciones: son.map((nombre) => ({ id: `o-${nombre}`, nombre, precioCentavos: 0 })) })
const pl = (id, nombre, mas = {}) => ({ id, renglonId: `r-${id}`, nombre, cantidad: 1, opciones: [], nota: null, medida: null, peso: null, paraLlevar: false, estado: 'pendiente', igualA: nombre, tardaMinutos: null, listoEn: null, alergia: null, cancelado: null, ...mas })
/** Lo de una estación en un pedido. */
const co = (cuentaId, estacion, platillos, mas = {}) => ({ id: `${cuentaId}-${estacion.id}`, pedidoId: `${cuentaId}:1`, cuentaId, mesa: Number(cuentaId.slice(1)) || null, paraLlevar: null, ronda: 1, estacion, atiende: 'Memo Prueba', esMia: false, estado: 'pendiente', cobrada: false, entro: new Date(HOY - 5 * 60_000).toISOString(), empezo: null, salio: null, servida: null, platillos, ...mas })

/** La cocina del servidor. `adelanto`: lo que su reloj le lleva al del aparato (ms). */
function cocinaDeMentira(comandas) {
  const c = {
    comandas,
    adelanto: 0,
    porEstacion: false,
    minutos: { apurar: 8, atrasada: 14 },
    estaciones: [{ ...BRASA, general: true, orden: 0, enCurso: 0 }, { ...BARRA, general: false, orden: 1, enCurso: 0 }],
    categorias: [
      { id: 'c-1', nombre: 'Parrilla', platillos: 4, estacionId: 'e-brasa', aparte: [{ estacionId: 'e-barra', platillos: 1 }] },
      { id: 'c-2', nombre: 'Bebidas frías', platillos: 6, estacionId: 'e-barra', aparte: [] },
      { id: 'c-3', nombre: 'Postres', platillos: 2, estacionId: 'e-brasa', aparte: [] },
    ],
    version: 3,
    hechas: new Map(),
    /** Cuántas veces cambió algo de verdad, y con qué hora. */
    cambios: [],
    ahora: () => new Date(Date.now() + c.adelanto).toISOString(),
    platillo: (id) => c.comandas.flatMap((x) => x.platillos).find((p) => p.id === id),
    ajustes: () => ({ estaciones: c.estaciones, categorias: c.categorias, minutos: c.minutos, porEstacion: c.porEstacion, salenEnMinutos: 11, cambio: null, version: c.version }),
  }
  const mueve = (cuentaId, ids, regla, en) => {
    const suya = c.comandas.find((x) => x.cuentaId === cuentaId)
    const van = ids.map((id) => {
      const p = c.platillo(id)
      if (!p) throw 'Ese platillo ya no está en la comanda.'
      if (p.estado === 'cancelado') throw 'Ese platillo se canceló: ya no se prepara.'
      return [p, regla(p.estado, suya)]
    })
    for (const [p, estado] of van) if (p.estado !== estado) (p.estado = estado), c.cambios.push({ id: p.id, estado, en })
    return van.map(([p]) => ({ id: p.id, estado: p.estado }))
  }
  const RUTAS = {
    cocina: ({ huella }) => {
      const van = { estaciones: c.estaciones, minutos: c.minutos, porEstacion: c.porEstacion, comandas: structuredClone(c.comandas) }
      const suya = JSON.stringify(van)
      return huella === suya ? { igual: true, ahora: c.ahora() } : { ...van, ahora: c.ahora(), huella: suya }
    },
    'mover-platillos': ({ platillos, hacia, hechoEn }) => {
      const [movidos, noSePudo] = [[], []]
      for (const { cuentaId, ids } of platillos) {
        try {
          movidos.push(...mueve(cuentaId, ids, (desde, suya) => {
            const meta = hacia === 'listo' && suya.cobrada ? 'entregado' : hacia
            if (RANGO[meta] <= RANGO[desde]) return desde
            if (hacia === 'entregado' && desde !== 'listo') throw 'Ese platillo está en preparación: se sirve cuando la cocina lo marca listo.'
            return meta
          }, hechoEn))
        } catch (porque) {
          noSePudo.push(...ids.map((id) => ({ id, porque })))
        }
      }
      if (!movidos.length) throw noSePudo[0].porque
      return { movidos, noSePudo }
    },
    'regresar-platillos': ({ cuentaId, platillos }) => ({ movidos: mueve(cuentaId, platillos, (d) => (d === 'pendiente' ? d : 'en_preparacion')), noSePudo: [] }),
    'cancelacion-vista': ({ platillos }) => {
      c.comandas = c.comandas.map((x) => ({ ...x, platillos: x.platillos.filter((p) => !platillos.includes(p.id)) })).filter((x) => x.platillos.length)
      return { vistos: platillos }
    },
    'regresar-renglon': () => ({}),
    'regresar-descuento': () => ({}),
    'ajustes-de-cocina': () => c.ajustes(),
    'fijar-cocina': ({ version, cambios }) => {
      if (version !== c.version) throw 'Dora cambió esto mientras lo veías. Míralo otra vez.'
      c.version++
      for (const x of cambios) {
        if (x.que === 'minutos') c.minutos = { apurar: x.apurar, atrasada: x.atrasada }
        if (x.que === 'vista') c.porEstacion = x.porEstacion
        if (x.que === 'prepara') c.categorias = c.categorias.map((k) => (k.id === x.categoriaId ? { ...k, estacionId: x.estacionId } : k))
      }
      return c.ajustes()
    },
  }
  const no = (codigo, mensaje) => ({ status: codigo === 'NO_AUTENTICADO' ? 401 : codigo === 'SIN_PERMISO' ? 403 : 422, r: { ok: false, error: { codigo, mensaje }, correlationId: 'x' } })
  /** Contesta, o `null` si no es de cocina. */
  c.atiende = (ruta, cuerpo, clave, persona) => {
    if (!RUTAS[ruta]) return null
    if (!persona) return no('NO_AUTENTICADO', 'La sesión terminó. Vuelve a entrar.')
    if (c.niega) return no('SIN_PERMISO', c.niega)
    const escribe = ruta !== 'cocina' && ruta !== 'ajustes-de-cocina'
    if (escribe && !(clave?.length >= 8)) return no('IDEMPOTENCIA_REQUERIDA', 'Falta la clave.')
    if (escribe && c.hechas.has(clave)) return { status: 200, r: { ok: true, datos: c.hechas.get(clave), correlationId: 'x', reintento: true } }
    try {
      const datos = RUTAS[ruta](cuerpo)
      if (escribe) c.hechas.set(clave, datos)
      return { status: 200, r: { ok: true, datos, correlationId: 'x' } }
    } catch (mensaje) {
      if (typeof mensaje !== 'string') throw mensaje
      return no('REGLA_DE_NEGOCIO', mensaje)
    }
  }
  return c
}

/** El aparato de siempre, que además le habla a la cocina de `ck()`. */
function conCocina(a, ck) {
  const deSiempre = a.fetch
  a.pedidas = []
  a.fetch = async (url, o) => {
    const ruta = url.replace('/api/motor/', '')
    const modo = a.red[ruta] ?? a.red.todo ?? 'bien'
    const cuerpo = JSON.parse(o.body)
    if (!/cocina|platillos|cancelacion-vista|regresar-/.test(ruta)) return deSiempre(url, o)
    await new Promise((listo) => setImmediate(listo))
    if (modo === 'noLlega') throw new TypeError('sin red')
    a.pedidas.push({ ruta, cuerpo, clave: o.headers['idempotency-key'] })
    const { status, r } = modo === 'cae' ? { status: 500, r: { ok: false, error: { codigo: 'ERROR_INTERNO', mensaje: '' } } } : ck().atiende(ruta, cuerpo, o.headers['idempotency-key'], a.sesion)
    if (modo?.espera) await modo.espera
    if (modo === 'pierde') throw new TypeError('se perdió')
    return { status, headers: new Map([['date', new Date().toUTCString()]]), text: async () => JSON.stringify(r) }
  }
  return a
}

let pantalla, srv, ck, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export { traerCocina, mandarToques } from '~/site/datos/cocina-viva'
    export { diferencias, traerAjustes } from '~/site/datos/cocina-ajustes'
    export * as estaciones from '~/site/estaciones'
    export { enPapeles, ponerMia } from '~/site/mi-estacion'
    export { montones, laDetiene, espera } from '~/data/estacion'
    export { conEstacion, sinEstacion, platillosDe, lasQueVanAparte } from '~/data/estaciones'
    export { paraElPase, dibujosDe } from '~/pase/del-negocio'
    export { enCocina } from '~/data/cocina'
    export { regresarRenglon, regresarDescuento } from '~/site/datos/comandos/regresar'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    import Cocina from '~/routes/cocina'
    export const pintaCocina = () => renderToStaticMarkup(createElement(Cocina))`)
})
after(() => pantalla.cerrar())

async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  con.entrar(r.persona)
  con.asentar()
}
const lasDeSiempre = () => [
  co('q4', BRASA, [pl('p1', 'Arrachera', { opciones: [{ grupoId: 'g', grupo: 'Término', opciones: [{ id: 'o', nombre: 'Medio', precioCentavos: 0 }] }], nota: 'sin sal', igualA: null }), pl('p2', 'Tacos', { opciones: [elige('Picante', 'Bravo'), elige('Extras', 'Aguacate'), elige('Sin', 'Cebolla', 'Cilantro')] })]),
  co('q4', BARRA, [pl('p3', 'Limonada', { cantidad: 2 })]),
  co('q7', BRASA, [pl('p4', 'Tacos', { cantidad: 3 })], { entro: new Date(HOY - 60_000).toISOString() }),
]
const abre = async (pin = COCINA, comandas = lasDeSiempre()) => {
  srv = servidorDeMentira({ ...PINES })
  ck = cocinaDeMentira(comandas)
  a = conCocina(aparato('Tableta', srv), () => ck)
  m = await pantalla.abrir(a)
  await entra(m, pin)
  await m.traerCocina()
}
beforeEach(() => abre())

const laDe = (mesa, con = m) => con.sesion().cocina.find((c) => c.mesa === mesa)
const pieza = (id, con = m) => con.sesion().cocina.flatMap((c) => c.piezas).find((p) => p.id === id)
const envios = (ruta) => a.pedidas.filter((x) => x.ruta === ruta)
const cola = () => JSON.parse(a.local.get('morphiqpos-toques-de-cocina') ?? '[]')
const asienta = async () => {
  for (let i = 0; i < 12; i++) await new Promise((listo) => setImmediate(listo))
}
const dice = () => texto(m.pintaCocina())
const avisos = () => texto(m.pintaAvisos())
const recarga = async () => {
  m = await pantalla.abrir(a)
  return m
}

test('lo de una mesa llega junto aunque lo preparen dos estaciones, con lo que cocina tiene que leer', () => {
  assert.equal(m.sesion().cocina.length, 2)
  const c = laDe(4)
  assert.deepEqual(c.piezas.map((p) => [p.nombre, p.cantidad, p.estacion]), [['Arrachera', 1, 'e-brasa'], ['Tacos', 1, 'e-brasa'], ['Limonada', 2, 'e-barra']])
  assert.equal(c.piezas[0].detalle, 'Medio · «sin sal»')
  assert.equal(c.piezas[1].detalle, 'Picante bravo · con aguacate · sin cebolla · sin cilantro', 'lo que se quita dice «sin», como lo leyó el mesero')
  const t = dice()
  assert.match(t, /Mesa 4/)
  assert.match(t, /Memo · 4 piezas/)
  assert.match(t, /Parrilla/, 'las estaciones son las del negocio')
  assert.doesNotMatch(t, /Promedio de hoy|Brasa/, 'nada de la demostración')
})

test('una alergia se lee arriba y una bolsa va con su nombre; sin hora prometida, en cuanto esté', async () => {
  await abre(COCINA, [co('b', BRASA, [pl('p1', 'Tacos', { alergia: 'nuez' })], { paraLlevar: { numero: 12, nombre: 'Rita', prometida: { hora: '19:30', en: '' } } }), co('x', BRASA, [pl('p2', 'Tacos')], { paraLlevar: { numero: 13, nombre: null, prometida: null } })])
  const t = dice()
  assert.match(t, /Rita Para llevar · 19:30/)
  assert.match(t, /Bolsa 13 Para llevar · en cuanto esté/)
  assert.match(t, /Alergia: nuez/)
})

test('mientras nada cambie sólo se pregunta por la huella, y la pantalla ni se entera', async () => {
  const antes = m.sesion()
  await m.traerCocina()
  assert.equal(envios('cocina').length, 2)
  assert.ok(envios('cocina')[1].cuerpo.huella)
  assert.equal(m.sesion(), antes)
})

test('un toque se ve al instante, va una vez y con la hora del servidor', async () => {
  ck.adelanto = 3 * 60_000
  ck.minutos = { apurar: 7, atrasada: 14 }
  await m.traerCocina()
  m.alternarPieza('q4:1', 'p2')
  assert.equal(pieza('p2').hecha, true, 'sin esperar a nadie')
  await asienta()
  const [{ cuerpo }] = envios('mover-platillos')
  assert.deepEqual(cuerpo.platillos, [{ cuentaId: 'q4', ids: ['p2'] }])
  assert.equal(cuerpo.hacia, 'listo')
  assert.ok(Math.abs(Date.parse(cuerpo.hechoEn) - Date.now() - ck.adelanto) < 2000, 'corregida con su reloj')
  assert.equal(ck.platillo('p2').estado, 'listo')
  assert.deepEqual(cola(), [])
  await m.traerCocina()
  assert.equal(pieza('p2').hecha, true)
  m.alternarPieza('q4:1', 'p2')
  assert.equal(pieza('p2').hecha, false)
  await asienta()
  assert.deepEqual(envios('regresar-platillos')[0].cuerpo, { cuentaId: 'q4', platillos: ['p2'] })
  assert.equal(ck.platillo('p2').estado, 'en_preparacion')
})

test('empezar, sacar, servir y regresar, cada uno con lo suyo', async () => {
  m.tomarComanda('q4:1')
  assert.ok(laDe(4).vista)
  await asienta()
  m.alternarPieza('q4:1', 'p1')
  m.sacarComanda('q4:1')
  assert.ok(laDe(4).salio, 'sale entera')
  assert.equal(m.enCocina(laDe(4)), false)
  await asienta()
  assert.deepEqual(['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado), ['listo', 'listo', 'listo'])
  m.servirComanda('q4:1')
  assert.ok(laDe(4).servida)
  await asienta()
  assert.deepEqual(['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado), ['entregado', 'entregado', 'entregado'])
  m.regresarComanda('q4:1')
  await asienta()
  assert.ok(m.enCocina(laDe(4)))
  assert.deepEqual(['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado), ['en_preparacion', 'en_preparacion', 'en_preparacion'])
})

test('desde una estación sólo se empieza lo suyo, aunque otra ya haya empezado; lo que ya va no se manda otra vez', async () => {
  const van = () => ['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado)
  m.tomarComanda('q4:1', 'e-barra')
  await asienta()
  assert.deepEqual(van(), ['pendiente', 'pendiente', 'en_preparacion'], 'la barra no puede decir que la parrilla ya empezó')
  m.alternarPieza('q4:1', 'p1')
  m.tomarComanda('q4:1', 'e-brasa')
  await asienta()
  assert.deepEqual(van(), ['listo', 'en_preparacion', 'en_preparacion'])
  assert.deepEqual(envios('mover-platillos').at(-1).cuerpo.platillos, [{ cuentaId: 'q4', ids: ['p2'] }])
  const van3 = envios('mover-platillos').length
  m.tomarComanda('q4:1', 'e-barra')
  m.tomarComanda('q4:1', 'e-brasa')
  await asienta()
  assert.equal(envios('mover-platillos').length, van3, 'ya iban')
})

test('servir una que salió a medias sólo sirve lo que ya está listo', async () => {
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  m.servirComanda('q4:1')
  await asienta()
  assert.deepEqual(['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado), ['entregado', 'pendiente', 'pendiente'])
})

test('Deshacer «Sale» sólo regresa lo que faltaba', async () => {
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  const antes = laDe(4)
  m.sacarComanda('q4:1')
  await asienta()
  assert.equal(m.restaurarComanda(antes), true)
  await asienta()
  assert.deepEqual(['p1', 'p2', 'p3'].map((p) => ck.platillo(p).estado), ['listo', 'en_preparacion', 'en_preparacion'])
})

test('la última pieza no se lleva la ficha de golpe: hay un momento para regresarla', async () => {
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  await m.traerCocina()
  assert.ok(m.enCocina(laDe(7)), 'sigue a la vista')
  m.sacarComanda('q7:1')
  assert.ok(laDe(7).salio)
  assert.equal(envios('mover-platillos').length, 1, 'ya estaba todo: no se manda otra vez')
})

test('lo mismo de varias mesas va en un solo envío, y dice cuál no se pudo', async () => {
  const juntos = m.montones(m.sesion().cocina, 'e-brasa', new Set()).find((x) => x.nombre === 'Tacos')
  assert.equal(juntos.cuantos, 4)
  assert.equal(m.montones(m.sesion().cocina, 'e-brasa', new Set()).length, 2, 'el que trae nota va solo')
  ck.platillo('p4').estado = 'cancelado'
  for (const { c, p } of juntos.piezas) m.terminarPiezas(c.id, [p.id])
  assert.deepEqual([pieza('p2').hecha, pieza('p4').hecha], [true, true])
  await asienta()
  assert.equal(envios('mover-platillos').length, 1)
  assert.deepEqual(envios('mover-platillos')[0].cuerpo.platillos, [{ cuentaId: 'q4', ids: ['p2'] }, { cuentaId: 'q7', ids: ['p4'] }])
  assert.deepEqual([pieza('p2').hecha, pieza('p4').hecha], [true, false], 'la que no se pudo se ve como estaba')
  assert.match(avisos(), /Mesa 7: no se pudo.*Ese platillo se canceló/)
  assert.doesNotMatch(avisos(), /Mesa 4/)
})

test('si no se pudo ninguna, se dice y se ve como estaba', async () => {
  ck.platillo('p4').estado = 'cancelado'
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  assert.equal(pieza('p4').hecha, false)
  assert.match(avisos(), /Mesa 7: no se pudo.*Ese platillo se canceló/)
  assert.deepEqual(cola(), [])
})

test('sin red se sigue marcando; al volver se manda una vez, en orden y con la hora en que pasó', async () => {
  a.hayRed = false
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  const horas = cola().map((t) => t.hechoEn)
  assert.deepEqual([pieza('p1').hecha, pieza('p4').hecha], [false, true])
  assert.equal(cola().length, 3)
  assert.equal(a.pedidas.length, 1, 'no salió nada')
  await recarga()
  assert.equal(pieza('p4').hecha, true, 'recargar no lo pierde')
  a.hayRed = true
  await m.mandarToques()
  assert.deepEqual(a.pedidas.slice(1).map((x) => x.ruta), ['mover-platillos', 'regresar-platillos', 'mover-platillos'])
  assert.deepEqual(ck.cambios.map((x) => [x.id, x.estado]), [['p1', 'listo'], ['p1', 'en_preparacion'], ['p4', 'listo']])
  assert.equal(ck.cambios[2].en, horas[2])
  await m.mandarToques()
  assert.equal(a.pedidas.length, 4)
  assert.deepEqual(cola(), [])
})

test('se pierde la respuesta: se repite con la misma clave y no se hace dos veces', async () => {
  a.red['mover-platillos'] = 'pierde'
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  assert.equal(cola().length, 1)
  assert.equal(pieza('p1').hecha, true)
  ck.platillo('p1').estado = 'en_preparacion'
  a.red = {}
  await m.mandarToques()
  const [uno, dos] = envios('mover-platillos')
  assert.equal(uno.clave, dos.clave)
  assert.deepEqual(uno.cuerpo, dos.cuerpo)
  assert.equal(ck.cambios.length, 1, 'el motor lo hizo una vez')
  await m.traerCocina()
  assert.equal(pieza('p1').hecha, false, 'y manda lo que diga el servidor, que otro ya había regresado')
})

test('el servidor tropieza: se queda guardado y se repite', async () => {
  a.red['mover-platillos'] = 'cae'
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  await assert.rejects(m.mandarToques(), (e) => e.codigo === 'SERVIDOR')
  assert.equal(cola().length, 1)
  a.red = {}
  await m.mandarToques()
  assert.equal(ck.platillo('p1').estado, 'listo')
})

test('otro aparato ya lo había servido: se dice y no regresa', async () => {
  ck.platillo('p4').estado = 'entregado'
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  assert.match(avisos(), /Mesa 7 ya iba más adelante.*Alguien ya lo había servido/)
  assert.equal(ck.platillo('p4').estado, 'entregado')
})

test('una lectura que salió antes que el toque no lo borra', async () => {
  let suelta
  a.red.cocina = { espera: new Promise((listo) => (suelta = listo)) }
  ck.minutos = { apurar: 6, atrasada: 14 }
  const leyendo = m.traerCocina()
  await asienta()
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  a.red = {}
  suelta()
  await leyendo
  assert.equal(pieza('p4').hecha, true)
})

test('en el aparato no se guarda ningún nombre: sólo ids y horas', async () => {
  await abre(COCINA, [co('b', BRASA, [pl('p1', 'Tacos')], { paraLlevar: { numero: 12, nombre: 'Rita', prometida: null } })])
  a.hayRed = false
  m.alternarPieza('b:1', 'p1')
  await asienta()
  assert.equal(cola().length, 1)
  assert.doesNotMatch([...a.local.values()].join(), /Rita|Tacos|Memo/)
})

test('recargar sin red deja leer la alergia y la nota; de quién es la bolsa llega con la respuesta', async () => {
  await abre(COCINA, [co('b', BRASA, [pl('p1', 'Tacos', { alergia: 'nuez', nota: 'sin sal' })], { paraLlevar: { numero: 12, nombre: 'Rita', prometida: null } })])
  assert.match(dice(), /Rita/)
  assert.doesNotMatch([...a.deLaPestana.values()].join(), /Rita/)
  a.hayRed = false
  await recarga()
  assert.match(dice(), /Bolsa 12/)
  assert.match(dice(), /Alergia: nuez/)
  assert.match(dice(), /sin sal/)
  a.hayRed = true
  await m.traerCocina()
  assert.match(dice(), /Rita/)
})

test('lo que tocó una persona ni se enseña ni se manda con la sesión de otra; al volver, sí', async () => {
  a.red['mover-platillos'] = 'noLlega'
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  m.salir()
  a.red = {}
  await entra(m, OTRA)
  await m.traerCocina()
  await m.mandarToques()
  assert.equal(pieza('p1').hecha, false)
  assert.equal(envios('mover-platillos').length, 0)
  m.salir()
  await entra(m, COCINA)
  await m.traerCocina()
  await m.mandarToques()
  assert.equal(ck.platillo('p1').estado, 'listo')
})

test('al salir, en la pestaña no queda nada de sus comandas', async () => {
  assert.ok(a.deLaPestana.get('morphiqpos-comandas'))
  m.salir()
  assert.equal(a.deLaPestana.get('morphiqpos-comandas'), undefined)
})

test('lo cancelado se queda tachado con quién lo quitó hasta «enterado», aunque lo demás ya haya salido', async () => {
  Object.assign(ck.platillo('p1'), { estado: 'cancelado', cancelado: { quien: 'Memo Prueba', en: '' } })
  await m.traerCocina()
  assert.match(dice(), /Memo lo canceló: no se prepara/)
  m.terminarPiezas('q4:1', ['p2', 'p3'])
  m.sacarComanda('q4:1')
  await asienta()
  assert.ok(laDe(4).salio, 'quien atiende ya puede llevarla')
  assert.ok(m.enCocina(laDe(4)), 'y en cocina sigue hasta que lo vean')
  m.darseEnterado('q4:1', 'p1')
  assert.equal(m.enCocina(laDe(4)), false)
  await asienta()
  assert.deepEqual(envios('cancelacion-vista')[0].cuerpo, { platillos: ['p1'] })
  assert.equal(ck.platillo('p1'), undefined)
})

test('una comanda cancelada entera no se «empieza», y al darse por enterado se va', async () => {
  Object.assign(ck.platillo('p4'), { estado: 'cancelado', cancelado: { quien: null, en: '' } })
  await m.traerCocina()
  assert.ok(laDe(7).vista)
  m.darseEnterado('q7:1', 'p4')
  assert.equal(laDe(7), undefined)
  await asienta()
  assert.equal(ck.comandas.length, 2)
})

test('la mesa ya pagó y su comida sigue en el fuego: no desaparece, y al terminarse se da por servida', async () => {
  for (const c of ck.comandas) if (c.cuentaId === 'q7') c.cobrada = true
  await m.traerCocina()
  assert.ok(m.enCocina(laDe(7)))
  assert.equal(laDe(7).alCobrar, true)
  m.sacarComanda('q7:1')
  assert.ok(laDe(7).servida)
  await asienta()
  assert.equal(ck.platillo('p4').estado, 'entregado')
})

test('ver por estación viene apagado y lo prende el negocio; la ligera no se queda sin sus tarjetas', async () => {
  m.ponerMia({ id: 'e-brasa' })
  assert.equal(m.enPapeles(), false)
  assert.match(dice(), /Todo listo|Empezar/)
  ck.porEstacion = true
  await m.traerCocina()
  assert.equal(m.enPapeles(), true)
  const t = dice()
  assert.match(t, /Por comanda/)
  assert.match(t, /Arrachera/)
  assert.doesNotMatch(t, /Limonada/, 'sólo lo suyo')
})

test('quien no puede ver Cocina lo lee con las palabras del servidor, no «al corriente»', async () => {
  await abre(COCINA, [])
  assert.match(dice(), /Cocina al corriente/)
  m = await pantalla.abrir((a = conCocina(aparato('Otra', srv), () => ck)))
  assert.match(dice(), /Buscando las comandas/)
  assert.doesNotMatch(dice(), /al corriente/)
})

test('una estación no manda si la sesión venció: se queda guardado y se pide entrar', async () => {
  a.sesion = null
  m.alternarPieza('q4:1', 'p1')
  await asienta()
  assert.equal(m.dondeVa().fase, 'saliendo')
  assert.equal(cola().length, 1)
})

// ─── Configuración → Cocina ─────────────────────────────────────────────────

test('la configuración enseña las partes de su carta, y los dibujos del pase no se quedan sin dueño', async () => {
  await entra(m, DUENA)
  await m.traerAjustes()
  const c = m.estaciones.cocinaGuardada()
  assert.deepEqual(c.partes.map((p) => p.nombre), ['Parrilla', 'Bebidas frías', 'Postres'])
  assert.deepEqual([m.platillosDe(c, 'e-brasa'), m.platillosDe(c, 'e-barra')], [5, 7])
  assert.equal(m.lasQueVanAparte(c, 'c-1'), '1 va a Bebidas')
  const pase = m.paraElPase(c)
  assert.equal(pase.de.bebidas, 'e-barra')
  assert.equal(m.dibujosDe(c).postres, 'c-3')
  assert.ok(Object.values(pase.de).every((id) => c.estaciones.some((e) => e.id === id)))
})

test('sólo se manda lo que cambió, y «Deshacer» también se guarda', async () => {
  await entra(m, DUENA)
  await m.traerAjustes()
  const antes = m.estaciones.cocinaGuardada()
  assert.equal(await m.estaciones.guardarEstaciones({ ...antes, roja: 20, de: { ...antes.de, 'c-3': 'e-barra' } }), true)
  assert.deepEqual(envios('fijar-cocina')[0].cuerpo, { version: 3, cambios: [{ que: 'prepara', categoriaId: 'c-3', estacionId: 'e-barra' }, { que: 'minutos', apurar: 8, atrasada: 20 }] })
  await m.estaciones.guardarEstaciones(antes)
  assert.equal(ck.minutos.atrasada, 14)
  assert.equal(ck.categorias[2].estacionId, 'e-brasa')
  assert.equal(envios('fijar-cocina')[1].cuerpo.version, 4)
})

test('arrastrar los minutos es un solo envío, y lo que llega de cocina no lo pisa mientras', async () => {
  await entra(m, DUENA)
  await m.traerAjustes()
  const c = m.estaciones.cocinaGuardada()
  const van = [15, 16, 17].map((roja) => m.estaciones.guardarEstaciones({ ...c, roja }))
  await m.traerCocina()
  assert.equal(m.estaciones.cocinaGuardada().roja, 17)
  assert.deepEqual(await Promise.all(van), [false, false, true])
  assert.equal(envios('fijar-cocina').length, 1)
  assert.equal(ck.minutos.atrasada, 17)
})

test('otra persona cambió lo mismo: lo dice el servidor y se ve cómo quedó', async () => {
  await entra(m, DUENA)
  await m.traerAjustes()
  ck.version = 9
  ck.minutos = { apurar: 5, atrasada: 9 }
  await assert.rejects(m.estaciones.guardarEstaciones({ ...m.estaciones.cocinaGuardada(), roja: 20 }), /Dora cambió esto/)
  await asienta()
  assert.equal(m.estaciones.cocinaGuardada().roja, 9)
})

test('la voz es de este aparato: no le habla al servidor', async () => {
  assert.equal(m.estaciones.guardarEstaciones({ ...m.estaciones.cocinaGuardada(), lee: true }), true)
  assert.equal(envios('fijar-cocina').length, 0)
  await recarga()
  assert.equal(m.estaciones.cocinaGuardada().lee, true)
})

test('una estación nueva va con su parte de la carta; al quitar una, el motor reparte lo suyo', () => {
  const c = { ...m.estaciones.cocinaGuardada(), partes: ck.categorias, de: { 'c-1': 'e-brasa', 'c-2': 'e-barra', 'c-3': 'e-brasa' } }
  const { queda, id } = m.conEstacion(c, 'c-3')
  assert.match(id, /^[0-9a-f-]{36}$/)
  assert.deepEqual(m.diferencias(c, queda).map((x) => [x.que, x.prepara]), [['agregar', ['c-3']]])
  assert.deepEqual(m.diferencias(c, m.sinEstacion(c, 'e-barra')), [{ que: 'quitar', id: 'e-barra' }])
  assert.deepEqual(m.diferencias(m.sinEstacion(c, 'e-barra'), c).map((x) => [x.que, x.id, x.prepara]), [['agregar', 'e-barra', ['c-2']]], 'deshacerlo la regresa con lo suyo')
})

// ─── Quien atiende ──────────────────────────────────────────────────────────

test('regresar un platillo cancelado y un descuento: una vez cada uno, con su cuenta', async () => {
  await entra(m, DUENA)
  await Promise.all([m.regresarRenglon('q4', 'r-p1'), m.regresarRenglon('q4', 'r-p1')])
  await m.regresarDescuento('q4')
  assert.deepEqual(envios('regresar-renglon').map((x) => x.cuerpo), [{ cuentaId: 'q4', lineaId: 'r-p1' }])
  assert.deepEqual(envios('regresar-descuento').map((x) => x.cuerpo), [{ cuentaId: 'q4' }])
})

test('el vigía: a cocina le llegan solas y no pide mesas; lo que se tocó sin red sale en cuanto vuelve', async () => {
  await abre(COCINA)
  a.hayRed = false
  m.alternarPieza('q7:1', 'p4')
  await asienta()
  a.hayRed = true
  a.pedidas.length = srv.llego.length = 0
  const para = m.arrancarMotor()
  for (let i = 0; i < 60 && !envios('cocina').length; i++) await new Promise((listo) => setTimeout(listo, 20))
  para()
  assert.deepEqual(a.pedidas.map((x) => x.ruta), ['mover-platillos', 'cocina'], 'primero lo suyo y luego cómo va')
  assert.equal(ck.platillo('p4').estado, 'listo')
  assert.ok(!srv.llego.some((x) => x.ruta === 'mesas'))
})

test('si a quien atiende no le tocan las comandas, sus mesas llegan igual', async () => {
  await abre(MESERO)
  ck.niega = 'Tu puesto no ve Cocina.'
  const para = m.arrancarMotor()
  for (let i = 0; i < 60 && !m.sesion().comandasDelMotor?.porque; i++) await new Promise((listo) => setTimeout(listo, 20))
  para()
  assert.equal(m.sesion().comandasDelMotor.porque, 'Tu puesto no ve Cocina.')
  assert.ok(m.sesion().mesas.length > 0)
})

test('quien atiende ve sus comandas en su mesa', async () => {
  await abre(MESERO, [co('q1', BRASA, [pl('p9', 'Tacos', { estado: 'listo' })], { esMia: true, salio: new Date(HOY).toISOString(), empezo: new Date(HOY).toISOString() })])
  assert.equal(laDe(1).propia, true)
  assert.equal(m.sesion().mesas.find((x) => x.n === 1)?.cocina?.fase, 'listo')
})

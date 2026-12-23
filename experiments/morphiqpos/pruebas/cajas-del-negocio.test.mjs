// Lo que se les hace a las cajas del negocio (P05): el monto de todas y el de una, añadir, nombrar, pintar, ordenar, quitar,
// deshacer y guardar, y a quién le pide PIN cada regla. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const CLAVE = 'morphiqpos-cajas'
let dir, m
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
const cajon = new Map()
let lleno = false
/** Lo que oye la ventana: así se prueba lo que hace la otra. */
const oyen = []
globalThis.document = nada
globalThis.localStorage = {
  getItem: (k) => cajon.get(k) ?? null,
  setItem(k, v) {
    if (lleno && k === CLAVE) throw new Error('lleno')
    cajon.set(k, String(v))
  },
  removeItem: (k) => void cajon.delete(k),
}
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location ??= { pathname: '/', search: '', hash: '', href: 'http://localhost/' }
globalThis.window = new Proxy({ addEventListener: (que, f) => que === 'storage' && oyen.push(f), localStorage: globalThis.localStorage, setTimeout, clearTimeout }, { get: (o, k) => (k in o ? o[k] : k in globalThis ? globalThis[k] : nada) })

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'cajas-negocio-'))
  const contents = `export * from '~/site/reglas-caja'; export { cajasDelNegocio, nombreDeCaja, reglasDeCaja, guardarCajas, CAJAS_AL_EMPEZAR } from '~/site/cajas'; export { CAJAS_DE_FABRICA, leerCajas, mismasCajas, montoDeCaja, TOPE_FONDO } from '~/data/cajas'; export { CONCEPTOS_SALIDA } from '~/data/caja'; export * from '~/site/sesion'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  lleno = false
  cajon.clear()
  m.guardarCajas(m.CAJAS_AL_EMPEZAR)
  m.ponerCajaDeEjemplo('cerrada')
})

const vivas = () => m.cajasVivas()
const nombres = () => vivas().cajas.map((c) => c.nombre)
const deLaCaja = (id) => vivas().cajas.find((c) => c.id === id)
const loGuardado = () => m.leerCajas(JSON.parse(cajon.get(CLAVE) ?? 'null'))
const bien = (r) => (assert.equal(r.ok, true, r.porque), r)
const mal = (r, dice) => (assert.equal(r.ok, false), assert.match(r.porque, dice), r)
/** Lo que hace otra ventana de este aparato: guarda lo suyo y ésta se entera. */
const otraVentana = (c) => {
  if (c) cajon.set(CLAVE, JSON.stringify(c))
  else cajon.delete(CLAVE)
  oyen.forEach((f) => f({ key: CLAVE }))
}

test('de fábrica todo está como antes de P05, y no se guarda nada', () => {
  assert.deepEqual(m.cajasDelNegocio(), { cajas: [{ id: 'barra', nombre: 'Barra', color: '#2f7d74' }, { id: 'salon', nombre: 'Salón', color: '#f2743a' }, { id: 'terraza', nombre: 'Terraza', color: '#f0b23c' }, { id: 'llevar', nombre: 'Para llevar', color: '#4a6cf0' }], monto: 2000 })
  assert.equal(vivas().llenas, true)
  assert.equal(vivas().puedeDeshacer, false)
  assert.equal(m.reglasDeCaja().cocina, 30)
  assert.equal(cajon.has(CLAVE), false)
  // Volver a lo de fábrica deja el aparato como nuevo.
  bien(m.ponerMonto(150_000))
  assert.equal(cajon.has(CLAVE), true)
  bien(m.ponerMonto(200_000))
  assert.equal(cajon.has(CLAVE), false)
})

test('lo que se lee es el mismo objeto mientras nada cambie: la pantalla no se dibuja de más', () => {
  assert.equal(vivas(), vivas())
  assert.equal(m.cajasDelNegocio(), m.cajasDelNegocio())
  const antes = vivas()
  bien(m.ponerMonto(200_000))
  assert.equal(vivas(), antes)
})

test('el monto de todas, el de una y volver a como todas', () => {
  bien(m.ponerMonto(150_050))
  assert.equal(m.cajasDelNegocio().monto, 1500.5)
  bien(m.ponerMontoDeCaja('llevar', 50_000))
  assert.deepEqual(m.comoAbre('llevar'), { montoCentavos: 50_000 })
  assert.equal(m.comoAbre('barra').montoCentavos, 150_050)
  bien(m.ponerMontoDeCaja('llevar', null))
  assert.equal('montoCentavos' in deLaCaja('llevar'), false)
  assert.equal(m.comoAbre('llevar').montoCentavos, 150_050)
  const antes = vivas()
  for (const x of [0, -1, 1.5, NaN, Infinity, '200000', (m.TOPE_FONDO + 1) * 100]) {
    mal(m.ponerMonto(x), /con cuánto/)
    mal(m.ponerMontoDeCaja('llevar', x), /con cuánto/)
  }
  mal(m.ponerMontoDeCaja('no-existe', 100), /ya se quitó/)
  assert.equal(vivas(), antes)
})

test('«Abrir caja» propone lo fijo; lo que dejó el corte se dice aparte, y un turno abierto no cambia', () => {
  m.abrirTurno(2000, 'Ana Prueba')
  m.cerrarTurno(1350.5)
  const { aqui } = m.sesion()
  assert.deepEqual(m.comoAbre(aqui), { montoCentavos: 200_000, dejoCentavos: 135_050 })
  m.abrirTurno(2000, 'Ana Prueba')
  bien(m.ponerMonto(300_000))
  bien(m.ponerMontoDeCaja(aqui, 80_000))
  assert.equal(m.sesion().turno.fondo, 2000)
  m.cerrarTurno(800)
  assert.deepEqual(m.comoAbre(aqui), { montoCentavos: 80_000 })
  // Una que nunca se ha usado no dejó nada.
  assert.deepEqual(m.comoAbre('llevar'), { montoCentavos: 300_000 })
})

test('caben cuatro; la nueva trae el lugar y el color que siguen, y un id que nadie ha usado', () => {
  mal(m.anadirCaja(), /Caben 4/)
  bien(m.quitarCaja('llevar'))
  assert.equal(vivas().llenas, false)
  const { id } = bien(m.anadirCaja())
  assert.deepEqual(vivas().cajas.at(-1), { id, nombre: 'Para llevar', color: '#4a6cf0' })
  assert.notEqual(id, 'llevar')
  bien(m.quitarCaja(id))
  const otra = bien(m.anadirCaja()).id
  assert.notEqual(otra, id)
  bien(m.nombrarCaja(otra, 'Patio'))
  bien(m.quitarCaja('barra'))
  bien(m.anadirCaja())
  assert.deepEqual(nombres(), ['Salón', 'Terraza', 'Patio', 'Barra'])
  assert.equal(new Set(vivas().cajas.map((c) => c.color)).size, 4)
})

test('una caja nueva no hereda los cortes de la que se quitó, ni siquiera si se deshizo', () => {
  bien(m.quitarCaja('llevar'))
  const { id } = bien(m.anadirCaja())
  m.usarCaja(id)
  m.abrirTurno(500, 'Ana Prueba')
  m.registrarMovimiento('Hielo', -80)
  m.cerrarTurno(900)
  bien(m.deshacerCajas())
  const nueva = bien(m.anadirCaja()).id
  assert.notEqual(nueva, id)
  assert.equal(m.cajaDe(m.sesion(), nueva).turnoPrevio, null)
  assert.equal(m.cajaDe(m.sesion(), id).turnoPrevio.fondo, 500)
})

test('los nombres no se repiten, sin importar mayúsculas, acentos ni espacios', () => {
  for (const n of ['Barra', ' barra ', 'BÁRRA', 'para  LLEVAR']) {
    mal(m.nombrarCaja('salon', n), /Ya hay una caja que se llama «/)
    assert.match(m.nombreRepetido('salon', n), /Ya hay/)
  }
  mal(m.nombrarCaja('salon', '   '), /cómo se llama/)
  mal(m.nombrarCaja('salon', 'x'.repeat(41)), /40 letras/)
  assert.equal(m.nombreDeCaja('salon'), 'Salón')
  bien(m.nombrarCaja('salon', ' Salón   grande '))
  assert.equal(m.nombreDeCaja('salon'), 'Salón grande')
  // El suyo, escrito de otra forma, sí.
  assert.equal(m.nombreRepetido('salon', 'SALON GRANDE'), null)
  // La ñ no es una n con acento.
  bien(m.nombrarCaja('barra', 'Cabana'))
  bien(m.nombrarCaja('terraza', 'Cabaña'))
})

test('pintar y ordenar', () => {
  bien(m.pintarCaja('barra', '#cf4f7d'))
  mal(m.pintarCaja('barra', 'rojo'), /color/)
  bien(m.moverCaja('llevar', 0))
  assert.deepEqual(nombres(), ['Para llevar', 'Barra', 'Salón', 'Terraza'])
  bien(m.moverCaja('llevar', 99))
  bien(m.moverCaja('salon', -3))
  assert.deepEqual(nombres(), ['Salón', 'Barra', 'Terraza', 'Para llevar'])
  assert.equal(deLaCaja('barra').color, '#cf4f7d')
  mal(m.moverCaja('no-existe', 1), /ya se quitó/)
})

test('con turno abierto no se quita: dice quién y desde cuándo, aquí o en otro aparato', () => {
  assert.deepEqual(mal(m.quitarCaja('salon'), /^Itzel la tiene abierta desde las 13:00\.$/).tiene, { quien: 'Itzel Ramírez', desde: '13:00' })
  assert.deepEqual(deLaCaja('salon').turno, { quien: 'Itzel Ramírez', desde: '13:00' })
  assert.equal(deLaCaja('barra').turno, undefined)
  m.abrirTurno(2000, 'Ana Prueba')
  mal(m.quitarCaja('barra'), /^Ana la tiene/)
  m.ponerCajaDeEjemplo('ayer')
  assert.ok(mal(m.quitarCaja('barra'), /abierta desde ayer\.$/).tiene.dia)
})

test('siempre queda una, y quitar conserva el nombre, el corte y los movimientos', () => {
  m.guardarCajas({ ...m.CAJAS_DE_FABRICA, cajas: m.CAJAS_DE_FABRICA.cajas.filter((c) => ['barra', 'llevar'].includes(c.id)) })
  m.abrirTurno(2000, 'Ana Prueba')
  m.registrarMovimiento('Hielo', -80)
  m.cerrarTurno(2000)
  const previo = m.sesion().turnoPrevio
  bien(m.quitarCaja('barra'))
  // Este aparato pasa a la que queda.
  assert.equal(m.sesion().aqui, 'llevar')
  assert.equal(m.nombreDeCaja('barra'), 'Barra')
  const suya = m.cajaDe(m.sesion(), 'barra')
  assert.deepEqual([suya.turnoPrevio, suya.movimientos.map((x) => x.monto)], [previo, [-80]])
  mal(m.quitarCaja('llevar'), /al menos una/)
  // Con ella guardada, al recargar se sigue sabiendo.
  assert.deepEqual(loGuardado().quitadas.map((c) => c.nombre), ['Barra'])
})

test('deshacer regresa el último cambio, uno solo', () => {
  mal(m.deshacerCajas(), /nada que deshacer/)
  bien(m.ponerMonto(100_000))
  bien(m.pintarCaja('barra', '#cf4f7d'))
  bien(m.deshacerCajas())
  assert.equal(deLaCaja('barra').color, '#2f7d74')
  assert.equal(vivas().montoCentavos, 100_000)
  assert.equal(vivas().puedeDeshacer, false)
  mal(m.deshacerCajas(), /nada/)
  bien(m.quitarCaja('barra'))
  bien(m.deshacerCajas())
  assert.deepEqual(nombres(), ['Barra', 'Salón', 'Terraza', 'Para llevar'])
  assert.deepEqual(loGuardado().quitadas, [])
})

test('teclear o arrastrar es un solo cambio, y si vuelve a donde empezó no hay nada que deshacer', () => {
  bien(m.ponerMonto(100))
  for (const x of [1500, 15_000, 150_000]) bien(m.ponerMonto(x, { sigue: true }))
  bien(m.deshacerCajas())
  assert.equal(vivas().montoCentavos, 200_000)
  bien(m.ponerRegla('cocina', 35))
  bien(m.ponerRegla('cocina', 30, { sigue: true }))
  assert.equal(vivas().puedeDeshacer, false)
  // `sigue` de otra cosa no se junta con lo de antes.
  bien(m.ponerMonto(100_000))
  bien(m.ponerRegla('cocina', 50, { sigue: true }))
  bien(m.deshacerCajas())
  assert.equal(vivas().montoCentavos, 100_000)
})

test('no se deshace «añadir» si esa caja ya se abrió', () => {
  bien(m.quitarCaja('llevar'))
  const { id } = bien(m.anadirCaja())
  m.usarCaja(id)
  m.abrirTurno(2000, 'Ana Prueba')
  mal(m.deshacerCajas(), /^Ana la tiene abierta/)
  assert.ok(deLaCaja(id))
  m.cerrarTurno(2000)
  bien(m.deshacerCajas())
  assert.equal(deLaCaja(id), undefined)
  assert.notEqual(m.sesion().aqui, id)
})

test('si el aparato no deja guardar, el cambio se ve y se puede reintentar', () => {
  lleno = true
  bien(m.ponerMonto(150_000))
  assert.deepEqual([vivas().montoCentavos, vivas().guardado], [150_000, false])
  mal(m.reintentarGuardarCajas(), /Libera espacio/)
  lleno = false
  bien(m.reintentarGuardarCajas())
  assert.equal(vivas().guardado, true)
  assert.equal(loGuardado().montoCentavos, 150_000)
})

test('otra ventana: se toman sus cambios, y lo que aquí se podía deshacer ya no', () => {
  bien(m.ponerMonto(150_000))
  otraVentana({ ...m.CAJAS_DE_FABRICA, montoCentavos: 90_000 })
  assert.equal(vivas().montoCentavos, 90_000)
  mal(m.deshacerCajas(), /nada/)
  otraVentana(null)
  assert.deepEqual(m.cajasDelNegocio().monto, 2000)
})

test('otra ventana quitó la que aquí está abierta: se queda hasta su corte', () => {
  m.abrirTurno(2000, 'Ana Prueba')
  const sin = { ...m.CAJAS_DE_FABRICA, cajas: m.CAJAS_DE_FABRICA.cajas.slice(1), quitadas: m.CAJAS_DE_FABRICA.cajas.slice(0, 1) }
  otraVentana(sin)
  assert.ok(deLaCaja('barra'))
  assert.equal(m.sesion().aqui, 'barra')
  m.cerrarTurno(2000)
  otraVentana(sin)
  assert.equal(deLaCaja('barra'), undefined)
  assert.equal(m.sesion().aqui, 'llevar')
})

test('una ventana que no se enteró no borra lo que se cambió en otra: pone encima sólo lo suyo', () => {
  const [barra, salon, ...demas] = m.CAJAS_DE_FABRICA.cajas
  const afuera = { ...m.CAJAS_AL_EMPEZAR, montoCentavos: 300_000, cajas: [salon, ...demas], quitadas: [barra] }
  const cambios = {
    color: [() => m.pintarCaja('salon', m.COLORES_DE_CAJA.at(-1)), (g) => g.cajas[0].color === m.COLORES_DE_CAJA.at(-1)],
    nombre: [() => m.nombrarCaja('salon', 'Patio'), (g) => g.cajas[0].nombre === 'Patio'],
    regla: [() => m.ponerRegla('cocina', 45), (g) => g.reglas.cocina === 45],
    orden: [() => m.moverCaja('salon', 1), (g) => g.cajas[1].id === 'salon'],
    suya: [() => m.ponerMontoDeCaja('salon', 120_000), (g) => m.montoDeCaja(g, 'salon') === 120_000],
    otra: [() => m.anadirCaja(), (g) => g.cajas.length === afuera.cajas.length + 1],
    quitar: [() => m.quitarCaja('llevar'), (g) => !g.cajas.some((c) => c.id === 'llevar')],
  }
  for (const abierta of [false, true])
    for (const [cual, [haz, quedo]] of Object.entries(cambios)) {
      cajon.clear()
      m.guardarCajas(m.CAJAS_AL_EMPEZAR)
      m.ponerCajaDeEjemplo('cerrada')
      m.usarCaja('barra')
      if (abierta) m.abrirTurno(2000, 'Ana Prueba')
      cajon.set(CLAVE, JSON.stringify(afuera))
      // Con la que sigue abierta aquí ya son cuatro: la nueva espera a su corte.
      if (cual === 'otra' && abierta) {
        mal(haz(), /Caben 4/)
        continue
      }
      bien(haz())
      const g = loGuardado()
      assert.ok(quedo(g), `${cual}: lo de aquí se guardó`)
      assert.equal(g.montoCentavos, 300_000, `${cual}: el monto de la otra ventana sigue`)
      assert.ok(!g.cajas.some((c) => c.id === 'barra'), `${cual}: la que se quitó no regresa`)
      assert.ok(g.quitadas.some((c) => c.id === 'barra'), `${cual}: y se sabe cómo se llamaba`)
      assert.equal(vivas().montoCentavos, 300_000)
      // La que aquí está abierta se ve hasta su corte, y nada más aquí.
      assert.equal(!!deLaCaja('barra'), abierta, cual)
      assert.equal(m.sesion().aqui === 'barra', abierta, cual)
    }
  m.cerrarTurno(2000, 2000)
  m.tomarCajasGuardadas()
  assert.equal(deLaCaja('barra'), undefined)
  assert.notEqual(m.sesion().aqui, 'barra')
})

test('deshacer en una ventana que no se enteró no regresa lo que la otra cambió', () => {
  bien(m.ponerMonto(150_000))
  cajon.set(CLAVE, JSON.stringify({ ...m.CAJAS_AL_EMPEZAR, montoCentavos: 90_000 }))
  mal(m.deshacerCajas(), /nada/)
  assert.equal(loGuardado().montoCentavos, 90_000)
})

test('lo que este aparato no pudo guardar no se pierde con el siguiente cambio', () => {
  lleno = true
  bien(m.ponerMonto(150_000))
  bien(m.ponerRegla('cocina', 45))
  assert.deepEqual([vivas().montoCentavos, vivas().reglas.cocina, vivas().guardado], [150_000, 45, false])
  lleno = false
  bien(m.reintentarGuardarCajas())
  assert.deepEqual([loGuardado().montoCentavos, loGuardado().reglas.cocina], [150_000, 45])
})

test('la que cambió en otra ventana se sabe en cualquier pantalla, aunque no haya cargado las reglas de caja', async () => {
  const contents = `export * from '~/site/sesion'; export * from '~/site/cajas'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'sola.mjs'), alias: { '~': SRC }, define: { __MOTOR__: 'false' }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
  const sola = await import(pathToFileURL(path.join(dir, 'sola.mjs')).href)
  sola.ponerCajaDeEjemplo('cerrada')
  sola.usarCaja('barra')
  otraVentana({ ...m.CAJAS_AL_EMPEZAR, montoCentavos: 300_000, cajas: m.CAJAS_DE_FABRICA.cajas.slice(1), quitadas: m.CAJAS_DE_FABRICA.cajas.slice(0, 1) })
  assert.deepEqual([sola.cajasDelNegocio().monto, sola.cajasDelNegocio().cajas[0].id, sola.conCuantoAbre('salon')], [3000, 'salon', 300_000])
  assert.notEqual(sola.sesion().aqui, 'barra')
})

test('deshacer que se quitó la caja de este aparato también lo regresa a ella', () => {
  m.usarCaja('barra')
  bien(m.quitarCaja('barra'))
  const otra = m.sesion().aqui
  assert.notEqual(otra, 'barra')
  bien(m.deshacerCajas())
  assert.ok(deLaCaja('barra'))
  assert.equal(m.sesion().aqui, 'barra')
  // Si desde entonces este aparato ya abrió la otra, o escogió una, ahí se queda.
  bien(m.quitarCaja('barra'))
  m.abrirTurno(2000, 'Ana Prueba')
  bien(m.deshacerCajas())
  assert.equal(m.sesion().aqui, otra)
  m.cerrarTurno(2000, 2000)
  m.usarCaja('barra')
  bien(m.pintarCaja('salon', m.COLORES_DE_CAJA.at(-1)))
  m.usarCaja('salon')
  bien(m.deshacerCajas())
  assert.equal(m.sesion().aqui, 'salon', 'un cambio que no lo movió no lo mueve al deshacerse')
})

test('las reglas sólo aceptan lo que sirve, y lo guardado que no sirve vuelve a lo de fábrica', () => {
  const { reglas } = m.CAJAS_DE_FABRICA
  for (const [cual, valores] of Object.entries({ retiroCentavos: [-1, 0.5, '500'], pagan: ['nadie', 1], cancela: ['x'], cocina: [-5, 51, 2.5], comision: [-1, 3.5], sale: ['fax'], costos: ['no', 1] })) {
    for (const v of [...valores, ...(cual === 'comision' ? [] : [null]), undefined]) {
      mal(m.ponerRegla(cual, v), /no sirve/)
      assert.deepEqual(m.leerCajas({ reglas: { ...reglas, [cual]: v } }).reglas, reglas)
    }
  }
  bien(m.ponerRegla('sale', 'pdf'))
  bien(m.ponerRegla('retiroCentavos', 0))
  assert.deepEqual(loGuardado().reglas, { ...m.CAJAS_AL_EMPEZAR.reglas, sale: 'pdf', retiroCentavos: 0 })
})

test('la comisión de la terminal llega a 10 %; más que eso no se guarda, y dice hasta dónde', () => {
  assert.equal(m.TOPE_COMISION, 1_000)
  bien(m.ponerRegla('comision', 1_000))
  for (const v of [1_001, 9_999, 10_000]) {
    mal(m.ponerRegla('comision', v), /^La comisión llega hasta 10 %\.$/)
    assert.equal(m.reglasDeCaja().comision, 1_000)
    // Lo que ya estaba guardado de más se lee como si no se hubiera escrito.
    assert.equal(m.leerCajas({ reglas: { ...m.CAJAS_DE_FABRICA.reglas, comision: v } }).reglas.comision, null)
  }
})

test('el 3.5 % es de la demostración; un negocio de verdad empieza sin comisión, y no se enseña hasta que la escribe', async () => {
  assert.equal(m.reglasDeCaja().comision, 350)
  assert.equal(cajon.get(CLAVE), undefined)
  // Lo demás es igual en los dos.
  assert.deepEqual({ ...m.CAJAS_AL_EMPEZAR, reglas: { ...m.CAJAS_AL_EMPEZAR.reglas, comision: null } }, m.CAJAS_DE_FABRICA)
  // Vaciarla también se puede, y se queda vacía al volver a entrar.
  bien(m.ponerRegla('comision', null))
  assert.equal(m.comisionDe(100_00), null)
  assert.equal(loGuardado().reglas.comision, null)

  cajon.clear()
  const contents = `export { reglasDeCaja } from '~/site/cajas'; export { comisionDe } from '~/site/reglas-caja'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'real.mjs'), alias: { '~': SRC }, define: { __MOTOR__: 'true' }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  const real = await import(pathToFileURL(path.join(dir, 'real.mjs')).href)
  assert.equal(real.reglasDeCaja().comision, null)
  assert.equal(real.comisionDe(29_379_50), null)
})

test('un retiro pide PIN desde su cantidad, las propinas siempre; lo que se compra y cancelar siguen su regla', () => {
  const [proveedor, retiro, compra, propinas] = m.CONCEPTOS_SALIDA
  assert.deepEqual([49_999, 50_000, -50_000].map((c) => m.pideSalida(retiro, c)), ['libre', 'pin', 'pin'])
  assert.deepEqual([proveedor, compra, propinas].map((c) => m.pideSalida(c, 49_999)), ['libre', 'libre', 'pin'])
  bien(m.ponerRegla('retiroCentavos', 0))
  assert.deepEqual([retiro, compra, propinas].map((c) => m.pideSalida(c, 100)), ['pin', 'pin', 'pin'])
  for (const [pagan, pide] of [['caja', 'libre'], ['ambos', 'pin'], ['almacen', 'pin'], ['gerencia', 'pin']]) {
    m.ponerRegla('pagan', pagan)
    assert.deepEqual([proveedor, compra].map((c) => m.pideSalida(c, 100)), [pide, pide], pagan)
  }
  assert.equal(m.pideCancelar(), 'pin')
  bien(m.ponerRegla('cancela', 'gerencia'))
  assert.equal(m.pideCancelar(), 'no')
})

test('la comisión se redondea al centavo, y con 0 % no hay nada que decir', () => {
  assert.deepEqual(m.comisionDe(29_379_50), { cobraCentavos: 1_028_28, llegaCentavos: 28_351_22 })
  assert.deepEqual(m.comisionDe(0), { cobraCentavos: 0, llegaCentavos: 0 })
  bien(m.ponerRegla('comision', 0))
  assert.equal(m.comisionDe(100), null)
})

test('al azar: pase lo que pase, queda una caja, no más de cuatro, sin repetir nombre ni id, y lo guardado es lo que se ve', () => {
  // `CAJAS_SEMILLA=n` prueba otra historia.
  let semilla = Number(process.env.CAJAS_SEMILLA ?? 7)
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  for (let i = 0; i < 1500; i++) {
    const { cajas } = vivas()
    const { id } = cajas[azar(cajas.length)]
    const abiertas = cajas.filter((c) => c.turno).map((c) => c.id)
    const pasos = [
      () => m.anadirCaja(),
      () => m.quitarCaja(id),
      () => m.moverCaja(id, azar(6) - 1),
      () => m.nombrarCaja(id, ['Barra', 'bárra', 'Patio', 'Salón', ' ', 'Entrada'][azar(6)]),
      () => m.ponerMonto(azar(300_000)),
      () => m.ponerMontoDeCaja(id, azar(3) ? azar(90_000) : null, { sigue: azar(2) === 1 }),
      () => m.deshacerCajas(),
      () => !m.cajaDe(m.sesion(), id).donde && (m.usarCaja(id), m.sesion().turno ? m.cerrarTurno(azar(3000)) : m.abrirTurno(1000, 'Ana Prueba')),
    ]
    pasos[azar(pasos.length)]()
    const ahora = vivas().cajas
    assert.ok(ahora.length >= 1 && ahora.length <= 4, `paso ${i}`)
    assert.equal(new Set(ahora.map((c) => c.id)).size, ahora.length)
    assert.equal(new Set(ahora.map((c) => c.nombre.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''))).size, ahora.length, `paso ${i}: ${nombres()}`)
    // Si las que quedan están todas en otros aparatos, éste no tiene a cuál pasar.
    const hayLibre = ahora.some((c) => !m.cajaDe(m.sesion(), c.id).donde)
    assert.ok(!hayLibre || ahora.some((c) => c.id === m.sesion().aqui), `paso ${i}: este aparato usa una que ya no está`)
    for (const a of abiertas) assert.ok(ahora.some((c) => c.id === a), `paso ${i}: se fue ${a}, abierta`)
    assert.ok(m.mismasCajas(loGuardado(), { ...m.CAJAS_DE_FABRICA, ...JSON.parse(cajon.get(CLAVE) ?? '{}') }))
    assert.deepEqual(loGuardado().cajas, ahora.map(({ turno, ...c }) => c))
  }
})

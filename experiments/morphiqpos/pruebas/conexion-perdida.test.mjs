// Un aparato del negocio cuando se pierde una respuesta: cuánto tarda en enterarse, que no martille, y que con el servidor lento para
// todos no se quede sin saber. El reloj es de mentira y avanza de espera en espera: el del aparato y el del servidor son el mismo.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { 3915: { quien: 'Berta', rol: 'cocina', id: 'e-berta' } }
const BRASA = { id: 'e-brasa', nombre: 'Parrilla', color: '#f2743a', general: true, orden: 0, enCurso: 0 }
const comanda = (n) => ({
  id: `c${n}-e-brasa`, pedidoId: `c${n}:1`, cuentaId: `c${n}`, mesa: n, paraLlevar: null, ronda: 1, estacion: BRASA, atiende: 'Memo', esMia: false, estado: 'pendiente', cobrada: false, entro: new Date().toISOString(), empezo: null, salio: null, servida: null,
  platillos: [{ id: `p${n}`, renglonId: `r${n}`, nombre: 'Tacos', cantidad: 1, opciones: [], nota: null, medida: null, peso: null, paraLlevar: false, estado: 'pendiente', igualA: 'Tacos', tardaMinutos: null, listoEn: null, alergia: null, cancelado: null }],
})
const [FechaDeVerdad, deVerdad] = [Date, performance.now.bind(performance)]
const EMPIEZA = FechaDeVerdad.now()
let pantalla, srv, a, m, apaga, ahora, relojes, suyos, tarda, salieron, cortadas

before(async () => {
  pantalla = await pantallaConMotor(`export { prefs } from '~/site/prefs'; export { pedir } from '~/site/datos/motor'; export { enLinea } from '~/site/idavuelta'`)
})
after(() => pantalla.cerrar())
beforeEach(() => {
  ahora = 0
  relojes = new Map()
  ;[salieron, cortadas] = [[], 0]
  /** Lo que tarda cada respuesta (ms). `Infinity`: se pierde. */
  tarda = () => 0
  performance.now = () => ahora
  globalThis.Date = class extends FechaDeVerdad {
    constructor(...x) {
      super(...(x.length ? x : [EMPIEZA + ahora]))
    }
    static now = () => EMPIEZA + ahora
  }
  suyos = [window.setTimeout, window.clearTimeout]
  let serie = 0
  const pon = (f, ms = 0) => (relojes.set(++serie, { f, a: ahora + ms }), serie)
  window.setTimeout = pon
  window.clearTimeout = (n) => void relojes.delete(n)

  srv = Object.assign(servidorDeMentira(PINES), {
    version: 'v1', apariencia: {}, comandas: [],
    versionDelNegocio: () => srv.version,
    mas(ruta) {
      const si = (datos) => ({ ok: true, datos, correlationId: 'x', reintento: false })
      if (ruta === 'negocio') return si({ version: srv.version, nombre: 'Prueba', direccion: null, telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario: null, apariencia: srv.apariencia })
      if (ruta === 'cocina') return si({ comandas: srv.comandas, estaciones: [BRASA], minutos: { apurar: 8, atrasada: 14 }, porEstacion: false, huella: `h${srv.comandas.length}`, ahora: new Date().toISOString() })
    },
  })
  a = aparato('tableta', srv)
  const llega = a.fetch.bind(a)
  a.fetch = async (url, con) => {
    const ruta = url.replace('/api/motor/', '')
    const ms = tarda(ruta)
    salieron.push({ ruta, a: ahora })
    const r = ms === Infinity ? null : await llega(url, con)
    if (ms) {
      await new Promise((listo, no) => {
        if (ms !== Infinity) pon(listo, ms)
        con.signal.addEventListener('abort', () => (cortadas++, no(new DOMException('se dejó de esperar', 'AbortError'))))
      })
    }
    return r
  }
})
afterEach(() => {
  apaga?.()
  ;[window.setTimeout, window.clearTimeout] = suyos
  performance.now = deVerdad
  globalThis.Date = FechaDeVerdad
})

const quieto = async () => {
  for (let i = 0; i < 30; i++) await new Promise((listo) => setImmediate(listo))
}
async function pasan(ms) {
  const hasta = ahora + ms
  for (;;) {
    await quieto()
    const [n, r] = [...relojes].filter(([, x]) => x.a <= hasta).sort(([i, x], [j, y]) => x.a - y.a || i - j)[0] ?? []
    if (!r) break
    relojes.delete(n)
    ahora = Math.max(ahora, r.a)
    r.f()
  }
  ahora = hasta
}
/** Avanza de a poquito hasta que pase, y dice cuánto tardó (ms). */
async function cuanto(ya, tope = 120_000) {
  let van = 0
  for (; !ya() && van < tope; van += 100) await pasan(100)
  return van
}
async function enCocina() {
  tarda = () => 0
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin('3915')).persona)
  m.asentar()
  apaga = m.arrancarMotor()
  tarda = () => 500
  await pasan(30_000)
  ;[salieron, cortadas] = [[], 0]
}
const seVen = () => m.sesion().cocina.length
const llegaOtra = () => void (srv.comandas = [...srv.comandas, comanda(srv.comandas.length + 1)])
const pulsos = () => salieron.filter((x) => x.ruta === 'pulso').map((x) => x.a)
/** La llamada que sigue a esa ruta se pierde: cuánto pasa desde que salió hasta que se ve (ms). */
async function perdiendoUna(ruta, ya) {
  let van = 0
  tarda = (x) => (x === ruta && !van++ ? Infinity : 500)
  await cuanto(() => van)
  return cuanto(ya)
}

test('en Cocina se pierde un pulso: se repite pronto, y la comanda nueva se ve en menos de nueve segundos', async () => {
  await enCocina()
  for (let i = 1; i <= 3; i++) {
    llegaOtra()
    const ms = await perdiendoUna('pulso', () => seVen() === i)
    assert.ok(ms <= 9_000, `la ${i}: ${ms} ms`)
    assert.equal(m.enLinea(), true, 'una sola es un tropiezo')
    await pasan(20_000)
  }
})

test('se pierde lo del negocio cuando cambió su apariencia: se ve en menos de diez segundos', async () => {
  await enCocina()
  Object.assign(srv, { version: 'v2', apariencia: { tema: 'dark' } })
  const ms = await perdiendoUna('negocio', () => m.prefs().tema === 'dark')
  assert.ok(ms <= 10_000, `${ms} ms`)
})

test('se pierde la pregunta de quién está dentro, al volver a la pantalla: tampoco cuesta más', async () => {
  const oyen = new Map()
  const antes = document.addEventListener
  document.addEventListener = (cual, f) => void oyen.set(cual, f)
  await enCocina()
  document.addEventListener = antes
  llegaOtra()
  oyen.get('visibilitychange')()
  const ms = await perdiendoUna('sesion', () => seVen() === 1)
  assert.ok(ms <= 9_000, `${ms} ms`)
})

test('se pierden todos: desde el segundo la espera es la de siempre, y no martilla', async () => {
  await enCocina()
  tarda = () => Infinity
  await pasan(120_000)
  const van = pulsos()
  assert.deepEqual(van.slice(1, 5).map((x, i) => x - van[i]), [6_000 + 1_000, 10_000 + 15_000, 10_000 + 15_000, 10_000 + 15_000])
  assert.equal(m.enLinea(), false)
})

// La segunda que truena pone a descansar al pulso un minuto (datos/pulso.ts).
for (const [que, falla, luego] of [['tronó', 'cae', 60_000], ['falló al instante', 'noLlega', 15_000]])
  test(`si ${que}, no se repite de más: espera como siempre`, async () => {
    await enCocina()
    tarda = () => 0
    a.red.todo = falla
    await cuanto(() => pulsos().length === 3)
    const [uno, dos, tres] = pulsos()
    assert.deepEqual([dos - uno, tres - dos], [9_000, luego])
    assert.equal(m.enLinea(), false)
  })

test('el servidor está lento para todos: la pantalla se entera y no pregunta dos veces por cada una', async () => {
  for (const lento of [6_500, 7_000, 9_500]) {
    srv.comandas = []
    await enCocina()
    tarda = () => lento
    for (let i = 1; i <= 5; i++) {
      llegaOtra()
      const ms = await cuanto(() => seVen() === i)
      assert.ok(ms <= 2 * lento + 8_000, `a los ${lento}, la ${i} tardó ${ms}`)
    }
    await pasan(300_000)
    // Una por cada cosa que se pregunta: los pulsos, y lo del negocio cada minuto.
    assert.ok(cortadas <= 2, `a los ${lento} dejó de esperar ${cortadas} de ${salieron.length}`)
    assert.equal(m.enLinea(), true)
    // En cuanto se le pasa, otra vez una perdida cuesta poco.
    tarda = () => 500
    await pasan(30_000)
    llegaOtra()
    const ms = await perdiendoUna('pulso', () => seVen() === 6)
    assert.ok(ms <= 9_000, `${ms} ms`)
    apaga()
    m.salir()
  }
})

test('lo que cambia algo se espera sus diez segundos', async () => {
  await enCocina()
  tarda = (ruta) => (ruta === 'salir' ? 9_500 : 500)
  let quedo = null
  void m.pedir('salir', {}, { clave: 'k-1' }).then(() => (quedo = true), () => (quedo = false))
  await pasan(9_600)
  await quieto()
  assert.equal(quedo, true)
})

test('sin fallas, las mismas llamadas por hora', async () => {
  await enCocina()
  await pasan(3_600_000)
  const de = (ruta) => salieron.filter((x) => x.ruta === ruta).length
  assert.equal(de('pulso'), 800)
  assert.ok(salieron.length - de('pulso') <= 125, `además, ${salieron.length - de('pulso')}`)
})

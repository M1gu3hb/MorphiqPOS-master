// AVISOS Y CADA SONIDO CONTRA EL SERVIDOR (P11): son del negocio y valen en todos sus aparatos; el volumen es de cada uno. Se manda sólo
// lo que cambió, dos personas no se pisan, y sin red se queda como se dejó y sale al volver. El servidor es de mentira
// (conexion-avisos-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conAvisos } from './conexion-avisos-motor.mjs'
import { aparato, cuando, enElCamino, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' },
  '0905': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
  '0906': { id: 'k', quien: 'Coco Prueba', rol: 'cocina' },
}
const [DUENA, CAJERA, GERENTE, MESERO, COCINA] = Object.keys(PINES)
let pantalla, srv, a, b, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as av from '~/site/datos/avisos'
      export { mandarAvisos, traerAvisos } from '~/site/datos/avisos-vivos'
      export { prefs, setPersonal } from '~/site/prefs'
      export { MOMENTO_IDS } from '~/momentos'
      export { BIBLIOTECA } from '~/sonido/biblioteca'
      export { FAMILIA_IDS } from '~/sonido/mapa'
      export { ponerRuta } from '~/site/router'
      export { conectada } from '~/site/datos/encendido'
      import Pantalla from '~/routes/avisos'
      export const pinta = () => renderToStaticMarkup(createElement(Pantalla))
      import { Avisos } from '~/ui/aviso'
      export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    `)),
)
after(() => pantalla.cerrar())
async function entra(con, pin) {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
}
/** Abre la página en ese aparato, con quien sea. */
async function abre(en, pin = DUENA) {
  const con = await pantalla.abrir(en)
  await entra(con, pin)
  await con.traerAvisos()
  return con
}
beforeEach(async () => {
  srv = servidorDeMentira(structuredClone(PINES))
  conAvisos(srv)
  a = aparato('Oficina', srv)
  b = aparato('Piso', srv)
  m = await abre(a)
})
const hay = (con = m) => con.av.avisosVivos()
const mandado = (x = a) => x.mandadas('fijar-avisos').map(({ cuerpo }) => cuerpo)
const dicho = (con = m) => texto(con.pintaAvisos())
/** Hasta que ya no va nada en camino. */
const guardado = (con = m) => cuando(() => !hay(con).guardando)

test('de fábrica es lo de siempre, y la pantalla ya se ofrece', () => {
  assert.deepEqual(hay().reglas, srv.avisos.reglas)
  assert.deepEqual(hay().voz, { familia: 'seda', aMano: {}, portal: false })
  assert.equal(m.conectada('avisos'), true)
  assert.deepEqual(mandado(), [])
})

test('una regla: se ve ya, va sola y sólo con lo que cambió, y queda en el servidor', async () => {
  assert.deepEqual(m.av.ponerRegla('llama', { a: 'meseros' }), { ok: true })
  assert.equal(hay().reglas.llama.a, 'meseros')
  assert.equal(hay().guardando, true)
  await guardado()
  assert.deepEqual(mandado(), [{ reglas: { llama: { a: 'meseros' } } }])
  assert.deepEqual(srv.avisos.reglas.llama, { a: 'meseros', sube: 2 })
  assert.equal(hay().guardando, false)
  assert.equal(m.av.ponerRegla('comanda', { a: 'caja' }).ok, false)
})

test('lo que se toca seguido va en un solo envío, y lo que se regresa solo ni sale', async () => {
  for (const f of ['cine', 'soundLab', 'lanzamiento']) m.av.ponerVoz({ familia: f })
  m.av.ponerVoz({ portal: true })
  await guardado()
  assert.deepEqual(mandado(), [{ voz: { familia: 'lanzamiento', portal: true } }])
  m.av.ponerRegla('corte', { a: 'gerencia' })
  m.av.ponerRegla('corte', { a: 'duena' })
  await guardado()
  assert.equal(mandado().length, 1)
})

test('cada sonido: todos los momentos y todos los sonidos caben en lo que acepta el servidor', async () => {
  const recetas = Object.keys(m.BIBLIOTECA)
  const todos = Object.fromEntries(m.MOMENTO_IDS.map((id, i) => [id, recetas[(i * 7) % recetas.length]]))
  assert.ok([...recetas, ...m.MOMENTO_IDS, ...m.FAMILIA_IDS].every((x) => /^[a-z\d]{1,40}$/i.test(x)))
  for (const [id, r] of Object.entries(todos)) m.av.ponerSonido(id, r)
  await guardado()
  assert.equal(mandado().length, 1)
  assert.deepEqual(srv.avisos.voz.aMano, todos)
  // Se oye: el sonido lee de las preferencias.
  assert.deepEqual(m.prefs().aMano, todos)
  assert.equal(dicho().includes('no se guardó'), false)
})

test('vale en todos los aparatos, también para quien no lo cambia; el volumen es de cada uno', async () => {
  m.setPersonal('sonido', 'apagado')
  m.setPersonal('volumen', 20)
  m.av.ponerVoz({ familia: 'cine' })
  m.av.ponerSonido('cobro', 'plop' in m.BIBLIOTECA ? 'plop' : Object.keys(m.BIBLIOTECA)[3])
  await guardado()
  const n = await abre(b, COCINA)
  assert.equal(n.prefs().familia, 'cine')
  assert.deepEqual(n.prefs().aMano, srv.avisos.voz.aMano)
  assert.notEqual(n.prefs().sonido, 'apagado')
  assert.notEqual(n.prefs().volumen, 20)
  assert.ok(!JSON.stringify(mandado()).match(/apagado|volumen/))
  // Al recargar suena igual desde antes de que conteste.
  const otra = await pantalla.abrir(b)
  assert.equal(otra.prefs().familia, 'cine')
})

test('nadie ha elegido: cada aparato suena como sonaba, y no sube solo', async () => {
  pantalla.usar(b)
  let n = await pantalla.abrir(b)
  n.setPersonal('familia', 'cine')
  n.setPersonal('aMano', { cobro: Object.keys(n.BIBLIOTECA)[5] })
  n = await abre(b)
  await n.traerAvisos()
  assert.deepEqual(hay(n).voz, { familia: 'cine', aMano: { cobro: Object.keys(n.BIBLIOTECA)[5] }, portal: false })
  assert.equal(n.prefs().familia, 'cine')
  assert.deepEqual(mandado(b), [])
  assert.equal(srv.avisos.vozElegida, false)
  // Cambiar a quién se avisa no toca la voz.
  n.av.ponerRegla('acaba', { a: 'cocina' })
  await guardado(n)
  assert.equal(srv.avisos.vozElegida, false)
  // El primer cambio de la voz sube la suya entera y luego el cambio.
  n.av.ponerSonido('error', Object.keys(n.BIBLIOTECA)[6])
  await guardado(n)
  assert.deepEqual(srv.avisos.voz, { familia: 'cine', aMano: { cobro: Object.keys(n.BIBLIOTECA)[5], error: Object.keys(n.BIBLIOTECA)[6] }, portal: false })
  assert.deepEqual(hay(n).voz, srv.avisos.voz)
})

test('dos aparatos con su propia voz: vale la del que la cambió primero, y encima va lo del otro', async () => {
  const [uno, dos, tres] = Object.keys(m.BIBLIOTECA)
  let n = await pantalla.abrir(b)
  n.setPersonal('aMano', { cobro: uno })
  n = await abre(b)
  pantalla.usar(a)
  m.av.ponerVoz({ familia: 'soundLab' })
  m.av.ponerSonido('error', dos)
  await guardado()
  pantalla.usar(b)
  n.av.ponerSonido('agregar', tres)
  await guardado(n)
  assert.deepEqual(srv.avisos.voz, { familia: 'soundLab', aMano: { error: dos, agregar: tres }, portal: false })
  assert.deepEqual(hay(n).voz, srv.avisos.voz)
})

test('dos personas cambian cosas distintas: quedan las dos, también si las dos son sonidos', async () => {
  const [uno, dos, tres] = Object.keys(m.BIBLIOTECA)
  m.av.ponerSonido('cobro', uno)
  await guardado()
  const n = await abre(b, GERENTE)
  pantalla.usar(a)
  m.av.ponerSonido('error', dos)
  m.av.ponerRegla('lista', { a: 'meseros' })
  await guardado()
  pantalla.usar(b)
  n.av.ponerSonido('agregar', tres)
  n.av.ponerRegla('lista', { sube: 0 })
  assert.equal(hay(n).reglas.lista.a, 'mesero')
  await guardado(n)
  assert.deepEqual(srv.avisos.voz.aMano, { cobro: uno, error: dos, agregar: tres })
  assert.deepEqual(srv.avisos.reglas.lista, { a: 'meseros', sube: 0 })
  assert.deepEqual(hay(n).reglas.lista, { a: 'meseros', sube: 0 })
})

test('dos guardan en el mismo instante, sin alcanzar a leerse: quedan las dos, sonido por sonido', async () => {
  const [uno, dos, tres] = Object.keys(m.BIBLIOTECA)
  m.av.ponerSonido('cobro', uno)
  await guardado()
  const n = await abre(b, GERENTE)
  // Los dos ya salieron cuando el primero llega.
  const suyo = (a.red['fijar-avisos'] = enElCamino())
  const otro = (b.red['fijar-avisos'] = enElCamino())
  pantalla.usar(a)
  m.av.ponerSonido('error', dos)
  m.av.ponerRegla('lista', { a: 'meseros' })
  await suyo.salio
  pantalla.usar(b)
  n.av.ponerSonido('agregar', tres)
  n.av.ponerSonido('cobro', null)
  n.av.ponerRegla('lista', { sube: 0 })
  await otro.salio
  suyo.suelta()
  otro.suelta()
  await guardado(n)
  await guardado()
  assert.deepEqual(srv.avisos.voz.aMano, { error: dos, agregar: tres })
  assert.deepEqual(srv.avisos.reglas.lista, { a: 'meseros', sube: 0 })
})

test('si en otro aparato cambian lo mismo que aquí se puso, se dice; lo demás llega callado', async () => {
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await guardado()
  const n = await abre(b, GERENTE)
  n.av.ponerRegla('corte', { a: 'nadie' })
  await guardado(n)
  pantalla.usar(a)
  await m.traerAvisos()
  assert.doesNotMatch(dicho(), /cambió en otro aparato/)
  pantalla.usar(b)
  n.av.ponerRegla('cuenta', { a: 'nadie' })
  await guardado(n)
  assert.doesNotMatch(dicho(n), /cambió en otro aparato/)
  pantalla.usar(a)
  await m.traerAvisos()
  assert.equal(hay().reglas.cuenta.a, 'nadie')
  assert.match(dicho(), /Lo que pusiste cambió en otro aparato/)
})

test('un aparato con su propia voz se entera cuando el negocio elige otra', async () => {
  let n = await pantalla.abrir(b)
  n.setPersonal('familia', 'cine')
  n = await abre(b, MESERO)
  pantalla.usar(a)
  m.av.ponerVoz({ familia: 'soundLab' })
  await guardado()
  assert.doesNotMatch(dicho(), /como todo el negocio/)
  pantalla.usar(b)
  await n.traerAvisos()
  assert.equal(n.prefs().familia, 'soundLab')
  assert.match(dicho(n), /Ahora suena como todo el negocio/)
})

test('prender el celular del cliente no le cambia los sonidos a ningún aparato', async () => {
  let n = await pantalla.abrir(b)
  n.setPersonal('familia', 'cine')
  n = await abre(b)
  n.av.ponerVoz({ portal: true })
  await guardado(n)
  assert.deepEqual(mandado(b), [{ voz: { portal: true } }])
  assert.deepEqual([srv.avisos.voz.portal, srv.avisos.vozElegida, hay(n).voz.portal, n.prefs().familia], [true, false, true, 'cine'])
  pantalla.usar(a)
  await m.traerAvisos()
  assert.deepEqual([hay().voz.portal, m.prefs().familia], [true, 'seda'])
})

test('lo que llega de otra persona se ve, sin quitar lo que aquí se está cambiando', async () => {
  srv.avisos = { ...srv.avisos, reglas: { ...srv.avisos.reglas, corte: { a: 'nadie', sube: 0 } } }
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await m.traerAvisos()
  // Si el servidor tarda, lo suyo sale antes de que conteste, y lo de la otra persona llega con lo que se guardó.
  await cuando(() => hay().reglas.corte.a === 'nadie')
  assert.equal(hay().reglas.corte.a, 'nadie')
  assert.equal(hay().reglas.cuenta.a, 'caja')
  await guardado()
  assert.deepEqual(mandado(), [{ reglas: { cuenta: { a: 'caja' } } }])
})

test('se deshace de uno en uno, sin regresarle a nadie lo que cambió después', async () => {
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await guardado()
  m.av.ponerVoz({ familia: 'cine' })
  await guardado()
  srv.avisos = { ...srv.avisos, reglas: { ...srv.avisos.reglas, llama: { a: 'nadie', sube: 0 } }, voz: { ...srv.avisos.voz, familia: 'lanzamiento' } }
  await m.traerAvisos()
  assert.deepEqual(m.av.deshacerAvisos(), { ok: false, porque: 'Otra persona ya lo cambió.' })
  assert.equal(hay().voz.familia, 'lanzamiento')
  assert.deepEqual(m.av.deshacerAvisos(), { ok: true })
  await guardado()
  assert.deepEqual([srv.avisos.reglas.cuenta.a, srv.avisos.reglas.llama.a, srv.avisos.voz.familia], ['mesero', 'nadie', 'lanzamiento'])
  assert.equal(hay().puedeDeshacer, false)
})

test('se deshace mientras el cambio va en camino: gana lo último', async () => {
  const va = (a.red['fijar-avisos'] = enElCamino())
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await va.salio
  m.av.deshacerAvisos()
  a.red = {}
  va.suelta()
  await guardado()
  assert.equal(srv.avisos.reglas.cuenta.a, 'mesero')
  assert.equal(hay().reglas.cuenta.a, 'mesero')
})

test('sin red se queda como se dejó y sale solo al volver, sin pedirle a nadie que lo repita', async () => {
  a.hayRed = false
  a.red.todo = 'noLlega'
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await pantalla.quieta()
  assert.equal(hay().reglas.cuenta.a, 'caja')
  // «Sin conexión. Se guarda al volver.»: lo dice la nota de siempre.
  assert.equal(hay().guardado, true)
  m.av.ponerVoz({ familia: 'cine' })
  await pantalla.quieta()
  a.hayRed = true
  a.red = {}
  await m.mandarAvisos()
  assert.deepEqual([srv.avisos.reglas.cuenta.a, srv.avisos.voz.familia], ['caja', 'cine'])
  assert.equal(hay().guardando, false)
  assert.equal(dicho().includes('Hazlo otra vez'), false)
})

test('hay red y no contesta: dice que no se guardó, y «Reintentar» lo manda', async () => {
  a.red['fijar-avisos'] = 'cae'
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await pantalla.quieta()
  assert.equal(hay().guardado, false)
  assert.equal(hay().reglas.cuenta.a, 'caja')
  a.red = {}
  m.av.reintentarAvisos()
  await guardado()
  assert.equal(hay().guardado, true)
  assert.equal(srv.avisos.reglas.cuenta.a, 'caja')
})

test('se pierde la respuesta y mientras se cambia otra cosa: quedan las dos, y no se dice que falló', async () => {
  a.red = { 'fijar-avisos': 'pierde', intento: 'noLlega' }
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await pantalla.quieta()
  m.av.ponerRegla('corte', { a: 'nadie' })
  await pantalla.quieta()
  a.red = {}
  await m.mandarAvisos()
  await m.revisar()
  await guardado()
  assert.deepEqual([srv.avisos.reglas.cuenta.a, srv.avisos.reglas.corte.a], ['caja', 'nadie'])
  assert.equal(m.hayDudas(), false)
  assert.doesNotMatch(dicho(), /no se guardó|no se mandó|Hazlo otra vez/)
})

test('se perdió la respuesta y luego se deshizo: queda deshecho', async () => {
  a.red = { 'fijar-avisos': 'pierde', intento: 'noLlega' }
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await pantalla.quieta()
  assert.equal(srv.avisos.reglas.cuenta.a, 'caja')
  a.red = { todo: 'noLlega' }
  m.av.deshacerAvisos()
  await pantalla.quieta()
  a.red = {}
  await m.mandarAvisos()
  assert.equal(srv.avisos.reglas.cuenta.a, 'mesero')
  assert.equal(hay().reglas.cuenta.a, 'mesero')
})

test('lo que alguien dejó sin guardar no sale con la sesión de quien entra, ni se deshace desde ella', async () => {
  m.av.ponerRegla('corte', { a: 'gerencia' })
  await guardado()
  a.hayRed = false
  a.red.todo = 'noLlega'
  m.av.ponerVoz({ familia: 'cine' })
  await pantalla.quieta()
  assert.equal(m.prefs().familia, 'cine')
  a.hayRed = true
  a.red = {}
  m.salir()
  m.cerrar()
  await entra(m, GERENTE)
  assert.equal(m.prefs().familia, 'seda')
  assert.equal(hay().puedeDeshacer, false)
  await m.mandarAvisos()
  await m.traerAvisos()
  assert.equal(srv.avisos.voz.familia, 'seda')
})

test('quien no es de gerencia lo oye pero no lo cambia; y si le quitaron el puesto, se ve lo que de verdad hay', async () => {
  const n = await abre(b, MESERO)
  assert.equal(n.av.ponerVoz({ familia: 'cine' }).ok, false)
  assert.deepEqual(mandado(b), [])
  pantalla.usar(a)
  a.sesion = { ...a.sesion, rol: 'cajero' }
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await pantalla.quieta()
  assert.equal(hay().reglas.cuenta.a, 'mesero')
  assert.match(dicho(), /Avisos y sonido no se guardó/)
})

test('lo que este aparato no conoce no se borra', async () => {
  srv.avisos = { reglas: srv.avisos.reglas, voz: { familia: 'otraFamilia', aMano: { momentoNuevo: 'sonidoNuevo' }, portal: true }, vozElegida: true }
  await m.traerAvisos()
  assert.equal(hay().voz.familia, 'seda')
  assert.deepEqual(hay().voz.aMano, {})
  const [uno] = Object.keys(m.BIBLIOTECA)
  m.av.ponerSonido('cobro', uno)
  await guardado()
  assert.deepEqual(srv.avisos.voz, { familia: 'otraFamilia', aMano: { momentoNuevo: 'sonidoNuevo', cobro: uno }, portal: true })
})

test('al restablecer este aparato los sonidos siguen siendo los del negocio', async () => {
  m.av.ponerVoz({ familia: 'cine' })
  await guardado()
  const para = m.arrancarMotor()
  m.setPersonal('familia', 'seda')
  assert.equal(m.prefs().familia, 'cine')
  para()
})

test('si no llegan, la pantalla dice por qué; al llegar, se quita', async () => {
  b.red['ajustes-de-avisos'] = 'cae'
  const n = await pantalla.abrir(b)
  await entra(n, DUENA)
  assert.match(texto(n.pinta()), /Cargando|Avisos y sonido/)
  await n.traerAvisos().catch(() => undefined)
  assert.match(texto(n.pinta()), /No contesta el servidor/)
  b.red = {}
  await n.traerAvisos()
  assert.doesNotMatch(texto(n.pinta()), /No contesta/)
  assert.match(texto(n.pinta()), /Si una mesa llama/)
})

test('una respuesta vieja no pisa lo que se acaba de guardar', async () => {
  const va = (a.red['ajustes-de-avisos'] = enElCamino())
  const vieja = m.traerAvisos()
  await va.salio
  m.av.ponerRegla('cuenta', { a: 'caja' })
  await guardado()
  srv.avisos = { ...srv.avisos, reglas: { ...srv.avisos.reglas, cuenta: { a: 'mesero', sube: 5 } } }
  va.suelta()
  await vieja
  assert.equal(hay().reglas.cuenta.a, 'caja')
})

test('dos personas en la misma regla: una escoge a quién y la otra en cuánto sube, antes de verse', async () => {
  const n = await abre(b, GERENTE)
  pantalla.usar(a)
  m.av.ponerRegla('llama', { a: 'caja' })
  await guardado()
  pantalla.usar(b)
  assert.equal(hay(n).reglas.llama.a, 'mesero')
  n.av.ponerRegla('llama', { sube: 5 })
  await guardado(n)
  assert.deepEqual(srv.avisos.reglas.llama, { a: 'caja', sube: 5 })
})

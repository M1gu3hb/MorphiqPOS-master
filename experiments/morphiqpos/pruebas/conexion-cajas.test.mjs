// Configuración → Cajas contra el servidor: se manda sólo lo que cambió, en el orden en que cabe, y lo que no se guardó no se queda
// pintado. El servidor es de mentira (conexion-corte-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' }, '0903': { id: 'o', quien: 'Olga Prueba', rol: 'administrador' } }
const [DUENA, CAJERA, OTRA] = Object.keys(PINES)
let pantalla, srv, a, m, alSalir
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as reglas from '~/site/reglas-caja'
      export * as guardadas from '~/site/cajas'
      export { pasosPara } from '~/site/datos/cajas-ajustes'
      export { conGerencia } from '~/site/gerencia'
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
const ver = (con) => new Promise((si, no) => (alSalir = con.guardadas.ajustesDelMotor().ver(si, (e) => no(new Error(e)))))
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  conCorte(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await entra(m, DUENA)
  await m.traerCajas()
  await ver(m)
})
const RUTAS = ['agregar-caja', 'cambiar-caja', 'ordenar-cajas', 'quitar-caja', 'fijar-fondo', 'fijar-reglas-de-caja']
const mandado = () => srv.llego.filter((x) => RUTAS.includes(x.ruta)).map((x) => [x.ruta, x.cuerpo])
const hay = () => m.reglas.cajasVivas()
const nombres = () => hay().cajas.map((c) => c.nombre)
/** Hasta que ya no falte nada por mandar, o se quede esperando «Reintentar». */
async function guardado() {
  for (let i = 0; i < 300 && hay().guardando && hay().guardado; i++) await new Promise((si) => setTimeout(si, 10))
  await new Promise((si) => setTimeout(si, 10))
}

test('entra con lo que hay en el servidor: cada una con lo suyo', () => {
  assert.deepEqual(hay().cajas.map(({ id, nombre, montoCentavos }) => [id, nombre, montoCentavos]), [['caja-1', 'Barra', 150_000], ['caja-2', 'Salón', undefined]])
})

test('se teclea y se arrastra: va un solo envío, con lo último y sólo lo que cambió', async () => {
  for (const pct of [5, 10, 15]) m.reglas.ponerRegla('cocina', pct, { sigue: true })
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  assert.deepEqual(nombres(), ['Barra', 'Terraza'])
  assert.equal(hay().guardando, true)
  await guardado()
  assert.deepEqual(mandado(), [['cambiar-caja', { lugar: 2, nombre: 'Terraza' }], ['fijar-reglas-de-caja', { cocina: 15 }]])
  assert.equal(hay().guardando, false)
  assert.equal(hay().puedeDeshacer, true)
})

test('una nueva queda con el id que le dio el servidor, y con ella se puede seguir', async () => {
  const { id } = m.reglas.anadirCaja()
  assert.equal(id, 'caja-3')
  await guardado()
  m.reglas.ponerMontoDeCaja(id, 80_000)
  await guardado()
  assert.deepEqual(mandado().map(([r]) => r), ['agregar-caja', 'cambiar-caja'])
  assert.deepEqual(srv.corte.lugares.find((l) => l.lugar === 3).fondo, 80_000)
})

test('quitar y deshacer: vuelve la misma, con su lugar', async () => {
  m.reglas.quitarCaja('caja-1')
  await guardado()
  assert.deepEqual(nombres(), ['Salón'])
  m.reglas.deshacerCajas()
  await guardado()
  assert.deepEqual(mandado().map(([r, c]) => [r, c.lugar ?? c.lugares]), [['quitar-caja', 1], ['agregar-caja', 1], ['ordenar-cajas', [1, 2]]])
  assert.deepEqual(hay().cajas.map((c) => [c.nombre, c.montoCentavos]), [['Barra', 150_000], ['Salón', undefined]])
})

test('quitar una y añadir otra de un jalón: son dos cosas, y la nueva no hereda la quitada', async () => {
  m.reglas.quitarCaja('caja-2')
  const { id } = m.reglas.anadirCaja()
  await guardado()
  assert.equal(id, 'caja-3')
  assert.deepEqual(mandado().map(([r]) => r), ['quitar-caja', 'agregar-caja'])
})

test('las cuatro ya se conocen: la nueva toma el lugar de una quitada', async () => {
  m.reglas.anadirCaja()
  m.reglas.anadirCaja()
  m.reglas.quitarCaja('caja-2')
  const { id } = m.reglas.anadirCaja()
  assert.equal(id, 'caja-2')
  await guardado()
  assert.equal(hay().cajas.length, 4)
  assert.equal(hay().guardado, true)
})

test('se movió de lugar', async () => {
  m.reglas.moverCaja('caja-2', 0)
  await guardado()
  assert.deepEqual(mandado(), [['ordenar-cajas', { lugares: [2, 1] }]])
  assert.deepEqual(nombres(), ['Salón', 'Barra'])
  // Fuera de Cajas, en el mismo orden.
  alSalir()
  await m.traerCajas()
  assert.deepEqual(m.guardadas.cajasGuardadas().cajas.map((c) => c.nombre), ['Salón', 'Barra'])
})

test('sin red se queda como se dejó, con «Reintentar»; y no se manda dos veces', async () => {
  a.red.todo = 'noLlega'
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  await guardado()
  assert.equal(hay().guardado, false)
  assert.deepEqual(nombres(), ['Barra', 'Terraza'])
  a.red = {}
  m.reglas.reintentarGuardarCajas()
  await guardado()
  assert.equal(hay().guardado, true)
  assert.equal(mandado().length, 1)
  assert.equal(srv.nombres[1], 'Terraza')
})

test('se añadió y se perdió la respuesta: al reintentar no se añade otra', async () => {
  a.red['agregar-caja'] = 'pierde'
  a.red.intento = 'noLlega'
  m.reglas.anadirCaja()
  await guardado()
  assert.equal(hay().guardado, false)
  a.red = {}
  m.reglas.reintentarGuardarCajas()
  await guardado()
  assert.equal(srv.corte.lugares.length, 3)
  assert.equal(nombres().length, 3)
})

test('salir sin haberlo guardado: no se queda pintado', async () => {
  a.red.todo = 'noLlega'
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  await guardado()
  a.red = {}
  alSalir()
  await m.traerCajas()
  assert.deepEqual(m.guardadas.cajasGuardadas().cajas.map((c) => c.nombre), ['Barra', 'Salón'])
})

test('lo que se cambió justo antes de salir sí se manda', async () => {
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  alSalir()
  await guardado()
  assert.equal(srv.nombres[1], 'Terraza')
  assert.deepEqual(m.guardadas.cajasGuardadas().cajas.map((c) => c.nombre), ['Barra', 'Terraza'])
})

test('mientras tanto la abrieron: no se quita, se dice y vuelve a verse', async () => {
  srv.abiertas.push({ id: 'u-9', lugar: 2, fondo: 0, quien: 'Caro', aparato: 'otro', en: new Date().toISOString() })
  m.reglas.quitarCaja('caja-2')
  await guardado()
  assert.match(texto(m.pintaAvisos()), /Salón no se quitó.*está abierta/)
  assert.deepEqual(nombres(), ['Barra', 'Salón'])
})

test('otra persona añadió una mientras: no se revuelven, y se ve lo que hay', async () => {
  srv.temas['agregar-caja'].hace({ nombre: 'Patio' })
  m.reglas.anadirCaja()
  await guardado()
  assert.equal(hay().guardado, true)
  assert.deepEqual(nombres().slice(0, 3), ['Barra', 'Salón', 'Patio'])
})

test('otra persona cambió algo mientras: lo suyo se queda, aunque aquí falten dos cosas por mandar', async () => {
  m.reglas.quitarCaja('caja-2')
  m.reglas.anadirCaja()
  m.reglas.ponerRegla('comision', 350)
  srv.temas['cambiar-caja'].hace({ lugar: 1, nombre: 'Barra fría', fondoFijoCentavos: 90_000 })
  srv.temas['fijar-reglas-de-caja'].hace({ cocina: 12 })
  await guardado()
  assert.deepEqual(mandado().map(([ruta]) => ruta), ['quitar-caja', 'agregar-caja', 'fijar-reglas-de-caja'])
  assert.deepEqual(mandado()[2][1], { comision: 350 })
  assert.equal(nombres()[0], 'Barra fría')
  assert.equal(hay().cajas[0].montoCentavos, 90_000)
  assert.deepEqual([hay().reglas.cocina, hay().reglas.comision], [12, 350])
})

test('otra persona añadió una mientras y aquí faltan dos cosas: la suya no se quita', async () => {
  m.reglas.quitarCaja('caja-2')
  m.reglas.anadirCaja()
  srv.temas['agregar-caja'].hace({ nombre: 'Patio' })
  await guardado()
  assert.ok(nombres().includes('Patio'), nombres().join())
  assert.equal(mandado().filter(([ruta]) => ruta === 'quitar-caja').length, 1)
  assert.equal(hay().guardado, true)
})

test('cambio de persona con algo por mandar: no se manda a nombre de quien entra', async () => {
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  m.salir()
  await entra(m, CAJERA)
  await new Promise((si) => setTimeout(si, 750))
  assert.deepEqual(mandado(), [])
})

const tardada = () => {
  let llega
  return { espera: new Promise((si) => (llega = si)), llega: () => llega() }
}
/** El servidor contesta en el acto, pero su respuesta llega hasta que se le diga. */
function contestaTarde(ruta) {
  const { espera, llega } = tardada()
  const manda = a.fetch
  a.fetch = async (url, con) => {
    const r = await manda.call(a, url, con)
    if (url.endsWith(`/${ruta}`)) await espera
    return r
  }
  return llega
}
/** Hasta que salga lo primero. */
async function saleUno() {
  for (let i = 0; i < 300 && !mandado().length; i++) await new Promise((si) => setTimeout(si, 10))
  assert.equal(mandado().length, 1)
}

test('sale con algo en camino y entra otra que también cambia: un «no» que llega tarde no le borra lo suyo, ni se le dice', async () => {
  const llega = contestaTarde('quitar-caja')
  srv.abiertas.push({ id: 'u-9', lugar: 2, fondo: 0, quien: 'Caro', aparato: 'otro', en: new Date().toISOString() })
  m.reglas.quitarCaja('caja-2')
  await saleUno()
  alSalir()
  m.salir()
  await entra(m, OTRA)
  await ver(m)
  m.reglas.nombrarCaja('caja-1', 'Terraza')
  llega()
  await new Promise((si) => setTimeout(si, 60))
  await guardado()
  assert.equal(hay().cajas[0].nombre, 'Terraza')
  assert.deepEqual(mandado().at(-1), ['cambiar-caja', { lugar: 1, nombre: 'Terraza' }])
  assert.doesNotMatch(texto(m.pintaAvisos()), /no se quitó/)
})

test('sale a la mitad de dos cambios: el segundo no se manda a nombre de quien entra', async () => {
  const llega = contestaTarde('cambiar-caja')
  m.reglas.nombrarCaja('caja-2', 'Terraza')
  m.reglas.ponerMonto(700_00)
  await saleUno()
  alSalir()
  m.salir()
  await entra(m, OTRA)
  llega()
  await new Promise((si) => setTimeout(si, 800))
  assert.deepEqual(mandado().map(([ruta]) => ruta), ['cambiar-caja'])
})

test('lo que contesta cuando ya entró otra persona no sigue: su aviso y su «Deshacer» no son de ella', async () => {
  const sinPasar = async () => {
    throw new m.NoSePudo('No se hizo', 'Sin red', 'SIN_RESPUESTA')
  }
  for (const contesta of [() => undefined, sinPasar]) {
    const r = tardada()
    const va = m.conGerencia({ que: 'Salida' }, true, () => r.espera.then(contesta))
    m.salir()
    await entra(m, OTRA)
    r.llega()
    assert.equal(await va, false)
    m.salir()
    await entra(m, DUENA)
  }
  assert.equal(await m.conGerencia({ que: 'Salida' }, true, async () => undefined), true)
  await assert.rejects(m.conGerencia({ que: 'Salida' }, true, sinPasar), { detalle: 'Sin red' })
})

test('lo que cambia las reglas del dinero va aparte, con PIN; lo demás no lo pide', () => {
  const era = m.guardadas.cajasGuardadas()
  const es = { ...era, reglas: { ...era.reglas, retiroCentavos: 100_000, cocina: 10, comision: 350 } }
  assert.deepEqual(m.pasosPara(era, es), [
    { que: 'reglas', cambia: { retiroCentavos: 100_000 }, conPin: true },
    { que: 'reglas', cambia: { cocina: 10, comision: 350 }, conPin: false },
  ])
})

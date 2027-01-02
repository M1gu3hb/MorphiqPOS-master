// EL MODO AUTOMÁTICO CONTRA EL SERVIDOR: la pantalla abierta lo mueve sin llamadas de más, el interruptor pasa a la pareja sin volver a
// pedir el PIN, y en un negocio que no es de demostración no se pregunta nada. El servidor es de mentira: las reglas de verdad se prueban allá.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

// Cada quien, y su hermana en el otro negocio.
const DUENA = '5061'
const MESERO = '4826'
const PINES = { [DUENA]: { quien: 'Dora', rol: 'dueno', id: 'viva-dora' }, [MESERO]: { quien: 'Memo', rol: 'mesero', id: 'viva-memo' } }
const deVerdad = performance.now.bind(performance)
let pantalla, m, a, srv, lado, toca, detenida, esperas, para, apagar, adelanto, recargas

before(async () => {
  pantalla = await pantallaConMotor(`
    export { pasarAlOtro, empezarEnElOtro } from '~/site/datos/otro-negocio'
    export { demostracion, ponerDemostracion } from '~/site/datos/lado'
    export { porReiniciar, reiniciarVentas, cambiarRitmo } from '~/site/datos/demostracion-viva'
    export { fallaEnsayada } from '~/site/datos/ensayo'
    export { loQueSeBorra, loQueSeQueda, CON_MOTOR } from '~/site/panel/modo-automatico'
    export { setPersonal } from '~/site/prefs'
    import { useLasQueVe } from '~/site/panel/permisos'
    import { SECCIONES } from '~/site/panel/secciones'
    import { useModoAutomatico } from '~/site/modo-automatico'
    import { CON_MOTOR } from '~/site/panel/modo-automatico'
    const usa = (gancho) => { let v; renderToStaticMarkup(createElement(() => ((v = gancho()), null))); return v }
    export const secciones = () => usa(() => useLasQueVe(SECCIONES)).map((s) => s.id)
    export const modo = () => usa(useModoAutomatico)
    export const pintaSeccion = (id) => renderToStaticMarkup(createElement(CON_MOTOR.find((s) => s.id === id).Vista))
  `)
})
after(() => pantalla.cerrar())

const si = (datos) => ({ ok: true, datos, correlationId: 'x', reintento: false })
beforeEach(() => {
  lado = 'viva'
  toca = detenida = null
  esperas = []
  recargas = 0
  adelanto = 0
  performance.now = () => deVerdad() + adelanto
  const espera = window.setTimeout
  srv = Object.assign(servidorDeMentira(structuredClone(PINES)), {
    vueltas: 0,
    temas: {
      'demostracion-reiniciar': {
        nombre: 'demostracion.reiniciar',
        roles: ['dueno'],
        hace({ lado: cual, pinDeGerencia }) {
          if (pinDeGerencia !== DUENA) throw Object.assign(new Error('Ese PIN no autoriza esto. Pide el de gerencia.'), { codigo: 'REGLA_DE_NEGOCIO', regla: 'PIN_DE_GERENCIA_INVALIDO' })
          if (cual !== lado) throw Object.assign(new Error('Este aparato ya está en el otro negocio. Vuelve a ver qué se borra.'), { codigo: 'REGLA_DE_NEGOCIO', regla: 'CONFIGURACION_CONFLICTO' })
          return { ventas: 812, dineroCentavos: 24_531_050 }
        },
      },
      'demostracion-ritmo': { nombre: 'demostracion.ritmo', roles: ['dueno'], hace: ({ ritmo }) => ((srv.ritmo = ritmo), { ritmo }) },
      'demostracion-por-reiniciar': { roles: ['dueno'], hace: () => ({ lado, ventas: 812, dineroCentavos: 24_531_050, abiertas: 1, cortes: 34, seQueda: { carta: 26, mesas: 18, equipo: 1 } }) },
      'demostracion-cambiar': {
        nombre: 'demostracion.cambiar',
        hace({ a: otro }, quien) {
          lado = otro
          a.sesion = { ...quien, id: quien.id.replace(/^\w+-/, `${otro}-`) }
          return sesion(a.sesion)
        },
      },
    },
    mas(ruta, _, { id, quien, rol }) {
      if (ruta === 'entrar' || ruta === 'sesion') return si(sesion({ id, quien, rol }))
      if (ruta.startsWith('demostracion') && lado === null) return { ok: false, error: { codigo: 'SIN_PERMISO', mensaje: 'Aquí no.' }, correlationId: 'x' }
      if (ruta === 'demostracion') return si({ lado, ritmo: srv.ritmo ?? 'demo', toca: toca?.() ?? false, seAtrasa: false, detenida })
      if (ruta === 'demostracion-vuelta') return srv.vueltas++, si({ deOtra: false, pasos: 1, rellenadas: 0, sigue: false, detenida: null })
      if (ruta === 'equipo') return si({ equipo: [] })
    },
  })
  a = aparato('tableta', srv)
  apagar = []
  window.setTimeout = (f, ms) => {
    if (!/vuelta\d*\(\)/.test(String(f))) return espera(f, ms)
    if (ms) esperas.push(ms)
    return espera(f, Math.min(ms, 20))
  }
  para = () => {
    window.setTimeout = espera
    performance.now = deVerdad
  }
})
const sesion = ({ id, quien, rol }) => ({ id, nombre: quien, rol, negocio: 'Prueba', sucursal: 'Centro', demostracion: lado })
afterEach(() => (apagar.forEach((apaga) => apaga()), para()))
async function entra(pin = DUENA) {
  m = await pantalla.abrir(a)
  m.entrar((await m.puerta.probarPin(pin)).persona)
  m.asentar()
  srv.llego.length = 0
}
const prende = () => apagar.push(m.arrancarMotor())
async function vueltas(n) {
  const hasta = esperas.length + n
  for (let i = 0; i < 400 && esperas.length < hasta; i++) await new Promise((listo) => setImmediate(() => setTimeout(listo, 5)))
  assert.ok(esperas.length >= hasta, `${esperas.length} de ${hasta}`)
}
const sueltas = () => srv.llego.filter((x) => !x.enPulso).map((x) => x.ruta)
const recarga = () => void recargas++

test('en un negocio de verdad no se pregunta nada, y ni el menú ni el panel lo ofrecen', async () => {
  lado = null
  await entra()
  prende()
  await vueltas(4)
  assert.equal(srv.llego.filter((x) => x.ruta.startsWith('demostracion')).length, 0)
  assert.equal(m.modo().hay, false)
  assert.ok(!m.secciones().includes('automatico'))
  assert.ok(m.secciones().includes('idavuelta'))
  assert.doesNotMatch(texto(m.pintaSeccion('idavuelta')), /Qué contesta cocina/)
})

test('prendido y sin nada que hacer, no suma ni una llamada: la pregunta va dentro del pulso', async () => {
  await entra()
  prende()
  await vueltas(2)
  srv.llego.length = 0
  await vueltas(6)
  assert.deepEqual([...new Set(sueltas())], ['pulso'])
  assert.ok(srv.llego.filter((x) => x.ruta === 'demostracion' && x.enPulso).length >= 5)
  assert.equal(srv.vueltas, 0)
})

test('cuando le toca, una sola llamada más en esa vuelta, y no alarga la sesión de nadie', async () => {
  await entra()
  prende()
  await vueltas(3)
  srv.llego.length = 0
  let faltan = 2
  toca = () => faltan > 0 && faltan-- > 0
  await vueltas(6)
  assert.equal(srv.vueltas, 2)
  const van = sueltas()
  assert.deepEqual([...new Set(van)].sort(), ['demostracion-vuelta', 'pulso'])
  const suyas = a.mandadas('demostracion-vuelta')
  assert.ok(suyas.every((x) => x.cabeceras['x-morphiqpos-automatica'] === '1' && x.clave))
  assert.equal(new Set(suyas.map((x) => x.clave)).size, 2, 'cada vuelta es otra')
  assert.equal(new Set(suyas.map((x) => x.cuerpo.pantalla)).size, 1, 'y la pantalla, la misma')
})

test('si la vuelta falla no se insiste en cada pulso: se espera un minuto', async () => {
  await entra()
  prende()
  await vueltas(2)
  toca = () => true
  a.red['demostracion-vuelta'] = 'cae'
  await vueltas(5)
  assert.equal(a.mandadas('demostracion-vuelta').length, 1)
  a.red = {}
  adelanto += 61_000
  await vueltas(4)
  assert.ok(srv.vueltas >= 1)
})

test('si le quitan la marca con la pantalla abierta, deja de preguntar y de ofrecerlo, y nadie sale', async () => {
  await entra()
  prende()
  await vueltas(2)
  assert.equal(m.modo().hay, true)
  lado = null
  await vueltas(4)
  assert.equal(m.modo().hay, false)
  assert.ok(!m.secciones().includes('automatico'))
  assert.equal(m.personaActual().id, 'viva-dora')
  // Lo que nadie pide sale solo del pulso (datos/espejo.ts). Aquí las vueltas van tan seguidas que cuenta como pedido una vez: eso dura 100 s.
  adelanto += 101_000
  srv.llego.length = 0
  await vueltas(4)
  assert.equal(srv.llego.filter((x) => x.ruta.startsWith('demostracion')).length, 0)
})

test('apagado no se pregunta si toca', async () => {
  lado = 'mano'
  await entra()
  prende()
  await vueltas(5)
  assert.equal(srv.llego.filter((x) => x.ruta.startsWith('demostracion')).length, 0)
  assert.deepEqual([m.modo().hay, m.modo().prendido, m.modo().nota], [true, false, 'Sólo se mueve lo que haces tú'])
})

test('con la pantalla escondida no sale nada', async () => {
  await entra()
  prende()
  await vueltas(2)
  document.hidden = true
  await new Promise((listo) => setTimeout(listo, 60))
  srv.llego.length = 0
  toca = () => true
  await new Promise((listo) => setTimeout(listo, 200))
  document.hidden = false
  assert.equal(srv.llego.length, 0)
})

test('el interruptor pasa a la pareja sin PIN: la misma persona, allá, y la pantalla vuelve a empezar', async () => {
  await entra()
  const r = await m.pasarAlOtro('mano', recarga)
  assert.deepEqual([r.ok, recargas], [true, 1])
  assert.equal(m.personaActual().id, 'mano-dora')
  assert.equal(m.demostracion().lado, 'mano')
  assert.deepEqual(a.mandadas('demostracion-cambiar').map((x) => x.cuerpo), [{ a: 'mano' }])
  assert.equal(a.mandadas('entrar').length, 0)
  // Lo que la pestaña recordaba era del otro negocio.
  assert.deepEqual([...a.deLaPestana.keys()], ['morphiqpos-persona'])
  // Al recargar ya se sabe en cuál está, antes de que conteste nadie.
  m = await pantalla.abrir(a)
  assert.equal(m.demostracion().lado, 'mano')
  assert.equal(m.personaActual().id, 'mano-dora')
})

test('se perdió la respuesta: se pide otra vez con la misma clave y se queda en el otro', async () => {
  await entra()
  const hace = a.fetch.bind(a)
  let perdidas = 1
  a.fetch = async (url, x) => {
    const r = await hace(url, x)
    if (url.endsWith('demostracion-cambiar') && perdidas-- > 0) throw new TypeError('se perdió')
    return r
  }
  assert.equal((await m.pasarAlOtro('mano', recarga)).ok, true)
  const [una, otra] = a.mandadas('demostracion-cambiar')
  assert.equal(una.clave, otra.clave)
  assert.equal(recargas, 1)
})

test('si no se pudo, todo sigue igual y se puede repetir', async () => {
  await entra()
  a.red['demostracion-cambiar'] = 'noLlega'
  const r = await m.pasarAlOtro('mano', recarga)
  assert.deepEqual([r.ok, recargas, m.demostracion().lado, m.demostracion().cambiando], [false, 0, 'viva', false])
  assert.equal(m.personaActual().id, 'viva-dora')
})

test('con un cobro en la terminal sin resolver no se cambia: se dice por qué', async () => {
  a.local.set('morphiqpos-en-terminal', JSON.stringify([{ id: 'cobro-1', mesa: 4, cobro: { aPagar: 120 }, cuerpo: { cuentaId: 'c-4', pagos: [{ montoCentavos: 12_000, propinaCentavos: 0 }] } }]))
  await entra()
  const r = await m.pasarAlOtro('mano', recarga)
  assert.match(r.porque, /cobro con tarjeta/)
  assert.equal(a.mandadas('demostracion-cambiar').length, 0)
})

test('otra pestaña del mismo aparato cambió: ésta también vuelve a empezar, una vez', async () => {
  await entra()
  lado = 'mano'
  a.sesion = { ...a.sesion, id: 'mano-dora' }
  globalThis.location = { reload: recarga }
  prende()
  await vueltas(1)
  delete globalThis.location
  assert.equal(recargas, 1)
  assert.equal(m.personaActual().id, 'mano-dora')
  assert.equal(m.demostracion().lado, 'mano')
})

test('la nota dice por qué está en pausa', async () => {
  detenida = 'sin_caja'
  await entra()
  prende()
  await vueltas(2)
  assert.match(m.modo().nota, /En pausa: no le queda lugar para abrir su caja/)
})

test('reiniciar: primero dice cuántas ventas, cuánto dinero y qué se queda', async () => {
  await entra()
  const r = await m.porReiniciar()
  srv.llego.length = 0
  assert.equal(m.loQueSeBorra(r), 'Se borran 812 ventas por $245,310.50, 1 cuenta abierta y 34 cortes. No se puede deshacer.')
  assert.equal(m.loQueSeQueda(r), 'Se quedan la carta (26 platillos), 18 mesas, 1 persona del equipo, la configuración y la apariencia.')
  assert.equal(a.mandadas('demostracion-reiniciar').length, 0, 'preguntar no borra')
  const pide = () => m.reiniciarVentas({ lado: r.lado, pin: DUENA })
  const [una, otra] = await Promise.all([pide(), pide()])
  assert.deepEqual([una.ok, otra.ok, una.borradas.ventas], [true, true, 812])
  assert.deepEqual(a.mandadas('demostracion-reiniciar').map((x) => x.cuerpo), [{ confirmo: true, lado: 'viva', pinDeGerencia: DUENA }], 'dos toques, una vez')
  for (const ruta of ['mesas', 'caja', 'cocina']) assert.ok(a.mandadas(ruta).length > 0, `${ruta} se pide otra vez`)
})

test('reiniciar lleva el PIN de gerencia: con uno que no sirve dice por qué y no se borra nada', async () => {
  await entra()
  const { lado: de } = await m.porReiniciar()
  const r = await m.reiniciarVentas({ lado: de, pin: MESERO })
  assert.deepEqual(r, { ok: false, porque: 'Ese PIN no autoriza esto. Pide el de gerencia.' })
  assert.equal((await m.reiniciarVentas({ lado: de, pin: DUENA })).ok, true, 'la hoja deja escribir otro')
})

test('se confirma lo que se contó: si el aparato ya está del otro lado, se dice y no se borra', async () => {
  await entra()
  const { lado: de } = await m.porReiniciar()
  lado = 'mano'
  m.ponerDemostracion({ lado })
  const r = await m.reiniciarVentas({ lado: de, pin: DUENA })
  assert.match(r.porque, /ya está en el otro negocio/)
  assert.equal(a.mandadas('demostracion-reiniciar').at(-1).cuerpo.lado, 'viva')
})

test('en ceros no hay nada que borrar', async () => {
  await entra()
  assert.match(m.loQueSeBorra({ ventas: 0, dineroCentavos: 0, abiertas: 0, cortes: 0 }), /ya está en ceros/)
  assert.equal(m.loQueSeBorra({ ventas: 0, dineroCentavos: 0, abiertas: 1, cortes: 0 }), 'Se borra 1 cuenta abierta. No se puede deshacer.')
  assert.equal(m.loQueSeBorra({ ventas: 0, dineroCentavos: 0, abiertas: 2, cortes: 1 }), 'Se borran 2 cuentas abiertas y 1 corte. No se puede deshacer.')
})

test('quien no es de administración ve el modo, pero no reinicia ni cambia el ritmo', async () => {
  await entra(MESERO)
  const son = texto(m.pintaSeccion('automatico'))
  assert.match(son, /Las reinicia la dueña o la administración/)
  assert.match(son, /Lo cambia la dueña o la administración/)
  assert.equal(m.modo().hay, true)
})

test('ensayar que cocina no contesta: falla la primera vez, sólo en la demostración y sólo al mandar una comanda', async () => {
  await entra()
  assert.equal(m.fallaEnsayada('enviar-cocina', 'k1'), null)
  m.setPersonal('simCocina', 'sinRespuesta')
  assert.equal(m.fallaEnsayada('cobrar', 'k1'), null)
  assert.equal(m.fallaEnsayada('enviar-cocina', 'k1'), 'sinRespuesta')
  assert.equal(m.fallaEnsayada('enviar-cocina', 'k1'), null, 'al reintentar llega')
  m.ponerDemostracion({ lado: null })
  assert.equal(m.fallaEnsayada('enviar-cocina', 'k2'), null, 'en un negocio de verdad, nunca')
})

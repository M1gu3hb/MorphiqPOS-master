// La caja y su corte contra el servidor, con la red fallando: nada se anota dos veces, un corte no se firma dos veces ni se da por
// firmado sin saberlo, y quien cuenta a ciegas no encuentra lo que debe haber ni en la pantalla ni en lo que guarda el aparato. El
// servidor es de mentira (conexion-corte-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
  '0904': { id: 'g', quien: 'Gero Prueba', rol: 'gerente' },
}
const [DUENA, CAJERA, MESERO, GERENTE] = Object.keys(PINES)
let pantalla, srv, lo, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as vivo from '~/site/datos/corte-vivo'
      export * as deCaja from '~/site/datos/comandos/caja'
      export { traducirCorte, traducirCierre, traducirDia } from '~/site/datos/traducir-corte'
      export { traerPrevio } from '~/site/datos/cajas-vivas'
      export { conGerencia } from '~/site/gerencia'
      export { trasLaDuda } from '~/ui/en-duda'
      import Corte from '~/routes/corte'
      export const verCorte = () => renderToStaticMarkup(createElement(Corte))
    `)),
)
after(() => pantalla.cerrar())

async function entra(con, pin) {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
  return persona
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  lo = conCorte(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
/** Abre la primera caja con $1,500 y trae su corte. */
async function abre(pin = CAJERA, con = m, id = 'caja-1') {
  await entra(con, pin)
  await con.traerCajas()
  con.usarCaja(id)
  await con.abrirTurno(1500, '')
  await con.vivo.traerCorte()
}
const suya = (con = m) => con.traducirCorte(con.vivo.corteVivo().suya)
const caja = (con = m) => con.sesion().turno.folio
/** El corte como se lee, sin los estilos. */
const visto = () => texto(m.verCorte().replace(/<style[^>]*>[^]*?<\/style>/g, ''))
const lee = (que) => assert.ok(que.test(visto()), `no se lee ${que} en: ${visto().slice(-1800)}`)
const fallo = async (p) => {
  try {
    await p
  } catch (e) {
    return e
  }
  assert.fail('tenía que decir que no')
}
/** La dueña la vuelve a abrir desde otro aparato: sigue siendo la de éste. */
async function reabreLaDuena() {
  const b = aparato('Oficina', srv)
  const otra = await pantalla.abrir(b)
  await entra(otra, DUENA)
  const { id } = srv.corte.cerradas[0]
  await b.fetch('/api/motor/reabrir-caja', { headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ cajaId: id, motivo: 'Me equivoqué al contar', pinDeGerencia: DUENA }) })
  assert.equal(srv.abiertas.some((c) => c.id === id), true)
}
/** Al rato: lo que se mandó hace un instante podría seguir en camino en otra pestaña, y no se pregunta. */
const recarga = async () => {
  a.local.set('morphiqpos-intentos', JSON.stringify(JSON.parse(a.local.get('morphiqpos-intentos') ?? '[]').map((i) => ({ ...i, cuando: i.cuando - 60_000 }))))
  m = await pantalla.abrir(a)
  await m.traerCajas()
  await m.vivo.traerCorte()
}

test('lo que cobró, con lo que abrió y lo que salió dicen lo mismo que el servidor', async () => {
  await abre()
  lo.cobra(232_50, { propina: 30_00 })
  lo.cobra(580_00, { metodo: 'tarjeta', propina: 58_00 })
  await m.registrarMovimiento('Compra de emergencia', -120.1, '')
  const c = suya()
  assert.equal(c.esperado, lo.esperado() / 100)
  assert.equal(c.esperado, 1500 + 232.5 + 30 - 120.1)
  assert.deepEqual([c.fondo, c.venta, c.propina, c.ventasEfectivo, c.propinasEfectivo, c.enTerminal, c.movido], [1500, 812.5, 88, 232.5, 30, 638, -120.1])
  assert.deepEqual(c.porMetodo, { efectivo: 232.5, tarjeta: 580, transferencia: 0 })
  const [{ cuerpo }] = a.mandadas('mover-caja')
  assert.deepEqual(cuerpo, { cajaId: caja(), tipo: 'gasto', montoCentavos: 12_010, motivo: 'Compra de emergencia' })
})

test('doble toque: la salida se anota una vez', async () => {
  await abre()
  const dos = [m.registrarMovimiento('Compra de emergencia', -50, ''), m.registrarMovimiento('Compra de emergencia', -50, '')]
  await Promise.all(dos)
  assert.equal(srv.corte.movs.length, 1)
  // Otra igual, ya con la primera anotada, sí es otra.
  await m.registrarMovimiento('Compra de emergencia', -50, '')
  assert.equal(srv.corte.movs.length, 2)
})

test('sin red no se anota y se dice; el reintento usa la misma clave', async () => {
  await abre()
  a.red['mover-caja'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.registrarMovimiento('Compra de emergencia', -50, ''))
  assert.equal(m.gestoDe('registrarMovimiento', caja()).fase, 'nose')
  a.red = {}
  await m.registrarMovimiento('Compra de emergencia', -50, '')
  assert.equal(srv.corte.movs.length, 1)
})

test('respuesta perdida y se recarga: se pregunta, y no se repite', async () => {
  await abre()
  a.red['mover-caja'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.registrarMovimiento('Compra de emergencia', -50, ''))
  const folio = caja()
  await recarga()
  assert.equal(m.gestoDe('registrarMovimiento', folio).fase, 'nose')
  a.red = {}
  await m.revisar()
  assert.equal(m.gestoDe('registrarMovimiento', folio), undefined)
  assert.equal(srv.corte.movs.length, 1)
  assert.equal(suya().movimientos.length, 1)
})

test('la hoja de lo que estaba en duda se cierra al saberse que sí pasó, también si se preguntó con «Revisar»', () => {
  const pasa = (...fases) => fases.reduce(({ dudaba, veces }, fase) => {
    const va = m.trasLaDuda(dudaba, fase)
    return { dudaba: va.dudaba, veces: veces + (va.paso ? 1 : 0) }
  }, { dudaba: false, veces: 0 }).veces
  assert.equal(pasa('enviando', 'nose', 'enviando', undefined, undefined), 1)
  assert.equal(pasa('enviando', 'nose', undefined), 1)
  assert.equal(pasa('enviando', 'nose', 'enviando', 'nose', 'enviando', undefined), 1)
  // Lo que salió a la primera, o lo que se supo que no, lo dice quien lo mandó.
  assert.equal(pasa('enviando', undefined), 0)
  assert.equal(pasa('enviando', 'nose', 'enviando', 'no', undefined), 0)
})

test('un retiro que pasa del límite pide el PIN de gerencia, y no se queda guardado en ningún lado', async () => {
  await abre()
  assert.equal((await fallo(m.registrarMovimiento('Retiro a la caja fuerte', -500, ''))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(GERENTE, () => m.registrarMovimiento('Retiro a la caja fuerte', -500, ''))
  assert.equal(a.mandadas('mover-caja').at(-1).cuerpo.pinDeGerencia, GERENTE)
  assert.equal(srv.corte.movs[0].autorizo, 'Gero Prueba')
  const todo = JSON.stringify([...a.local, ...a.deLaPestana])
  assert.ok(!todo.includes(GERENTE), 'el PIN se quedó en el aparato')
})

test('lo sacado sin PIN lo suma el servidor', async () => {
  await abre()
  await m.registrarMovimiento('Compra de emergencia', -200, '')
  assert.equal(m.vivo.sacadoDelMotor(), 20_000)
})

test('deshacer una salida: el contrario, una vez', async () => {
  await abre()
  await m.registrarMovimiento('Compra de emergencia', -200, '')
  const [{ id }] = suya().movimientos
  await m.deshacerMovimiento(id)
  assert.equal(suya().esperado, 1500)
  assert.equal((await fallo(m.deshacerMovimiento(id))).regla ?? 'YA', 'MOVIMIENTO_YA_DESHECHO')
  assert.equal(srv.corte.movs.length, 2)
})

test('deshacer una entrada la autoriza gerencia', async () => {
  await abre()
  await m.registrarMovimiento('Cambio en monedas', 200, '')
  const [{ id }] = suya().movimientos
  assert.equal((await fallo(m.deshacerMovimiento(id))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(DUENA, () => m.deshacerMovimiento(id))
  assert.equal(suya().esperado, 1500)
})

// ─── A ciegas ───────────────────────────────────────────────────────────────

/** Todo lo que hay en el aparato y en la memoria de la pantalla. */
const loQueSabe = () => JSON.stringify([[...a.local], [...a.deLaPestana], m.sesion(), m.vivo.corteVivo()])
test('a ciegas: antes de contar no hay lo esperado en la pantalla, en lo guardado ni en la memoria', async () => {
  srv.corte.reglas.aCiegas = true
  await abre()
  lo.cobra(777_77, { propina: 11_11 })
  lo.cobra(333_33, { metodo: 'tarjeta' })
  await m.vivo.traerCorte()
  await m.traerCajas()
  assert.equal(suya().esperado, null)
  assert.equal(suya().fondo, null)
  const debia = lo.esperado()
  const sabe = loQueSabe()
  for (const n of [debia, debia / 100, 777_77, 777.77, 788_88, 788.88]) assert.ok(!sabe.includes(String(n)), `quedó ${n} en el aparato`)
  const html = visto()
  assert.match(html, /Debe haber Se ve al terminar de contar/)
  for (const n of ['777', '788', '333', '2,288', '1,500']) assert.ok(!html.includes(n), `se lee ${n}`)
})

test('a ciegas: al decir cuánto contó ya lo ve, también si recarga; lo primero queda en el corte', async () => {
  srv.corte.reglas.aCiegas = true
  await abre()
  lo.cobra(100_00)
  await m.deCaja.contarCaja({ contado: 1580 })
  assert.equal(suya().esperado, 1600)
  assert.deepEqual(suya().dicho, { contado: 1580, movido: 0 })
  await recarga()
  assert.equal(suya().esperado, 1600)
  lee(/Debe haber \$1,600.00/)
  await m.deCaja.firmarCorte(1000, { contado: 1600 })
  assert.equal(m.traducirCierre(m.vivo.corteVivo().cerrada).primero, 1580)
})

test('a ciegas y la dueña: ella sí lo ve; al entrar quien cuenta, en la memoria no queda lo de ella', async () => {
  srv.corte.reglas.aCiegas = true
  await abre(DUENA)
  lo.cobra(777_77)
  await m.vivo.traerCorte()
  assert.equal(suya().esperado, 2277.77)
  m.salir()
  await entra(m, CAJERA)
  assert.equal(m.vivo.corteVivo().suya, null)
  await m.traerCajas()
  await m.vivo.traerCorte()
  assert.equal(suya().esperado, null)
  assert.ok(!loQueSabe().includes('77777'))
  assert.ok(!loQueSabe().includes('227777'))
})

test('en la pestaña nunca se guarda el corte, ni sin contar a ciegas', async () => {
  await abre()
  lo.cobra(777_77)
  await m.traerCajas()
  await m.vivo.traerCorte()
  assert.ok(!JSON.stringify([...a.deLaPestana, ...a.local]).includes('77777'))
})

// ─── Firmar ─────────────────────────────────────────────────────────────────

test('cierra: manda lo contado en centavos, y lo que se ve después es lo que quedó escrito', async () => {
  await abre()
  lo.cobra(232_50)
  await m.vivo.traerCorte()
  const id = caja()
  await m.cerrarTurno(1000, { contado: 1732.5, piezas: { 1000: 1, 500: 1, 200: 1, 20: 1, 10: 1, 2: 1, 0.5: 1 } })
  const [{ cuerpo }] = a.mandadas('cerrar-caja')
  assert.deepEqual([cuerpo.cajaId, cuerpo.contadoCentavos, cuerpo.fondoDeMananaCentavos, cuerpo.motivo], [id, 173_250, 100_000, undefined])
  assert.ok(cuerpo.piezas.some((p) => p.denominacionCentavos === 50 && p.piezas === 1))
  const c = m.traducirCierre(m.vivo.corteVivo().cerrada)
  assert.deepEqual([c.turno, c.folio, c.contado, c.diferencia, c.deposito, c.fondo, c.venta], [id, 'C-1', 1732.5, 0, 732.5, 1000, 232.5])
  assert.equal(m.sesion().turno, null)
  assert.equal(m.traducirDia(m.vivo.corteVivo().cerrada.dia).venta, 232.5)
})

test('doble toque al firmar: un solo corte', async () => {
  await abre()
  await Promise.all([m.cerrarTurno(1000, { contado: 1500 }), m.cerrarTurno(1000, { contado: 1500 })])
  assert.equal(srv.corte.cerradas.length, 1)
  assert.equal(a.mandadas('cerrar-caja').length, 1)
})

test('el día dice la misma venta que sus cortes: lo que se pagó al reservar va aparte en los dos', async () => {
  await abre()
  lo.cobra(232_50)
  await m.vivo.traerCorte()
  await m.cerrarTurno(1000, { contado: 1732.5 })
  const { cerrada } = m.vivo.corteVivo()
  const forma = { metodo: 'anticipo', cobros: 1, ventaCentavos: 50_00, propinaCentavos: 0, totalCentavos: 50_00, devueltoCentavos: 0 }
  const conAnticipo = {
    ...cerrada,
    caja: { ...cerrada.caja, corte: { ...cerrada.caja.corte, ventaCentavos: 282_50, formasDePago: [...cerrada.caja.corte.formasDePago, forma] } },
    dia: { ...cerrada.dia, ventaCentavos: 282_50, formasDePago: [forma], cajas: cerrada.dia.cajas.map((c) => ({ ...c, ventaCentavos: 282_50, anticipoCentavos: 50_00 })) },
  }
  const [corte, dia] = [m.traducirCierre(conAnticipo), m.traducirDia(conAnticipo.dia)]
  assert.deepEqual([corte.venta, corte.anticipos.usado], [232.5, 50])
  assert.deepEqual([dia.venta, dia.anticipo, dia.cajas[0].venta], [232.5, 50, 232.5])
})

test('se perdió la respuesta: no se sabe, y no se firma otra vez sin preguntar', async () => {
  await abre()
  const id = caja()
  a.red['cerrar-caja'] = 'pierde'
  a.red.intento = 'noLlega'
  const e = await fallo(m.cerrarTurno(1000, { contado: 1500 }))
  assert.equal(e.name, 'NoSeSabe')
  assert.equal(m.gestoDe('cerrarTurno', id).fase, 'nose')
  // Otro toque, todavía sin saber: pregunta, no firma.
  await fallo(m.cerrarTurno(900, { contado: 1400, motivo: 'Error al dar cambio' }))
  assert.equal(a.mandadas('cerrar-caja').length, 1)
  a.red = {}
  await m.revisar()
  assert.equal(srv.corte.cerradas.length, 1)
  assert.equal(m.traducirCierre(m.vivo.corteVivo().cerrada).contado, 1500)
})

test('no llegó y se recarga: al volver la red se dice que no pasó, y el turno sigue abierto', async () => {
  await abre()
  const id = caja()
  a.red['cerrar-caja'] = 'noLlega'
  a.red.intento = 'noLlega'
  await fallo(m.cerrarTurno(1000, { contado: 1500 }))
  await recarga()
  a.red = {}
  await m.revisar()
  assert.notEqual(m.gestoDe('cerrarTurno', id)?.fase, 'nose')
  assert.equal(caja(), id)
  await m.cerrarTurno(1000, { contado: 1500 })
  assert.equal(srv.corte.cerradas.length, 1)
})

test('sin motivo no se cierra si no cuadra, y el corte sigue como estaba', async () => {
  await abre()
  assert.equal((await fallo(m.cerrarTurno(1000, { contado: 1300 }))).regla, 'MOTIVO_REQUERIDO')
  assert.equal(srv.abiertas.length, 1)
  assert.ok(m.sesion().turno)
  await m.cerrarTurno(1000, { contado: 1300, motivo: 'Error al dar cambio' })
  assert.equal(m.traducirCierre(m.vivo.corteVivo().cerrada).motivo, 'Error al dar cambio')
})

test('reabrir: siempre con el PIN de quien puede, y se puede volver a cerrar', async () => {
  await abre()
  await m.cerrarTurno(1000, { contado: 1500 })
  for (const pin of [CAJERA, GERENTE]) assert.equal((await fallo(m.conPin(pin, () => m.deCaja.reabrirCaja('caja-1', 'Me equivoqué al contar')))).regla, 'PIN_DE_GERENCIA_INVALIDO')
  await m.conPin(DUENA, () => m.deCaja.reabrirCaja('caja-1', 'Me equivoqué al contar'))
  assert.ok(m.sesion().turno)
  assert.equal(m.vivo.corteVivo().cerrada, null)
  await m.cerrarTurno(900, { contado: 1500 })
  assert.equal(a.mandadas('cerrar-caja').length, 2)
  assert.equal(srv.corte.cerradas.length, 1)
  assert.equal(m.traducirCierre(m.vivo.corteVivo().cerrada).fondo, 900)
})

test('recargar después de firmar: se puede reabrir desde aquí', async () => {
  await abre()
  await m.cerrarTurno(1000, { contado: 1500 })
  m = await pantalla.abrir(a)
  await m.traerCajas()
  await m.traerPrevio()
  assert.equal(m.sesion().turnoPrevio?.quien, 'Caro Prueba')
  await m.conPin(DUENA, () => m.deCaja.reabrirCaja('caja-1', 'Otro'))
  assert.ok(m.sesion().turno)
})

// ─── Dos aparatos ───────────────────────────────────────────────────────────

test('se firmó aquí y la reabrieron en otro aparato: Corte ya no la enseña cerrada', async () => {
  await abre()
  const id = caja()
  await m.cerrarTurno(1000, { contado: 1500 })
  assert.match(visto(), /Turno cerrado/)
  await reabreLaDuena()
  pantalla.usar(a)
  await m.traerCajas()
  await m.vivo.traerCorte()
  assert.equal(caja(), id)
  assert.equal(m.vivo.corteVivo().cerrada, null)
  assert.doesNotMatch(visto(), /Turno cerrado/)
})

test('se perdió la respuesta, la reabrieron y se vuelve a tocar: no se dice que se cerró', async () => {
  await abre()
  const id = caja()
  a.red['cerrar-caja'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.cerrarTurno(1000, { contado: 1500 }))
  a.red = {}
  await reabreLaDuena()
  pantalla.usar(a)
  // Es el mismo gesto, y ése sí había pasado: no se firma dos veces.
  await m.cerrarTurno(1000, { contado: 1500 })
  assert.equal(a.mandadas('cerrar-caja').length, 1)
  assert.equal(m.vivo.sigueAbierta(id), true)
  assert.equal(caja(), id)
  await m.cerrarTurno(1000, { contado: 1500 })
  assert.equal(m.vivo.sigueAbierta(id), false)
  assert.equal(m.vivo.corteVivo().cerrada.cajaId, id)
})

test('traer una caja de otro aparato, y regresarla', async () => {
  await abre()
  lo.cobra(100_00)
  const b = aparato('Barra 2', srv)
  const n = await pantalla.abrir(b)
  await entra(n, CAJERA)
  await n.traerCajas()
  assert.equal(n.sesion().turno, null)
  assert.equal((await fallo(n.traerCaja('caja-1'))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await n.conPin(GERENTE, () => n.traerCaja('caja-1'))
  await n.vivo.traerCorte()
  assert.equal(suya(n).esperado, 1600)
  pantalla.usar(a)
  await m.traerCajas()
  assert.equal(m.sesion().turno, null)
  assert.match((await fallo(Promise.resolve().then(() => m.registrarMovimiento('Compra de emergencia', -50, '')))).detalle, /ya no está abierta en este aparato/)
  pantalla.usar(b)
  await n.conPin(GERENTE, () => n.deCaja.devolverCaja('caja-1'))
  assert.equal(n.sesion().turno, null)
  pantalla.usar(a)
  await m.traerCajas()
  assert.ok(m.sesion().turno)
})

test('otro aparato la cerró: aquí no se firma otra vez', async () => {
  await abre()
  const b = aparato('Barra 2', srv)
  const n = await pantalla.abrir(b)
  await entra(n, DUENA)
  await n.traerCajas()
  await n.traerCaja('caja-1')
  await n.cerrarTurno(1000, { contado: 1500 })
  pantalla.usar(a)
  assert.equal((await fallo(m.cerrarTurno(1000, { contado: 1500 }))).regla, 'CAJA_NO_ABIERTA')
  assert.equal(srv.corte.cerradas.length, 1)
})

test('cambio de persona con una salida formada: no se manda a nombre de quien entra', async () => {
  await abre()
  a.red['mover-caja'] = 'noLlega'
  a.red.intento = 'noLlega'
  await fallo(m.registrarMovimiento('Compra de emergencia', -50, ''))
  a.red = {}
  m.salir()
  await entra(m, DUENA)
  await m.traerCajas()
  await m.vivo.traerCorte()
  await m.revisar().catch(() => undefined)
  assert.equal(srv.corte.movs.length, 0)
})

// ─── Propinas ───────────────────────────────────────────────────────────────

test('propinas: a cada quien la suya, con PIN y en un solo envío; deshacer la regresa', async () => {
  await abre()
  lo.cobra(500_00, { propina: 50_00, atendio: 'Memo' })
  lo.cobra(300_00, { propina: 30_50, atendio: 'Lola' })
  await m.vivo.traerCorte()
  const { personas } = suya()
  assert.deepEqual(personas.map((p) => [p.nombre, p.falta]), [['Memo', 50], ['Lola', 30.5]])
  assert.equal((await fallo(m.deCaja.darPropinas(personas))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(GERENTE, () => m.deCaja.darPropinas(personas))
  assert.equal(a.mandadas('entregar-propinas').length, 2)
  assert.equal(srv.corte.movs.length, 2)
  assert.deepEqual(suya().personas.map((p) => p.falta), [0, 0])
  await m.deshacerMovimiento(suya().personas[0].ultima)
  assert.deepEqual(suya().personas.map((p) => p.falta), [50, 0])
})

test('la que no tiene mesero: se dice de quién es y ya se puede dar', async () => {
  await abre(DUENA)
  lo.cobra(500_00, { propina: 50_00, atendio: null })
  await m.vivo.traerCorte()
  assert.equal(suya().personas[0].id, undefined)
  lee(/Sin mesero.*Decir de quién/)
  await m.deCaja.ponerleDueno(m.vivo.corteVivo().suya.propinas.sinAsignar.map((x) => x.cuentaId), 'm')
  assert.deepEqual(suya().personas.map((p) => [p.id, p.falta]), [['m', 50]])
})

test('billetes: cada montón dice cuántos entraron, cuántos salieron y cuántos quedan; sin nada anotado, no dice nada', async () => {
  const montones = () => Object.fromEntries([...m.verCorte().matchAll(/data-monton="([\d.]+)"(.*?)(?=data-monton=|class="mo-raya")/gs)].map(([, valor, html]) => [valor, texto(/class="mo-anotado">(.*?)<\/small>/s.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim()]))
  await abre()
  assert.doesNotMatch(m.verCorte(), /mo-anotado/)
  const una = (denominacionCentavos, entraron, salieron) => ({ denominacionCentavos, entraron, salieron, deberiaHaber: entraron - salieron, contadas: null })
  srv.corte.billetes = { piezas: [una(500_00, 3, 1), una(200_00, 0, 2), una(100_00, 4, 4), una(50_00, 1, 3), una(20_00, 5, 0)], cobrosAnotados: 6, anotadoCentavos: 600_00, sinAnotar: [], sueltosCentavos: 0 }
  await m.vivo.traerCorte()
  const { 500: quinientos, 200: doscientos, 100: cien, 50: cincuenta, 20: veinte, 10: diez } = montones()
  assert.deepEqual([quinientos, doscientos, cien, cincuenta, veinte, diez], ['+3 −1 = 2', '−2', '+4 −4 = 0', '+1 −3 = −2', '+5', ''])
  assert.match(m.verCorte(), /Anotados: entraron 3, salieron 1, quedan 2/)
  lee(/lo que entró y lo que salió, anotado en 6 cobros: \$600 de \$1,500/)
  // La gaveta sigue cerrada hasta que alguien la jala.
  assert.match(m.verCorte(), /ga-frente[^>]*aria-expanded="false"/)
})

test('la terminal por aclarar se quita al decir cómo se arregló', async () => {
  await abre(DUENA)
  srv.corte.pendientes = [{ que: 'terminal', intentoId: 'i1', cuentaId: 'q1', folio: null, mesa: 4, mesas: [4], desde: new Date().toISOString(), pagos: [], centavos: 350_00 }]
  await m.vivo.traerCorte()
  lee(/Por aclarar: \$350.00 con tarjeta.*Ya se arregló/)
  await m.deCaja.arreglarTerminal('i1', 'Se regresó al cliente')
  assert.deepEqual(suya().porAclarar, [])
})

test('el mesero no pide el corte', async () => {
  await entra(m, MESERO)
  await m.vivo.traerCorte().catch(() => undefined)
  assert.equal(m.vivo.corteVivo().suya, null)
})

// Lo que el corte suma con el motor: las tarjetas que nadie ha aclarado, lo que cobró cada persona en el día y un billete por otros. El
// servidor es de mentira (conexion-corte-motor.mjs) y contesta como el de verdad; contra ése lo recorre el guion de la entrega.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { AJUSTES } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
}
const [DUENA, CAJERA, MESERO] = Object.keys(PINES)
let pantalla, srv, lo, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as vivo from '~/site/datos/corte-vivo'
      export * as deCaja from '~/site/datos/comandos/caja'
      export { tarjetaNoPaso } from '~/site/datos/comandos/cobrar'
      export { traducirCorte, traducirCierre, traducirDia } from '~/site/datos/traducir-corte'
      export { traerVenta } from '~/site/datos/ventas-vivas'
      export { comoVaElCambio } from '~/ui/cobro/cambiar-billetes'
      export { losCambiados } from '~/site/datos/billetes-vivos'
      export { partesDeCorte, partesDelDia } from '~/ui/papeles'
      import { datosDelCorte } from '~/routes/piezas/corte-papel'
      export { datosDelCorte }
      import { HojaMovimiento } from '~/ui/caja'
      import Corte from '~/routes/corte'
      import { ElDia } from '~/routes/piezas/corte-dia'
      import { PorAclararDeLaTerminal } from '~/ui/cobro/por-aclarar'
      export const verCorte = () => renderToStaticMarkup(createElement(Corte))
      export const verElDia = () => renderToStaticMarkup(createElement(ElDia, { fecha: '25/12/2026' }))
      export const verTarjetas = (d) => renderToStaticMarkup(createElement(PorAclararDeLaTerminal, { aprobados: [], dichos: d.noPasaron, pendientes: d.sinSaberse }))
      export const lasClases = () => {
        const de = []
        const busca = (x) => { if (Array.isArray(x)) x.forEach(busca); else if (x?.props) { if (x.props.etiqueta === 'Entrada o salida') de.push(...x.props.opciones.map((o) => o.label)); busca(x.props.children) } }
        const Mira = () => (busca(HojaMovimiento({ abierta: true, alCerrar() {}, enCajon: null, debe: 0, porProponer: 0 })), null)
        renderToStaticMarkup(createElement(Mira))
        return de
      }
    `)),
)
after(() => pantalla.cerrar())

async function entra(con, pin) {
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
}
/** Hoy a esa hora de este aparato, y el mismo minuto de hace unos días. */
const cuando = (hora, dias = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  d.setHours(...hora.split(':').map(Number), 0, 0)
  return d.toISOString()
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  lo = conCorte(srv)
  srv.ventas = { ...AJUSTES, anotarBilletes: true }
  srv.temas['ajustes-de-venta'] = { hace: () => structuredClone(srv.ventas) }
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
/** Abre la primera caja con $1,500 y trae su corte. */
async function abre(pin = CAJERA) {
  await entra(m, pin)
  await m.traerVenta()
  await m.traerCajas()
  m.usarCaja('caja-1')
  await m.abrirTurno(1500, '')
  await m.vivo.traerCorte()
}
const suya = () => m.traducirCorte(m.vivo.corteVivo().suya)
const visto = (html) => texto(html.replace(/<style[^>]*>[^]*?<\/style>/g, ''))
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)
const tarjeta = (mas) => ({ cuentaId: 'q1', folio: null, mesa: 4, hora: cuando('13:05'), quien: 'Memo Prueba', centavos: 350_00, referencia: 'AB12CD34', ...mas })

// ─── Las tarjetas ───────────────────────────────────────────────────────────

test('las que alguien firmó que no pasaron salen en el corte, con mesa, hora, quién y cuánto', async () => {
  await abre()
  srv.corte.noPasaron = [tarjeta(), tarjeta({ mesa: null, quien: null, referencia: 'EF56AB78', centavos: 120_50 })]
  await m.vivo.traerCorte()
  const dice = visto(m.verCorte())
  assert.match(dice, /\$350\.00 con tarjeta en la mesa 4: la terminal no contestó y Memo Prueba dijo a las 13:05 que no pasó\./i)
  assert.match(dice, /\$120\.50 con tarjeta en Para llevar: la terminal no contestó y Alguien dijo a las 13:05 que no pasó\./)
})

test('las que nadie ha aclarado se dicen con quién las mandó, y no detienen el cierre', async () => {
  await abre()
  srv.corte.enLaTerminal = [tarjeta()]
  await m.vivo.traerCorte()
  assert.match(visto(m.verCorte()), /\$350\.00 con tarjeta en la mesa 4: Memo Prueba la mandó a la terminal a las 13:05 y nadie ha dicho si pasó\..*No pasó/i)
  await m.cerrarTurno(1000, { contado: 1500 })
  assert.equal(srv.corte.cerradas.length, 1)
})

test('la de otro día dice qué día', async () => {
  await abre()
  srv.corte.enLaTerminal = [tarjeta({ hora: cuando('13:05', 1) })]
  srv.corte.noPasaron = [tarjeta({ hora: cuando('09:10', 1) })]
  await m.vivo.traerCorte()
  const dice = visto(m.verTarjetas(suya()))
  assert.match(dice, /la mandó a la terminal ayer a las 13:05 y nadie/)
  assert.match(dice, /dijo ayer a las 09:10 que no pasó/)
})

test('decir «No pasó» desde Corte lo firma en el servidor y la cambia de lista', async () => {
  await abre()
  srv.corte.enLaTerminal = [tarjeta()]
  await m.vivo.traerCorte()
  const [x] = suya().sinSaberse
  await m.tarjetaNoPaso({ cuentaId: x.cuentaId, referencia: x.referencia, montoCentavos: x.centavos }, 'la mesa 4')
  assert.deepEqual(a.mandadas('tarjeta-no-paso').map((y) => y.cuerpo), [{ cuentaId: 'q1', referencia: 'AB12CD34', montoCentavos: 350_00 }])
  await m.vivo.traerCorte()
  assert.deepEqual([suya().sinSaberse.length, suya().noPasaron.map((y) => y.quien)], [0, ['Caro Prueba']])
})

test('si sí había quedado en su cuenta, lo dice y no se firma', async () => {
  await abre()
  srv.corte.enLaTerminal = [tarjeta()]
  srv.corte.siQuedo = ['AB12CD34']
  const e = await fallo(m.tarjetaNoPaso({ cuentaId: 'q1', referencia: 'AB12CD34', montoCentavos: 350_00 }, 'la mesa 4'))
  assert.deepEqual([e.regla, e.detalle], ['TRANSICION_INVALIDA', 'Ese cobro sí quedó en la cuenta.'])
  assert.equal(srv.corte.noPasaron.length, 0)
})

test('«No pasó» no se le ofrece a quien no puede cobrar', async () => {
  srv.ventas = { ...srv.ventas, cobran: 'caja' }
  await abre()
  srv.corte.enLaTerminal = [tarjeta()]
  await m.vivo.traerCorte()
  const d = suya()
  assert.match(m.verTarjetas(d), /<button/)
  await entra(m, MESERO)
  assert.doesNotMatch(m.verTarjetas(d), /<button/)
})

test('en el corte ya firmado siguen las que no pasaron, y salen en su papel', async () => {
  await abre()
  srv.corte.noPasaron = [tarjeta()]
  srv.corte.enLaTerminal = [tarjeta({ referencia: 'EF56AB78' })]
  await m.vivo.traerCorte()
  await m.cerrarTurno(1000, { contado: 1500 })
  const cierre = m.traducirCierre(m.vivo.corteVivo().cerrada)
  assert.deepEqual(cierre.noPasaron, [{ concepto: 'Mesa 4, Memo Prueba 13:05', monto: 350 }])
  const papel = JSON.stringify(m.partesDeCorte(m.datosDelCorte(cierre)))
  assert.match(papel, /Dijeron que no pasó · Mesa 4, Memo Prueba 13:05/)
})

// ─── Lo que cobró cada quien en el día ──────────────────────────────────────

const PERSONAS = [
  { empleoId: 'c', nombre: 'Caro Prueba', cuentas: 12, ventaCentavos: 4_300_50, propinaCobradaCentavos: 310_00 },
  { empleoId: null, nombre: null, cuentas: 1, ventaCentavos: -50_00, propinaCobradaCentavos: 0 },
]
async function dosCajasCerradas(personas) {
  srv.corte.personas = personas
  await abre()
  lo.cobra(500_00)
  await m.vivo.traerCorte()
  await m.cerrarTurno(1000, { contado: 2000 })
  m.vivo.soltarCerrada()
  await m.traerCajas()
  m.usarCaja('caja-2')
  await m.abrirTurno(1000, '')
  await m.vivo.traerCorte()
  await m.cerrarTurno(1000, { contado: lo.esperado() / 100 })
}

test('con el día cerrado se ve lo que cobró cada quien, junto a lo de cada caja, y sale en el papel', async () => {
  await dosCajasCerradas(PERSONAS)
  const dice = visto(m.verElDia())
  assert.match(dice, /Lo que cobró cada quien/)
  assert.match(dice, /Caro Prueba.*12 cuentas.*Propina \$310.*\$4,300\.50/)
  assert.match(dice, /Alguien.*1 cuenta(?!s).*-?−?\$50\.00/)
  const { personas } = m.traducirDia(m.vivo.corteVivo().cerrada.dia)
  assert.deepEqual(personas.map((p) => [p.nombre, p.cuentas, p.venta, p.propina]), [['Caro Prueba', 12, 4300.5, 310], ['Alguien', 1, -50, 0]])
  const papel = JSON.stringify(m.partesDelDia([], '25/12/2026', 13, 0, personas))
  assert.match(papel, /Lo que cobró cada quien.*Caro Prueba.*4,300\.50/)
})

test('si cobró una sola persona, no se repite lo mismo dos veces', async () => {
  await dosCajasCerradas(PERSONAS.slice(0, 1))
  assert.doesNotMatch(visto(m.verElDia()), /cada quien/)
})

// ─── Un billete por otros ───────────────────────────────────────────────────

const cambio = { entra: { 500: 1 }, sale: { 100: 5 } }
const van = (b) => m.losCambiados(b)

test('se manda lo que entra y lo que sale, en centavos, y deshacerlo lo manda al revés', async () => {
  await abre()
  await m.deCaja.cambiarBilletes(van(cambio))
  const [{ cuerpo }] = a.mandadas('cambiar-billetes')
  assert.deepEqual(cuerpo, { cajaId: m.sesion().turno.folio, billetes: { entran: [{ denominacionCentavos: 500_00, piezas: 1 }], salen: [{ denominacionCentavos: 100_00, piezas: 5 }] } })
  await m.deCaja.cambiarBilletes(van({ entra: cambio.sale, sale: cambio.entra }))
  assert.deepEqual(srv.corte.cambiados[1].salen, cuerpo.billetes.entran)
  assert.deepEqual(srv.corte.cambiados[1].entran, cuerpo.billetes.salen)
  assert.equal(suya().esperado, 1500, 'debe haber lo mismo')
})

test('sólo se manda si vale lo mismo, y lo que falta se dice', async () => {
  await abre()
  assert.equal(van({ entra: { 500: 1 }, sale: { 100: 4 } }), undefined)
  assert.equal(van({ entra: {}, sale: {} }), undefined)
  assert.equal(m.comoVaElCambio({ entra: {}, sale: {} }), 'Toca los que entran.')
  assert.equal(m.comoVaElCambio({ entra: { 500: 1 }, sale: {} }), 'Toca los que salen: tienen que sumar $500.')
  assert.equal(m.comoVaElCambio({ entra: { 500: 1 }, sale: { 100: 4 } }), 'Faltan $100 por salir.')
  assert.equal(m.comoVaElCambio({ entra: { 500: 1 }, sale: { 200: 3 } }), 'Salen $100 de más.')
  assert.equal(m.comoVaElCambio(cambio), null)
})

test('lo que la caja no tiene lo rechaza el servidor, y se lee dónde se tocó sin decir cuántos hay', async () => {
  await abre()
  srv.corte.hay = { 100_00: 3 }
  const e = await fallo(m.deCaja.cambiarBilletes(van(cambio)))
  assert.equal(e.detalle, 'En la caja no hay tantos de esos para dar.')
  const g = m.gestoDe('cambiarBilletes', m.sesion().turno.folio)
  assert.deepEqual([g.fase, g.porque], ['no', 'En la caja no hay tantos de esos para dar.'])
  assert.equal(srv.corte.cambiados.length, 0)
})

test('a quien cuenta a ciegas no se le dice nada de lo que hay', async () => {
  srv.corte.reglas = { ...srv.corte.reglas, aCiegas: true }
  await abre()
  srv.corte.hay = { 100_00: 0 }
  await m.deCaja.cambiarBilletes(van(cambio))
  assert.equal(srv.corte.cambiados.length, 1)
  assert.equal(suya().esperado, null)
  assert.doesNotMatch([...a.local.values(), ...a.deLaPestana.values()].join(), /denominacion|piezas/i)
})

test('doble toque: un solo cambio. Si se perdió la respuesta, se pregunta y no se repite', async () => {
  await abre()
  await Promise.all([m.deCaja.cambiarBilletes(van(cambio)), m.deCaja.cambiarBilletes(van(cambio))])
  assert.equal(srv.corte.cambiados.length, 1)
  a.red = { 'cambiar-billetes': 'pierde', intento: 'noLlega' }
  assert.equal((await fallo(m.deCaja.cambiarBilletes(van(cambio)))).name, 'NoSeSabe')
  a.red = {}
  await m.revisar()
  assert.equal(srv.corte.cambiados.length, 2)
  assert.equal(m.gestoDe('cambiarBilletes', m.sesion().turno.folio), undefined)
})

test('sólo se ofrece si el negocio anota billetes', async () => {
  await abre()
  assert.deepEqual(m.lasClases(), ['Salida', 'Entrada', 'Billetes'])
  srv.ventas = { ...srv.ventas, anotarBilletes: false }
  await m.traerVenta()
  assert.deepEqual(m.lasClases(), ['Salida', 'Entrada'])
  assert.equal(van(cambio), undefined)
})

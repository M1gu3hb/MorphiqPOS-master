// Ventas contra el servidor, con la red fallando: nada se devuelve dos veces, lo que dice la pantalla es lo que dijo el servidor, y de
// las personas no queda nada en el aparato. El servidor es de mentira (conexion-tickets-motor.mjs); el dinero de verdad lo comprueba la
// caminata del guion contra el motor.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'
import { conVentas, elDia } from './conexion-tickets-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0904': { id: 'g', quien: 'Gero Prueba', rol: 'gerente' },
}
const [DUENA, CAJERA, GERENTE] = Object.keys(PINES)
let pantalla, srv, lo, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as vivo from '~/site/datos/tickets-vivos'
      export * as pide from '~/site/datos/ventas-del-motor'
      export * as lee from '~/site/datos/traducir-ventas'
      export { traducirReporte, deDiaADia } from '~/site/datos/traducir-reporte'
      export { valeDevolver, totalDeVenta, devueltoDe } from '~/data/tickets'
      export { enCsv, faltanFormas } from '~/data/reportes'
      export { conGerencia } from '~/site/gerencia'
      export { regresarPago } from '~/ui/cobro/pagos'
      export { comoSeLlaman } from '~/routes/piezas/tickets-motor'
      import { useCorregir } from '~/routes/piezas/tickets-estado'
      import { LoQueYaPago } from '~/routes/piezas/tickets-abierta'
      import Ventas from '~/routes/ventas'
      export const verVentas = () => renderToStaticMarkup(createElement(Ventas))
      export const verLoPagado = (v) => renderToStaticMarkup(createElement(LoQueYaPago, { v }))
      /** Lo que ofrece «Corregir el pago», con uno ya escogido, y lo que dejó dicho al terminar. */
      export const alCorregir = (v, cual) => {
        const visto = { dejo: null, falta: cual }
        renderToStaticMarkup(createElement(() => {
          visto.c = useCorregir(v, (h) => (visto.dejo = h))
          if (visto.falta) visto.c.entre.escoger(visto.falta)
          visto.falta = undefined
          return null
        }))
        return visto
      }
    `)),
)
after(() => pantalla.cerrar())
// La venta abierta va en la dirección.
globalThis.location ??= new URL('http://localhost/morphiqpos/ventas')

async function entra(con, pin) {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
  return persona
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  conCorte(srv)
  lo = conVentas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
const HOY = { dia: 'hoy' }
const visto = () => texto(m.verVentas().replace(/<style[^>]*>[^]*?<\/style>/g, ''))
const lee = (que) => assert.ok(que.test(visto()), `no se lee ${que} en: ${visto().slice(-1800)}`)
const noLee = (que) => assert.ok(!que.test(visto()), `se lee ${que} en: ${visto().slice(-1800)}`)
const fallo = async (p) => {
  try {
    await p
  } catch (e) {
    return e
  }
  assert.fail('tenía que decir que no')
}
/** Trae la lista y el ticket entero de una. */
async function ve(v, con = m) {
  await con.vivo.traerVentas()
  con.vivo.mirar(v.id)
  await con.vivo.traerVenta(v.id)
  return con.vivo.ticketsVivos().enteras.get(v.id)
}
const entera = (v, con = m) => con.vivo.ticketsVivos().enteras.get(v.id)
const TODO = { todo: true, piezas: {}, propina: 0, cajaId: 'caja-1', motivo: 'Llegó mal' }
const recarga = async () => {
  a.local.set('morphiqpos-intentos', JSON.stringify(JSON.parse(a.local.get('morphiqpos-intentos') ?? '[]').map((i) => ({ ...i, cuando: i.cuando - 60_000 }))))
  m = await pantalla.abrir(a)
}
/** Dos aguas y unos tacos, en efectivo y con propina. */
const cena = (mas) => lo.cobra([['Agua', 2, 117_98], ['Tacos', 1, 172_01]], [['efectivo', 289_99, 50_00]], mas)

// ─── La lista ───────────────────────────────────────────────────────────────

test('la lista y lo del día son los del servidor; lo devuelto no se resta dos veces', async () => {
  cena()
  // Se cobró ayer y se devolvió hoy: baja la venta de hoy, no la de ayer.
  const deAyer = lo.cobra([['Sopa', 1, 80_00]], [['efectivo', 80_00]], { dia: elDia(1) })
  await entra(m, DUENA)
  await m.pide.devolver(await ve(deAyer), TODO)
  await m.vivo.traerVentas()
  const [hoy, ayer] = m.vivo.ticketsVivos().dias.map((d) => d.paginas[0])
  const [h, y] = [m.lee.traducirDia(hoy, true), m.lee.traducirDia(ayer, false)]
  assert.deepEqual([h.venta, h.propina, h.deOtroDia], [209.99, 50, 80])
  assert.equal(y.venta, 80)
  lee(/Hoy/)
  lee(/\$209\.99/)
  lee(/Ya sin \$80(\.00)? de otro día que se devolvieron hoy/)
})

test('sin escoger ninguna sale la primera, con su ticket entero y no con el renglón de la lista', async () => {
  const v = cena()
  await entra(m, DUENA)
  const impresos = () => m.verVentas().split('ve-renglones')[1].split('</ul>')[0].match(/<li/g).length
  await m.vivo.traerVentas()
  assert.equal(impresos(), 1)
  await m.vivo.traerVenta(v.id)
  assert.equal(impresos(), 2)
})

test('de cuarenta en cuarenta: la que sigue se pide al llegar abajo, y lo que ya se veía no viaja otra vez', async () => {
  for (let i = 0; i < 55; i++) lo.cobra([['Agua', 1, 10_00]], [['efectivo', 10_00]])
  await entra(m, CAJERA)
  await m.vivo.traerVentas()
  const vistas = () => m.vivo.ticketsVivos().dias[0].paginas.flatMap((p) => p.ventas).length
  assert.equal(vistas(), 40)
  assert.ok(m.vivo.hayMas(m.vivo.ticketsVivos()))
  await Promise.all([m.vivo.traerMas(), m.vivo.traerMas()])
  assert.equal(vistas(), 55)
  assert.equal(m.vivo.hayMas(m.vivo.ticketsVivos()), false)
  const antes = a.mandadas('ventas').length
  await m.vivo.traerVentas()
  assert.equal(vistas(), 55)
  assert.ok(a.mandadas('ventas').slice(antes).every((x) => x.cuerpo.huella), 'pidió con su huella')
})

test('buscar pregunta al servidor en todos los días; borrar lo escrito regresa al día', async () => {
  const vieja = lo.cobra([['Enchiladas', 1, 95_00]], [['tarjeta', 95_00]], { dia: elDia(9) })
  cena()
  await entra(m, DUENA)
  await m.vivo.traerVentas()
  assert.ok(!m.vivo.ticketsVivos().dias.flatMap((d) => d.paginas[0].ventas).some((v) => v.cuentaId === vieja.id))
  await m.vivo.consultar({ filtro: 'todas', busca: 'enchi' })
  assert.deepEqual(m.vivo.ticketsVivos().hallado[0].paginas[0].ventas.map((v) => v.cuentaId), [vieja.id])
  await m.vivo.consultar({ filtro: 'todas', busca: '' })
  assert.equal(m.vivo.ticketsVivos().hallado, null)
})

test('si se escribe otra cosa mientras contesta, lo de antes no la tapa', async () => {
  lo.cobra([['Sopa', 1, 80_00]], [['efectivo', 80_00]])
  lo.cobra([['Flan', 1, 60_00]], [['efectivo', 60_00]])
  await entra(m, DUENA)
  await m.vivo.traerVentas()
  a.red.ventas = { espera: new Promise((r) => setTimeout(r, 60)) }
  const primera = m.vivo.consultar({ filtro: 'todas', busca: 'sopa' })
  a.red = {}
  await m.vivo.consultar({ filtro: 'todas', busca: 'flan' })
  await primera
  assert.deepEqual(m.vivo.ticketsVivos().hallado[0].paginas[0].ventas.map((v) => v.dice), ['Flan'])
})

test('sin red al entrar: lo dice y se puede reintentar', async () => {
  cena()
  await entra(m, CAJERA)
  a.red.ventas = 'noLlega'
  await fallo(m.vivo.traerVentas())
  lee(/Reintentar/)
  a.red = {}
  await m.vivo.traerVentas()
  lee(/MP-1/)
})

// ─── Devolver ───────────────────────────────────────────────────────────────

test('devuelve una parte: manda piezas y centavos, y lo que se ve después es lo que contestó', async () => {
  const v = cena()
  await entra(m, DUENA)
  const e = await ve(v)
  await m.pide.devolver(e, { todo: false, piezas: { [`${v.id}-r0`]: 1 }, propina: 0, cajaId: 'caja-1', motivo: 'Llegó mal' })
  const { cuerpo } = a.mandadas('devolver-venta').at(-1)
  assert.deepEqual([cuerpo.renglones, cuerpo.propinaCentavos, cuerpo.version, cuerpo.todo], [[{ renglonId: `${v.id}-r0`, cantidad: 1, seGuarda: false }], 0, 1, false])
  const ahora = m.lee.traducirVenta(entera(v), HOY)
  assert.equal(ahora.estado, 'parte')
  assert.equal(m.devueltoDe(ahora), 58.99)
  assert.match(m.lee.traducirHistoria(entera(v)).at(-1).dice, /^Dora devolvió \$58\.99\. .*Llegó mal\.$/)
})

test('lo que dice la pantalla que vale cada pieza suma exacto lo cobrado', async () => {
  const v = lo.cobra([['Agua', 3, 100_00], ['Pan', 7, 33_33]], [['efectivo', 133_33]])
  await entra(m, DUENA)
  const venta = m.lee.traducirVenta(await ve(v), HOY)
  assert.equal(m.valeDevolver(venta, { [`${v.id}-r0`]: 3, [`${v.id}-r1`]: 7 }), 133.33)
  assert.equal(m.valeDevolver(venta, { [`${v.id}-r0`]: 1 }), 33.33)
})

test('doble toque: una sola devolución', async () => {
  const v = cena()
  await entra(m, DUENA)
  const e = await ve(v)
  await Promise.allSettled([m.pide.devolver(e, TODO), m.pide.devolver(e, TODO)])
  assert.equal(v.devs.length, 1)
})

test('respuesta perdida y se recarga: se pregunta, y no sale dinero otra vez', async () => {
  const v = cena()
  await entra(m, DUENA)
  const e = await ve(v)
  a.red['devolver-venta'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.pide.devolver(e, TODO))
  assert.equal(m.gestoDe('devolverVenta', v.id).fase, 'nose')
  await recarga()
  assert.equal(m.gestoDe('devolverVenta', v.id).fase, 'nose')
  a.red = {}
  await m.revisar()
  assert.equal(m.gestoDe('devolverVenta', v.id), undefined)
  assert.equal(v.devs.length, 1)
  await ve(v)
  assert.equal(m.lee.traducirVenta(entera(v), HOY).estado, 'devuelta')
})

test('sin saber si pasó, devolver otra cosa primero pregunta: la de antes sí pasó, y no se devuelve encima', async () => {
  const v = cena()
  await entra(m, DUENA)
  const e = await ve(v)
  a.red['devolver-venta'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.pide.devolver(e, TODO))
  a.red = {}
  assert.equal((await fallo(m.pide.devolver(e, { ...TODO, todo: false, piezas: { [`${v.id}-r0`]: 1 } }))).codigo, 'YA_HABIA_PASADO')
  assert.equal(v.devs.length, 1)
})

test('quien no es gerencia la devuelve con su PIN, y el PIN no se queda en ningún lado', async () => {
  const v = cena()
  await entra(m, CAJERA)
  const e = await ve(v)
  assert.equal((await fallo(m.pide.devolver(e, TODO))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  assert.equal(v.devs.length, 0)
  await m.conPin(GERENTE, () => m.pide.devolver(e, TODO))
  assert.equal(v.devs.length, 1)
  assert.match(m.lee.traducirHistoria(entera(v)).at(-1).dice, /Autorizó Gero\./)
  for (const [k, x] of [...a.local, ...a.deLaPestana]) assert.ok(!x.includes(GERENTE), `el PIN está en ${k}`)
})

test('otro aparato ya le devolvió algo: no se devuelve encima, y se ve cómo quedó', async () => {
  const v = cena()
  await entra(m, DUENA)
  const e = await ve(v)
  const b = aparato('Barra 2', srv)
  const n = await pantalla.abrir(b)
  await entra(n, DUENA)
  await n.pide.devolver(await ve(v, n), { ...TODO, todo: false, piezas: { [`${v.id}-r0`]: 1 } })
  pantalla.usar(a)
  assert.equal((await fallo(m.pide.devolver(e, TODO))).codigo, 'CONFLICTO_ESTADO')
  await m.vivo.traerVenta(v.id)
  assert.equal(v.devs.length, 1)
  assert.equal(entera(v).version, 2)
})

test('deshacer regresa lo que había; si su caja ya hizo el corte, el servidor dice que no', async () => {
  const v = cena()
  await entra(m, DUENA)
  await m.pide.devolver(await ve(v), TODO)
  const operacion = entera(v).historia.findLast((p) => p.deshacer).operacionId
  lo.deshacer = false
  assert.equal((await fallo(m.pide.deshacer(operacion, 'MP-1'))).regla, 'YA_NO_SE_DESHACE')
  lo.deshacer = true
  await m.pide.deshacer(operacion, 'MP-1')
  assert.equal(m.lee.traducirVenta(entera(v), HOY).estado, 'cobrada')
  assert.equal(m.lee.traducirHistoria(entera(v)).at(-1).dice, 'Dora deshizo la devolución.')
})

test('de cuál caja sale primero: de ésta, si aquí se cobró algo; si la suya ya hizo el corte, también de ésta', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  const v = lo.cobra([['Tacos', 1, 200_00]], [['efectivo', 150_00, 0, 'caja-2']])
  v.pagos.push({ id: 'p-9', metodo: 'efectivo', monto: 50_00, propina: 0, caja: 'caja-1', entregada: 0 })
  const vieja = lo.cobra([['Sopa', 1, 80_00]], [['efectivo', 80_00, 0, 'caja-de-ayer']])
  await entra(m, DUENA)
  // En dos cajas: primero la de este aparato, y sólo lo que entró en ella.
  const una = m.lee.deCualCaja(await ve(v))
  assert.deepEqual([una.caja.nombre, una.pagos.map((p) => p.quedaCentavos)], ['Caja 1', [50_00]])
  // La que lo cobró ya hizo su corte: sale de ésta.
  const otra = m.lee.deCualCaja(await ve(vieja))
  assert.deepEqual([otra.caja.nombre, otra.pagos.map((p) => p.quedaCentavos)], ['Caja 1', [80_00]])
  // Con tarjeta, desde un aparato sin caja: se dice en cuál de las abiertas queda. Sin decirlo, el servidor no sabría.
  const conTarjeta = lo.cobra([['Sopa', 1, 80_00]], [['tarjeta', 80_00, 0, 'caja-de-ayer']])
  lo.cajas[0].de = 'Barra'
  assert.equal(m.lee.deCualCaja(await ve(conTarjeta)).caja.nombre, 'Caja 1')
  // No hay ninguna abierta.
  lo.cajas.length = 0
  assert.equal(m.lee.deCualCaja(await ve(vieja)).caja, null)
})

test('con el efectivo justo: todo con su propina no alcanza; si la propina se queda, lo decide el servidor', async () => {
  const v = cena()
  lo.cajas[0].alcanza = false
  await entra(m, DUENA)
  const e = await ve(v)
  const no = (piezas, conPropina) => m.lee.porQueNoSale(m.lee.cuentasDeDevolver(m.lee.traducirVenta(e, HOY), e, piezas, conPropina))
  const [agua, tacos] = v.renglones.map((r) => r.id)
  assert.equal(no({ [agua]: 2, [tacos]: 1 }, true), 'falta')
  assert.equal(no({ [agua]: 2, [tacos]: 1 }, false), null)
  assert.equal(no({ [agua]: 1 }, false), null)
  assert.equal(m.lee.porQueNoSale(m.lee.cuentasDeDevolver(m.lee.traducirVenta(e, HOY), { ...e, cajas: [], regresaPor: e.regresaPor.map((p) => ({ ...p, cajaId: null })) }, { [agua]: 1 }, false)), 'cerrada')
})

test('lo de la terminal, desde un aparato sin caja: dice en el corte de cuál sale', async () => {
  const v = lo.cobra([['Tacos', 2, 200_00]], [['tarjeta', 200_00, 0, 'caja-de-ayer']])
  await entra(m, DUENA)
  const corte = async () => {
    const e = await ve(v)
    return m.lee.enCualCorte(m.lee.cuentasDeDevolver(m.lee.traducirVenta(e, HOY), e, { [v.renglones[0].id]: 1 }, false))
  }
  assert.equal(await corte(), undefined)
  lo.cajas[0].de = 'Barra'
  assert.equal(await corte(), 'Sale en el corte de Caja 1.')
  lo.cajas.length = 0
  assert.equal(await corte(), 'Sale en el siguiente corte.')
})

test('pagada en dos cajas abiertas: unas piezas salen de la que alcance; si no, de cada una lo suyo, y se dice cuánto de cuál', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  const v = lo.cobra([['Tacos', 4, 400_00]], [['efectivo', 120_00, 10_00], ['efectivo', 280_00, 0, 'caja-2']])
  await entra(m, DUENA)
  const e = await ve(v)
  const t = m.lee.traducirVenta(e, HOY)
  const separa = (n, conPropina = false) => m.lee.cuentasDeDevolver(t, e, { [v.renglones[0].id]: n }, conPropina)
  const [uno, dos, tres, sinPropina, todo] = [separa(1), separa(2), separa(3), separa(4), separa(4, true)]
  // Cabe en una sola: el servidor lo reparte, como siempre.
  assert.deepEqual([uno.caja.nombre, uno.consumo, uno.partida, uno.por], ['Caja 1', 100_00, null, []])
  assert.deepEqual([dos.caja.nombre, dos.consumo, dos.partida, dos.por], ['Barra', 200_00, null, []])
  // Tres piezas no caben en ninguna: lo de ésta y lo que falte de la otra.
  const [aqui, alla] = v.pagos.map((p) => p.id)
  assert.deepEqual([tres.consumo, tres.partida, tres.salen], [300_00, null, [{ metodo: 'efectivo', centavos: 120_00, caja: 'Caja 1' }, { metodo: 'efectivo', centavos: 180_00, caja: 'Barra' }]])
  assert.deepEqual(tres.por, [{ pagoId: aqui, centavos: 120_00 }, { pagoId: alla, centavos: 180_00 }])
  assert.deepEqual([sinPropina.consumo, sinPropina.propina, sinPropina.pideTodo, sinPropina.por.map((x) => x.centavos)], [400_00, 0, false, [120_00, 280_00]])
  assert.deepEqual([todo.consumo, todo.propina, todo.pideTodo, todo.por.map((x) => x.centavos)], [400_00, 10_00, true, [130_00, 280_00]])
  // Entró en una que se quedó abierta de otro día: el servidor no la ofrece, y de ninguna sale nada.
  const deAyer = m.lee.cuentasDeDevolver(t, { ...e, cajas: [], regresaPor: e.regresaPor.map((p) => ({ ...p, cajaId: 'de-ayer' })) }, { [v.renglones[0].id]: 4 }, true)
  assert.deepEqual([deAyer.caja, deAyer.partida, deAyer.consumo], [null, 0, 400_00])
})

test('la propina repartida entre dos cajas: se devuelve todo de una vez, y de cada pago sale lo suyo al centavo', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  // El consumo entró aquí; en la otra sólo quedó propina.
  const v = lo.cobra([['Tacos', 3, 100_01, true]], [['efectivo', 100_01, 5_05], ['tarjeta', 0, 9_99, 'caja-2']])
  await entra(m, DUENA)
  const e = await ve(v)
  const c = m.lee.cuentasDeDevolver(m.lee.traducirVenta(e, HOY), e, { [v.renglones[0].id]: 3 }, true)
  assert.deepEqual([c.consumo, c.propina, c.pideTodo, c.partida, m.lee.porQueNoSale(c)], [100_01, 15_04, true, null, null])
  assert.deepEqual(c.preguntan, [{ id: v.renglones[0].id, piezas: 3 }])
  assert.equal(m.lee.enCualCorte(c), 'Sale en el corte de Barra.')
  await m.pide.devolver(e, { todo: c.pideTodo, piezas: c.piezas, propina: c.propina / 100, cajaId: c.caja.id, por: c.por, motivo: 'Llegó mal', seVenden: [{ renglonId: v.renglones[0].id, si: true }] })
  assert.deepEqual(v.devs[0].de, { [v.pagos[0].id]: { monto: 100_01, propina: 5_05 }, [v.pagos[1].id]: { monto: 0, propina: 9_99 } })
  assert.equal(m.lee.traducirVenta(entera(v), HOY).estado, 'devuelta')
})

test('en la otra caja no alcanza: dice cuál, y una de otro día no se vacía a medias sin decirlo', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: false })
  const v = lo.cobra([['Tacos', 2, 200_00]], [['efectivo', 50_00], ['efectivo', 150_00, 20_00, 'caja-2']])
  await entra(m, DUENA)
  const e = await ve(v)
  const t = m.lee.traducirVenta(e, HOY)
  const las = (con, conPropina, piezas = 2) => m.lee.cuentasDeDevolver(t, con, { [v.renglones[0].id]: piezas }, conPropina)
  const todo = las(e, true)
  assert.deepEqual([m.lee.porQueNoSale(todo), m.lee.deCualSeHabla(todo)], ['falta', 'Barra'])
  // De una parte contesta el servidor: `alcanza` es de todo lo suyo.
  assert.equal(m.lee.porQueNoSale(las(e, false)), null)
  // Ésa se quedó abierta de otro día.
  const sinBarra = { ...e, cajas: e.cajas.filter((c) => c.id !== 'caja-2') }
  const una = las(sinBarra, false, 1)
  assert.deepEqual([una.partida, m.lee.porQueNoSale(una)], [50_00, 'partida'])
  // Todo sí: primero lo de ésta, y los platillos van con lo último. Se dice lo que se queda.
  const entero = las(sinBarra, false)
  assert.deepEqual([entero.partida, entero.consumo, entero.pideTodo, entero.preguntan], [null, 50_00, true, []])
  assert.equal(m.lee.enCualCorte(entero), 'Quedan $170.00: esa caja es de otro día, y primero hace su corte.')
})

test('en la de otro día sólo quedó propina: con ella espera a su corte; sin ella, lo demás sí sale', async () => {
  const v = lo.cobra([['Tacos', 2, 200_00, true]], [['efectivo', 200_00], ['tarjeta', 0, 20_00, 'de-ayer']])
  lo.deAyer = ['de-ayer']
  await entra(m, DUENA)
  const e = await ve(v)
  const las = (conPropina) => m.lee.cuentasDeDevolver(m.lee.traducirVenta(e, HOY), e, { [v.renglones[0].id]: 2 }, conPropina)
  const [con, sin] = [las(true), las(false)]
  assert.deepEqual([m.lee.porQueNoSale(con), m.lee.deCualSeHabla(con), con.salen, con.atras], ['partida', undefined, [], 0])
  assert.deepEqual([m.lee.porQueNoSale(sin), sin.pideTodo, sin.consumo, sin.salen], [null, false, 200_00, [{ metodo: 'efectivo', centavos: 200_00 }]])
  assert.deepEqual(sin.preguntan, [{ id: v.renglones[0].id, piezas: 2 }])
})

test('primero sale el efectivo; lo de tarjeta queda por regresar hasta que alguien dice que ya', async () => {
  const v = lo.cobra([['Tacos', 2, 300_00]], [['tarjeta', 200_00, 30_00], ['efectivo', 100_00]])
  await entra(m, DUENA)
  const e = await ve(v)
  assert.deepEqual(m.lee.porDondeSale(e.regresaPor, 150_00, 0), [{ metodo: 'efectivo', centavos: 100_00 }, { metodo: 'tarjeta', centavos: 50_00 }])
  assert.deepEqual(m.lee.porDondeSale(e.regresaPor, 300_00, 30_00), [{ metodo: 'efectivo', centavos: 100_00 }, { metodo: 'tarjeta', centavos: 230_00 }])
  await m.pide.devolver(e, TODO)
  const falta = m.lee.traducirHistoria(entera(v)).at(-1).falta
  assert.ok(falta)
  await Promise.allSettled([m.pide.yaSeRegreso(falta), m.pide.yaSeRegreso(falta)])
  assert.equal(m.lee.traducirHistoria(entera(v)).at(-1).falta, undefined)
})

// ─── Corregir el pago ───────────────────────────────────────────────────────

test('corregir cómo pagó: una vez, con lo que se ve, y sin poder repetirse a ciegas', async () => {
  const v = cena()
  await entra(m, CAJERA)
  const e = await ve(v)
  a.red['corregir-pago'] = 'pierde'
  a.red.intento = 'noLlega'
  await fallo(m.pide.corregir(e, `${v.id}-p0`, { metodo: 'tarjeta', propina: 45.5 }))
  assert.equal(v.version, 2)
  a.red = {}
  await m.revisar()
  assert.equal(v.version, 2)
  await ve(v)
  const pago = m.lee.traducirVenta(entera(v), HOY).pagos[0]
  assert.deepEqual([pago.metodo, pago.propina], ['tarjeta', 45.5])
  assert.equal(a.mandadas('corregir-pago').at(-1).cuerpo.propinaCentavos, 45_50)
})

test('con varias formas: primero se dice cuál pago, se corrige sólo ése y al deshacer queda como estaba', async () => {
  const v = lo.cobra([['Tacos', 4, 400_00]], [['efectivo', 150_00, 10_00], ['tarjeta', 250_00]])
  await entra(m, CAJERA)
  await ve(v)
  const como = (cual) => m.alCorregir(m.lee.traducirVenta(entera(v), HOY), cual)
  const { c } = como()
  assert.deepEqual([c.entre.opciones, c.entre.valor, c.pago], [['$160.00 efectivo', '$250.00 tarjeta'], null, undefined])
  assert.deepEqual(como('$160.00 efectivo').c.pago, { metodo: 'efectivo', propina: 10 })
  const son = () => v.pagos.map((p) => [p.metodo, p.monto, p.propina])
  const suyo = como('$250.00 tarjeta')
  assert.deepEqual([suyo.c.entre.valor, suyo.c.pago], ['$250.00 tarjeta', { metodo: 'tarjeta', propina: 0 }])
  await suyo.c.corregir({ metodo: 'transferencia', propina: 0 })
  assert.deepEqual(son(), [['efectivo', 150_00, 10_00], ['transferencia', 250_00, 0]])
  assert.equal(suyo.dejo.que, 'El de $250.00 quedó como transferencia.')
  assert.deepEqual(como().c.entre.opciones, ['$160.00 efectivo', '$250.00 transferencia'])
  await suyo.dejo.deshacer()
  for (let i = 0; i < 50 && (v.pagos[1].metodo !== 'tarjeta' || entera(v).version !== v.version); i++) await new Promise((listo) => setTimeout(listo, 5))
  assert.deepEqual(son(), [['efectivo', 150_00, 10_00], ['tarjeta', 250_00, 0]])
  await m.pide.corregir(entera(v), v.pagos[1].id, { metodo: 'transferencia', propina: 0 })
  // El de una caja que ya hizo su corte no se ofrece; si ninguno se puede, dice por qué.
  v.pagos[0].corrige = 'no'
  await ve(v)
  assert.deepEqual(como().c.entre.opciones, ['$250.00 transferencia'])
  v.corrige = 'no'
  v.pagos[0].corrige = undefined
  await ve(v)
  assert.equal(como().c, 'Su caja ya hizo el corte.')
})

test('con un solo pago no se pregunta cuál', async () => {
  const v = cena()
  await entra(m, CAJERA)
  await ve(v)
  const { c } = m.alCorregir(m.lee.traducirVenta(entera(v), HOY))
  assert.deepEqual([c.entre, c.pago], [undefined, { metodo: 'efectivo', propina: 50 }])
})

test('dos pagos que se leen igual se distinguen: por su parte, por su hora o por su orden', () => {
  const de = (parte, cobradoEn, i) => ({ id: `p${i}`, parte, cobradoEn })
  const llama = (pagos) => m.comoSeLlaman(pagos.map(({ id }) => ({ pagoId: id, metodo: 'efectivo', quedaCentavos: 100_00, propinaQuedaCentavos: 0 })), { pagos })
  const hora = (h) => new Date(2026, 11, 20, h, 5).toISOString()
  assert.deepEqual(llama([de(1, hora(14), 0), de(2, hora(14), 1)]), ['$100.00 efectivo, parte 1', '$100.00 efectivo, parte 2'])
  assert.equal(new Set(llama([de(null, hora(14), 0), de(null, hora(15), 1)])).size, 2)
  assert.equal(new Set(llama([de(null, hora(14), 0), de(null, hora(14), 1), de(null, hora(14), 2)])).size, 3)
})

// ─── La que se sigue cobrando ───────────────────────────────────────────────

test('una cuenta abierta: un pago se regresa desde Ventas, de la caja donde entró, y la lista lo vuelve a deber', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  const v = lo.cobra([['Pozole', 1, 120_00]], [['efectivo', 20_00], ['tarjeta', 50_00, 5_00, 'caja-2']], { estado: 'abierta' })
  await entra(m, CAJERA)
  await m.vivo.consultar({ filtro: 'abiertas', busca: '' })
  const suya = () => m.vivo.ticketsVivos().hallado[0].paginas[0].ventas[0]
  // De la lista ya se sabe que pagó algo; hasta que llega su ticket no se abre.
  assert.match(m.verLoPagado(m.lee.traducirDeLista(suya(), HOY)), /disabled=""[^>]*>.*Lo que ya pagó/)
  const e = await ve(v)
  const hoja = texto(m.verLoPagado(m.lee.traducirVenta(e, HOY)))
  assert.match(hoja, /Lo que ya pagó/)
  // Este aparato no tiene caja: de cada uno se dice en cuál entró.
  assert.match(hoja, /\$20\.00 Efectivo · Caro Prueba · entró en Caja 1/)
  assert.match(hoja, /\$55\.00 Tarjeta · propina \$5\.00 · Caro Prueba · entró en Barra/)
  const [efectivo, tarjeta] = e.cuenta.pagos
  const nadaMas = async (centavos) => {
    for (let i = 0; i < 100 && suya().faltaCentavos !== centavos; i++) await new Promise((r) => setTimeout(r, 20))
    assert.equal(suya().faltaCentavos, centavos)
  }
  // El efectivo, de un toque: no lleva motivo.
  await m.regresarPago(v.id, efectivo)
  await nadaMas(70_00)
  assert.equal(entera(v).cuenta.pagos[0].devuelto, true)
  // Lo de la tarjeta lleva a gerencia, y sale de la suya.
  assert.equal((await fallo(m.regresarPago(v.id, tarjeta, 'Se cobró doble'))).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  await m.conPin(GERENTE, () => m.regresarPago(v.id, tarjeta, 'Se cobró doble'))
  await nadaMas(120_00)
  assert.equal(a.mandadas('devolver-pago').at(-1).cuerpo.cajaId, 'caja-2')
  // Ya no hay nada que regresar.
  assert.doesNotMatch(texto(m.verLoPagado(m.lee.traducirVenta(entera(v), HOY)).split('<dialog')[0]), /Lo que ya pagó/)
})

test('el anticipo no se regresa desde aquí: lo resuelve gerencia', async () => {
  const v = lo.cobra([['Pozole', 1, 120_00]], [['anticipo', 20_00]], { estado: 'abierta' })
  await entra(m, CAJERA)
  const e = await ve(v)
  assert.doesNotMatch(texto(m.verLoPagado(m.lee.traducirVenta(e, HOY)).split('<dialog')[0]), /Lo que ya pagó/)
})

// ─── De quién es ────────────────────────────────────────────────────────────

test('al salir una persona no queda nada de lo que veía, ni en la memoria ni en el aparato', async () => {
  const v = cena({ paraLlevar: { numero: 12, nombre: 'Clienta De Prueba' }, mesas: [] })
  await entra(m, DUENA)
  await ve(v)
  lee(/Clienta De Prueba|Bolsa 12/)
  await m.pide.devolver(entera(v), { ...TODO, motivo: 'Lo pidió Clienta De Prueba' })
  const guardado = [...a.local, ...a.deLaPestana].map(([, x]) => x).join('\n')
  assert.ok(!guardado.includes('Clienta'), 'el nombre se quedó en el aparato')
  m.salir()
  assert.equal(m.vivo.ticketsVivos().enteras.size, 0)
  assert.equal(m.vivo.ticketsVivos().dias.length, 0)
  await entra(m, CAJERA)
  noLee(/Clienta De Prueba/)
})

test('lo que contesta tarde no se le enseña a quien entró después', async () => {
  cena()
  await entra(m, DUENA)
  a.red.ventas = { espera: new Promise((r) => setTimeout(r, 60)) }
  const tarde = m.vivo.traerVentas()
  m.salir()
  a.red = {}
  await entra(m, CAJERA)
  await tarde.catch(() => undefined)
  assert.equal(m.vivo.ticketsVivos().dias.length, 0)
})

// ─── A quien le falta contar a ciegas ───────────────────────────────────────

const tira = () => texto(m.verVentas().split('ve-tira')[1].split('</ul>')[0])
test('a ciegas: la lista dice con palabras lo que fue, sin montos ni ceros; al contar salen', async () => {
  lo.cobra([['Café', 1, 40_00]], [], { estado: 'cancelada' })
  const [completa, parte, primera] = [cena(), cena(), cena()]
  await entra(m, DUENA)
  await m.pide.devolver(await ve(completa), TODO)
  await m.pide.devolver(await ve(parte), { ...TODO, todo: false, piezas: { [parte.renglones[0].id]: 1 } })
  m.salir()
  lo.aCiegas = true
  await entra(m, CAJERA)
  await m.vivo.traerVentas()
  const dice = tira()
  assert.doesNotMatch(dice, /\$|NaN|Efectivo|0\.00/)
  assert.match(dice, /Hoy 2 ventas Cuánto suman se ve al contar la caja/)
  for (const que of [/Cobrada/, /Devuelta en parte/, /Devuelta(?! en)/, /Cancelada sin cobrar/]) assert.match(dice, que)
  // Su papel dice qué llevó, sin inventar un total en cero, y cuánto fue sólo se ve si se abre.
  const papel = () => texto(m.verVentas().split('ve-ticket')[1])
  assert.doesNotMatch(papel(), /Total|0\.00/)
  m.vivo.mirar(primera.id)
  await m.vivo.traerVenta(primera.id)
  assert.doesNotMatch(papel(), /Total|\$|Reintentar/)
  assert.match(papel(), /Si la abres antes, queda anotado\. Ver cuánto fue/)
  assert.deepEqual(lo.abiertas, [])
  await m.pide.abrirVenta(primera.id, primera.folio)
  assert.deepEqual(lo.abiertas, [primera.id])
  assert.match(papel(), /Total \$/)
  assert.doesNotMatch(papel(), /Ver cuánto fue/)
  assert.doesNotMatch(tira(), /\$/)
  lo.aCiegas = false
  await m.vivo.traerVentas()
  // Tres de $289.99, menos la completa y un agua de la otra.
  assert.match(tira(), /\$520\.99/)
  assert.doesNotMatch(tira(), /Cuánto suman/)
})

test('a ciegas, la que no se ha abierto no cuenta como falla: al contar la caja llega sola', async () => {
  const v = cena()
  lo.aCiegas = true
  await entra(m, CAJERA)
  m.vivo.mirar(v.id)
  await m.vivo.ponerAlDiaLasVentas()
  const antes = m.vivo.ticketsVivos().sinTicket
  await m.vivo.ponerAlDiaLasVentas()
  assert.equal(m.vivo.ticketsVivos().sinTicket.get(v.id), antes.get(v.id))
  lo.aCiegas = false
  await m.vivo.ponerAlDiaLasVentas()
  assert.equal(entera(v).venta.totalCentavos, 289_99)
  assert.equal(m.vivo.ticketsVivos().sinTicket.size, 0)
  assert.deepEqual(lo.abiertas, [])
})

test('a ciegas, una abierta sí dice lo que le falta: eso no ha entrado a la caja', async () => {
  lo.cobra([['Pozole', 1, 120_00]], [['efectivo', 20_00]], { estado: 'abierta' })
  lo.aCiegas = true
  await entra(m, CAJERA)
  await m.vivo.consultar({ filtro: 'abiertas', busca: '' })
  const [v] = m.vivo.ticketsVivos().hallado[0].paginas[0].ventas
  assert.equal(m.totalDeVenta(m.lee.traducirDeLista(v, HOY)), 100)
})

// ─── El reporte ─────────────────────────────────────────────────────────────

test('el reporte: las cifras son las del servidor, en pesos', async () => {
  const r = {
    desde: '2026-12-19',
    hasta: '2026-12-20',
    dias: [{ dia: '2026-12-19', ventaCentavos: 1000_10, antesCentavos: 900_00 }, { dia: '2026-12-20', ventaCentavos: 0, antesCentavos: 0 }],
    platillos: [],
    meseros: [{ nombre: 'Memo Prueba', mesas: 4, ventaCentavos: 1000_10, propinaCentavos: 100_05 }],
    formas: [{ forma: 'efectivo', montoCentavos: 1000_10 }],
    noSeCobro: [],
  }
  const t = JSON.stringify(m.traducirReporte(r))
  assert.ok(t.includes('1000.1') && t.includes('100.05'), t)
})

test('el reporte de quien cuenta a ciegas: con qué se pagó se ve hasta que se cuente, también en el archivo', () => {
  const dias = [{ dia: '2026-12-20', ventaCentavos: 1000_10, antesCentavos: 0 }]
  const r = { ...m.traducirReporte({ desde: '2026-12-20', hasta: '2026-12-20', dias, platillos: [], meseros: [], formas: [], noSeCobro: [] }), id: 'libre', nombre: 'Hoy' }
  assert.equal(m.faltanFormas(r), true)
  assert.match(m.enCsv(r), /Forma de pago,Monto\r?\nSe ve al contar la caja\r?\n/)
  assert.equal(m.faltanFormas({ ...r, venta: 0 }), false)
})

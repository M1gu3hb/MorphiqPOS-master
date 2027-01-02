// El ticket dice lo que le cambió el precio a cada platillo, debajo de él: en la pantalla, en la térmica, en la imagen y en el mensaje; recién
// cobrado y cuando se vuelve a imprimir o a mandar. La nota para cocina no va en el papel del cliente: se lee en Ventas. El dinero no cambia.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const MAS = `
  export { ticketDelCobro } from '~/site/ticket-del-cobro'
  export { traducirVenta } from '~/site/datos/traducir-ventas'
  export { papelDe } from '~/routes/piezas/tickets-estado'
  export { Hoja } from '~/ui/escpos'
  export { textoDeTicket } from '~/site/compartir'
  export { partesDeTicket, partesDePrecuenta, renglonesDe } from '~/ui/papeles'
  export { ponerAjustesPapel, DE_FABRICA, RENGLONES } from '~/data/papel'
  export { cuentaCobrada } from '~/site/datos/memoria'
  export { VACIA } from '~/site/datos/estado'
  import { TicketDeVenta } from '~/routes/piezas/tickets-papel'
  import { PapelDeDevolucion } from '~/routes/piezas/tickets-devolver'
  import { PapelTicket } from '~/ui/ticket'
  export const pintaVenta = (v, devolviendo) => renderToStaticMarkup(createElement(TicketDeVenta, { v, devolviendo }))
  export const pintaDevolucion = (v, d) => renderToStaticMarkup(createElement(PapelDeDevolucion, { v, d, alSalir() {}, alVerBoton() {} }))
  export const pintaPapel = (t) => renderToStaticMarkup(createElement(PapelTicket, { t }))`
let pantalla, m
before(async () => {
  pantalla = await pantallaConMotor(MAS)
  m = await pantalla.abrir(aparato('Mostrador', servidorDeMentira({})))
})
after(() => pantalla.cerrar())

const NOTA = 'Alergia al cacahuate'
const grupo = (nombre, ...opciones) => ({ grupoId: `g-${nombre}`, grupo: nombre, opciones: opciones.map(([suyo, precioCentavos = 0]) => ({ id: `o-${suyo}`, nombre: suyo, precioCentavos })) })
const [CARNE, AGUA] = ['Arrachera marinada', 'Agua de jamaica con hierbabuena']
const DE_LA_CARTA = { [CARNE]: 'arrachera', [AGUA]: 'jamaica' }
const renglon = (id, nombre, cantidad, precioCentavos, mas = {}) => ({
  ...{ id, productoId: DE_LA_CARTA[nombre], nombre, cantidad, precioCentavos, valorCentavos: precioCentavos * cantidad, importeCentavos: precioCentavos * cantidad, opciones: [], nota: null },
  ...{ vaDespues: false, enviado: true, ronda: 1, estado: 'entregado', cancelado: null, cortesia: null, delAlmacen: 0 },
  ...mas,
})
/** Dos arracheras de 105.00, con 15.50 de queso y 10.00 de tocino cada una, sin cebolla y con su nota; y un agua. */
const CARNES = renglon('r1', CARNE, 2, 130_50, { opciones: [grupo('Extras', ['Queso asado', 15_50], ['Tocino', 10_00]), grupo('Sin', ['Cebolla']), grupo('Término', ['Medio'])], nota: NOTA })
const cuentaCon = (renglones) => {
  const totalCentavos = renglones.reduce((t, r) => t + r.importeCentavos, 0)
  return {
    ...{ id: 'c1', estado: 'cerrada', mesaId: null, mesas: [], paraLlevar: null, personas: 2, nombre: null, atiende: 'Ana Prueba', abiertaEn: '2027-01-01T18:00:00.000Z', renglones },
    ...{ subtotalCentavos: totalCentavos, cortesiasCentavos: 0, descuento: null, impuestosCentavos: 0, iva: { puntosBase: 0, incluido: true }, totalCentavos, vecesImpresa: 0, partes: [], faltaCentavos: 0, anticipo: null, folio: 'A-12' },
    pagos: [{ id: 'p1', parte: null, metodo: 'efectivo', montoCentavos: totalCentavos, propinaCentavos: 20_00, recibidoCentavos: totalCentavos + 50_00, cambioCentavos: 30_00, cobro: 'Ana Prueba', cobradoEn: '2027-01-01T19:00:00.000Z', devuelto: false, caja: null, sePuedeQuitar: 'no' }],
  }
}
const LLENA = [CARNES, renglon('r2', AGUA, 1, 42_00)]
const cobro = (renglones = LLENA) => m.ticketDelCobro(cuentaCon(renglones), { mesa: 4, mesero: 'Ana', fecha: '01/01/2027 13:00' })
const guardada = (renglones = LLENA, estado = 'cobrada') => {
  const cuenta = cuentaCon(renglones)
  const venta = { cuentaId: 'c1', folio: 'A-12', cuando: '2027-01-01T19:00:00.000Z', mesas: [4], mesa: 4, atiende: 'Ana Prueba', cobro: 'Ana Prueba', cliente: null, paraLlevar: null, estado, totalCentavos: cuenta.totalCentavos, propinaCentavos: 20_00, faltaCentavos: 0, devueltoCentavos: 0, propinaDevueltaCentavos: 0, metodos: ['efectivo'], dice: `2 ${CARNE}, ${AGUA}`, coincide: [] }
  return m.traducirVenta({ venta, cuenta, porDevolver: [], regresaPor: [], cajas: [], historia: [], seDevuelve: true, seCorrige: true, version: 1, telefono: null, cobradaEn: null }, { dia: 'hoy' })
}
const EXTRAS = ['Con queso asado +15.50 c/u', 'Con tocino +10.00 c/u']
const letras = (t, columnas) => new m.Hoja(m.partesDeTicket(t), { columnas }).lineas().filter((r) => r.tipo === 'letras').map((r) => r.izq)
/** El papel sin lo nuevo: lo de siempre. */
const sinExtras = (partes) => partes.map(({ extras, ...p }) => p)
const leido = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('recién cobrado: cada platillo dice debajo lo que le cambió el precio, y cuánto', () => {
  const t = cobro()
  const [carnes, agua] = m.partesDeTicket(t).filter((p) => p.tipo === 'platillo')
  assert.deepEqual(carnes, { tipo: 'platillo', cant: 2, nombre: CARNE, importe: '261.00', extras: EXTRAS })
  assert.deepEqual(agua, { tipo: 'platillo', cant: 1, nombre: AGUA, importe: '42.00' })
  const en = letras(t, 48)
  const donde = en.findIndex((l) => l.includes(CARNE))
  assert.deepEqual(en.slice(donde, donde + 4).map((l) => l.trim()), [`2  ${CARNE}`, ...EXTRAS, `1  ${AGUA}`])
  assert.match(m.textoDeTicket(t), /2 Arrachera marinada: \$261\.00\n {2}Con queso asado \+15\.50 c\/u\n {2}Con tocino \+10\.00 c\/u\n1 Agua/)
  assert.match(leido(m.pintaPapel(t)), /2 Arrachera marinada Con queso asado \+15\.50 c\/u Con tocino \+10\.00 c\/u 261\.00 1 Agua/)
})

test('si es uno solo, no dice «c/u»; lo que baja el precio va con menos; lo de cortesía dice qué llevaba y no cuánto', () => {
  const uno = { ...CARNES, cantidad: 1, valorCentavos: 130_50, importeCentavos: 130_50 }
  const de = (r) => m.partesDeTicket(cobro([r])).find((p) => p.tipo === 'platillo')
  assert.deepEqual(de(uno).extras, ['Con queso asado +15.50', 'Con tocino +10.00'])
  const chica = { ...uno, precioCentavos: 85_00, valorCentavos: 85_00, importeCentavos: 85_00, opciones: [grupo('Tamaño', ['Media orden', -20_00])] }
  assert.match(de(chica).extras.join(), /[Mm]edia orden −20\.00$/)
  const invitado = de({ ...uno, importeCentavos: 0, cortesia: { motivo: 'Tardó', autorizo: 'Dora' } })
  assert.deepEqual([invitado.nombre, invitado.importe, invitado.extras], [`${CARNE} (cortesía)`, '0.00', ['Con queso asado', 'Con tocino']])
})

test('al volver a imprimirlo o a mandarlo dice lo mismo que el primero', () => {
  const otra = m.papelDe(guardada())
  assert.deepEqual(m.partesDeTicket(otra, { copia: true }).filter((p) => p.tipo === 'platillo'), m.partesDeTicket(cobro()).filter((p) => p.tipo === 'platillo'))
  assert.ok(EXTRAS.every((uno) => m.textoDeTicket(otra).includes(uno)))
  assert.ok(m.partesDePrecuenta(otra).some((p) => p.extras?.length === 2), 'la cuenta que se lleva a la mesa también')
})

test('la nota para cocina y lo que no cuesta no salen en ningún papel del cliente', () => {
  for (const t of [cobro(), m.papelDe(guardada())]) {
    const todo = [m.textoDeTicket(t), letras(t, 32).join('\n'), leido(m.pintaPapel(t)), JSON.stringify(m.partesDeTicket(t, { copia: true })), JSON.stringify(m.partesDePrecuenta(t))].join('\n')
    assert.doesNotMatch(todo, /alergia|cacahuate|cebolla|medio/i)
  }
})

test('en Ventas sí se leen la nota y todo lo que pidieron, sin repetir lo que cuesta', () => {
  const dice = leido(m.pintaVenta(guardada()))
  assert.match(dice, /Arrachera marinada Con queso asado \+15\.50 c\/u Con tocino \+10\.00 c\/u Cocina: sin cebolla · medio · «Alergia al cacahuate»/)
  assert.equal(dice.match(/tocino/gi).length, 1)
  assert.doesNotMatch(leido(m.pintaVenta(guardada([renglon('r2', AGUA, 1, 42_00)]))), /Cocina:/)
})

test('al devolver, el platillo sigue diciendo qué llevaba', () => {
  const devolviendo = { piezas: {}, mover() {}, monto: 0 }
  const html = m.pintaVenta(guardada(), devolviendo)
  assert.match(leido(html), /2 Arrachera marinada Con queso asado \+15\.50 c\/u Con tocino/)
  assert.match(html, /aria-label="Devolver una de Arrachera marinada"/)
  // Y en el papel de lo que se devuelve, el que se separó: sin lo de cocina.
  const suelto = leido(m.pintaDevolucion(guardada(), { ...devolviendo, piezas: { r1: 1 }, hayPropina: 0, delAnticipo: 0, por: [], motivo: null, no: null }))
  assert.match(suelto, /1 Arrachera marinada Con queso asado \+15\.50 Con tocino \+10\.00 130\.50/)
  assert.doesNotMatch(suelto, /cacahuate|cebolla/i)
})

test('el dinero no cambia ni un centavo: sin las opciones, el papel es el mismo', () => {
  const sueltos = LLENA.map((r) => ({ ...r, opciones: [], nota: null }))
  for (const de of [cobro, (r) => m.papelDe(guardada(r))]) {
    assert.deepEqual(sinExtras(m.partesDeTicket(de(LLENA))), m.partesDeTicket(de(sueltos)))
    assert.deepEqual([de(LLENA).total, de(LLENA).subtotal, de(LLENA).cambio], [de(sueltos).total, de(sueltos).subtotal, de(sueltos).cambio])
  }
  assert.equal(cobro().total, 323)
})

test('en la demostración, igual; y si la carta ya cambió de precio, dice cuáles llevaba y no cuánto', () => {
  const linea = { id: 'l1', platillo: 'arrachera', cantidad: 1, opciones: { termino: ['medio'], extras: ['queso'], sin: ['cebolla'] }, nota: NOTA, enviada: true }
  const de = (l) => m.cuentaCobrada(5, { ...m.VACIA, mesas: [{ n: 5, estado: 'comiendo', mesero: 0 }], comandas: { 5: [l] } }).renglones[0]
  const queda = de(linea)
  assert.deepEqual([queda.total, queda.extras], [420, [{ nombre: 'Con queso asado', precio: 35 }]])
  assert.match(queda.cocina, /^medio · .*cebolla · «Alergia al cacahuate»$/)
  assert.deepEqual(de({ ...linea, unitario: 400_00 }).extras, [{ nombre: 'Con queso asado' }])
  assert.deepEqual(de({ ...linea, opciones: {}, nota: undefined }), { id: 'l1', platillo: 'arrachera', nombre: CARNE, cant: 1, total: 385, extras: [] })
})

test('cabe en los dos rollos, y no se puede quitar desde «Ticket y folios»', () => {
  const larga = { ...CARNES, opciones: [grupo('Extras', ['Queso asado de Chihuahua con rajas y elote tierno', 1_015_50])] }
  for (const columnas of [32, 48]) assert.ok(letras(cobro([larga]), columnas).every((l) => l.length <= columnas), `${columnas}`)
  m.ponerAjustesPapel({ ...m.DE_FABRICA, fuera: { ...m.DE_FABRICA.fuera, ticket: Object.keys(m.RENGLONES) } })
  assert.deepEqual(m.partesDeTicket(cobro()).find((p) => p.tipo === 'platillo').extras, EXTRAS)
  m.ponerAjustesPapel(m.DE_FABRICA)
  assert.equal(m.renglonesDe(m.partesDeTicket(cobro())) - m.renglonesDe(sinExtras(m.partesDeTicket(cobro()))), 2, 'imprimirlo tarda lo que mide')
})

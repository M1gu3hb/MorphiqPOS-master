// Catálogo e insumos contra el servidor (MOTOR=1): cómo se compra cada cosa es del insumo y no pisa lo de nadie; los motivos son del
// negocio y son los que se ofrecen al cancelar, descontar e invitar. Corre con `npm test`. El servidor es de mentira.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { almacenDeMentira } from './almacen-de-mentira.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' }, '0906': { id: 'd2', quien: 'Dalia Prueba', rol: 'administrador' } }
const [DUENA, GERENTE, ADMIN] = Object.keys(PINES)
const TOPE = { puntosBase: 1000, centavos: null }

let pantalla, srv, s, a, m, sueltan
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as cat from '~/site/catalogo'
    import { catalogoDelMotor } from '~/site/datos/catalogo-vivo'
    export const abrirCatalogo = () => catalogoDelMotor.abrir()
    export { traerVenta } from '~/site/datos/ventas-vivas'
    export { conectada } from '~/site/datos/encendido'
    export { AJUSTES } from '~/site/buscar-ajustes'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    import { useMotivos } from '~/site/catalogo'
    export const ofrece = (para) => renderToStaticMarkup(createElement(() => useMotivos(para).join('|'))).split('|')
    export { pedirLugar } from '~/site/lugar'
    export { ponerRuta } from '~/site/router'
    import Catalogo from '~/routes/catalogo'
    export const pinta = () => renderToStaticMarkup(createElement(Catalogo))`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 60) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
const error = (codigo, mensaje) => () => {
  throw Object.assign(new Error(mensaje), { codigo })
}
async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  sueltan.push(con.abrirCatalogo())
  await pasan()
  return con
}
beforeEach(async () => {
  sueltan = []
  srv = servidorDeMentira({ ...PINES })
  s = almacenDeMentira(srv)
  s.archivados = []
  srv.ajustes = {
    iva: { puntosBase: 0, incluido: true }, formasDePago: ['efectivo'], cobran: 'piso', dividir: true, alDividir: 'iguales', anotarBilletes: false, cobroConTerminal: false,
    propina: { activa: true, sugeridas: [10], puesta: 10, elige: 'cliente' }, cuentasAbiertas: 0,
    descuentos: { activos: true, topes: { mesero: TOPE, cajero: TOPE, gerente: TOPE, administrador: TOPE } },
    motivos: { cancelar: ['Se cayó la luz', 'Tardó mucho'], descuento: null, cortesia: null },
  }
  const guarda = srv.temas['guardar-insumo']
  Object.assign(srv.temas, {
    'guardar-insumo': {
      ...guarda,
      hace: (e, ...x) => {
        if (e.id !== null) return guarda.hace(e, ...x)
        s.pon({ id: `i-${e.nombre.toLowerCase()}`, nombre: e.nombre, unidad: e.unidad, presentaciones: e.presentaciones })
        return srv.temas.inventario.hace({}, ...x).insumos.find((i) => i.nombre === e.nombre)
      },
    },
    'archivar-insumo': { nombre: 'inventario.archivar_insumo', roles: ['dueno', 'administrador', 'gerente'], hace: ({ id }) => (s.archivados.push(id), (s.insumos = s.insumos.filter((i) => i.id !== id)), { id }) },
    'motivos-de-merma': { hace: ({ con }) => ({ motivos: [{ id: 'mo-1', nombre: 'Se quemó' }, { id: 'mo-2', nombre: 'Se cayó' }].map((x, i) => (con === 'veces' ? { ...x, veces: i ? 0 : 3 } : x)) }) },
    reporte: { roles: ['dueno', 'administrador', 'gerente'], hace: () => ({ noSeCobro: [{ clase: 'cancelacion', motivo: 'tardó mucho', veces: 4, montoCentavos: 1 }, { clase: 'cortesia', motivo: 'Tardó mucho', veces: 9, montoCentavos: 1 }] }) },
    'ajustes-de-venta': { hace: () => structuredClone(srv.ajustes) },
    'fijar-ajustes-de-venta': { nombre: 'venta.fijar_ajustes', roles: ['dueno', 'administrador'], hace: ({ motivos, ...directo }) => ((srv.ajustes = { ...srv.ajustes, ...directo, motivos: { ...srv.ajustes.motivos, ...motivos } }), structuredClone(srv.ajustes)) },
  })
  a = aparato('Oficina', srv)
  m = await abre(a, DUENA)
})
const son = (con = m) => con.cat.catalogoVivo().compras.map((c) => `${c.empaque} de ${c.insumo}: ${c.trae}`)
const id = (empieza, con = m) => con.cat.catalogoVivo().compras.find((c) => `${c.empaque} de ${c.insumo}`.startsWith(empieza)).id
const motivos = (para, con = m) => con.cat.catalogoVivo().motivos[para].map((x) => x.nombre)
const guardados = () => a.mandadas('guardar-insumo').map((x) => x.cuerpo)

test('al entrar todo llega en una llamada, y no se vuelve a pedir solo', async () => {
  assert.equal(a.mandadas('pulso').length, 1)
  assert.deepEqual(a.mandadas('pulso')[0].cuerpo.pide.map((p) => p.accion), ['inventario', 'motivos-de-merma', 'reporte'])
  assert.deepEqual(son(), ['Pieza de Queso: 2500'], 'lo que no dice cómo se compra no sale aquí')
  assert.match(texto(m.pinta()), /pieza de queso trae 2.5 kg/i)
  assert.ok(m.conectada('catalogo'))
  assert.equal(a.local.get('morphiqpos-catalogo'), undefined, 'no se guarda en el aparato')
})

test('mientras no llega no se enseña el ejemplo; si no llega, dice por qué y se puede reintentar', async () => {
  const sola = aparato('Sin red', srv)
  const con = await pantalla.abrir(sola)
  con.entrar((await con.puerta.probarPin(DUENA)).persona)
  con.asentar()
  assert.equal(con.cat.catalogoVivo(), null)
  assert.match(con.pinta(), /aria-label="Cargando"/)
  assert.doesNotMatch(con.pinta(), /jitomate/i)
  sola.red.todo = 'noLlega'
  sueltan.push(con.abrirCatalogo())
  await pasan()
  assert.match(texto(con.pinta()), /No hay conexión\. Reintentar/)
  sola.red = {}
  con.cat.reintentarLlegar()
  await con.traerVenta()
  await pasan()
  assert.match(texto(con.pinta()), /pieza de queso/i)
})

test('cambiar lo que trae se ve ya, manda el insumo como estaba con su versión, y se deshace', async () => {
  const h = m.cat.ponerTrae(id('Pieza de Queso'), '3000', 'g')
  assert.deepEqual(son(), ['Pieza de Queso: 3000'], 'se ve al instante')
  assert.equal(await h.va, true)
  assert.deepEqual(guardados(), [{ id: 'i-queso', version: 1, nombre: 'Queso', unidad: 'g', categoria: null, lugarId: null, proveedorId: 'v-lacteos', presentaciones: [{ nombre: 'Pieza', trae: '3000' }], minimo: null, llevaCuenta: true }])
  assert.equal(m.cat.catalogoVivo().puedeDeshacer, true)
  assert.equal(await m.cat.deshacerCatalogo().va, true)
  assert.equal(s.de('i-queso').presentaciones[0].trae, '2500')
  assert.equal(m.cat.catalogoVivo().puedeDeshacer, false)
  assert.equal(a.mandadas('pulso').length, 1, 'con lo que contestó basta: no se vuelve a pedir')
  assert.match(m.cat.ponerTrae(id('Pieza de Queso'), '5', 'pieza').porque, /se cuenta en kilos/)
})

test('dos cambios seguidos en el mismo insumo: el segundo sale con la versión nueva', async () => {
  const uno = m.cat.anadirCompra({ insumo: 'queso', empaque: 'Caja', trae: '10000', unidad: 'g' })
  const dos = m.cat.ponerTrae(id('Pieza de Queso'), '2600', 'g')
  assert.deepEqual([await uno.va, await dos.va], [true, true])
  assert.deepEqual(guardados().map((g) => g.version), [1, 2])
  assert.deepEqual(s.de('i-queso').presentaciones.map((p) => `${p.nombre} ${p.trae}`), ['Pieza 2600', 'Caja 10000'], 'la de siempre sigue siendo la primera')
  assert.deepEqual(son(), ['Caja de Queso: 10000', 'Pieza de Queso: 2600'], 'la nueva se ve arriba')
})

test('lo que ya está en Almacén no se duplica; lo que no, se da de alta, y deshacer lo quita', async () => {
  assert.match(m.cat.anadirCompra({ insumo: 'Leche', empaque: 'Caja', trae: '12', unidad: 'pieza' }).porque, /litros/, 'aunque todavía no diga cómo se compra')
  await m.cat.anadirCompra({ insumo: 'leche', empaque: 'Garrafa', trae: '5000', unidad: 'ml' }).va
  assert.deepEqual(s.de('i-leche').presentaciones.map((p) => p.nombre), ['Garrafa'])
  const h = m.cat.anadirCompra({ insumo: 'Hielo', empaque: 'Bolsa', trae: '5000', unidad: 'g' })
  assert.equal(son()[0], 'Bolsa de Hielo: 5000')
  assert.equal(h.id, id('Bolsa de Hielo'))
  await h.va
  assert.equal(h.id, id('Bolsa de Hielo'), 'sigue siendo el mismo renglón')
  assert.equal(guardados().at(-1).id, null)
  await m.cat.deshacerCatalogo().va
  assert.deepEqual(s.archivados, ['i-hielo'])
  assert.ok(!son().some((x) => x.includes('Hielo')))
})

test('quitar cómo se compra no saca el insumo del inventario, y deshacer lo regresa a su lugar', async () => {
  await m.cat.anadirCompra({ insumo: 'Queso', empaque: 'Caja', trae: '10000', unidad: 'g' }).va
  await m.cat.quitarCompra(id('Pieza de Queso')).va
  assert.deepEqual(s.de('i-queso').presentaciones.map((p) => p.nombre), ['Caja'])
  await m.cat.deshacerCatalogo().va
  assert.deepEqual([...s.de('i-queso').presentaciones.map((p) => p.nombre)].sort(), ['Caja', 'Pieza'])
  assert.deepEqual(s.archivados, [])
})

test('lo que otra persona cambió mientras tanto no se pisa: se dice y se ve lo suyo', async () => {
  Object.assign(s.de('i-queso'), { presentaciones: [{ id: 'pr-1', nombre: 'Pieza', trae: '2700' }], version: 2 })
  const h = m.cat.ponerTrae(id('Pieza de Queso'), '3000', 'g')
  await assert.rejects(h.va, (e) => /Alguien más/.test(e.detalle))
  await pasan()
  assert.deepEqual(son(), ['Pieza de Queso: 2700'])
  assert.equal(m.cat.catalogoVivo().puedeDeshacer, false)
})

test('si se pierde la respuesta pero pasó, se pregunta cómo quedó y no se guarda dos veces', async () => {
  a.red['guardar-insumo'] = 'pierde'
  const h = m.cat.ponerTrae(id('Pieza de Queso'), '3000', 'g')
  setTimeout(() => (a.red = {}), 5)
  await h.va.catch(() => undefined)
  a.red = {}
  await pasan()
  assert.equal(s.de('i-queso').version, 2, 'una sola vez')
  assert.deepEqual(son(), ['Pieza de Queso: 3000'])
})

test('los motivos: los del negocio, con cuántas veces este mes; el que no se ha tocado trae los de siempre', () => {
  assert.deepEqual(m.cat.catalogoVivo().motivos.cancelar, [{ id: 'se cayó la luz', nombre: 'Se cayó la luz', veces: 0 }, { id: 'tardó mucho', nombre: 'Tardó mucho', veces: 4 }])
  assert.ok(motivos('descuento').includes('Cliente frecuente'))
  assert.deepEqual(m.ofrece('cancelar'), ['Se cayó la luz', 'Tardó mucho'])
  assert.deepEqual(m.cat.catalogoVivo().motivos.merma.map((x) => x.veces), [3, 0])
})

test('se añaden, se cambian y se quitan: es lo que se ofrece al cancelar, y sólo viaja esa lista', async () => {
  const h = m.cat.anadirMotivo('cancelar', ' Se equivocó la mesa ')
  assert.equal(m.ofrece('cancelar').at(-1), 'Se equivocó la mesa')
  assert.equal(await h.va, true)
  assert.deepEqual(a.mandadas('fijar-ajustes-de-venta').map((x) => x.cuerpo), [{ motivos: { cancelar: ['Se cayó la luz', 'Tardó mucho', 'Se equivocó la mesa'] } }])
  await m.cat.ponerMotivo('cancelar', h.id, 'Era de otra mesa').va
  assert.equal(m.cat.catalogoVivo().motivos.cancelar.at(-1).id, h.id, 'es el mismo renglón con otro nombre')
  await m.cat.deshacerCatalogo().va
  assert.equal(srv.ajustes.motivos.cancelar.at(-1), 'Se equivocó la mesa')
  assert.match(m.cat.anadirMotivo('cancelar', 'tardo MUCHO').porque, /ya está/)
  assert.match(m.cat.anadirMotivo('cancelar', 'no').porque, /más largo/)
  assert.match(m.cat.anadirMotivo('merma', 'Se quemó otra vez').porque, /no se cambian/)
  assert.equal(srv.ajustes.motivos.descuento, null, 'los demás se quedan como estaban')
})

test('sin red, un motivo se queda como se dejó y se reintenta', async () => {
  a.red['fijar-ajustes-de-venta'] = 'noLlega'
  await m.cat.quitarMotivo('cancelar', 'tardó mucho').va.catch(() => undefined)
  assert.equal(m.cat.catalogoVivo().guardado, false)
  assert.deepEqual(motivos('cancelar'), ['Se cayó la luz'])
  a.red = {}
  await m.cat.reintentarCatalogo().va
  assert.equal(m.cat.catalogoVivo().guardado, true)
  assert.deepEqual(srv.ajustes.motivos.cancelar, ['Se cayó la luz'])
})

test('la gerencia ve los motivos y no los cambia; cómo se compra, sí', async () => {
  const con = await abre(aparato('Barra', srv), GERENTE)
  con.ponerRuta('configuracion')
  con.pedirLugar('cancelar')
  con.ponerRuta('catalogo')
  const h = con.pinta()
  assert.match(texto(h), /Los cambia la dueña o la administración/)
  assert.doesNotMatch(h, /Añadir motivo|aria-label="Quitar/)
  assert.equal(await con.cat.ponerTrae(id('Pieza de Queso', con), '2000', 'g').va, true)
})

test('la merma se ve y no se edita; «Avisos» no se ofrece ni en el buscador', () => {
  m.ponerRuta('configuracion')
  m.pedirLugar('merma')
  m.ponerRuta('catalogo')
  const h = m.pinta()
  assert.match(texto(h), /Si algo se tira, hay 2 motivos/)
  assert.match(texto(h), /Se quemó 3 este mes Se cayó Sin usar/)
  assert.doesNotMatch(h, /Añadir motivo/)
  assert.doesNotMatch(texto(h), /Avisos/)
  const ids = m.AJUSTES.map((x) => x.id)
  assert.ok(ids.includes('motivos-merma') && !ids.includes('aviso-acaba') && !ids.includes('agotado'))
})

test('un plan sin inventario: sólo los motivos de la venta', async () => {
  for (const cual of ['inventario', 'motivos-de-merma']) srv.temas[cual] = { hace: error('PAQUETE_NO_INCLUYE', 'Tu plan no lo trae.') }
  const con = await abre(aparato('Otro', srv), DUENA)
  const h = texto(con.pinta())
  assert.match(h, /Al cancelar, hay 2 motivos/)
  assert.doesNotMatch(h, /Medidas|Merma/)
})

test('sin poder contar cuántas veces, no se dice «Sin usar»', async () => {
  srv.temas.reporte = { hace: error('ERROR_INTERNO', 'Falló') }
  const con = await abre(aparato('Otro', srv), DUENA)
  con.ponerRuta('configuracion')
  con.pedirLugar('cancelar')
  con.ponerRuta('catalogo')
  assert.doesNotMatch(texto(con.pinta()), /Sin usar|este mes/)
})

test('si entra otra persona no ve lo de la anterior ni su «Deshacer»', async () => {
  await m.cat.ponerTrae(id('Pieza de Queso'), '3000', 'g').va
  assert.equal(m.cat.catalogoVivo().puedeDeshacer, true)
  m.salir()
  m.cerrar()
  assert.equal(m.cat.catalogoVivo(), null)
  m.entrar((await m.puerta.probarPin(ADMIN)).persona)
  m.asentar()
  assert.equal(m.cat.catalogoVivo(), null, 'hasta que llegue lo suyo')
  sueltan.push(m.abrirCatalogo())
  await pasan()
  assert.equal(m.cat.catalogoVivo().puedeDeshacer, false)
})

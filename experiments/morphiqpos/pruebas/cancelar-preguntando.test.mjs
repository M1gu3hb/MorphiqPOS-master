// Cancelar lo ya pagado también saca comida de la venta: de cada platillo que salió del almacén se pregunta «¿Se puede volver a vender?»,
// igual que al devolver, en el recibo de Cobrar y en una bolsa. Si la cuenta se vuelve a cobrar, no. Las hojas, de verdad y sin navegador; el
// servidor, de mentira (conexion-cobro-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { DEL_COBRO, servidorQueCobra } from './conexion-cobro-motor.mjs'
import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { conGanchos, piezas, texto } from './pantalla-viva.mjs'

const DUENA = '0901'
const PINES = { [DUENA]: { id: 'd', quien: 'Dora Prueba', rol: 'dueno' } }
let pantalla, srv, a, m, cuenta
before(async () => {
  globalThis.CSS = { escape: String }
  pantalla = await pantallaConMotor(
    `${DEL_COBRO}
      import { vivir } from 'react'
      import { HojaCancelarCobro } from '~/ui/cobro/pagos'
      import { CancelarBolsa } from '~/ui/llevar/ficha'
      const ABRE = ['OtraVez', 'AUnToque', 'Motivos']
      export const abrirHoja = (props) => vivir(() => createElement(HojaCancelarCobro, { abierta: true, alCerrar() {}, texto: '', ...props }), ['HojaCancelarCobro', ...ABRE])
      export const abrirBolsa = (props) => vivir(() => createElement(CancelarBolsa, { alDejar() {}, ...props }), ['CancelarBolsa', ...ABRE])`,
    { react: conGanchos() },
  )
})
after(() => pantalla.cerrar())

let serie = 0
const s = (ruta, cuerpo) => {
  const r = srv.mas(ruta, cuerpo, { ...PINES[DUENA], clave: `directo-${++serie}` })
  assert.ok(r.ok, JSON.stringify(r.error))
  return r.datos
}
beforeEach(async () => {
  srv = servidorQueCobra({ ...PINES })
  srv.abreCaja('Caja')
  cuenta = srv.mesas[0].cuentaId
  s('guardar-renglones', { cuentaId: cuenta, agregar: ['p-sopa', 'p-refresco'].map((productoId) => ({ productoId, cantidad: 2, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false })) })
  s('enviar-cocina', { cuentaId: cuenta })
  a = aparato('Caja', srv)
  m = await pantalla.abrir(a)
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  m.asentar()
  m.ponerRuta('cobrar')
  for (const trae of [m.traerCajas, m.traerVenta, m.traerPedidos, m.traerOrdenes]) await trae()
})

/** Los dos refrescos salieron del almacén al mandarse; las sopas no llevan receta. */
const refrescos = () => Object.assign(srv.vivos(cuenta).find((r) => r.productoId === 'p-refresco'), { delAlmacen: 2 })
async function pagada() {
  const suyo = refrescos()
  const total = srv.ver(cuenta).totalCentavos
  s('cobrar', { cuentaId: cuenta, cajaId: 'u-1', totalCentavos: total, pagos: [{ metodo: 'efectivo', montoCentavos: total }] })
  return { de: srv.ver(cuenta), suyo }
}
/** Lo que se toca en cualquiera de las dos. El pie de una hoja va aparte de lo de adentro. */
function manos(p) {
  const todas = () => piezas(p.arbol()).flatMap((e) => [e, ...piezas(e.props.pie)])
  const grupos = () => todas().filter((e) => e.props.role === 'radiogroup' && /volver a vender/.test(e.props['aria-label'] ?? ''))
  const boton = (que) => todas().find((e) => e.type?.name === 'Boton' && que.test(texto(e)))
  return {
    preguntan: () => grupos().map((g) => g.props['aria-label'].split(':')[0]),
    puestas: () => grupos().map((g) => piezas(g).filter((e) => e.props['aria-checked'] === true).map(texto).join()),
    contesta: (que) => piezas(grupos()[0]).find((e) => e.props.role === 'radio' && texto(e) === que).props.onClick(),
    motivo: (que) => todas().find((e) => e.props.role === 'radio' && texto(e) === que).props.onClick(),
    sePuede: (que) => !boton(que).props.disabled,
    toca: (que) => boton(que).props.onClick({ currentTarget: null }),
  }
}
const cuando = async (f) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20))
  assert.ok(f())
}

test('en el recibo: pregunta sólo por lo que salió del almacén, y sin contestar no se cancela', async () => {
  const { de, suyo } = await pagada()
  let hecho = 0
  const p = manos(m.abrirHoja({ cuentaId: cuenta, dice: 'la mesa 1', centavos: de.totalCentavos, pagos: de.pagos, renglones: de.renglones, alHacer: () => hecho++ }))
  assert.deepEqual([p.preguntan(), p.puestas()], [[suyo.nombre], ['']])
  p.motivo('Cobro duplicado')
  assert.equal(p.sePuede(/^Cancelar y devolver$/), false)
  p.toca(/^Cancelar y devolver$/)
  p.contesta('No')
  assert.equal(p.sePuede(/^Cancelar y devolver$/), true)
  p.contesta('Sí')
  p.toca(/^Cancelar y devolver$/)
  await cuando(() => hecho)
  const van = a.mandadas('cancelar-cobro')
  assert.deepEqual([van.length, van[0].cuerpo.seVenden], [1, [{ renglonId: suyo.id, si: true }]])
  assert.equal(srv.cuentas.get(cuenta).estado, 'reembolsada')
})

test('si nada salió del almacén no se pregunta', async () => {
  const { de } = await pagada()
  const p = manos(m.abrirHoja({ cuentaId: cuenta, dice: 'la mesa 1', centavos: de.totalCentavos, pagos: de.pagos, renglones: de.renglones.map((r) => ({ ...r, delAlmacen: 0 })), alHacer() {} }))
  assert.deepEqual(p.preguntan(), [])
  p.motivo('Cobro duplicado')
  assert.equal(p.sePuede(/^Cancelar y devolver$/), true)
})

test('una bolsa ya pagada pregunta igual; la que no se ha cobrado, no: ahí no se devuelve nada', async () => {
  const { de, suyo } = await pagada()
  const bolsa = { id: 'b1', n: 7, nombre: 'Rosa Prueba', lineas: [], estado: 'lista', pagado: 'efectivo', total: de.totalCentavos / 100 }
  const van = []
  const alCancelar = (motivo, _, seVenden) => van.push([motivo, seVenden])
  const p = manos(m.abrirBolsa({ p: bolsa, pagos: de.pagos, renglones: de.renglones, alCancelar }))
  assert.deepEqual(p.preguntan(), [suyo.nombre])
  p.motivo('Ya no lo quiso')
  assert.equal(p.sePuede(/^Devolver/), false)
  p.contesta('No')
  p.toca(/^Devolver/)
  assert.deepEqual(van, [['Ya no lo quiso', [{ renglonId: suyo.id, si: false }]]])
  const sinPagar = manos(m.abrirBolsa({ p: { ...bolsa, pagado: undefined }, pagos: [], renglones: de.renglones, alCancelar }))
  assert.deepEqual(sinPagar.preguntan(), [])
})

test('si una parte entró en otra caja, se dice antes de cancelar cuánto sale de ésta y dónde está lo demás', async () => {
  srv.abreCaja('Barra', 2)
  refrescos()
  const total = srv.ver(cuenta).totalCentavos
  const enLaBarra = 10_000
  s('cobrar', { cuentaId: cuenta, cajaId: 'u-2', totalCentavos: total, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: enLaBarra }] })
  s('cobrar', { cuentaId: cuenta, cajaId: 'u-1', totalCentavos: total - enLaBarra, pagos: [{ metodo: 'efectivo', montoCentavos: total - enLaBarra }] })
  const de = srv.ver(cuenta)
  const lee = (h) => texto(h.arbol()).replace(/\s+/g, ' ')
  const dice = /De esta caja salen \$[\d,.]+\. \$100\.00 entraron en .+: hasta regresarlos desde ella, la cuenta sigue cobrada\./
  const leeLaHoja = (pagos) => lee(m.abrirHoja({ cuentaId: cuenta, dice: 'la mesa 1', centavos: de.totalCentavos, pagos, renglones: de.renglones, texto: 'La cuenta queda cancelada.', alHacer() {} }))
  const conOtra = leeLaHoja(de.pagos)
  assert.match(conOtra, dice)
  assert.doesNotMatch(conOtra, /queda cancelada|terminal/, 'sigue cobrada: no se dice lo contrario')
  assert.match(leeLaHoja(de.pagos.map((p) => (p.caja.id === 'u-1' ? { ...p, metodo: 'tarjeta' } : p))), /sigue cobrada\. Lo de tarjeta, cancélalo también en la terminal\./)
  assert.match(leeLaHoja(de.pagos.filter((p) => p.caja.id === 'u-1')), /La cuenta queda cancelada\./)
  const bolsa = { id: 'b1', n: 7, nombre: 'Rosa Prueba', lineas: [], estado: 'lista', pagado: 'efectivo', total: total / 100 }
  const abrir = (pagos) => m.abrirBolsa({ p: bolsa, pagos, renglones: [], alCancelar() {} })
  const suya = abrir(de.pagos)
  assert.match(lee(suya), dice)
  assert.match(lee(suya), new RegExp(`Devolver \\$${(total - enLaBarra) / 100}\\b`))
  const manosDe = (pagos) => {
    const p = manos(abrir(pagos))
    p.motivo('Ya no lo quiso')
    return p.sePuede(/^Devolver/)
  }
  // Si aquí no entró nada, no hay qué devolver desde esta caja.
  assert.deepEqual([manosDe(de.pagos), manosDe(de.pagos.filter((p) => p.caja.id === 'u-2'))], [true, false])
  assert.doesNotMatch(lee(abrir(de.pagos.filter((p) => p.caja.id === 'u-1'))), /entraron en/)
})

test('si mientras tanto salió algo más del almacén, el servidor dice de cuál falta contestar y no se cancela nada', async () => {
  const { de } = await pagada()
  const e = await m.cancelarElCobro({ cuentaId: cuenta, dice: 'la mesa 1', centavos: de.totalCentavos, motivo: 'Cobro duplicado', pagos: de.pagos, seVenden: [] }).then(() => assert.fail('tenía que decir que no'), (x) => x)
  assert.match(e.message, /Falta decir si se puede volver a vender: /)
  assert.equal(srv.cuentas.get(cuenta).estado, 'pagada')
})

// Al devolver, de cada platillo que salió del almacén se pregunta «¿Se puede volver a vender?». Ninguna respuesta sale puesta, y sin
// contestarlas todas no se devuelve. El papel, de verdad y sin navegador; el servidor, de mentira (conexion-tickets-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'
import { conVentas } from './conexion-tickets-motor.mjs'
import { conGanchos, piezas, texto } from './pantalla-viva.mjs'

const DUENA = '0901'
let pantalla, srv, lo, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(
      `
      export * as vivo from '~/site/datos/tickets-vivos'
      import { vivir } from 'react'
      import { traducirVenta } from '~/site/datos/traducir-ventas'
      import { ticketsVivos } from '~/site/datos/tickets-vivos'
      import { PapelDeDevolucion } from '~/routes/piezas/tickets-devolver'
      import { useDevolver } from '~/routes/piezas/tickets-estado'
      export function abrirPapel(id) {
        let d
        function Papel() {
          const v = traducirVenta(ticketsVivos().enteras.get(id), { dia: 'hoy' })
          d = useDevolver(v, () => {})
          return createElement(PapelDeDevolucion, { v, d, alSalir() {} })
        }
        const p = vivir(Papel, ['PapelDeDevolucion', 'OtraVez', 'AUnToque', 'Motivos'])
        return { arbol: () => p.arbol(), d: () => (p.arbol(), d) }
      }
    `,
      { react: conGanchos() },
    )),
)
after(() => pantalla.cerrar())
globalThis.location ??= new URL('http://localhost/morphiqpos/ventas')
beforeEach(async () => {
  srv = servidorDeMentira({ [DUENA]: { id: 'd', quien: 'Dora Prueba', rol: 'dueno' } })
  conCorte(srv)
  lo = conVentas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  m.asentar()
})

async function papel(v) {
  await m.vivo.traerVentas()
  m.vivo.mirar(v.id)
  await m.vivo.traerVenta(v.id)
  const p = m.abrirPapel(v.id)
  const todas = () => piezas(p.arbol())
  const grupos = () => todas().filter((e) => e.props.role === 'radiogroup' && /volver a vender/.test(e.props['aria-label'] ?? ''))
  const opciones = (nombre) => piezas(grupos().find((g) => g.props['aria-label'].startsWith(nombre))).filter((e) => e.props.role === 'radio')
  return {
    d: p.d,
    lee: () => texto(p.arbol()).replace(/\s+/g, ' '),
    preguntan: () => grupos().map((g) => g.props['aria-label'].split(':')[0]),
    puestas: () => grupos().map((g) => piezas(g).filter((e) => e.props['aria-checked'] === true).map(texto).join()),
    contesta: (nombre, que) => opciones(nombre).find((o) => texto(o) === que).props.onClick(),
    seDevuelve: () => !todas().find((e) => e.type?.name === 'Boton' && /^Devolver( \$|$)/.test(texto(e))).props.disabled,
    confirma: async () => (await p.d().confirmar(), a.mandadas('devolver-venta').at(-1)?.cuerpo),
  }
}
/** Dos aguas y unos tacos que salieron del almacén, y un cover que no. */
const cena = () => lo.cobra([['Agua', 2, 117_98, true], ['Tacos', 1, 172_01, true], ['Cover', 1, 50_00]], [['efectivo', 339_99]])
const r = (v, i) => `${v.id}-r${i}`

test('pregunta sólo por lo que salió del almacén, sin nada puesto; sin contestar todo no se devuelve', async () => {
  const v = cena()
  const p = await papel(v)
  assert.deepEqual(p.preguntan(), [])
  p.d().mover(r(v, 2), 1)
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.seDevuelve()], [[], true])
  p.d().mover(r(v, 0), 1)
  p.d().mover(r(v, 1), 1)
  assert.match(p.lee(), /¿Se puede volver a vender\?/)
  assert.deepEqual([p.preguntan(), p.puestas(), p.seDevuelve()], [['Agua', 'Tacos'], ['', ''], false])
  p.contesta('Agua', 'Sí')
  assert.deepEqual([p.puestas(), p.seDevuelve()], [['Sí', ''], false])
  assert.equal(await p.confirma(), undefined, 'falta una: no sale nada')
  p.contesta('Tacos', 'No')
  assert.deepEqual([p.puestas(), p.seDevuelve()], [['Sí', 'No'], true])
  assert.deepEqual((await p.confirma()).seVenden, [{ renglonId: r(v, 0), si: true }, { renglonId: r(v, 1), si: false }])
  assert.equal(v.devs.length, 1)
})

test('lo que se regresa al ticket olvida su respuesta; con una pieza menos, no', async () => {
  const v = cena()
  const p = await papel(v)
  p.d().mover(r(v, 0), 2)
  p.contesta('Agua', 'Sí')
  p.d().mover(r(v, 0), -1)
  assert.deepEqual(p.puestas(), ['Sí'])
  p.d().mover(r(v, 0), -1)
  assert.deepEqual(p.preguntan(), [])
  p.d().mover(r(v, 0), 1)
  assert.deepEqual(p.puestas(), [''])
  p.d().vaciar()
  p.d().mover(r(v, 0), 1)
  assert.deepEqual(p.puestas(), [''])
})

test('«Devolver todo» también pregunta por cada uno', async () => {
  const v = cena()
  const p = await papel(v)
  p.d().ponerTodo()
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.seDevuelve()], [['Agua', 'Tacos'], false])
  p.contesta('Agua', 'No')
  p.contesta('Tacos', 'No')
  const cuerpo = await p.confirma()
  assert.deepEqual([cuerpo.todo, cuerpo.renglones, cuerpo.seVenden.map((x) => x.si)], [true, [], [false, false]])
  assert.equal(v.estado, 'devuelta')
})

test('pagada en dos cajas: se pregunta con la última, que es la que se lleva los platillos', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  const v = lo.cobra([['Agua', 2, 100_00, true]], [['efectivo', 60_00, 0, 'caja-1'], ['efectivo', 40_00, 0, 'caja-2']])
  const primera = await papel(v)
  primera.d().ponerTodo()
  primera.d().setMotivo('Llegó mal')
  assert.deepEqual([primera.preguntan(), primera.seDevuelve()], [[], true])
  assert.deepEqual((await primera.confirma()).seVenden, [])
  const ultima = await papel(v)
  ultima.d().ponerTodo()
  assert.deepEqual(ultima.preguntan(), ['Agua'])
})
